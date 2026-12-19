<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { durationLabel } from '@/components/explorer/duration';
import Glyph from '@/components/explorer/Glyph.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import { useBaseStore, useBlockchain, useFormatter } from '@/stores';
import { PageRequest, type Channel, type ClientState, type Connection, type PaginatedTxs } from '@/types';
import { peerMeta, useIBCModule } from '../connStore';

const props = defineProps(['chain', 'connection_id']);
const chainStore = useBlockchain();
const baseStore = useBaseStore();
const format = useFormatter();
const { locale } = useI18n();
const ibcStore = useIBCModule();

const conn = ref({} as Connection);
const clientState = ref({} as { client_id: string; client_state: ClientState });
const clientStatus = ref('');
const channels = ref([] as Channel[]);

const connId = computed(() => String(props.connection_id || ''));
const peer = computed(() => peerMeta(clientState.value?.client_state?.chain_id));
const resolvedStatus = computed(() => {
  return clientStatus.value || (conn.value.client_id ? ibcStore.clientStatuses[conn.value.client_id] : '') || '';
});
const activeRelayers = computed(() => {
  return conn.value.client_id ? ibcStore.relayersByClient[conn.value.client_id] || [] : [];
});

const loadingTxs = ref(false);
const txs = ref({} as PaginatedTxs);
const direction = ref<'Out' | 'In' | ''>('');
const channel_id = ref('');
const port_id = ref('');
const page = ref(new PageRequest());
page.value.limit = 10;

onMounted(() => {
  if (!connId.value) return;
  chainStore.rpc.getIBCConnectionsById(connId.value).then((x) => {
    conn.value = x.connection;
    if (x.connection?.client_id && x.connection.client_id !== '09-localhost') {
      chainStore.rpc
        .getIBCClientStatus(x.connection.client_id)
        .then((st) => { clientStatus.value = st?.status || ''; })
        .catch(() => {});
    }
  });
  chainStore.rpc.getIBCConnectionsClientState(connId.value).then((x) => {
    clientState.value = x.identified_client_state;
  });
  chainStore.rpc.getIBCConnectionsChannels(connId.value).then((x) => {
    channels.value = x.channels || [];
  });
});

function metricFor(ch: Channel) {
  return ibcStore.channelMetrics[`${ch.port_id}/${ch.channel_id}`];
}

function escrowDisplay(ch: Channel) {
  const m = metricFor(ch);
  if (!m?.escrowBalances?.length) return '—';
  return format.formatTokens(m.escrowBalances, true, '0,0.[00]') || '—';
}

function pageload(pageNum: number) {
  if (direction.value === 'In') {
    fetchReceivingTxs(channel_id.value, port_id.value, pageNum - 1);
  } else if (direction.value === 'Out') {
    fetchSendingTxs(channel_id.value, port_id.value, pageNum - 1);
  }
}

function fetchSendingTxs(channel: string, port: string, pageNum = 0) {
  page.value.setPage(pageNum);
  loadingTxs.value = true;
  direction.value = 'Out';
  channel_id.value = channel;
  port_id.value = port;
  txs.value = {} as PaginatedTxs;
  chainStore.rpc
    .getTxs(
      `?order_by=2&query=${encodeURIComponent(`send_packet.packet_src_channel='${channel}' AND send_packet.packet_src_port='${port}'`)}`,
      {},
      page.value
    )
    .then((res) => { txs.value = res; })
    .finally(() => { loadingTxs.value = false; });
}

function fetchReceivingTxs(channel: string, port: string, pageNum = 0) {
  page.value.setPage(pageNum);
  loadingTxs.value = true;
  direction.value = 'In';
  channel_id.value = channel;
  port_id.value = port;
  txs.value = {} as PaginatedTxs;
  chainStore.rpc
    .getTxs(
      `?order_by=2&query=${encodeURIComponent(`recv_packet.packet_dst_channel='${channel}' AND recv_packet.packet_dst_port='${port}'`)}`,
      {},
      page.value
    )
    .then((res) => { txs.value = res; })
    .finally(() => { loadingTxs.value = false; });
}

function displayHeight(value?: ClientState['latest_height']) {
  if (!value) return '—';
  return `${value.revision_number}-${Number(value.revision_height || 0).toLocaleString()}`;
}

function formatState(state?: string) {
  return (state || '').replace('STATE_', '') || '—';
}

function formatOrdering(order?: string) {
  return (order || '').replace('ORDER_', '') || '—';
}

