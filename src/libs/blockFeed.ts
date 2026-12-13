import { fromHex, toBase64 } from '@cosmjs/encoding';
import type { Block } from '@/types';

// Only the list uses summaries. Transaction decoding and block detail still use full blocks.
export type FeedRow = {
  header: Pick<Block['block']['header'], 'chain_id' | 'height' | 'proposer_address' | 'time'>;
  transactions: number;
  hash?: string;
};

export function blockRow({ block }: Block): FeedRow {
  return { header: block.header, transactions: block.data?.txs?.length ?? 0 };
}

type Meta = {
  block_id: { hash: string };
  header: FeedRow['header'] & { last_block_id: { hash: string } };
  num_txs: string;
};

// Anchor the RPC window to the REST block. A lagging RPC, a missing height or
// a different chain must not splice unrelated history into this feed.
export function priorRows(metas: Meta[], tip: Block): FeedRow[] {
  const { chain_id, height, last_block_id } = tip.block.header;
  return linkedRows(metas, chain_id, Number(height) - 1, last_block_id.hash, 5);
}

function linkedRows(metas: Meta[], chain_id: string, start: number, previous: string, count: number) {
  const rows: FeedRow[] = [];
  for (let h = start; h > 0 && rows.length < count; h--) {
    const meta = metas.find((m) => m.header.height === String(h));
    if (
      !meta ||
      meta.header.chain_id !== chain_id ||
      !/^[\da-f]{64}$/i.test(meta.block_id.hash) ||
      toBase64(fromHex(meta.block_id.hash)) !== previous ||
      !/^[\da-f]{40}$/i.test(meta.header.proposer_address) ||
      !Number.isFinite(Date.parse(meta.header.time)) ||
      !/^\d+$/.test(meta.num_txs) ||
      !Number.isSafeInteger(Number(meta.num_txs))
    ) {
      throw Error('Inconsistent block metadata');
    }
    const { time, proposer_address } = meta.header;
    rows.push({
      header: { chain_id, height: String(h), time, proposer_address: toBase64(fromHex(proposer_address)) },
      transactions: Number(meta.num_txs),
      hash: previous,
    });
    previous = toBase64(fromHex(meta.header.last_block_id.hash));
  }
  return rows;
}

export async function recentMetadata(rpc: string, signal: AbortSignal): Promise<Meta[]> {
  // Some RPC hosts advertise a full day of cacheability for this moving window.
  const response = await fetch(rpc.replace(/\/$/, '') + '/blockchain', { signal, cache: 'no-store' });
  if (!response.ok) throw Error('Block metadata unavailable');
  const data = (await response.json()).result?.block_metas;
  if (!Array.isArray(data)) throw Error('Missing block metadata');
  return data;
}

// These provisional rows are for display only. They never enter the block
// store or supply a height to a wallet. Keep the snapshot separate until REST catches up.
export async function initialBlocks(rest: string, rpc: string) {
  if (rest !== 'https://vota-testnet-rest.dorafactory.org' ||
      rpc !== 'https://vota-testnet-rpc.dorafactory.org') return;
  const data = await (window as Window & { __homeBlocks?: Promise<{ metas: Meta[] } | null> }).__homeBlocks;
  if (!data || !Array.isArray(data.metas) || data.metas.length !== 6) return;
  try {
    const first = data.metas[0];
    const start = Number(first.header.height);
    const age = Date.now() - Date.parse(first.header.time);
    if (!Number.isSafeInteger(start) || start < 6 || !(age >= -5000 && age < 20000)) return;
    const rows = linkedRows(data.metas, 'vota-testnet', start, toBase64(fromHex(first.block_id.hash)), 6);
    return { rows, metas: data.metas };
  } catch {
    return;
  }
}
