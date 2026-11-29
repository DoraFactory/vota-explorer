const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const { transactionHistory } = requireFromTypescript();
const ranking = require('../api/delegators.cjs');
const address = 'dora1ch6xyn85japqc7vpdwk6jgkmyunlf2dmqrcmlt';

function requireFromTypescript() {
  const build = buildSync({ entryPoints: ['src/libs/transactionHistory.ts'], bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external' });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', build.outputFiles[0].text)(mod, mod.exports, require);
  return mod.exports;
}

test('history keeps one snapshot and merges both directions across failed and overlapping pages', async () => {
  const events = {
    'message.sender': Array.from({ length: 18 }, (_, i) => 40 - 2 * i),
    'transfer.recipient': [40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30, 29],
  };
  let fail = true;
  const client = {
    registry: {}, getBaseBlockLatest: async () => ({ block: { header: { height: '45' } } }),
    request: async (_, args, search) => {
      const query = new URLSearchParams(search);
      const event = query.get('query').split('=')[0];
      assert.equal(query.get('query'), event + "='" + address + "' AND tx.height <= 45");
      const page = Number(query.get('page'));
      if (event === 'transfer.recipient' && page === 2 && fail) throw Error('node unavailable');
      const heights = events[event];
      return { total: String(heights.length), tx_responses: heights.slice((page - 1) * 10, page * 10).map(h => ({ height: String(h), txhash: 'hash' + h })) };
    },
  };
  const next = transactionHistory(client, 'account', address);
  const first = await next();
  assert.equal(first.rows.length, 10);
  await assert.rejects(next());
  fail = false;
  let page = first;
  const seen = [...first.rows];
  while (page.more) {
    page = await next();
    seen.push(...page.rows);
  }
  assert.deepEqual(seen.map(tx => Number(tx.height)), [...new Set(Object.values(events).flat())].sort((a, b) => b - a));
});

test('ranking pins upstream pages, orders exact balances and reuses the snapshot for More', async t => {
  const validator = 'doravaloper1jt9w26mpxxjsk63mvd4m2ynj0af09cslnd7agc';
  const amounts = Array.from({ length: 12 }, (_, i) => String(9007199254740992n + BigInt(i)));
  const upstream = t.mock.method(globalThis, 'fetch', async (url, options) => {
    const next = url.searchParams.has('pagination.key');
    assert.equal(options.headers['x-cosmos-block-height'], next ? '101' : undefined);
    const page = next ? amounts.slice(6) : amounts.slice(0, 6);
    return Response.json({
      delegation_responses: page.map(amount => ({ delegation: { delegator_address: 'addr' + amount }, balance: { amount, denom: 'peaka' } })),
      pagination: { next_key: next ? null : 'more' },
    }, { headers: { 'x-cosmos-block-height': '101' } });
  });
  async function read(extra = '') {
    let body;
    await ranking({ method: 'GET', url: '/api/delegators?network=doravotatestnet&validator=' + validator + extra },
      { setHeader() {}, end(text) { body = JSON.parse(text); } });
    return body;
  }
  const first = await read();
  const second = await read('&offset=10&height=' + first.height);
  assert.equal(first.rows.length, 10);
  assert.equal(first.total, 12);
  assert.deepEqual([...first.rows, ...second.rows].map(row => row.amount), amounts.reverse());
  assert.equal(upstream.mock.callCount(), 2);
});
