<script lang="ts" setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import SegmentedControl from '@/components/explorer/SegmentedControl.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { useBaseStore, useBlockchain, useFormatter, useStakingStore } from '@/stores';
import { useIBCModule, type EnrichedConnection } from './connStore';

defineProps(['chain']);
const route = useRoute();
const chainStore = useBlockchain();
const baseStore = useBaseStore();
const stakingStore = useStakingStore();
const format = useFormatter();
const ibcStore = useIBCModule();

type FilterTab = 'active' | 'open' | 'all' | 'by_id';
const tab = ref<FilterTab>('open');

const selectedConnId = computed(() => String(route.params.connection_id || ''));
const localChainId = computed(() => baseStore.latest?.block?.header?.chain_id || chainStore.chainName);
const bondDenom = computed(() => stakingStore.params?.bond_denom || 'peaka');

async function init() {
  await ibcStore.loadTopology();
  if (!route.params.connection_id) {
    const preferred =
      ibcStore.activeConnections[0] ||
      ibcStore.openChannelConnections[0] ||
      ibcStore.enrichedConnections[0];
    if (preferred) {
      ibcStore.showConnection(preferred.connection.id);
    }
  }
}

onMounted(init);
watch(() => chainStore.endpoint?.address, () => {
  void init();
});

const visibleRoutes = computed<EnrichedConnection[]>(() => {
  if (tab.value === 'active') return ibcStore.activeConnections;
  if (tab.value === 'open') return ibcStore.openChannelConnections;
  if (tab.value === 'all') return ibcStore.enrichedConnections;
  return [];
});

const totalEscrowedDisplay = computed(() => {
  const amt = ibcStore.totalEscrowedNative;
  if (amt <= 0n) return '0 DORA';
  return format.formatToken({ amount: amt.toString(), denom: bondDenom.value }, true, '0,0.[00]');
});

function formatEscrow(amt: bigint) {
  if (amt <= 0n) return '—';
  const coin = { amount: amt.toString(), denom: bondDenom.value };
  // Use compact shorthand (e.g. 4.64M DORA) for large amounts so route cards never truncate.
  if (amt >= 100000n * 10n ** 18n) {
    return format.formatToken(coin, true, '0,0.[00]a').toUpperCase();
  }
  return format.formatToken(coin, true, '0,0.[00]');
}

function formatEscrowExact(amt: bigint) {
  if (amt <= 0n) return '';
  return format.formatToken({ amount: amt.toString(), denom: bondDenom.value }, true, '0,0.[00]');
}

function formatCompactHeight(h?: string) {
  const n = Number(h || 0);
  if (!n) return '—';
  return '#' + n.toLocaleString();
}

// Compute balanced left/right arc positions for the interactive Hub-and-Spoke SVG topology.
interface TopologyNode {
  item: EnrichedConnection;
  side: 'left' | 'right';
  x: number;
  y: number;
  edgeX: number;
  path: string;
  isSelected: boolean;
  isActive: boolean;
}

