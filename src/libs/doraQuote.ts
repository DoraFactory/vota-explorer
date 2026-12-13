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
export async function fetchDoraQuote() {
  if (pending) return pending;
  if (Date.now() < next) return currentQuote(last, Date.now());
  pending = (async () => {
    try {
      const res = await fetch('/api/dora-price', { signal: AbortSignal.timeout(9500) });
      const value = res.ok && currentQuote(await res.json(), Date.now());
      if (!value) throw Error('No price');
      if (!last || value.asOf >= last.asOf) last = value;
      next = Date.now() + 60000;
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
