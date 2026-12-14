const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { transformSync } = require('esbuild');
const { setActivePinia, createPinia } = require('pinia');
const { effectScope, reactive } = require('vue');

function load(path, imports) {
  const mod = {exports:{}};
  const source = readFileSync('src/' + path + '.ts', 'utf8');
  const code = transformSync(source, {loader:'ts',format:'cjs'}).code;
  new Function('module','exports','require','window',code)(mod, mod.exports,
    id => imports[id] ?? require(id), {localStorage:{getItem:()=>null}});
  return mod.exports;
}
function block(height, time = Date.now(), id = 'vota-testnet') {
  return {
    block_id: {hash: 'hash-' + height},
    block: {header:{height:String(height),time:new Date(time).toISOString(),chain_id:id},data:{txs:[]}}
  };
}
function fixture() {
  setActivePinia(createPinia());
  const chain = reactive({
    chainName:'doravotatestnet',endpoint:{address:'rest'},
    current:{endpoints:{rpc:[{address:'rpc'}]}},rpc:{}
  });
  const stores = {useBlockchain:()=>chain};
  stores.useBaseStore = load('stores/useBaseStore', {'@/stores':stores,'@/libs':{}}).useBaseStore;
  const base = stores.useBaseStore();
  function fetch(value) {
    chain.rpc.getBaseBlockLatest = async () => {if(value instanceof Error)throw value;return value;};
    return base.fetchLatest();
  }
  return {stores,base,chain,fetch};
}
const tick = () => new Promise(resolve=>setImmediate(resolve));

test('a later preview stays separate from a lagging REST tip until it catches up',async t=>{
  const {stores,base,fetch,chain} = fixture();
  const libs=load('libs/blockFeed',{});
  const rows=[105,104,103,102,101,100].map(h=>({...libs.blockRow(block(h)),hash:'hash-'+h}));
  const {useBlockFeed}=load('components/explorer/useBlockFeed',{'@/stores':stores,
    '@/libs/blockFeed':{...libs,initialBlocks:async address=>address==='rest'?{rows,metas:[]}:undefined,recentMetadata:async()=>[],priorRows:()=>[]}});
  const scope=effectScope();
  t.after(()=>scope.stop());
  const {blocks}=scope.run(useBlockFeed);
  await tick();
  assert.equal(base.currentChainId,'');
  assert.equal(base.feedStatus,'preview');
  assert.equal(blocks.value[0].header.height,'105');
  await fetch(block(104));await tick();
  assert.equal(base.latest.block.header.height,'104');
  assert.equal(blocks.value[0].header.height,'105');
  assert.equal(base.feedStatus,'preview');
  await fetch(block(105));await tick();
  assert.equal(base.feedStatus,'live');
  assert.equal(base.previewHeight,0);
  assert.equal(blocks.value[0].header.height,'105');
  await fetch(block(106));
  assert.equal(blocks.value[0].header.height,'106');
  chain.endpoint.address='other';
  base.resetBlockFeed();
  await tick();
  assert.equal(base.currentChainId,'');
  assert.equal(blocks.value.length,0);
});

test('stale or invalid polls cannot claim a live network or roll back the last block', async()=>{
  const {base,fetch}=fixture();
  await fetch(block(51,Date.now()-35000));assert.equal(base.feedStatus,'delayed');
  await fetch(block(52));assert.equal(base.feedStatus,'live');
  await fetch(block(51));assert.equal(base.feedStatus,'delayed');
  for(const value of [undefined,block(53,Date.now(),'vota-ash'),new Error('timeout'),
      {...block(52),block_id:{hash:'wrong'}}]){
    await assert.rejects(fetch(value));
    assert.equal(base.feedStatus,'unavailable');
    assert.equal(base.latest.block.header.height,'52');
  }
  await fetch(block(53));assert.equal(base.feedStatus,'live');
  assert.equal(base.recents.length,3);
});

test('responses from a previous endpoint cannot change the active feed',async()=>{
  const {base,chain,fetch}=fixture();
  const gate=Promise.withResolvers();
  const stale=fetch(gate.promise);
  chain.rpc={};base.resetBlockFeed();
  await fetch(block(100));gate.resolve(block(500));await stale;
  assert.equal(base.latest.block.header.height,'100');
  assert.equal(base.feedStatus,'live');
});

function linked(height, hash = height) {
  const b = block(height);
  b.block_id.hash = Buffer.alloc(32, hash).toString(height % 2 ? 'hex' : 'base64');
  b.block.header.last_block_id = {hash: Buffer.alloc(32, height - 1).toString(height % 2 ? 'hex' : 'base64')};
  b.block.header.proposer_address = Buffer.alloc(20, 1).toString('base64');
  return b;
}

function restFeed(t, read) {
  const {stores, base, fetch, chain} = fixture();
  const calls = [];
  chain.rpc.getBaseBlockAt = async (h, signal) => {
    calls.push(Number(h));
    return read(Number(h), signal);
  };
  const {useBlockFeed} = load('components/explorer/useBlockFeed', {
    '@/stores': stores,
    '@/libs/blockFeed': {...load('libs/blockFeed', {}), recentMetadata: async () => []},
  });
  const scope = effectScope();
  t.after(() => scope.stop());
  const feed = scope.run(useBlockFeed);
  return {...feed, chain, base, calls, fetch, heights: () => feed.blocks.value.map(b => Number(b.header.height))};
}

