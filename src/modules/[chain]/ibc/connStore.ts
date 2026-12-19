import { defineStore } from 'pinia';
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
      } catch {
        this.error = true;
      } finally {
        this.loading = false;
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
