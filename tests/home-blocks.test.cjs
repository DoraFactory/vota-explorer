const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/home-blocks.cjs');
const { readFileSync } = require('node:fs');
const { transformSync } = require('esbuild');

const rest = 'https://vota-testnet-rest.dorafactory.org';
const rpc = 'https://vota-testnet-rpc.dorafactory.org';
function sample() {
  const hash = n => Buffer.alloc(32, n).toString('hex');
  return Array.from({length: 6}, (_, i) => ({
    header: {
      height: String(32 - i), chain_id: 'vota-testnet', time: new Date(Date.now() - i * 6000).toISOString(),
      proposer_address: 'BA'.repeat(20), last_block_id: {hash: hash(31 - i)},
    },
    block_id: {hash: hash(32 - i)}, num_txs: String(i),
  }));
}

async function request(method = 'GET') {
  const res = {
    statusCode: 200, headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    end(data) { this.data = JSON.parse(data); },
  };
  await handler({ method }, res);
  return res;
}

test('simultaneous arrivals share one fixed public query with compact output', async t => {
  const metas = sample();
  const calls = t.mock.method(global, 'fetch', async url => {
    assert.equal(url, rpc + '/blockchain');
    return Response.json({ result: { block_metas: metas.map(m => ({...m, extra:'ignored'})) } });
  });
  assert.equal((await request('POST')).statusCode, 405);
  const a = request(), b = request();
  assert.equal(calls.mock.callCount(), 1);
  assert.deepEqual((await a).data, { metas });
  assert.match((await b).headers['Cache-Control'], /s-maxage=2,/);
  await request();
  assert.equal(calls.mock.callCount(), 2);
});

test('wrong network, unavailable, incomplete and stale results are never cached', async t => {
  let metas;
  t.mock.method(global, 'fetch', async () =>
    metas ? Response.json({result:{block_metas: metas}}) : Response.error());
  assert.equal((await request()).statusCode, 503);
  metas = [];
  assert.equal((await request()).statusCode, 503);
  for (const invalid of [{ chain_id: 'other' }, { time: 'invalid' }, { time: new Date(Date.now() - 30000).toISOString() }]) {
    metas = sample();
    Object.assign(metas[0].header, invalid);
    const res = await request();
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
});

test('only consecutive linked rows on the default network may preview before the full REST block', async () => {
  const code = transformSync(readFileSync('src/libs/blockFeed.ts', 'utf8'), {loader:'ts',format:'cjs'}).code;
  const mod = {exports:{}};
  const data = { metas: sample() };
  const win = { __homeBlocks: Promise.resolve(data) };
  new Function('module', 'exports', 'require', 'window', code)(mod, mod.exports, require, win);
  const { initialBlocks } = mod.exports;
  const home = await initialBlocks(rest, rpc);
  assert.deepEqual(home.rows.map(r => r.transactions), [0,1,2,3,4,5]);
  assert.equal(await initialBlocks('https://custom', rpc), undefined);
  assert.equal(await initialBlocks(rest, 'https://custom'), undefined);
  for (const invalid of [{ chain_id: 'other' }, { time: 'invalid' }, { height: '90' }, { last_block_id: {hash: '00'.repeat(32)} }]) {
    data.metas = sample();
    Object.assign(data.metas[1].header, invalid);
    assert.equal(await initialBlocks(rest, rpc), undefined);
  }
  data.metas = sample();
  data.metas[0].header.time = new Date(Date.now() - 21000).toISOString();
  assert.equal(await initialBlocks(rest, rpc), undefined);
  win.__homeBlocks = Promise.resolve(null);
  assert.equal(await initialBlocks(rest, rpc), undefined);
  delete win.__homeBlocks;
  assert.equal(await initialBlocks(rest, rpc), undefined);
});