function shorten(text: string, head = 12, tail = 8) {
  if (!text || text.length <= head + tail + 3) return text;
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
}
</script>

<template>
  <div class="ibc-detail">
    <!-- Route Hero Banner -->
    <section class="v-card ibc-route-hero">
      <div class="endpoint">
        <span class="ep-badge local">DV</span>
        <div class="ep-info">
          <strong>Dora Vota</strong>
          <span class="ep-chain font-mono">{{ baseStore.latest?.block?.header?.chain_id || chain }}</span>
          <div class="ep-ids font-mono">
            <span>{{ props.connection_id }}</span>
            <span v-if="conn.client_id">· {{ conn.client_id }}</span>
          </div>
        </div>
      </div>

      <div class="bridge-mid">
        <div class="bridge-pills">
          <span class="state-pill" :class="conn.state?.includes('_OPEN') ? 'open' : 'pending'">
            <i></i>{{ formatState(conn.state) }}
          </span>
          <span v-if="resolvedStatus" class="state-pill" :class="resolvedStatus.toLowerCase()">
            <i></i>
            {{
              resolvedStatus === 'Active'
                ? $t('ibc.status_active')
                : resolvedStatus === 'Expired'
                  ? $t('ibc.status_expired')
                  : resolvedStatus
            }}
          </span>
        </div>
        <svg viewBox="0 0 120 26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 9h108l-7-6M114 17H6l7 6" />
        </svg>
        <RouterLink
          v-if="activeRelayers.length"
          :to="`/${chain}/account/${activeRelayers[0].address}`"
          class="bridge-relayer"
          :title="activeRelayers[0].memo || activeRelayers[0].address"
        >
          {{ $t('ibc.relayer_label') }}: <strong>{{ activeRelayers[0].operator || shorten(activeRelayers[0].address, 8, 6) }}</strong>
        </RouterLink>
      </div>

      <div class="endpoint right">
        <div class="ep-info">
          <strong>{{ peer.name }}</strong>
          <span class="ep-chain font-mono">{{ clientState.client_state?.chain_id || '—' }}</span>
          <div class="ep-ids font-mono">
            <span>{{ conn.counterparty?.connection_id || '—' }}</span>
            <span v-if="conn.counterparty?.client_id">· {{ conn.counterparty.client_id }}</span>
          </div>
        </div>
        <span class="ep-badge" :style="{ background: `color-mix(in srgb, ${peer.color} 18%, var(--bg-active))`, color: peer.color, borderColor: `color-mix(in srgb, ${peer.color} 36%, transparent)` }">
          {{ peer.short.slice(0, 2) }}
        </span>
      </div>
    </section>

    <!-- Channels Table -->
    <section class="v-card overflow-hidden">
      <header class="v-card-head sec-head">
        <div class="head-left">
          <h3><Glyph name="layers" />{{ $t('ibc.channels') }}</h3>
          <span class="count-pill">{{ channels.length }}</span>
        </div>
      </header>

      <div v-if="channels.length" class="overflow-x-auto">
        <table class="table ibc-chan-table w-full">
          <thead>
            <tr>
              <th>{{ $t('ibc.channel_id') }}</th>
              <th>{{ $t('ibc.port_id') }}</th>
              <th>{{ $t('ibc.state') }}</th>
              <th class="text-right">{{ $t('ibc.escrow_balance') }}</th>
              <th class="text-right">{{ $t('ibc.packets_sent') }}</th>
              <th>{{ $t('ibc.version') }} / {{ $t('ibc.ordering') }}</th>
              <th class="text-right">{{ $t('ibc.txs') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="v in channels" :key="`${v.port_id}/${v.channel_id}`">
              <td :data-label="$t('ibc.channel_id')">
                <div class="chan-pair font-mono">
                  <strong>{{ v.channel_id }}</strong>
                  <span>⇄ {{ v.counterparty?.channel_id || '—' }}</span>
                </div>
              </td>
              <td :data-label="$t('ibc.port_id')" class="port-cell font-mono" :title="v.port_id">
                {{ shorten(v.port_id, 14, 8) }}
              </td>
              <td :data-label="$t('ibc.state')">
                <span class="state-pill" :class="v.state?.includes('_OPEN') ? 'open' : 'pending'">
                  <i></i>{{ formatState(v.state) }}
                </span>
              </td>
              <td :data-label="$t('ibc.escrow_balance')" class="text-right">
                <RouterLink
                  v-if="metricFor(v)?.escrowAddress"
                  :to="`/${chain}/account/${metricFor(v)!.escrowAddress}`"
                  class="escrow-link"
                  :title="metricFor(v)!.escrowAddress"
                >
                  {{ escrowDisplay(v) }}
                </RouterLink>
                <span v-else class="text-secondary">—</span>
              </td>
              <td :data-label="$t('ibc.packets_sent')" class="text-right font-mono">
                {{ metricFor(v)?.packetsSent != null ? metricFor(v)!.packetsSent!.toLocaleString() : '—' }}
              </td>
              <td :data-label="$t('ibc.version')" class="ver-cell">
                <span class="meta-pill">{{ v.version || '—' }}</span>
                <span class="meta-pill muted">{{ formatOrdering(v.ordering) }}</span>
              </td>
              <td :data-label="$t('ibc.txs')" class="text-right">
                <div class="tx-btns">
                  <button
                    type="button"
                    class="btn btn-outline btn-xs"
                    :class="{ active: channel_id === v.channel_id && direction === 'Out' }"
                    :disabled="loadingTxs"
                    @click="fetchSendingTxs(v.channel_id, v.port_id)"
                  >
                    {{ $t('ibc.btn_out') }} ↗
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline btn-xs"
                    :class="{ active: channel_id === v.channel_id && direction === 'In' }"
                    :disabled="loadingTxs"
                    @click="fetchReceivingTxs(v.channel_id, v.port_id)"
                  >
                    {{ $t('ibc.btn_in') }} ↙
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty-inset">
        {{ $t('ibc.no_channels') }}
      </div>
    </section>

    <!-- Channel Packet Transactions -->
    <section v-if="channel_id" class="v-card overflow-hidden">
      <header class="v-card-head sec-head">
        <div class="head-left">
          <h3><Glyph name="activity" />{{ $t('account.transactions') }}</h3>
          <span class="count-pill font-mono">{{ channel_id }} · {{ direction }}</span>
        </div>
      </header>

      <div v-if="loadingTxs" class="empty-inset">{{ $t('explorer.tx_loading') }}</div>
      <div v-else-if="txs?.tx_responses?.length" class="overflow-x-auto">
        <table class="table ibc-tx-table w-full">
          <thead>
            <tr>
              <th>{{ $t('ibc.height') }}</th>
              <th>{{ $t('ibc.txhash') }}</th>
              <th>{{ $t('ibc.messages') }}</th>
              <th class="text-right">{{ $t('ibc.time') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="resp in txs.tx_responses" :key="resp.txhash">
              <td :data-label="$t('ibc.height')">
                <RouterLink :to="`/${chainStore.chainName}/block/${resp.height}`" class="tx-link font-mono">
                  #{{ Number(resp.height).toLocaleString() }}
                </RouterLink>
              </td>
              <td :data-label="$t('ibc.txhash')">
                <RouterLink :to="`/${chainStore.chainName}/tx/${resp.txhash}`" class="tx-link font-mono" :title="resp.txhash">
                  {{ shorten(resp.txhash, 14, 10) }}
                </RouterLink>
              </td>
              <td :data-label="$t('ibc.messages')">
                <div class="msg-cell">
                  <span class="tx-status-dot" :class="resp.code === 0 ? 'ok' : 'err'">
                    <Glyph :name="resp.code === 0 ? 'check' : 'close'" />
                  </span>
                  <span>{{ format.messages(resp.tx?.body?.messages) }}</span>
                </div>
              </td>
              <td :data-label="$t('ibc.time')" class="text-right text-secondary text-sm">
                {{ format.toLocaleDate(resp.timestamp) }}
              </td>
            </tr>
          </tbody>
        </table>
        <PaginationBar :limit="page.limit" :total="txs.pagination?.total" :callback="pageload" />
      </div>
      <div v-else class="empty-inset">{{ $t('ibc.no_txs') }}</div>
    </section>

    <!-- Collapsible IBC Light Client Parameters -->
    <details class="v-card client-fold">
      <summary class="fold-summary">
        <span class="fold-title">
          <Glyph name="shield" />{{ $t('ibc.title_2') }}
          <span v-if="clientState.client_state?.['@type']" class="client-type font-mono">
            {{ clientState.client_state['@type'] }}
          </span>
        </span>
        <Glyph name="down" class="fold-chevron" />
      </summary>
      <div class="client-grid">
        <div class="param-panel">
          <h4>{{ $t('ibc.trust_parameters') }}</h4>
          <dl>
            <div>
              <dt>{{ $t('ibc.trust_level') }}</dt>
              <dd>{{ clientState.client_state?.trust_level?.numerator }}/{{ clientState.client_state?.trust_level?.denominator }}</dd>
            </div>
            <div>
              <dt>{{ $t('ibc.trusting_period') }}</dt>
              <dd>{{ durationLabel(clientState.client_state?.trusting_period, locale) }}</dd>
            </div>
            <div>
              <dt>{{ $t('ibc.unbonding_period') }}</dt>
              <dd>{{ durationLabel(clientState.client_state?.unbonding_period, locale) }}</dd>
            </div>
            <div>
              <dt>{{ $t('ibc.max_clock_drift') }}</dt>
              <dd>{{ durationLabel(clientState.client_state?.max_clock_drift, locale) }}</dd>
            </div>
            <div>
              <dt>{{ $t('ibc.frozen_height') }}</dt>
              <dd class="font-mono">{{ displayHeight(clientState.client_state?.frozen_height) }}</dd>
            </div>
            <div>
              <dt>{{ $t('ibc.latest_height') }}</dt>
              <dd class="font-mono">{{ displayHeight(clientState.client_state?.latest_height) }}</dd>
            </div>
          </dl>
        </div>

        <div class="param-panel">
          <h4>{{ $t('ibc.upgrade_parameters') }}</h4>
          <dl>
            <div>
              <dt>{{ $t('ibc.allow_update_after_expiry') }}</dt>
              <dd>
                <span class="bool-pill" :class="{ yes: clientState.client_state?.allow_update_after_expiry }">
                  {{ String(clientState.client_state?.allow_update_after_expiry ?? '—') }}
                </span>
              </dd>
            </div>
            <div>
              <dt>{{ $t('ibc.allow_update_after_misbehaviour') }}</dt>
              <dd>
                <span class="bool-pill" :class="{ yes: clientState.client_state?.allow_update_after_misbehaviour }">
                  {{ String(clientState.client_state?.allow_update_after_misbehaviour ?? '—') }}
                </span>
              </dd>
            </div>
            <div>
              <dt>{{ $t('ibc.upgrade_path') }}</dt>
              <dd class="font-mono">{{ clientState.client_state?.upgrade_path?.join(', ') || '—' }}</dd>
            </div>
          </dl>
        </div>
      </div>
    </details>
  </div>
</template>

<style scoped>
.ibc-detail {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  font-variant-numeric: tabular-nums;
}

/* Route Hero */
.ibc-route-hero {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 20px;
  padding: 22px 26px;
  background:
    radial-gradient(ellipse at center, rgba(255, 135, 57, 0.06), transparent 62%),
    var(--surface);
}
.endpoint { display: flex; align-items: center; gap: 14px; min-width: 0; }
.endpoint.right { justify-content: flex-end; text-align: right; }
.ep-badge {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  font-size: 14px;
  font-weight: 760;
  border: 1px solid var(--stroke);
  flex: none;
}
.ep-badge.local {
  color: var(--accent);
  background: var(--soft);
  border-color: color-mix(in srgb, var(--accent) 30%, transparent);
}
.ep-info { min-width: 0; }
.ep-info strong { display: block; font-size: 18px; font-weight: 730; letter-spacing: -0.02em; }
.ep-chain { display: block; font-size: 12.5px; color: var(--accent); margin-top: 2px; }
.ep-ids { font-size: 12px; color: var(--text-secondary); margin-top: 4px; display: flex; gap: 6px; flex-wrap: wrap; }
.endpoint.right .ep-ids { justify-content: flex-end; }

.bridge-mid { display: flex; flex-direction: column; align-items: center; gap: 8px; color: var(--text-secondary); }
.bridge-mid svg { width: 104px; height: 22px; color: var(--accent); opacity: 0.85; }
.bridge-pills { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: center; }
.bridge-relayer {
  font-size: 11.5px;
  color: var(--text-secondary);
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--bg-active);
  border: 1px solid var(--stroke);
  white-space: nowrap;
}
.bridge-relayer strong { color: var(--accent); font-weight: 640; }
.bridge-relayer:hover { border-color: var(--accent); }

.state-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 650;
  white-space: nowrap;
  background: var(--raised);
  color: var(--text-secondary);
}
.state-pill i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.state-pill.open, .state-pill.active {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 14%, transparent);
}
.state-pill.pending {
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 14%, transparent);
}
.state-pill.expired {
  color: var(--muted);
  background: rgba(255, 255, 255, 0.06);
}
.state-pill.frozen {
  color: var(--danger-ink);
  background: color-mix(in srgb, var(--danger-ink) 14%, transparent);
}