const topologyNodes = computed<TopologyNode[]>(() => {
  const peers = ibcStore.peerNodes;
  if (!peers.length) return [];
  const cx = 480;
  const cy = 190;
  const left: EnrichedConnection[] = [];
  const right: EnrichedConnection[] = [];
  peers.forEach((p, idx) => {
    if (idx % 2 === 0) right.push(p);
    else left.push(p);
  });

  const buildSide = (items: EnrichedConnection[], side: 'left' | 'right'): TopologyNode[] => {
    const count = items.length;
    const topY = count <= 2 ? 120 : count <= 4 ? 70 : 42;
    const bottomY = count <= 2 ? 260 : count <= 4 ? 310 : 338;
    const step = count > 1 ? (bottomY - topY) / (count - 1) : 0;
    return items.map((item, idx) => {
      const y = count === 1 ? cy : topY + idx * step;
      // Gentle outward arc curve for visual depth
      const norm = count > 1 ? (idx / (count - 1)) * 2 - 1 : 0;
      const archOffset = Math.round((1 - norm * norm) * 26);
      const boxW = 196;
      const x = side === 'left' ? 38 - archOffset * 0.4 : 960 - 38 - boxW + archOffset * 0.4;
      const edgeX = side === 'left' ? x + boxW : x;
      const hubX = side === 'left' ? cx - 64 : cx + 64;
      const ctrl1X = side === 'left' ? hubX - 95 : hubX + 95;
      const ctrl2X = side === 'left' ? edgeX + 75 : edgeX - 75;
      const path = `M ${hubX} ${cy} C ${ctrl1X} ${cy}, ${ctrl2X} ${y}, ${edgeX} ${y}`;
      const isSelected =
        selectedConnId.value === item.connection.id ||
        ibcStore.openChannelConnections.some(
          (c) => c.connection.id === selectedConnId.value && c.chainId === item.chainId
        );
      return {
        item,
        side,
        x,
        y,
        edgeX,
        path,
        isSelected,
        isActive: item.clientStatus === 'Active',
      };
    });
  };

  return [...buildSide(left, 'left'), ...buildSide(right, 'right')];
});

function shortenAddr(addr?: string) {
  if (!addr || addr.length <= 18) return addr || '—';
  return `${addr.slice(0, 10)}…${addr.slice(-6)}`;
}

function selectRoute(connId: string) {
  ibcStore.showConnection(connId);
}
</script>

