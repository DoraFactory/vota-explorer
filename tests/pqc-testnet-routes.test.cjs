const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const handler = require('../api/pqc.cjs');
const origin = 'https://vota-testnet-explorer.dorafactory.org';

async function dispatch(url, { method = 'GET', headers = {}, body = '' } = {}) {
  const req = Object.assign(Readable.from([Buffer.from(body)]), { url, method, headers });
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(value) { this.body = String(value); } };
  await handler(req, res);
  return res;
}

test('pinned queries retain upstream height and error status through the public route', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://vota-testnet-rest.dorafactory.org/doravota/pqcauth/v1/params');
    assert.deepEqual(options.headers, { Accept: 'application/json', 'x-cosmos-block-height': '75' });
    return new Response('{"code":2}', { status: 500, headers: { 'content-type': 'application/json', 'x-cosmos-block-height': '75' } });
  });
  const res = await dispatch('/api/pqc?__endpoint=pqc-rest/doravota/pqcauth/v1/params', {
    headers: { cookie: 'site-only', 'x-cosmos-block-height': '75' },
  });
  assert.equal(res.statusCode, 500);
  assert.equal(res.headers['x-cosmos-block-height'], '75');
  assert.equal(res.headers['Cache-Control'], 'no-store');
});

test('transaction is forwarded once to the fixed node only for the configured website', async t => {
  const body = '{"tx_bytes":"fixture"}';
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://vota-testnet-rest.dorafactory.org/cosmos/tx/v1beta1/txs');
    assert.equal(String(options.body), body);
    return Response.json({ tx_response: {} });
  });
  const path = '/pqc-rest/cosmos/tx/v1beta1/txs';
  const options = { method: 'POST', body, headers: { 'content-type': 'application/json' } };
  assert.equal((await dispatch(path, options)).statusCode, 403);
  options.headers.origin = origin;
  assert.equal((await dispatch(path, options)).statusCode, 200);
  assert.equal(fetch.mock.callCount(), 1);
});
