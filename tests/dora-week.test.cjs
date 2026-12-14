const test = require("node:test");
const assert = require("node:assert/strict");

function fixture(t, prices) {
  delete require.cache[require.resolve("../api/dora-week.cjs")];
  const handler = require("../api/dora-week.cjs");
  const fetch = t.mock.method(global, "fetch", async (url) => {
    assert.equal(
      url,
      "https://api.coingecko.com/api/v3/coins/dora-factory-2/market_chart?vs_currency=usd&days=7"
    );
    return Response.json({ prices });
  });
  async function get(method = "GET") {
    const headers = {};
    let body;
    const res = {
      setHeader(k, v) {
        headers[k] = v;
      },
      end(data) {
        body = JSON.parse(data);
      },
    };
    await handler({ method }, res);
    return { status: res.statusCode, headers, body };
  }
  return { get, fetch };
}
const hour = 3600000;
const series = (end = Date.now()) =>
  Array.from({ length: 169 }, (_, i) => [
    end - (168 - i) * hour,
    0.001 + i / 1000000,
  ]);

test("one cached USD week across simultaneous requests, independent of spot", async (t) => {
  const prices = series();
  const { get, fetch } = fixture(t, prices);
  assert.equal((await get("POST")).status, 405);
  const responses = await Promise.all([get(), get()]);
  for (const result of [...responses, await get()]) {
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.prices, prices);
    assert.match(result.headers["Cache-Control"], /s-maxage=300/);
  }
  assert.equal(fetch.mock.callCount(), 1);
});

for (const [reason, prices] of [
  ["old", series(Date.now() - 3 * hour)],
  ["too short", series().slice(24)],
  ["missing hours", series().filter((_, i) => i < 20 || i > 30)],
  ["out of order", series().reverse()],
  ["invalid price", series().map(([t, p], i) => [t, i === 88 ? 0 : p])],
  ["future", series(Date.now() + hour)],
]) {
  test(
    "weekly chart rejects " + reason + " instead of plotting misleading values",
    async (t) => {
      const { get, fetch } = fixture(t, prices);
      const result = await get();
      assert.equal(result.status, 503);
      assert.equal(result.headers["Cache-Control"], "no-store");
      assert.deepEqual(result.body, {});
      await get();
      assert.equal(fetch.mock.callCount(), 1);
    }
  );
}
