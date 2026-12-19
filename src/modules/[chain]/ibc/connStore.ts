import { defineStore } from 'pinia';
import { fromBase64 } from '@cosmjs/encoding';
import { decodeTxRaw } from '@cosmjs/proto-signing';
import { useBlockchain } from '@/stores';
import { PageRequest, type Channel, type ClientState, type Coin, type Connection } from '@/types';
import router from '@/router';

export interface PeerMeta {
  name: string;
  short: string;
  color: string;
}

const KNOWN_PEERS: Record<string, PeerMeta> = {
  'cosmoshub-4': { name: 'Cosmos Hub', short: 'ATOM', color: '#8da2fb' },
  'theta-testnet-001': { name: 'Cosmos Testnet', short: 'ATOM', color: '#8da2fb' },
  'osmosis-1': { name: 'Osmosis', short: 'OSMO', color: '#a78bfa' },
  'osmo-test-5': { name: 'Osmosis Testnet', short: 'OSMO', color: '#a78bfa' },
  'noble-1': { name: 'Noble', short: 'USDC', color: '#60a5fa' },
  'grand-1': { name: 'Noble Testnet', short: 'USDC', color: '#60a5fa' },
  'injective-1': { name: 'Injective', short: 'INJ', color: '#38bdf8' },
  'dydx-mainnet-1': { name: 'dYdX', short: 'DYDX', color: '#818cf8' },
  'akashnet-2': { name: 'Akash', short: 'AKT', color: '#f87171' },
  'pacific-1': { name: 'Sei', short: 'SEI', color: '#f472b6' },
  'stargaze-1': { name: 'Stargaze', short: 'STARS', color: '#e879f9' },
  'archway-1': { name: 'Archway', short: 'ARCH', color: '#fb923c' },
  'coreum-mainnet-1': { name: 'Coreum', short: 'CORE', color: '#2dd4bf' },
  'pirin-1': { name: 'Nolus', short: 'NLS', color: '#fbbf24' },
  'axelar-dojo-1': { name: 'Axelar', short: 'AXL', color: '#cbd5e1' },
  'celestia': { name: 'Celestia', short: 'TIA', color: '#c084fc' },
  'neutron-1': { name: 'Neutron', short: 'NTRN', color: '#94a3b8' },
  'stride-1': { name: 'Stride', short: 'STRD', color: '#f472b6' },
};

export function peerMeta(chainId?: string): PeerMeta {
  if (!chainId) return { name: 'Unknown Chain', short: 'IBC', color: '#999daa' };
  if (KNOWN_PEERS[chainId]) return KNOWN_PEERS[chainId];
  const base = chainId.replace(/-\d+$/, '').replace(/-mainnet$/, '');
  const name = base.charAt(0).toUpperCase() + base.slice(1);
  return { name, short: base.slice(0, 4).toUpperCase(), color: '#ff914c' };
}

export interface ChannelMetric {
  channelId: string;
  portId: string;
  packetsSent: number | null;
  escrowAddress: string;
  escrowBalances: Coin[];
}

export interface RelayerEntry {
  address: string;
  operator: string;
  software: string;
  memo: string;
  lastHeight: number;
  lastTxHash: string;
  updates: number;
}

export interface RelayerGroup {
  address: string;
  operator: string;
  software: string;
  lastHeight: number;
  updates: number;
  routes: {
    connectionId: string;
    clientId: string;
    chainId: string;
    peer: PeerMeta;
    channelId: string;
  }[];
}

function parseRelayerMemo(memo?: string) {
  const clean = (memo || '').replace(/\s+/g, ' ').trim();
  if (!clean) return { operator: '', software: '' };
  const withoutUrl = clean.replace(/\s*\(https?:\/\/[^)]+\)/gi, '').trim();
  const parts = withoutUrl.split('|').map((s) => s.trim()).filter(Boolean);
  let operator = '';
  let software = '';
  for (const part of parts) {
    const sw = part.match(/\b(hermes|rly|relayer-go|ts-relayer|ibc-go)\s*v?([0-9]+(?:\.[0-9]+){1,2})/i);
    if (sw && !software) {
      software = `${sw[1].toLowerCase()} ${sw[2]}`;
    } else if (!operator) {
      operator = part;
    }
  }
  if (!operator && !software) operator = withoutUrl.slice(0, 48);
  return { operator, software };
}

export interface EnrichedConnection {
  connection: Connection;
  clientId: string;
  clientState?: ClientState;
  chainId: string;
  peer: PeerMeta;
  clientStatus: 'Active' | 'Expired' | 'Frozen' | 'Unknown';
  channels: Channel[];
  openChannels: Channel[];
  packetsSent: number;
  escrowedNative: bigint;
  relayers: RelayerEntry[];
}

