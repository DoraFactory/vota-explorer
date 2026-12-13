const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/home-blocks.cjs');
const { readFileSync } = require('node:fs');
const { transformSync } = require('esbuild');

const rest = 'https://vota-testnet-rest.dorafactory.org';
const rpc = 'https://vota-testnet-rpc.dorafactory.org';
function tip() {
  return {
    block_id: { hash: 'tip' },
    block: {
      header: { height: '32', chain_id: 'vota-testnet', time: new Date().toISOString() },
      data: { txs: [] }, last_commit: { signatures: [] },
    },
  };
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

test('simultaneous arrivals share the same fixed read-only upstreams, without caching duplicate SDK payloads', async t => {
  const latest = tip();
  const calls = t.mock.method(global, 'fetch', async url => {
    if (url === rpc + '/blockchain') return Response.json({ result: { block_metas: [1, 2] } });
    assert.equal(url, rest + '/cosmos/base/tendermint/v1beta1/blocks/latest');
    return Response.json({ ...latest, sdk_block: 'extra' });
  });
  assert.equal((await request('POST')).statusCode, 405);
  const a = request(), b = request();
  assert.equal(calls.mock.callCount(), 2);
  assert.deepEqual((await a).data, { tip: latest, metas: [1, 2] });
  assert.match((await b).headers['Cache-Control'], /s-maxage=1,/);
  await request();
  assert.equal(calls.mock.callCount(), 4);
});

test('missing RPC history still delivers a valid tip, invalid REST results are never cached', async t => {
  let latest = tip();
  t.mock.method(global, 'fetch', async url =>
    url.startsWith(rpc) ? Response.error() : Response.json(latest));
  assert.deepEqual((await request()).data, { tip: latest, metas: [] });
  for (const invalid of [{ chain_id: 'other' }, { time: 'invalid' }, { time: new Date(Date.now() - 30000).toISOString() }, { height: '-1' }]) {
    latest = tip();
    Object.assign(latest.block.header, invalid);
    const res = await request();
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
});

test('startup data is scoped to the default testnet endpoints, with direct reads on failure', async () => {
  const code = transformSync(readFileSync('src/libs/blockFeed.ts', 'utf8'), {loader:'ts',format:'cjs'}).code;
  const mod = {exports:{}};
  const data = { tip: tip(), metas: [] };
  const win = { __homeBlocks: Promise.resolve(data) };
  new Function('module', 'exports', 'require', 'window', code)(mod, mod.exports, require, win);
  const { initialBlocks } = mod.exports;
  assert.equal(await initialBlocks(rest, rpc), data);
  assert.equal(await initialBlocks('https://custom', rpc), undefined);
  assert.equal(await initialBlocks(rest, 'https://custom'), undefined);
  data.tip.block.header.chain_id = 'other';
  assert.equal(await initialBlocks(rest, rpc), undefined);
  win.__homeBlocks = Promise.resolve(null);
  assert.equal(await initialBlocks(rest, rpc), undefined);
  delete win.__homeBlocks;
  assert.equal(await initialBlocks(rest, rpc), undefined);
});
