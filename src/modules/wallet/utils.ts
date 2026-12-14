import { fromBech32, toBase64, toBech32 } from '@cosmjs/encoding';
import { accountReader } from '../../libs/accountSnapshot';
import type { CosmosRestClient } from '@/libs/client';
import type { Coin, Delegation, UnbondingResponses, DelegatorRewards } from '@/types';

type Saved = { chainName: string; address: string };
export type Watchlist = Record<string, Saved[]>;
export const storageKey = 'imported-addresses';

export function normalize(input: string, prefix: string) {
  try {
    const { data, prefix: actual } = fromBech32(input.trim(), 1023);
    if (actual === prefix && [20, 32].includes(data.length)) return toBech32(prefix, data);
  } catch {
    /* Invalid checksum or encoding */
  }
  return '';
}

export function readWatchlist(raw: string | null): Watchlist {
  const values: Watchlist = Object.create(null);
  if (!raw) return values;
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('Invalid watchlist');
  for (const [key, entries] of Object.entries(parsed)) {
    if (
      !Array.isArray(entries) ||
      entries.some((e) => typeof e?.address !== 'string' || typeof e.chainName !== 'string')
    ) {
      throw Error('Invalid address record');
    }
    values[key] = entries;
  }
  return values;
}

export function accounts(saved: Watchlist, chain: string, prefix: string, connected: string) {
  const watched = new Set(
    Object.values(saved)
      .flat()
      .filter((e) => e.chainName === chain)
      .map((e) => normalize(e.address, prefix))
      .filter(Boolean)
  );
  return [...new Set([connected, ...watched])].filter(Boolean).map((address) => ({
    address,
    connected: address === connected,
    saved: watched.has(address),
  }));
}

export function editWatchlist(saved: Watchlist, chain: string, address: string, add: boolean) {
  const key = toBase64(fromBech32(address, 1023).data);
  for (const [id, entries] of Object.entries(saved)) {
    saved[id] = entries.filter((e) => e.chainName !== chain || e.address.trim().toLowerCase() !== address);
    if (!saved[id].length) delete saved[id];
  }
  if (add) (saved[key] ??= []).push({ address, chainName: chain });
}

export type Holdings = {
  height?: string;
  bank?: bigint;
  staked?: bigint;
  unbonding?: bigint;
  rewards?: string;
  other?: Coin[];
  delegations?: Delegation[];
  releases?: UnbondingResponses[];
  rewardDetails?: DelegatorRewards;
};
export const buckets = ['bank', 'staked', 'unbonding'] as const;
export function sum(items: (bigint | undefined)[]) {
  if (!items.length || items.some((n) => n === undefined)) return undefined;
  return (items as bigint[]).reduce((a, b) => a + b, BigInt(0));
}
export function total(row: Holdings) {
  return row.height ? sum(buckets.map((k) => row[k])) : undefined;
}

export function allocationAtHeight(rows: Holdings[]) {
  const height = rows[0]?.height;
  const consistent = height && rows.every((row) => row?.height === height);
  return buckets.map((key) => ({
    key,
    amount: consistent ? sum(rows.map((row) => row[key])) : undefined,
  }));
}

function amount(v: string) {
  if (typeof v !== 'string' || !/^\d+$/.test(v)) throw Error('Invalid amount');
  return BigInt(v);
}

// Each endpoint settles independently so a delayed rewards request cannot hide bank funds.
export async function loadHoldings(
  client: CosmosRestClient,
  address: string,
  denom: string,
  update: (part: Holdings) => void,
  snapshot = accountReader(client)
) {
  // If the node cannot prove a height, keep individual figures available
  // but do not combine them into a total.
  const reader = await snapshot;
  update({ height: reader.snapshotHeight });
  const native = (coins: Coin[]) => {
    const coin = coins.find((c) => c.denom === denom);
    return coin ? coin.amount : '0';
  };
  const results = await Promise.allSettled([
    reader
      .getBankBalances(address)
      .then(({ balances }) =>
        update({ bank: amount(native(balances)), other: balances.filter((c) => c.denom !== denom) })
      ),
    reader.getStakingDelegations(address).then(({ delegation_responses }) =>
      update({
        delegations: delegation_responses,
        staked: delegation_responses.reduce((n, d) => {
          if (d.balance.denom !== denom) throw Error('Unexpected bond denomination');
          return n + amount(d.balance.amount);
        }, BigInt(0)),
      })
    ),
    reader.getStakingDelegatorUnbonding(address).then(({ unbonding_responses }) =>
      update({
        releases: unbonding_responses,
        unbonding: unbonding_responses.reduce(
          (n, d) => d.entries.reduce((v, e) => v + amount(e.balance), n),
          BigInt(0)
        ),
      })
    ),
    reader.getDistributionDelegatorRewards(address).then(result => update({
      rewards: native(result.total),
      rewardDetails: result,
    })),
  ]);
  return !!reader.snapshotHeight && results.every((r) => r.status === 'fulfilled');
}

// Read-only views share one short-lived snapshot. Signing never reads this cache.
type Snapshot = {
  values: Holdings;
  listeners: Set<(part: Holdings) => void>;
  done: Promise<boolean>;
};
type HoldingsView = {
  reader: Promise<CosmosRestClient>;
  records: Map<string, Snapshot>;
  expires: number;
};
const views = new WeakMap<CosmosRestClient, HoldingsView>();
export function holdingsView(client: CosmosRestClient, force = false) {
  const previous = views.get(client);
  if (!force && previous && Date.now() < previous.expires) return previous;
  const view: HoldingsView = {
    reader: accountReader(client),
    records: new Map(),
    expires: Date.now() + 6000,
  };
  views.set(client, view);
  setTimeout(() => {
    if (views.get(client) === view) views.delete(client);
  }, 6000);
  return view;
}

export function viewHoldings(
  client: CosmosRestClient,
  address: string,
  denom: string,
  update: (part: Holdings) => void,
  refresh: boolean | HoldingsView = false
) {
  const view = typeof refresh === 'boolean' ? holdingsView(client, refresh) : refresh;
  const key = denom + ':' + address;
  const previous = view.records.get(key);
  if (previous) {
    update(previous.values);
    previous.listeners.add(update);
    return previous.done.finally(() => previous.listeners.delete(update));
  }
  const values: Holdings = {};
  const listeners = new Set([update]);
  const done = loadHoldings(client, address, denom, (part) => {
    Object.assign(values, part);
    listeners.forEach((notify) => notify(part));
  }, view.reader);
  view.records.set(key, { values, listeners, done });
  return done
    .then((ok) => {
      if (!ok && views.get(client) === view) views.delete(client);
      return ok;
    })
    .finally(() => listeners.clear());
}
