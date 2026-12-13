// Fixed market, no caller-supplied upstream, token, or credentials.
const id = 'dora-factory-2';
const gecko =
  'https://api.coingecko.com/api/v3/simple/price?ids=' +
  id +
  '&vs_currencies=usd,cny&include_24hr_change=true&include_last_updated_at=true';
const llama = 'https://coins.llama.fi/prices/current/coingecko:' + id;
const maximumAge = 3600;
let cached, pending;
let nextAttempt = 0;

function usable(quote) {
  const age = Date.now() / 1000 - quote?.asOf;
  return (
    Number.isFinite(quote?.usd) &&
    quote.usd > 0 &&
    Number.isSafeInteger(quote.asOf) &&
    age >= -60 &&
    age < maximumAge
  );
}

async function json(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(3500), redirect: 'error' });
  if (!response.ok) throw Error('Market data unavailable');
  return response.json();
}

async function refresh() {
  let quote;
  try {
    const data = (await json(gecko))[id];
    quote = {
      source: 'CoinGecko',
      asOf: data.last_updated_at,
      usd: data.usd,
      change: Number.isFinite(data.usd_24h_change) ? data.usd_24h_change : null,
      cny: Number.isFinite(data.cny) && data.cny > 0 ? data.cny : null,
      cnyChange: Number.isFinite(data.cny_24h_change) ? data.cny_24h_change : null,
    };
  } catch {
    /* Try the same CoinGecko asset via a separate data feed. */
  }
  if (!usable(quote)) {
    const data = (await json(llama)).coins['coingecko:' + id];
    if (data?.symbol !== 'DORA') throw Error('Wrong asset');
    quote = { source: 'DefiLlama', asOf: data.timestamp, usd: data.price, change: null };
  }
  if (!usable(quote)) throw Error('No recent quote');
  if (!usable(cached) || quote.asOf >= cached.asOf) cached = quote;
  nextAttempt = Date.now() + 60000;
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.statusCode = 405;
    return res.end('{}');
  }
  if (Date.now() >= nextAttempt) {
    pending ??= refresh()
      .catch(() => {
        nextAttempt = Date.now() + 30000;
      })
      .finally(() => {
        pending = undefined;
      });
    await pending;
  }
  if (!usable(cached)) {
    res.statusCode = 503;
    return res.end('{}');
  }
  res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=120, stale-while-revalidate=60');
  res.statusCode = 200;
  res.end(JSON.stringify(cached));
};
