import type { CosmosRestClient } from './client';
import type { TxResponse } from '@/types';
import { decodeAddress } from './address';

const pageSize = 10;
const filters = {
  account: ['message.sender', 'transfer.recipient'],
  validator: ['delegate.validator', 'unbond.validator', 'redelegate.source_validator', 'redelegate.destination_validator'],
};

export function transactionHistory(client: CosmosRestClient, kind: keyof typeof filters, address: string) {
  // Direct links also reach this component. Only a decoded address may enter an event query.
  decodeAddress(address);
  let streams = filters[kind].map(event => ({ event, page: 1, done: false, buffer: [] as TxResponse[] }));
  const displayed = new Set<string>();
  let height: string;

  return async function nextPage() {
    if (!height) {
      const tip = String((await client.getBaseBlockLatest()).block.header.height);
      if (!/^[1-9]\d*$/.test(tip)) throw new Error('Missing block height');
      height = tip;
    }
    // Commit cursor changes together so retrying a failed page cannot skip transactions.
    const pending = streams.map(s => ({ ...s, buffer: s.buffer.slice() }));
    const rows = new Map<string, TxResponse>();
    while (rows.size < pageSize) {
      await Promise.all(pending.map(async s => {
        if (s.done || s.buffer.length) return;
        const query = `${s.event}='${address}' AND tx.height <= ${height}`;
        const params = new URLSearchParams({ query, order_by: '2', page: String(s.page), limit: String(pageSize) });
        const result = await client.request(client.registry.tx_txs, {}, '?' + params);
        s.buffer = result.tx_responses;
        s.done = s.buffer.length < pageSize || s.page * pageSize >= Number(result.total);
        s.page++;
      }));
      const heads = pending.filter(s => s.buffer.length);
      if (!heads.length) break;
      const newest = heads.reduce((a, b) => BigInt(a.buffer[0].height) >= BigInt(b.buffer[0].height) ? a : b);
      const tx = newest.buffer.shift()!;
      if (!displayed.has(tx.txhash)) rows.set(tx.txhash, tx);
    }
    for (const hash of rows.keys()) displayed.add(hash);
    // Remove overlaps already visible, including self-transfers at the page boundary.
    for (const stream of pending) stream.buffer = stream.buffer.filter(tx => !displayed.has(tx.txhash));
    streams = pending;
    return { rows: [...rows.values()], more: streams.some(s => s.buffer.length || !s.done) };
  };
}