<template>
  <div class="ibc-page">
    <!-- 4 Key KPI Stats -->
    <dl class="v-card ibc-stats">
      <div>
        <dt><Glyph name="globe" />{{ $t('ibc.connected_chains') }}</dt>
        <dd>
          {{ ibcStore.peerNodes.length }}
          <span v-if="ibcStore.activePeerCount" class="stat-pill ok">
            {{ ibcStore.activePeerCount }} {{ $t('ibc.status_active') }}
          </span>
        </dd>
      </div>
      <div>
        <dt><Glyph name="layers" />{{ $t('ibc.open_channels') }}</dt>
        <dd>{{ ibcStore.totalOpenChannels }}</dd>
      </div>
      <div>
        <dt><Glyph name="activity" />{{ $t('ibc.active_relayers') }}</dt>
        <dd>
          <span class="live-num">{{ ibcStore.activeConnections.length }}</span>
          <span class="stat-sub">/ {{ ibcStore.openChannelConnections.length }}</span>
        </dd>
        <div v-if="ibcStore.activeRelayerOperators.length" class="stat-tags">
          <span v-for="op in ibcStore.activeRelayerOperators" :key="op.address" class="stat-tag">
            <i></i>{{ op.operator || shortenAddr(op.address) }}
          </span>
        </div>
        <div v-else-if="ibcStore.activeConnections.length" class="stat-tags">
          <span v-for="c in ibcStore.activeConnections" :key="c.connection.id" class="stat-tag">
            <i></i>{{ c.peer.name }}
          </span>
        </div>
      </div>
      <div>
        <dt><Glyph name="lock" />{{ $t('ibc.escrowed_dora') }}</dt>
        <dd class="escrow-dd">{{ totalEscrowedDisplay }}</dd>
      </div>
    </dl>

    <!-- Visual Hub-and-Spoke Network Topology -->
    <section class="v-card ibc-topology">
      <header class="v-card-head topo-head">
        <div>
          <h2>{{ $t('ibc.topology_title') }}</h2>
          <p class="topo-sub">{{ $t('ibc.topology_subtitle') }}</p>
        </div>
        <div class="topo-legend">
          <span class="leg active"><i></i>{{ $t('ibc.status_active') }}</span>
          <span class="leg expired"><i></i>{{ $t('ibc.status_expired') }}</span>
        </div>
      </header>

      <div v-if="ibcStore.loading && !topologyNodes.length" class="topo-empty">
        {{ $t('ibc.loading_routes') }}
      </div>
      <div v-else-if="topologyNodes.length" class="topo-canvas">
        <svg viewBox="0 0 960 380" role="img" :aria-label="$t('ibc.topology_title')">
          <defs>
            <radialGradient id="ibcHubGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#ff8739" stop-opacity="0.34" />
              <stop offset="65%" stop-color="#ff8739" stop-opacity="0.06" />
              <stop offset="100%" stop-color="#ff8739" stop-opacity="0" />
            </radialGradient>
            <linearGradient id="ibcActiveLine" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#ff914c" stop-opacity="0.85" />
              <stop offset="100%" stop-color="#4cd9a5" stop-opacity="0.9" />
            </linearGradient>
          </defs>

          <!-- Background orbital rings around center hub -->
          <circle cx="480" cy="190" r="142" fill="url(#ibcHubGlow)" />
          <circle cx="480" cy="190" r="88" fill="none" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3 5" />

          <!-- Connection Bezier Curves -->
          <g v-for="node in topologyNodes" :key="'edge-' + node.item.connection.id">
            <path
              :d="node.path"
              fill="none"
              :stroke="node.isSelected ? '#ff914c' : node.isActive ? 'url(#ibcActiveLine)' : 'rgba(255,255,255,0.12)'"
              :stroke-width="node.isSelected ? 2.6 : node.isActive ? 2 : 1.25"
              :stroke-dasharray="node.isActive || node.isSelected ? undefined : '4 5'"
              class="topo-edge"
            />
            <circle v-if="node.isActive" r="3.2" fill="#4cd9a5" class="packet-dot">
              <animateMotion :path="node.path" dur="3.4s" repeatCount="indefinite" />
            </circle>
          </g>

          <!-- Center Dora Vota Hub -->
          <g class="hub-core">
            <circle cx="480" cy="190" r="60" fill="#17181d" stroke="#ff8739" stroke-width="2" />
            <circle cx="480" cy="190" r="52" fill="#231914" stroke="rgba(255,145,76,0.28)" stroke-width="1" />
            <text x="480" y="185" text-anchor="middle" fill="#f5f5f6" font-size="14" font-weight="750">Dora Vota</text>
            <text x="480" y="204" text-anchor="middle" fill="#ff914c" font-size="11.5" font-weight="600">{{ localChainId }}</text>
          </g>

          <!-- Clickable Peer Chain Nodes -->
          <g
            v-for="node in topologyNodes"
            :key="'node-' + node.item.connection.id"
            class="peer-node"
            :class="{ selected: node.isSelected, active: node.isActive }"
            role="button"
            tabindex="0"
            @click="selectRoute(node.item.connection.id)"
            @keydown.enter.prevent="selectRoute(node.item.connection.id)"
          >
            <rect
              :x="node.x"
              :y="node.y - 23"
              width="196"
              height="46"
              rx="13"
              :fill="node.isSelected ? '#2a1f18' : '#1b1c21'"
              :stroke="node.isSelected ? '#ff8739' : node.isActive ? 'rgba(76,217,165,0.45)' : '#2c2d34'"
              :stroke-width="node.isSelected ? 1.8 : 1.1"
            />
            <!-- Chain color dot -->
            <circle :cx="node.x + 18" :cy="node.y" r="6" :fill="node.item.peer.color" />
            <!-- Chain Name -->
            <text :x="node.x + 33" :y="node.y - 3" fill="#f5f5f6" font-size="12.5" font-weight="660">
              {{ node.item.peer.name }}
            </text>
            <!-- Primary Channel pair -->
            <text :x="node.x + 33" :y="node.y + 13" fill="#999daa" font-size="10.5" font-family="ui-monospace, monospace">
              {{ node.item.openChannels[0]?.channel_id }} ⇄ {{ node.item.openChannels[0]?.counterparty?.channel_id }}
            </text>
            <!-- Active / Expired indicator dot -->
            <circle
              :cx="node.x + 180"
              :cy="node.y"
              r="4"
              :fill="node.isActive ? '#4cd9a5' : '#555866'"
            />
          </g>
        </svg>
      </div>
      <div v-else class="topo-empty">
        {{ $t('ibc.no_channels') }}
      </div>
    </section>

    <!-- Active Relayer Operators -->
    <section v-if="ibcStore.activeRelayerOperators.length || ibcStore.relayersLoading" class="v-card ibc-relayers">
      <header class="v-card-head relayer-head">
        <div>
          <h2>{{ $t('ibc.relayer_operators') }}</h2>
          <p class="topo-sub">{{ $t('ibc.relayer_subtitle') }}</p>
        </div>
        <span v-if="ibcStore.activeRelayerOperators.length" class="stat-pill ok">
          {{ ibcStore.activeRelayerOperators.length }} Live
        </span>
      </header>

      <div v-if="!ibcStore.activeRelayerOperators.length && ibcStore.relayersLoading" class="relayer-loading">
        {{ $t('ibc.loading_relayers') }}
      </div>
      <div v-else class="relayer-grid">
        <div v-for="op in ibcStore.activeRelayerOperators" :key="op.address" class="relayer-card">
          <div class="rel-top">
            <div class="rel-identity">
              <span class="rel-dot" aria-hidden="true"></span>
              <div>
                <strong>{{ op.operator || shortenAddr(op.address) }}</strong>
                <RouterLink :to="`/${chain}/account/${op.address}`" class="rel-addr font-mono" :title="op.address">
                  {{ shortenAddr(op.address) }} ↗
                </RouterLink>
              </div>
            </div>
            <span v-if="op.software" class="rel-sw font-mono">{{ op.software }}</span>
          </div>

          <div class="rel-routes">
            <button
              v-for="r in op.routes"
              :key="r.clientId"
              type="button"
              class="rel-route-pill"
              :class="{ active: selectedConnId === r.connectionId }"
              @click="selectRoute(r.connectionId)"
            >
              <i :style="{ background: r.peer.color }"></i>
              <span>{{ r.peer.name }}</span>
              <em v-if="r.channelId" class="font-mono">{{ r.channelId }}</em>
            </button>
          </div>

          <div class="rel-foot">
            <span>
              {{ $t('ibc.last_update') }}:
              <RouterLink :to="`/${chain}/block/${op.lastHeight}`" class="rel-block font-mono">
                #{{ op.lastHeight.toLocaleString() }}
              </RouterLink>
            </span>
            <span class="rel-count">{{ $t('ibc.recent_updates', { count: op.updates }) }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Filterable Connection Cards + By ID Lookup -->
    <section class="v-card ibc-picker">
      <div class="picker-head">
        <h2>{{ $t('ibc.title') }}</h2>
        <SegmentedControl :aria-label="$t('ibc.title')">
          <button
            class="tab"
            :class="{ 'tab-active': tab === 'active' }"
            :aria-pressed="tab === 'active'"
            @click="tab = 'active'"
          >
            {{ $t('ibc.filter_active') }} ({{ ibcStore.activeConnections.length }})
          </button>
          <button
            class="tab"
            :class="{ 'tab-active': tab === 'open' }"
            :aria-pressed="tab === 'open'"
            @click="tab = 'open'"
          >
            {{ $t('ibc.filter_open') }} ({{ ibcStore.openChannelConnections.length }})
          </button>
          <button
            class="tab"
            :class="{ 'tab-active': tab === 'all' }"
            :aria-pressed="tab === 'all'"
            @click="tab = 'all'"
          >
            {{ $t('ibc.filter_all') }} ({{ ibcStore.enrichedConnections.length }})
          </button>
          <button
            class="tab"
            :class="{ 'tab-active': tab === 'by_id' }"
            :aria-pressed="tab === 'by_id'"
            @click="tab = 'by_id'"
          >
            {{ $t('explorer.byId') }}
          </button>
        </SegmentedControl>
      </div>

      <!-- Manual lookup by connection number -->
      <div v-if="tab === 'by_id'" class="by-id-bar">
        <label for="connection-number">{{ $t('ibc.connection_id') }}</label>
        <input
          id="connection-number"
          v-model="ibcStore.connectionId"
          type="number"
          class="input input-bordered w-36"
          min="0"
          :max="Math.max(0, ibcStore.connections.length - 1)"
          :placeholder="`0~${Math.max(0, ibcStore.connections.length - 1)}`"
          @keydown.enter="ibcStore.showConnection()"
        />
        <button class="btn btn-primary btn-sm" @click="ibcStore.showConnection()">
          {{ $t('ibc.btn_apply') }}
        </button>
      </div>

      <!-- Visual Connection Cards Grid -->
      <div v-else class="route-grid">
        <button
          v-for="item in visibleRoutes"
          :key="item.connection.id"
          type="button"
          class="route-card"
          :class="{ selected: selectedConnId === item.connection.id }"
          @click="selectRoute(item.connection.id)"
        >
          <div class="rc-top">
            <div class="rc-peer">
              <span class="peer-dot" :style="{ background: item.peer.color }"></span>
              <div class="rc-names">
                <strong>{{ item.peer.name }}</strong>
                <span class="font-mono">{{ item.chainId || item.clientId }}</span>
              </div>
            </div>
            <span class="rc-status" :class="item.clientStatus.toLowerCase()">
              <i></i>
              {{
                item.clientStatus === 'Active'
                  ? $t('ibc.status_active')
                  : item.clientStatus === 'Expired'
                    ? $t('ibc.status_expired')
                    : item.connection.state?.replace('STATE_', '')
              }}
            </span>
          </div>

          <div class="rc-channels">
            <span v-if="item.openChannels.length" class="ch-chip font-mono">
              {{ item.openChannels[0].channel_id }} ⇄ {{ item.openChannels[0].counterparty?.channel_id }}
              <em v-if="item.openChannels.length > 1">+{{ item.openChannels.length - 1 }}</em>
            </span>
            <span v-else class="ch-chip muted font-mono">{{ item.connection.state?.replace('STATE_', '') }}</span>
            <span class="conn-chip font-mono">{{ item.connection.id }}</span>
          </div>

          <div v-if="item.relayers.length" class="rc-relayer">
            <span>{{ $t('ibc.relayer_label') }}</span>
            <strong class="truncate">{{ item.relayers[0].operator || shortenAddr(item.relayers[0].address) }}</strong>
            <em v-if="item.relayers[0].software" class="font-mono">{{ item.relayers[0].software }}</em>
          </div>

          <div class="rc-metrics">
            <div>
              <span>{{ $t('ibc.escrow_balance') }}</span>
              <strong :title="formatEscrowExact(item.escrowedNative)">{{ formatEscrow(item.escrowedNative) }}</strong>
            </div>
            <div>
              <span>{{ $t('ibc.packets_sent') }}</span>
              <strong>{{ item.packetsSent > 0 ? item.packetsSent.toLocaleString() : '—' }}</strong>
            </div>
            <div>
              <span>{{ $t('ibc.latest_height') }}</span>
              <strong>{{ formatCompactHeight(item.clientState?.latest_height?.revision_height) }}</strong>
            </div>
          </div>
        </button>
      </div>
    </section>

    <!-- Selected Connection Details (Channels, Escrow, Transactions, Client Params) -->
    <div class="ibc-detail-slot">
      <router-view :key="$route.fullPath"></router-view>
    </div>
  </div>
</template>

<style scoped>
.ibc-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  font-variant-numeric: tabular-nums;
}

