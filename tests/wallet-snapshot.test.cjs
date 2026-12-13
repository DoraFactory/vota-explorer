const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const gateway = require('../api/wallet.cjs');
const owner = 'dora1urh32mwj85y4xx6urqknps9zzcjhd8kvrm4254';
const endpoint = 'https://vota-testnet-rest.dorafactory.org';
const header = 'x-cosmos-block-height';
const metadata = 'grpc-metadata-' + header;
const coin = amount => ({ denom: 'peaka', amount });
const source = buildSync({
  stdin: {
    contents: "export { CosmosRestClient } from './src/libs/client'; export { loadHoldings, total } from './src/modules/wallet/utils';",
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'cjs', platform: 'node',
  define: { 'import.meta.glob': 'glob' }, external: ['@/types', 'cross-fetch', '@cosmjs/*'],
}).outputFiles[0].text;

function wallet(fetch) {
  const mod = { exports: {} };
  const load = name => name === 'cross-fetch' ? fetch : name === '@/types' ? {} : require(name);
  new Function('module', 'exports', 'require', 'glob', 'fetch', source)(mod, mod.exports, load, () => ({}), fetch);
  return mod.exports;
}

async function relay(url) {
  const headers = {};
  const res = {
    statusCode: 200,
    setHeader(name, value) { headers[name] = value; },
    end(data) { this.body = data; },
  };
  await gateway({ method: 'GET', url }, res);
  assert.equal(headers['Cache-Control'], 'no-store');
  return new Response(res.body, { status: res.statusCode, headers });
}

test('wallet gateway pins all pages through an unbonding payout, even as the head changes', async t => {
  let latest = '900';
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const requested = opts.headers[header];
    const height = requested ?? latest;
    seen.push([url, requested]);
    let data;
    if (url.endsWith('/params')) {
      latest = '901';
      data = { params: {} };
    } else if (url.includes('/balances/')) {
      data = url.includes('?pagination.key=a%2Bb%2Fc%3D')
        ? { balances: [coin(height === '900' ? '60000000000000000000' : '100000000000000000000')] }
        : { balances: [], pagination: { next_key: 'a+b/c=' } };
    } else if (url.endsWith('/unbonding_delegations')) {
      data = { unbonding_responses: height === '900' ? [{ entries: [{ balance: '40000000000000000000' }] }] : [] };
    } else if (url.includes('/delegations/')) {
      data = { delegation_responses: [] };
    } else if (url.endsWith('/rewards')) {
      data = { rewards: [], total: [] };
    }
    return Response.json(data, { headers: { [metadata]: height } });
  });
  const { CosmosRestClient, loadHoldings, total } = wallet(relay);
  const client = CosmosRestClient.newDefault(endpoint);
  for (const height of ['900', '901']) {
    seen.length = 0;
    const row = {};
    assert.ok(await loadHoldings(client, owner, 'peaka', part => Object.assign(row, part)));
    assert.equal(client.snapshotHeight, undefined);
    assert.equal(row.height, height);
    assert.equal(total(row), 100000000000000000000n);
    assert.equal(seen.length, 6);
    assert.ok(seen.every(([url]) => url.startsWith(endpoint + '/cosmos/')));
    assert.ok(seen.slice(1).every(([, pinned]) => pinned === height));
  }
});

test('a later page with a missing, conflicting or mismatched height cannot contribute a total', async () => {
  for (const headers of [{}, { [header]: '42' }, { [header]: '41', [metadata]: '42' }]) {
    const { CosmosRestClient } = wallet(async (url, options) => {
      assert.ok(url.startsWith('https://custom.test/'));
      if (url.endsWith('/params')) return Response.json({}, { headers: { [header]: '41' } });
      assert.equal(options.headers[header], '41');
      return url.includes('?pagination.key=')
        ? Response.json({ balances: [coin('2')] }, { headers })
        : Response.json({ balances: [coin('1')], pagination: { next_key: 'next' } }, { headers: { [header]: '41' } });
    });
    const reader = await CosmosRestClient.newDefault('https://custom.test').accountSnapshot();
    await assert.rejects(reader.getBankBalances(owner), /Inconsistent wallet snapshot/);
  }
});

test('wallet relay accepts only fixed networks and read paths and checks upstream height', async t => {
  const calls = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({}, { headers: { [header]: '11' } }));
  const query = { network: 'mainnet', height: '10', path: '/cosmos/bank/v1beta1/balances/' + owner };
  const get = changes => relay('/api/wallet?' + new URLSearchParams({ ...query, ...changes }));
  for (const invalid of [{ network: 'unknown' }, { network: 'constructor' }, { path: '/cosmos/tx/v1beta1/txs' },
    { path: query.path + '?extra=true' }, { height: '0' }, { height: '9223372036854775808' }]) {
    assert.equal((await get(invalid)).status, 400);
  }
  assert.equal(calls.mock.callCount(), 0);
  assert.equal((await get({})).status, 502);
  assert.equal(calls.mock.callCount(), 1);
});
