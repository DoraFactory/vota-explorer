const test = require('node:test');
const assert = require('node:assert/strict');

function fixture(t, provider) {
  const calls = [];
  delete require.cache[require.resolve('../api/dora-price.cjs')];
  const handler = require('../api/dora-price.cjs');
  t.mock.method(global, 'fetch', async (url) => {
    calls.push(url);
    return provider(url);
  });
  async function get(method = 'GET') {
    const headers = {};
    let body;
    const res = {
      setHeader(k, v) {
        headers[k] = v;
      },
      end(s) {
        body = JSON.parse(s);
      },
    };
    await handler({ method }, res);
    return { status: res.statusCode, headers, body };
  }
  return { calls, get };
}

const now = () => Math.floor(Date.now() / 1000);
const gecko = () =>
  Response.json({ 'dora-factory-2': { usd: 0.00123456, usd_24h_change: 0, last_updated_at: now() } });
const backup = (age = 900, symbol = 'DORA') =>
  Response.json({
    coins: {
      'coingecko:dora-factory-2': { price: 0.001, symbol, timestamp: now() - age },
    },
  });

test('one shared DORA request across concurrent visitors, with timestamp and CDN cache', async (t) => {
  const { calls, get } = fixture(t, gecko);
  const [a, b] = await Promise.all([get(), get()]);
  assert.deepEqual(a, b);
  assert.deepEqual(a, await get());
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0]).searchParams.get('ids'), 'dora-factory-2');
  assert.equal(a.body.source, 'CoinGecko');
  assert.equal(a.body.usd, 0.00123456);
  assert.equal(a.body.change, 0);
  assert.ok(a.body.asOf);
  assert.match(a.headers['Cache-Control'], /s-maxage=120/);
});

test('429 text response uses the matching fallback asset and never invents 24h change', async (t) => {
  const { get, calls } = fixture(t, (url) =>
    url.includes('coingecko.com') ? new Response('Throttled', { status: 429 }) : backup()
  );
  const { body } = await get();
  assert.equal(calls.length, 2);
  assert.equal(body.source, 'DefiLlama');
  assert.equal(body.change, null);
  assert.ok(body.asOf <= now() - 900);
});

test('stale or invalid quotes never become a zero price, failures back off', async (t) => {
  const { get, calls } = fixture(t, (url) =>
    url.includes('coingecko.com')
      ? Response.json({ 'dora-factory-2': { usd: 0, last_updated_at: now() } })
      : backup(3601)
  );
  assert.equal((await get('POST')).status, 405);
  const result = await get();
  assert.equal(result.status, 503);
  assert.equal(result.headers['Cache-Control'], 'no-store');
  assert.deepEqual(result.body, {});
  await get();
  assert.equal(calls.length, 2);
});

test('unrelated assets cannot stand in for DORA', async (t) => {
  const { get } = fixture(t, (url) =>
    url.includes('coingecko.com') ? Response.json({}) : backup(0, 'ATOM')
  );
  assert.equal((await get()).status, 503);
});

test('older fallback cannot replace newer cached data and expired data is discarded', async (t) => {
  let time = Date.now();
  t.mock.method(Date, 'now', () => time);
  let live = true;
  const { get } = fixture(t, (url) =>
    live ? gecko() : url.includes('coingecko.com') ? Response.json({}) : backup(3700)
  );
  const result = await get();
  live = false;
  time += 121000;
  assert.deepEqual((await get()).body, result.body);
  time += 3600000;
  assert.equal((await get()).status, 503);
});

test('dashboard prefers the newest valid DORA observation regardless of response order', () => {
  const { buildSync } = require('esbuild');
  const mod = { exports: {} };
  const source = buildSync({
    entryPoints: ['src/libs/doraQuote.ts'],
    bundle: true,
    format: 'cjs',
    write: false,
  }).outputFiles[0].text;
  new Function('module', 'exports', source)(mod, mod.exports);
  const { newestQuote } = mod.exports;
  const at = now();
  const cached = { source: 'DefiLlama', usd: 0.0025, asOf: at - 1200, change: null };
  const data = {
    id: 'dora-factory-2',
    last_updated: new Date(at * 1000).toISOString(),
    market_data: { current_price: { usd: 0.0017 }, price_change_percentage_24h: -3 },
  };
  assert.equal(newestQuote(cached, data, at * 1000).usd, 0.0017);
  assert.equal(newestQuote(undefined, data, at * 1000).change, -3);
  assert.equal(newestQuote(cached, { ...data, id: 'cosmos' }, at * 1000), cached);
  assert.equal(newestQuote(cached, { ...data, last_updated: 'bad' }, at * 1000), cached);
  assert.equal(newestQuote(cached, data, (at + 3601) * 1000), undefined);
  const latest = { ...cached, asOf: at + 10 };
  assert.equal(newestQuote(latest, data, (at + 10) * 1000), latest);
});

test('CDN and local retry deadlines cannot outlive a near-expiry backup quote', async t => {
  let time = 1797150600000;
  t.mock.method(Date, 'now', () => time);
  let live = false;
  const { get } = fixture(t, url => live ? gecko() : url.includes('coingecko.com')
    ? new Response('Throttled', {status:429}) : backup(3592));
  const result = await get();
  assert.match(result.headers['Cache-Control'], /max-age=8, s-maxage=8, stale-while-revalidate=0/);
  time += 8100;
  live = true;
  assert.equal((await get()).body.source, 'CoinGecko');
});