/* 4-Column Stats Bar */
.ibc-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 22px 0;
}
.ibc-stats > div {
  padding-inline: clamp(16px, 2.2vw, 32px);
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  border-inline-start: 1px solid var(--stroke);
  min-width: 0;
}
.ibc-stats > div:first-child { border: none; }
.ibc-stats dt {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 550;
}
.ibc-stats dt svg { width: 17px; height: 17px; color: var(--accent); flex: none; }
.ibc-stats > div:nth-child(3) dt svg { color: var(--green); }
.ibc-stats dd {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 10px;
  font-size: clamp(22px, 2.1vw, 29px);
  font-weight: 730;
  letter-spacing: -0.035em;
  line-height: 1.15;
}
.escrow-dd { font-size: clamp(19px, 1.8vw, 24px) !important; }
.live-num { color: var(--green); }
.stat-sub { font-size: 15px; font-weight: 550; color: var(--text-secondary); letter-spacing: 0; }
.stat-pill {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 640;
  letter-spacing: 0;
}
.stat-pill.ok {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 14%, transparent);
}
.stat-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.stat-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--bg-active);
  border: 1px solid var(--stroke);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stat-tag i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--green);
  flex: none;
}

/* Active Relayers Section */
.ibc-relayers { overflow: hidden; }
.relayer-head {
  border-bottom: 1px solid var(--line);
  padding: 16px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.relayer-head h2 { font-size: 17px; font-weight: 700; }
.relayer-loading { padding: 24px; text-align: center; font-size: 13.5px; color: var(--muted); }
.relayer-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  padding: 18px 24px 22px;
}
.relayer-card {
  padding: 16px 18px;
  border-radius: 14px;
  background: var(--bg-active);
  border: 1px solid var(--stroke);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.rel-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.rel-identity { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
.rel-dot {
  width: 9px;
  height: 9px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--green);
  box-shadow: 0 0 8px rgba(76, 217, 165, 0.7);
  flex: none;
}
.rel-identity strong { display: block; font-size: 15px; font-weight: 700; color: var(--text-main); line-height: 1.3; }
.rel-addr { display: inline-block; margin-top: 2px; font-size: 12px; color: var(--accent); }
.rel-addr:hover { text-decoration: underline; }
.rel-sw {
  padding: 3px 9px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--surface);
  border: 1px solid var(--stroke);
  white-space: nowrap;
}
.rel-routes { display: flex; flex-wrap: wrap; gap: 8px; }
.rel-route-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--stroke);
  font-size: 12px;
  font-weight: 620;
  color: var(--text-main);
  cursor: pointer;
  transition: border-color 0.15s, background-color 0.15s;
}
.rel-route-pill i { width: 7px; height: 7px; border-radius: 50%; flex: none; }
.rel-route-pill em { font-style: normal; font-size: 11px; color: var(--muted); }
.rel-route-pill:hover, .rel-route-pill.active {
  border-color: var(--accent);
  background: var(--soft);
}
.rel-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  color: var(--text-secondary);
}
.rel-block { color: var(--accent); font-weight: 600; }
.rel-block:hover { text-decoration: underline; }
.rel-count { color: var(--muted); }