test('REST rejects a five-block fork with the expected chain ID and heights', async t => {
  const feed = restFeed(t, h => linked(h, h + 100));
  await feed.fetch(linked(50)); await tick();
  assert.deepEqual(feed.calls,[49,48,47,46,45]);
  assert.deepEqual(feed.heights(), [50]);
  assert.equal(feed.interval.value, null);
  assert.equal(feed.syncing.value, true);
});

test('REST publishes only the linked prefix despite unordered completion and retries the gap on the next poll', async t => {
  const slow = Promise.withResolvers();
  let failed = true;
  const feed = restFeed(t, h => {
    if (failed && h === 49) return slow.promise;
    if (failed && h === 47) throw Error('503');
    return linked(h);
  });
  await feed.fetch(linked(50)); await tick();
  assert.deepEqual(feed.heights(), [50]);
  slow.resolve(linked(49)); await tick();
  assert.deepEqual(feed.heights(), [50,49,48]);
  assert.equal(feed.syncing.value, true);
  failed = false;
  await feed.fetch(linked(50)); await tick();
  assert.deepEqual(feed.heights(), [50,49,48,47,46,45]);
  assert.deepEqual(feed.calls.slice(5), [48,47,46,45]);
  assert.equal(feed.syncing.value, false);
});

test('a mismatched intermediate hash, network or height cannot splice in older REST rows', async t => {
  for (const corrupt of [
    b => { b.block_id.hash = linked(7).block_id.hash; },
    b => { b.block_id.hash = linked(49).block_id.hash; },
    b => { b.block_id.hash = 'invalid'; },
    b => { delete b.block_id; },
    b => { b.block.header.chain_id = 'vota-ash'; },
    b => { b.block.header.height = '46'; },
  ]) {
    const feed = restFeed(t, h => {
      const row = linked(h);
      if (h === 47) corrupt(row);
      return row;
    });
    await feed.fetch(linked(50)); await tick();
    assert.deepEqual(feed.heights(), [50,49,48]);
    assert.equal(feed.syncing.value, true);
  }
});

test('the current tip anchors history again after a gap or conflicting live response', async t => {
  const feed = restFeed(t, h => linked(h));
  await feed.fetch(linked(50)); await tick();
  assert.deepEqual(feed.heights(), [50,49,48,47,46,45]);
  await feed.fetch(linked(52)); await tick();
  assert.deepEqual(feed.heights().slice(0,6), [52,51,50,49,48,47]);
  const fork = linked(53);
  fork.block.header.last_block_id.hash = linked(92).block_id.hash;
  await feed.fetch(fork); await tick();
  assert.deepEqual(feed.heights(), [53]);
  assert.equal(feed.syncing.value, true);
});

test('switching nodes discards outstanding REST history, and genesis needs no parents', async t => {
  const slow = Promise.withResolvers();
  const feed = restFeed(t, h => h === 49 ? slow.promise : linked(h));
  await feed.fetch(linked(50)); await tick();
  feed.chain.endpoint.address = 'another';
  feed.base.resetBlockFeed(); await tick();
  await feed.fetch(linked(1)); await tick();
  slow.resolve(linked(49)); await tick();
  assert.deepEqual(feed.heights(), [1]);
  assert.equal(feed.syncing.value, false);
});

test('an incorrect parent pointer blocks older rows until the boundary row is repaired', async t => {
  let broken = true;
  const feed = restFeed(t, h => {
    const row = linked(h);
    if (broken && h === 48) row.block.header.last_block_id.hash = linked(40).block_id.hash;
    return row;
  });
  await feed.fetch(linked(50)); await tick();
  assert.deepEqual(feed.heights(), [50,49,48]);
  broken = false;
  await feed.fetch(linked(50)); await tick();
  assert.deepEqual(feed.heights(), [50,49,48,47,46,45]);
});

test('block hash comparison requires canonical 32-byte IDs in hex or base64', () => {
  const {blockHash} = load('libs/blockFeed', {});
  const bytes = Buffer.alloc(32, 0xab);
  const base64 = bytes.toString('base64');
  assert.equal(blockHash(bytes.toString('hex').toUpperCase()), base64);
  assert.equal(blockHash(base64.slice(0,-1)), base64);
  for (const invalid of [undefined, '', base64.slice(0,-2)+'t=', base64+'=', '??', 'aa'.repeat(31)]) {
    assert.equal(blockHash(invalid), undefined);
  }
});

test('Blocks fills a larger viewport, resizes and heals a skipped poll from RPC metadata', async t => {
  const {stores, fetch} = fixture();
  const size = require('vue').ref(10);
  let end = 50;
  const {useBlockFeed} = load('components/explorer/useBlockFeed', {
    '@/stores': stores,
    '@/libs/blockFeed': {...load('libs/blockFeed', {}), recentMetadata: async () =>
      Array.from({length:20}, (_,i) => {
        const h = end - i;
        const {header} = linked(h).block;
        return {block_id:{hash:Buffer.alloc(32,h).toString('hex')},
          header:{...header,proposer_address:'ab'.repeat(20)},num_txs:'0'};
      })},
  });
  const scope = effectScope();
  t.after(() => scope.stop());
  const feed = scope.run(() => useBlockFeed(() => size.value));
  await fetch(linked(50)); await tick();
  assert.equal(feed.blocks.value.length, 10);
  size.value = 16; await tick();
  assert.equal(feed.blocks.value.length, 16);
  end = 54;
  await fetch(linked(54)); await tick();
  assert.deepEqual(feed.blocks.value.map(x => Number(x.header.height)), Array.from({length:16},(_,i)=>54-i));
  size.value = 6; await tick();
  assert.equal(feed.blocks.value.length, 6);
});