/* Section Headers */
.sec-head {
  padding: 16px 22px;
  border-bottom: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.head-left { display: flex; align-items: center; gap: 10px; }
.head-left h3 { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 680; }
.head-left h3 svg { width: 18px; height: 18px; color: var(--accent); }
.count-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--bg-active);
  border: 1px solid var(--stroke);
}

/* Channels Table */
.chan-pair { display: flex; align-items: center; gap: 7px; font-size: 13px; white-space: nowrap; }
.chan-pair strong { color: var(--accent); font-weight: 680; }
.chan-pair span { color: var(--text-secondary); }
.port-cell { font-size: 12.5px; color: var(--text-secondary); }
.escrow-link { color: var(--text-main); font-weight: 620; }
.escrow-link:hover { color: var(--accent); text-decoration: underline; }
.ver-cell { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.meta-pill {
  padding: 2px 8px;
  border-radius: 7px;
  font-size: 11.5px;
  font-weight: 560;
  background: var(--bg-active);
  border: 1px solid var(--stroke);
  color: var(--text-main);
}
.meta-pill.muted { color: var(--text-secondary); }
.tx-btns { display: inline-flex; gap: 6px; }
.tx-btns .btn.active {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--soft);
}

/* Transactions */
.tx-link { color: var(--accent); font-size: 13px; font-weight: 620; }
.tx-link:hover { text-decoration: underline; }
.msg-cell { display: flex; align-items: center; gap: 8px; font-size: 13.5px; }
.tx-status-dot {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  flex: none;
}
.tx-status-dot svg { width: 12px; height: 12px; stroke-width: 2.5; }
.tx-status-dot.ok { color: var(--green); background: color-mix(in srgb, var(--green) 15%, transparent); }
.tx-status-dot.err { color: var(--danger-ink); background: color-mix(in srgb, var(--danger-ink) 15%, transparent); }

