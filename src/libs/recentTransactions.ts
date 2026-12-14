import { fromBase64 } from '@cosmjs/encoding';
import { decodeTxRaw, type DecodedTxRaw } from '@cosmjs/proto-signing';
import { hashTx } from './misc';

export type RecentTransaction = { height: string; hash: string; tx?: DecodedTxRaw };

// Search the index, not just blocks observed during this browser session.
// Unbounded searches can time out on nodes with a large transaction history.
export async function recentTransactions(rpc: string, height: number, signal: AbortSignal) {
  if (!rpc || !Number.isSafeInteger(height) || height < 1) throw Error('Missing chain tip');
  const rows: RecentTransaction[] = [];
  const seen = new Set<string>();
  let end = height;
  for (let page = 0; page < 4 && end > 0 && rows.length < 10; page++) {
    const start = Math.max(1, end - 249999);
    const url = new URL(rpc.replace(/\/$/, '') + '/tx_search');
    url.search = new URLSearchParams({
      query: `"tx.height>=${start} AND tx.height<=${end}"`,
      order_by: '"desc"', page: '1', per_page: '10', prove: 'false',
    }).toString();
    const response = await fetch(url, { signal, cache: 'no-store' });
    if (!response.ok) throw Error('Transaction index unavailable');
    const data = (await response.json()).result?.txs;
    if (!Array.isArray(data)) throw Error('Invalid transaction index');
    for (const item of data) {
      const h = Number(item.height);
      if (!Number.isSafeInteger(h) || h < start || h > end || h > Number(rows.at(-1)?.height ?? end))
        throw Error('Unexpected transaction height');
      const raw = fromBase64(item.tx);
      const hash = hashTx(raw);
      if (hash !== item.hash?.toUpperCase()) throw Error('Unexpected transaction hash');
      if (seen.has(hash)) continue;
      seen.add(hash);
      const row: RecentTransaction = { height: String(h), hash };
      try { row.tx = decodeTxRaw(raw); } catch { /* Keep links for unsupported transaction encodings. */ }
      rows.push(row);
      if (rows.length === 10) break;
    }
    end = start - 1;
  }
  return { rows, partial: rows.length < 10 && end > 0 };
}
