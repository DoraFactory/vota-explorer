const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');

function source(entry) {
  const result = buildSync({ entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'cjs' });
  const mod = { exports: {} };
  new Function('module', 'exports', result.outputFiles[0].text)(mod, mod.exports);
  return mod.exports;
}
const { displayCoin } = source('src/libs/coinDisplay.ts');
const { readAccountPages } = source('src/libs/accountPages.ts');

test('coin amounts preserve fractional rewards, large integers and nonzero dust', () => {
  const dora = (amount, fmt) => displayCoin(amount, 'peaka', 'DORA', 18, true, fmt);
  assert.equal(dora('1', '0,0.[000000]'), '1 peaka');
  assert.equal(dora('0.000000000000000001', '0.0a'), '0.000000000000000001 peaka');
  assert.equal(dora('1000000000000000', '0,0.[0]'), '0.001 DORA');
  assert.equal(dora('9007199254740993000000000000000000', '0,0.[0]'), '9,007,199,254,740,993 DORA');
  assert.equal(dora('1e+18'), '1 DORA');
  assert.equal(dora('0', '0,0.[00]'), '0 DORA');
  assert.equal(dora('bad', '0,0'), '—');
  assert.equal(displayCoin('1', 'peaka', 'DORA', 18, false, '0,0.[0]'), '0.000000000000000001');
});

test('all account pages are read with encoded cursors and original metadata', async () => {
  const calls = [];
  const result = await readAccountPages('balances', async query => {
    calls.push(query);
    return query ? { balances: [2], pagination: { next_key: null } }
      : { balances: [1], pagination: { next_key: 'a+b/c=', total: '2' } };
  });
  assert.deepEqual(calls, ['', '?pagination.key=a%2Bb%2Fc%3D']);
  assert.deepEqual(result, { balances: [1, 2], pagination: { next_key: null, total: '2' } });
});

test('mid-page failures, missing rows and repeated cursors never yield partial totals', async () => {
  await assert.rejects(readAccountPages('items', async query => {
    if (query) throw Error('503');
    return { items: [1], pagination: { next_key: 'next' } };
  }), /503/);
  await assert.rejects(readAccountPages('items', async () => ({})), /Invalid account response/);
  await assert.rejects(readAccountPages('items', async () => ({ items: [1], pagination: { next_key: 'next' } })), /Repeated account page/);
});
