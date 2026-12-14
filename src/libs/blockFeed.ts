import { fromBase64, fromHex, toBase64 } from '@cosmjs/encoding';
import type { Block } from '@/types';

// Only the list uses summaries. Transaction decoding and block detail still use full blocks.
export type FeedRow = {
  header: Pick<Block['block']['header'], 'chain_id' | 'height' | 'proposer_address' | 'time'>;
  transactions: number;
  hash?: string;
  parentHash?: string;
};

// Normalize the RPC hex and REST base64 encodings of the same 32-byte ID.
// Neither a missing ID nor a pair of malformed IDs can establish a link.
export function blockHash(value: unknown): string | undefined {
  if (typeof value !== 'string') return;
  if (/^[a-f\d]{64}$/i.test(value)) return toBase64(fromHex(value));
  if (!/^[A-Za-z0-9+/]{43}=?$/.test(value)) return;
  const padded = value.length === 43 ? value + '=' : value;
  if (toBase64(fromBase64(padded)) === padded) return padded;
}

export function blockRow({ block, block_id }: Block): FeedRow {
  return {
    header: block.header,
    transactions: block.data?.txs?.length ?? 0,
    hash: blockHash(block_id?.hash),
    parentHash: blockHash(block.header.last_block_id?.hash),
  };
}

// A missed poll or a changed node can also leave a gap between live rows and
// previously checked history. Re-anchor the entire visible prefix to the tip.
export function connectedRows(tip: Block, candidates: FeedRow[]): FeedRow[] {
  const rows = [blockRow(tip)];
  const parents = new Map(candidates.map(row => [row.header.height + '/' + row.hash, row]));
  while (rows.length < 50) {
    const child = rows[rows.length - 1];
    if (!child.parentHash || !child.hash || Number(child.header.height) <= 1) break;
    const height = Number(child.header.height) - 1;
    const parent = parents.get(height + '/' + child.parentHash);
    if (!parent || parent.header.chain_id !== child.header.chain_id) break;
    rows.push(parent);
  }
  return rows;
}

type Meta = {
  block_id: { hash: string };
  header: FeedRow['header'] & { last_block_id: { hash: string } };
  num_txs: string;
};

// Anchor the RPC window to the REST block. A lagging RPC, a missing height or
// a different chain must not splice unrelated history into this feed.
export function priorRows(metas: Meta[], tip: Block, count = 5): FeedRow[] {
  const { chain_id, height, last_block_id } = tip.block.header;
  const previous = blockHash(last_block_id?.hash);
  if (!previous) throw Error('Invalid parent hash');
  return linkedRows(metas, chain_id, Number(height) - 1, previous, count);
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
    const parentHash = blockHash(meta.header.last_block_id?.hash);
    if (h > 1 && !parentHash) throw Error('Invalid parent hash');
    rows.push({
      header: { chain_id, height: String(h), time, proposer_address: toBase64(fromHex(proposer_address)) },
      transactions: Number(meta.num_txs),
      hash: previous,
      parentHash,
    });
    previous = parentHash ?? '';
  }
  return rows;
}

export async function recentMetadata(rpc: string, signal: AbortSignal, end?: number): Promise<Meta[]> {
  // Some RPC hosts advertise a full day of cacheability for this moving window.
  const range = end ? `?minHeight=${Math.max(1, end - 19)}&maxHeight=${end}` : '';
  const response = await fetch(rpc.replace(/\/$/, '') + '/blockchain' + range, { signal, cache: 'no-store' });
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
