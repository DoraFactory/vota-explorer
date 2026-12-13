export type DoraQuote = {
  source: 'CoinGecko' | 'DefiLlama';
  usd: number;
  asOf: number;
  change: number | null;
  cny?: number;
  cnyChange?: number;
};

export function currentQuote(quote: DoraQuote | undefined, now: number) {
  if (!quote || !['CoinGecko', 'DefiLlama'].includes(quote.source)) return;
  const age = now - quote.asOf * 1000;
  if (
    Number.isSafeInteger(quote.asOf) &&
    age >= -60000 &&
    age < 3600000 &&
    Number.isFinite(quote.usd) &&
    quote.usd > 0
  )
    return quote;
}

let last: DoraQuote | undefined;
let next = 0;
let pending: Promise<DoraQuote | undefined> | undefined;
export async function fetchDoraQuote(retry = false) {
  if (pending) return pending;
  if (!retry && Date.now() < next) return currentQuote(last, Date.now());
  pending = (async () => {
    try {
      const res = await fetch('/api/dora-price', { signal: AbortSignal.timeout(9500) });
      const value = res.ok && currentQuote(await res.json(), Date.now());
      if (!value) throw Error('No price');
      if (!last || value.asOf >= last.asOf) last = value;
      next = Math.min(Date.now() + 60000, last.asOf * 1000 + 3600000);
    } catch {
      next = Date.now() + 15000;
    }
    return currentQuote(last, Date.now());
  })();
  try {
    return await pending;
  } finally {
    pending = undefined;
  }
}

type CoinInfo = {
  id: string;
  last_updated: string;
  market_data?: {
    current_price?: { usd?: number };
    price_change_percentage_24h?: number;
  };
};

// Mainnet also loads market details for its chart. Use the aggregate, never a pair's base price.
export function newestQuote(cached: DoraQuote | undefined, info: CoinInfo, now: number) {
  const valid = currentQuote(cached, now);
  const market = info.market_data;
  const usd = market?.current_price?.usd;
  if (info.id !== 'dora-factory-2' || usd == null) return valid;
  const change = market?.price_change_percentage_24h;
  const details = currentQuote(
    {
      source: 'CoinGecko',
      asOf: Math.floor(Date.parse(info.last_updated) / 1000),
      usd,
      change: Number.isFinite(change) ? change! : null,
    },
    now
  );
  return details && (!valid || details.asOf > valid.asOf) ? details : valid;
}