export const useIBCModule = defineStore('module-ibc', {
  state: () => ({
    connectionId: '' as string,
    loadedEndpoint: '' as string,
    loading: false,
    error: false,
    connections: [] as Connection[],
    channels: [] as Channel[],
    clientStates: {} as Record<string, ClientState>,
    clientStatuses: {} as Record<string, string>,
    channelMetrics: {} as Record<string, ChannelMetric>,
    relayersByClient: {} as Record<string, RelayerEntry[]>,
    relayersLoading: false,
  }),
  getters: {
    chain() {
      return useBlockchain();
    },
    enrichedConnections(state): EnrichedConnection[] {
      const channelsByConn = new Map<string, Channel[]>();
      for (const ch of state.channels) {
        const cid = ch.connection_hops?.[0];
        if (!cid) continue;
        const arr = channelsByConn.get(cid) || [];
        arr.push(ch);
        channelsByConn.set(cid, arr);
      }
      const list: EnrichedConnection[] = state.connections
        .filter((c) => c.client_id !== '09-localhost' && c.id !== 'connection-localhost')
        .map((conn) => {
          const cs = state.clientStates[conn.client_id];
          const chainId = cs?.chain_id || '';
          const rawStatus = state.clientStatuses[conn.client_id] || 'Unknown';
          const clientStatus = (
            rawStatus === 'Active' || rawStatus === 'Expired' || rawStatus === 'Frozen'
              ? rawStatus
              : 'Unknown'
          ) as EnrichedConnection['clientStatus'];
          const chs = channelsByConn.get(conn.id) || [];
          const openChs = chs.filter((ch) => ch.state === 'STATE_OPEN');
          let packetsSent = 0;
          let escrowedNative = 0n;
          for (const ch of openChs) {
            const m = state.channelMetrics[`${ch.port_id}/${ch.channel_id}`];
            if (m?.packetsSent && m.packetsSent > 0) packetsSent += m.packetsSent;
            if (m?.escrowBalances) {
              for (const coin of m.escrowBalances) {
                if (coin.denom === 'peaka') {
                  try { escrowedNative += BigInt(coin.amount || '0'); } catch { /* ignore */ }
                }
              }
            }
          }
          return {
            connection: conn,
            clientId: conn.client_id,
            clientState: cs,
            chainId,
            peer: peerMeta(chainId),
            clientStatus,
            channels: chs,
            openChannels: openChs,
            packetsSent,
            escrowedNative,
            relayers: state.relayersByClient[conn.client_id] || [],
          };
        });

      const rank = (x: EnrichedConnection) => {
        const activeBonus = x.clientStatus === 'Active' ? 1000 : 0;
        const openChanBonus = x.openChannels.length > 0 ? 500 : 0;
        const openConnBonus = x.connection.state === 'STATE_OPEN' ? 100 : 0;
        return activeBonus + openChanBonus + openConnBonus;
      };
      return list.sort((a, b) => {
        const diff = rank(b) - rank(a);
        if (diff !== 0) return diff;
        if (b.packetsSent !== a.packetsSent) return b.packetsSent - a.packetsSent;
        return a.connection.id.localeCompare(b.connection.id, undefined, { numeric: true });
      });
    },
    openChannelConnections(): EnrichedConnection[] {
      return this.enrichedConnections.filter((x) => x.openChannels.length > 0);
    },
    activeConnections(): EnrichedConnection[] {
      return this.enrichedConnections.filter(
        (x) => x.openChannels.length > 0 && x.clientStatus === 'Active'
      );
    },
    /** One representative entry per connected peer chain (for the topology map). */
    peerNodes(): EnrichedConnection[] {
      const seen = new Map<string, EnrichedConnection>();
      for (const item of this.openChannelConnections) {
        const key = item.chainId || item.connection.id;
        if (!seen.has(key)) seen.set(key, item);
      }
      return Array.from(seen.values());
    },
    totalEscrowedNative(): bigint {
      let total = 0n;
      for (const item of this.openChannelConnections) {
        total += item.escrowedNative;
      }
      return total;
    },
    totalOpenChannels(state): number {
      return state.channels.filter((ch) => ch.state === 'STATE_OPEN').length;
    },
    activePeerCount(): number {
      return this.peerNodes.filter((n) => n.clientStatus === 'Active').length;
    },
    /** Aggregated active relayer operators across all active IBC clients. */
    activeRelayerOperators(): RelayerGroup[] {
      const byAddr = new Map<string, RelayerGroup>();
      for (const item of this.activeConnections) {
        const list = item.relayers || [];
        for (const r of list) {
          const existing = byAddr.get(r.address);
          const routeEntry = {
            connectionId: item.connection.id,
            clientId: item.clientId,
            chainId: item.chainId,
            peer: item.peer,
            channelId: item.openChannels[0]?.channel_id || '',
          };
          if (!existing) {
            byAddr.set(r.address, {
              address: r.address,
              operator: r.operator,
              software: r.software,
              lastHeight: r.lastHeight,
              updates: r.updates,
              routes: [routeEntry],
            });
          } else {
            existing.updates += r.updates;
            if (r.lastHeight > existing.lastHeight) existing.lastHeight = r.lastHeight;
            if (!existing.operator && r.operator) existing.operator = r.operator;
            if (!existing.software && r.software) existing.software = r.software;
            if (!existing.routes.some((x) => x.clientId === item.clientId)) {
              existing.routes.push(routeEntry);
            }
          }
        }
      }
      return Array.from(byAddr.values()).sort((a, b) => b.lastHeight - a.lastHeight);
    },
  },
  actions: {
    async loadTopology(force = false) {
      const endpoint = this.chain.endpoint?.address || '';
      if (!endpoint) return;
      if (!force && this.loadedEndpoint === endpoint && this.connections.length) return;
      if (this.loading) return;

      this.loading = true;
      this.error = false;
      if (this.loadedEndpoint !== endpoint) {
        this.connections = [];
        this.channels = [];
        this.clientStates = {};
        this.clientStatuses = {};
        this.channelMetrics = {};
        this.relayersByClient = {};
      }

      try {
        const page = new PageRequest();
        page.limit = 200;
        const [connRes, chanRes, clientRes] = await Promise.all([
          this.chain.rpc.getIBCConnections(page),
          this.chain.rpc.getIBCChannels(page),
          this.chain.rpc.getIBCClientStates(page),
        ]);
        if (this.chain.endpoint?.address !== endpoint) return;

        this.connections = connRes?.connections || [];
        this.channels = chanRes?.channels || [];
        const csMap: Record<string, ClientState> = {};
        for (const item of clientRes?.client_states || []) {
          if (item.client_id && item.client_state) {
            csMap[item.client_id] = item.client_state;
          }
        }
        this.clientStates = csMap;
        this.loadedEndpoint = endpoint;

        // 1. Fetch client statuses for OPEN channels first so Active vs Expired is ready immediately.
        const openChannels = this.channels.filter((ch) => ch.state === 'STATE_OPEN');
        const openClientIds = new Set<string>();
        const connMap = new Map(this.connections.map((c) => [c.id, c]));
        for (const ch of openChannels) {
          const conn = connMap.get(ch.connection_hops?.[0]);
          if (conn?.client_id && conn.client_id !== '09-localhost') {
            openClientIds.add(conn.client_id);
          }
        }

        await Promise.all(
          Array.from(openClientIds).map(async (cid) => {
            try {
              const st = await this.chain.rpc.getIBCClientStatus(cid);
              if (this.chain.endpoint?.address === endpoint && st?.status) {
                this.clientStatuses = { ...this.clientStatuses, [cid]: st.status };
              }
            } catch { /* ignore individual client status error */ }
          })
        );

        // 2. Load escrow balances and packet counters in a bounded worker pool,
        // prioritizing Active channels first so they never get throttled or block initial navigation.
        const prioritized = [...openChannels].sort((a, b) => {
          const ca = connMap.get(a.connection_hops?.[0]);
          const cb = connMap.get(b.connection_hops?.[0]);
          const sa = ca && this.clientStatuses[ca.client_id] === 'Active' ? 1 : 0;
          const sb = cb && this.clientStatuses[cb.client_id] === 'Active' ? 1 : 0;
          return sb - sa;
        });

        void (async () => {
          const queue = [...prioritized];
          const worker = async () => {
            while (queue.length && this.chain.endpoint?.address === endpoint) {
              const ch = queue.shift()!;
              const key = `${ch.port_id}/${ch.channel_id}`;
              let packetsSent: number | null = null;
              let escrowAddress = '';
              let escrowBalances: Coin[] = [];
              await Promise.all([
                this.chain.rpc
                  .getIBCChannelNextSequenceSend(ch.channel_id, ch.port_id)
                  .then((res) => {
                    const seq = Number(res?.next_sequence_send || 0);
                    if (Number.isFinite(seq) && seq >= 1) packetsSent = seq - 1;
                  })
                  .catch(() => {}),
                ch.port_id === 'transfer'
                  ? this.chain.rpc
                      .getIBCEscrowAddress(ch.channel_id, ch.port_id)
                      .then(async (res) => {
                        escrowAddress = res?.escrow_address || '';
                        if (escrowAddress) {
                          const bal = await this.chain.rpc.getBankBalances(escrowAddress);
                          escrowBalances = bal?.balances || [];
                        }
                      })
                      .catch(() => {})
                  : Promise.resolve(),
              ]);
              if (this.chain.endpoint?.address === endpoint) {
                this.channelMetrics = {
                  ...this.channelMetrics,
                  [key]: {
                    channelId: ch.channel_id,
                    portId: ch.port_id,
                    packetsSent,
                    escrowAddress,
                    escrowBalances,
                  },
                };
              }
            }
          };
          await Promise.all(Array.from({ length: 4 }, worker));
        })();

        // 3. Discover live relayer operators via edge-cached /api/ibc-relayers (with local RPC fallback).
        void this.loadRelayers(endpoint);
      } catch {
        this.error = true;
      } finally {
        this.loading = false;
      }
    },
    async loadRelayers(endpoint: string) {
      if (this.relayersLoading) return;
      const network = this.chain.chainName;
      if (!network) return;
      this.relayersLoading = true;
      try {
        let byClient: Record<string, RelayerEntry[]> | null = null;
        try {
          const res = await fetch('/api/ibc-relayers?network=' + encodeURIComponent(network), {
            signal: AbortSignal.timeout(22000),
          });
          const ct = res.headers.get('content-type') || '';
          if (res.ok && ct.includes('application/json')) {
            const json = await res.json();
            if (json && typeof json.byClient === 'object') byClient = json.byClient;
          }
        } catch { /* fallback below for local dev */ }

        if (!byClient) {
          const rpc = this.chain.current?.endpoints?.rpc?.[0]?.address?.replace(/\/$/, '');
          if (rpc) {
            const statusJson = await fetch(rpc + '/status', { signal: AbortSignal.timeout(8000) }).then((r) => r.json());
            const latest = Number(statusJson?.result?.sync_info?.latest_block_height || 0);
            if (latest > 0) {
              const start = Math.max(1, latest - 80000);
              const url = new URL(rpc + '/tx_search');
              url.search = new URLSearchParams({
                query: `"tx.height>=${start} AND tx.height<=${latest}"`,
                order_by: '"desc"',
                page: '1',
                per_page: '80',
                prove: 'false',
              }).toString();
              const txJson = await fetch(url, { signal: AbortSignal.timeout(25000) }).then((r) => r.json());
              const txs = Array.isArray(txJson?.result?.txs) ? txJson.result.txs : [];
              const mapByClient = new Map<string, Map<string, RelayerEntry>>();
              for (const tx of txs) {
                const events = tx?.tx_result?.events || [];
                const clientIds = new Set<string>();
                for (const ev of events) {
                  if (ev.type === 'update_client' && Array.isArray(ev.attributes)) {
                    const cid = ev.attributes.find((a: any) => a.key === 'client_id')?.value;
                    if (cid && /^07-tendermint-\d+$/.test(cid)) clientIds.add(cid);
                  }
                }
                if (!clientIds.size) continue;
                let address = '';
                for (const ev of events) {
                  if (ev.type === 'tx' && Array.isArray(ev.attributes)) {
                    const payer = ev.attributes.find((a: any) => a.key === 'fee_payer')?.value;
                    if (payer) { address = payer; break; }
                  }
                }
                if (!address) {
                  for (const ev of events) {
                    if (ev.type === 'message' && Array.isArray(ev.attributes)) {
                      const sender = ev.attributes.find((a: any) => a.key === 'sender')?.value;
                      if (sender) { address = sender; break; }
                    }
                  }
                }
                if (!address) continue;
                let memo = '';
                try { memo = decodeTxRaw(fromBase64(tx.tx)).body.memo || ''; } catch { /* ignore */ }
                const { operator, software } = parseRelayerMemo(memo);
                const height = Number(tx.height || 0);
                const txhash = String(tx.hash || '').toUpperCase();
                for (const cid of clientIds) {
                  const m = mapByClient.get(cid) || new Map<string, RelayerEntry>();
                  const prev = m.get(address);
                  if (!prev) {
                    m.set(address, { address, operator, software, memo, lastHeight: height, lastTxHash: txhash, updates: 1 });
                  } else {
                    prev.updates += 1;
                    if (height > prev.lastHeight) {
                      prev.lastHeight = height;
                      prev.lastTxHash = txhash;
                      if (operator) prev.operator = operator;
                      if (software) prev.software = software;
                      if (memo) prev.memo = memo;
                    }
                  }
                  mapByClient.set(cid, m);
                }
              }
              byClient = {};
              for (const [cid, m] of mapByClient.entries()) {
                byClient[cid] = Array.from(m.values()).sort((a, b) => b.lastHeight - a.lastHeight);
              }
            }
          }
        }

        if (byClient && this.chain.endpoint?.address === endpoint) {
          this.relayersByClient = byClient;
        }
      } catch { /* relayer discovery is best-effort */ }
      finally {
        this.relayersLoading = false;
      }
    },
    showConnection(connId?: string | number) {
      const target =
        typeof connId === 'string' && connId.startsWith('connection-')
          ? connId
          : `connection-${connId ?? (this.connectionId || 0)}`;
      router.push(`/${this.chain.chainName}/ibc/connection/${target}`);
    },
  },
});
