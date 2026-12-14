// Fixed DORA/USD feed, cached separately from the short-lived spot quote.
const url =
  "https://api.coingecko.com/api/v3/coins/dora-factory-2/market_chart?vs_currency=usd&days=7";
const hour = 3600000;
let cached, pending;
let next = 0;

async function update() {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  });
  if (!response.ok) throw Error("Market data unavailable");
  const { prices } = await response.json();
  if (!Array.isArray(prices) || prices.length < 2 || prices.length > 300)
    throw Error("Invalid series");
  const now = Date.now();
  let previous = 0;
  for (const [time, price] of prices) {
    if (
      !Number.isSafeInteger(time) ||
      time <= previous ||
      time > now + 60000 ||
      (previous && time - previous > 3 * hour) ||
      !Number.isFinite(price) ||
      price <= 0
    )
      throw Error("Invalid price point");
    previous = time;
  }
  const span = previous - prices[0][0];
  if (span < 166 * hour || span > 169 * hour || now - previous >= 2 * hour)
    throw Error("Incomplete week");
  if (!cached || previous >= cached.asOf) cached = { prices, asOf: previous };
  next = now + 300000;
}

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.statusCode = 405;
    return res.end("{}");
  }
  if (Date.now() >= next) {
    pending ??= update()
      .catch(() => {
        next = Date.now() + 30000;
      })
      .finally(() => {
        pending = undefined;
      });
    await pending;
  }
  const ttl =
    cached &&
    Math.min(300, Math.floor((cached.asOf + 2 * hour - Date.now()) / 1000));
  if (!ttl || ttl < 0) {
    res.statusCode = 503;
    return res.end("{}");
  }
  res.setHeader(
    "Cache-Control",
    "public, max-age=" + Math.min(ttl, 60) + ", s-maxage=" + ttl
  );
  res.statusCode = 200;
  res.end(JSON.stringify(cached));
};