.rc-relayer {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 9px;
  border-radius: 9px;
  background: var(--track);
  border: 1px solid var(--line);
  font-size: 11.5px;
  min-width: 0;
}
.rc-relayer span { color: var(--muted); flex: none; }
.rc-relayer strong { color: var(--text-main); font-weight: 620; flex: 1; min-width: 0; }
.rc-relayer em { font-style: normal; font-size: 10.5px; color: var(--green); flex: none; }

/* Topology Card */
.ibc-topology { overflow: hidden; }
.topo-head {
  border-bottom: 1px solid var(--line);
  padding: 18px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.topo-head h2 { font-size: 18px; font-weight: 700; }
.topo-sub { font-size: 13px; color: var(--text-secondary); margin-top: 3px; }
.topo-legend { display: flex; align-items: center; gap: 16px; font-size: 12.5px; color: var(--text-secondary); }
.topo-legend .leg { display: inline-flex; align-items: center; gap: 7px; }
.topo-legend i { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.topo-legend .active i { background: var(--green); box-shadow: 0 0 8px rgba(76, 217, 165, 0.7); }
.topo-legend .expired i { background: #555866; }

.topo-canvas {
  padding: 10px 14px 14px;
  background: radial-gradient(circle at 50% 50%, rgba(255, 135, 57, 0.05), transparent 58%), var(--track);
  overflow-x: auto;
}
.topo-canvas svg {
  width: 100%;
  min-width: 720px;
  height: auto;
  display: block;
}
.peer-node { cursor: pointer; transition: opacity 0.16s; }
.peer-node:hover rect { stroke: var(--accent); fill: #242126; }
.topo-empty { padding: 36px 20px; text-align: center; color: var(--muted); font-size: 14px; }

/* Connection Cards Picker */
.ibc-picker { padding: 20px 24px 24px; }
.picker-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}
.picker-head h2 { font-size: 18px; font-weight: 700; }
.by-id-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.by-id-bar label { font-size: 13.5px; color: var(--text-secondary); }

.route-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  max-height: 460px;
  overflow-y: auto;
  padding-right: 2px;
}
.route-card {
  text-align: left;
  padding: 15px 16px;
  border-radius: 14px;
  background: var(--bg-active);
  border: 1px solid var(--stroke);
  display: flex;
  flex-direction: column;
  gap: 12px;
  cursor: pointer;
  transition: border-color 0.16s, background-color 0.16s, transform 0.16s;
}
.route-card:hover {
  border-color: color-mix(in srgb, var(--accent) 45%, var(--stroke));
  background: var(--raised);
}
.route-card.selected {
  border-color: var(--bright);
  background: linear-gradient(160deg, color-mix(in srgb, var(--accent) 10%, var(--bg-active)), var(--bg-active));
  box-shadow: inset 0 1px 0 var(--highlight);
}
.rc-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.rc-peer { display: flex; align-items: center; gap: 10px; min-width: 0; }
.peer-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
.rc-names { min-width: 0; display: flex; flex-direction: column; }
.rc-names strong { font-size: 14.5px; font-weight: 680; color: var(--text-main); line-height: 1.25; }
.rc-names span { font-size: 11.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.rc-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
  white-space: nowrap;
  flex: none;
  background: var(--raised);
  color: var(--text-secondary);
}
.rc-status i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.rc-status.active { color: var(--green); background: color-mix(in srgb, var(--green) 14%, transparent); }
.rc-status.expired { color: var(--muted); background: rgba(255, 255, 255, 0.05); }
.rc-status.frozen { color: var(--danger-ink); background: color-mix(in srgb, var(--danger-ink) 14%, transparent); }

.rc-channels { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.ch-chip {
  padding: 4px 9px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--accent);
  background: var(--soft);
}
.ch-chip em { font-style: normal; margin-left: 5px; opacity: 0.8; }
.ch-chip.muted { color: var(--muted); background: var(--track); }
.conn-chip { font-size: 11.5px; color: var(--text-secondary); }

.rc-metrics {
  display: grid;
  grid-template-columns: 1.2fr 0.85fr 1fr;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}
.rc-metrics > div { min-width: 0; }
.rc-metrics span { display: block; font-size: 10.5px; color: var(--muted); margin-bottom: 2px; }
.rc-metrics strong {
  display: block;
  font-size: 12px;
  font-weight: 650;
  color: var(--text-main);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 1080px) {
  .route-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 820px) {
  .ibc-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 18px; padding: 18px 0; }
  .ibc-stats > div:nth-child(odd) { border: none; }
  .relayer-grid { grid-template-columns: minmax(0, 1fr); padding: 14px 16px 18px; }
}
@media (max-width: 640px) {
  .ibc-picker { padding: 16px; }
  .topo-head { padding: 14px 16px; }
  .route-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
