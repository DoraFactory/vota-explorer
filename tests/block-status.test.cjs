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