.empty-inset {
  margin: 18px 22px;
  padding: 22px 16px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--bg-active);
  color: var(--muted);
  font-size: 13.5px;
  text-align: center;
}

/* Collapsible Client Params */
.client-fold { overflow: hidden; }
.fold-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 22px;
  cursor: pointer;
  list-style: none;
}
.fold-summary::-webkit-details-marker { display: none; }
.fold-title { display: flex; align-items: center; gap: 9px; font-size: 15.5px; font-weight: 660; flex-wrap: wrap; }
.fold-title svg { width: 18px; height: 18px; color: var(--accent); }
.client-type { font-size: 12px; font-weight: 450; color: var(--muted); }
.fold-chevron { width: 17px; height: 17px; color: var(--text-secondary); transition: transform 0.2s var(--ease); flex: none; }
.client-fold[open] .fold-chevron { transform: rotate(180deg); }

.client-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  padding: 18px 22px 22px;
  border-top: 1px solid var(--line);
}
.param-panel {
  padding: 16px 18px;
  border-radius: 14px;
  background: var(--bg-active);
  border: 1px solid var(--line);
}
.param-panel h4 { font-size: 13px; font-weight: 660; color: var(--text-secondary); margin-bottom: 12px; }
.param-panel dl > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-top: 1px solid var(--line);
  font-size: 13px;
}
.param-panel dl > div:first-child { border-top: 0; padding-top: 0; }
.param-panel dt { color: var(--text-secondary); }
.param-panel dd { color: var(--text-main); font-weight: 600; text-align: right; }
.bool-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 620;
  background: var(--raised);
  color: var(--text-secondary);
}
.bool-pill.yes { color: var(--green); background: color-mix(in srgb, var(--green) 14%, transparent); }

@media (max-width: 820px) {
  .ibc-route-hero { grid-template-columns: minmax(0, 1fr); text-align: center; justify-items: center; }
  .endpoint, .endpoint.right { justify-content: center; text-align: center; flex-direction: column; }
  .endpoint.right { flex-direction: column-reverse; }
  .endpoint .ep-ids, .endpoint.right .ep-ids { justify-content: center; }
  .client-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
