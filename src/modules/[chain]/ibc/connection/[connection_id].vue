<script lang="ts" setup>
import { durationLabel } from '@/components/explorer/duration';
import { useI18n } from 'vue-i18n';
import { useBaseStore, useBlockchain, useFormatter } from '@/stores';
import { type Connection, type ClientState, type Channel, PageRequest, type TxResponse, type PaginatedTxs } from '@/types';
import { computed, onMounted } from 'vue';
import { ref } from 'vue';
import { useIBCModule } from '../connStore';
import PaginationBar from '@/components/PaginationBar.vue';
import { Icon } from '@iconify/vue';

const props = defineProps(['chain', 'connection_id']);
const chainStore = useBlockchain();
const baseStore = useBaseStore();
const format = useFormatter();
const { locale } = useI18n();
const ibcStore = useIBCModule()
const conn = ref({} as Connection);
const clientState = ref({} as { client_id: string; client_state: ClientState });
const channels = ref([] as Channel[]);

const connId = computed(() => {
  return props.connection_id || 0
})

const loading = ref(false)
const txs = ref({} as PaginatedTxs)
const direction = ref('')
const channel_id = ref('')
const port_id = ref('')
const page = ref(new PageRequest())
page.value.limit = 5

onMounted(() => {
  if (connId.value) {
    chainStore.rpc.getIBCConnectionsById(connId.value).then((x) => {
      conn.value = x.connection;
    });
    chainStore.rpc
      .getIBCConnectionsClientState(connId.value)
      .then((x) => {
        clientState.value = x.identified_client_state;
      });
    chainStore.rpc.getIBCConnectionsChannels(connId.value).then((x) => {
      channels.value = x.channels;
    });
  }
});

function loadChannel(channel: string, port: string) {
  chainStore.rpc.getIBCChannelNextSequence(channel, port).then((x) => {
    console.log(x);
  });
}

function pageload(pageNum: number) {
  if (direction.value === 'In') {
    fetchSendingTxs(channel_id.value, port_id.value, pageNum -1)
  } else {
    fetchSendingTxs(channel_id.value, port_id.value, pageNum -1)
  }

}

function fetchSendingTxs(channel: string, port: string, pageNum = 0) {

  page.value.setPage(pageNum)
  loading.value = true
  direction.value = 'Out'
  channel_id.value = channel
  port_id.value = port
  txs.value = {} as PaginatedTxs
  chainStore.rpc.getTxs(`?order_by=2&query=${encodeURIComponent(`send_packet.packet_src_channel='${channel}' AND send_packet.packet_src_port='${port}'`)}`, {}, page.value).then(res => {
    txs.value = res
  })
    .finally(() => loading.value = false)
}
function fetchRecevingTxs(channel: string, port: string, pageNum = 0) {
  page.value.setPage(pageNum)
  loading.value = true
  direction.value = 'In'
  channel_id.value = channel
  port_id.value = port
  txs.value = {} as PaginatedTxs
  chainStore.rpc.getTxs(`?order_by=2&query=${encodeURIComponent(`recv_packet.packet_dst_channel='${channel}' AND recv_packet.packet_dst_port='${port}'`)}`, {}, page.value).then(res => {
    txs.value = res
  })
    .finally(() => loading.value = false)
}

function color(v: string) {
  if (v && v.indexOf('_OPEN') > -1) {
    return 'success';
  }
  return 'warning';
}
function displayHeight(value?: ClientState['latest_height']) {
  return value ? value.revision_number + '-' + value.revision_height : '—';
}
</script>
<template>
  <div class="">
    <div class="v-card ibc-route mb-5">
      <div>
        <strong>{{ baseStore.latest?.block?.header?.chain_id }}</strong>
        <span>{{ conn.client_id }}</span><span>{{ props.connection_id }}</span>
      </div>
      <div class="route-state" :class="{ 'text-success': conn.state?.indexOf('_OPEN') > -1 }">
        <svg viewBox="0 0 80 28" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
          <path d="M5 9h70l-7-7M75 19H5l7 7" />
        </svg>
        {{ conn.state?.replace('STATE_', '') }}
      </div>
      <div>
        <strong>{{ clientState.client_state?.chain_id }}</strong>
        <span>{{ conn.counterparty?.connection_id }}</span><span>{{ clientState.client_id }}</span>
      </div>
    </div>

    <div class="bg-base-100 px-4 pt-3 pb-4 rounded mb-4 shadow">
      <h2 class="card-title mb-4 flex-wrap break-all">{{ $t('ibc.title_2') }}<span class="text-xs text-secondary font-normal">{{
        clientState.client_state?.['@type'] }}</span></h2>
      <div class="overflow-x-auto grid grid-cols-1 md:grid-cols-2 gap-4">
        <table class="table table-sm">
          <thead class="bg-base-200">
            <tr>
              <td colspan="3">{{ $t('ibc.trust_parameters') }}</td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="w-52">{{ $t('ibc.trust_level') }}:</td>
              <td>
                {{ clientState.client_state?.trust_level?.numerator }}/{{
                  clientState.client_state?.trust_level?.denominator
                }}
              </td>
            </tr>
            <tr>
              <td class="w-52">{{ $t('ibc.trusting_period') }}:</td>
              <td>{{ durationLabel(clientState.client_state?.trusting_period, locale) }}</td>
            </tr>
            <tr>
              <td class="w-52">{{ $t('ibc.unbonding_period') }}:</td>
              <td>{{ durationLabel(clientState.client_state?.unbonding_period, locale) }}</td>
            </tr>
            <tr>
              <td class="w-52">{{ $t('ibc.max_clock_drift') }}:</td>
              <td>{{ durationLabel(clientState.client_state?.max_clock_drift, locale) }}</td>
            </tr>
            <tr>
              <td class="w-52">{{ $t('ibc.frozen_height') }}:</td>
              <td>{{ displayHeight(clientState.client_state?.frozen_height) }}</td>
            </tr>
            <tr>
              <td class="w-52">{{ $t('ibc.latest_height') }}:</td>
              <td>{{ displayHeight(clientState.client_state?.latest_height) }}</td>
            </tr>
          </tbody>
        </table>
        <table class="table table-sm text-sm w-full">
          <thead class="bg-base-200">
            <tr>
              <td colspan="2">{{ $t('ibc.upgrade_parameters') }}</td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colspan="2">
                <div class="flex justify-between"><span>{{ $t('ibc.allow_update_after_expiry') }}:</span> <span>{{
                  clientState.client_state?.allow_update_after_expiry }}</span></div>
              </td>
            </tr>
            <tr>
              <td colspan="2">
                <div class="flex justify-between"><span>{{ $t('ibc.allow_update_after_misbehaviour') }}: </span> <span>{{
                  clientState.client_state?.allow_update_after_misbehaviour }}</span></div>
              </td>
            </tr>
            <tr>
              <td class="w-52">{{ $t('ibc.upgrade_path') }}:</td>
              <td class="text-right">{{ clientState.client_state?.upgrade_path?.join(', ') }}</td>
            </tr>
          </tbody>
        </table>

      </div>
    </div>
    <div class="bg-base-100 px-4 pt-3 pb-4 rounded mb-4 shadow overflow-hidden">
      <h2 class="card-title">{{ $t('ibc.channels') }}</h2>
      <div class="overflow-auto">
        <table class="table w-full mt-4">
          <thead>
            <tr>
              <th>{{ $t('ibc.txs') }}</th>
              <th style="position: relative; z-index: 2">{{ $t('ibc.channel_id') }}</th>
              <th>{{ $t('ibc.port_id') }}</th>
              <th>{{ $t('ibc.state') }}</th>
              <th>{{ $t('ibc.counterparty') }}</th>
              <th>{{ $t('ibc.hops') }}</th>
              <th>{{ $t('ibc.version') }}</th>
              <th>{{ $t('ibc.ordering') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="v in ibcStore.registryChannels">
              <td>
                <div class="flex gap-1">
                  <button class="btn btn-xs"
                    @click="fetchSendingTxs(v[ibcStore.sourceField].channel_id, v[ibcStore.sourceField].port_id)"
                    :disabled="loading">
                    <span v-if="loading" class="loading loading-spinner loading-sm"></span>
                    {{ $t('ibc.btn_out') }}
                  </button>
                  <button class="btn btn-xs"
                    @click="fetchRecevingTxs(v[ibcStore.sourceField].channel_id, v[ibcStore.sourceField].port_id)"
                    :disabled="loading">
                    <span v-if="loading" class="loading loading-spinner loading-sm"></span>
                    {{ $t('ibc.btn_in') }}
                  </button>
                </div>
              </td>
              <td>
                <a href="#">{{
                  v[ibcStore.sourceField].channel_id
                }}</a>
              </td>
              <td>{{ v[ibcStore.sourceField].port_id }}</td>
            </tr>
            <tr v-for="v in channels">
              <td>
                <div class="flex gap-1">
                  <button class="btn btn-xs" @click="fetchSendingTxs(v.channel_id, v.port_id)" :disabled="loading">
                    <span v-if="loading" class="loading loading-spinner loading-sm"></span>
                    {{ $t('ibc.btn_out') }}
                  </button>
                  <button class="btn btn-xs" @click="fetchRecevingTxs(v.channel_id, v.port_id)" :disabled="loading">
                    <span v-if="loading" class="loading loading-spinner loading-sm"></span>
                    {{ $t('ibc.btn_in') }}
                  </button>
                </div>
              </td>
              <td>
                <a href="#" @click="loadChannel(v.channel_id, v.port_id)">{{
                  v.channel_id
                }}</a>
              </td>
              <td>{{ v.port_id }}</td>
              <td>
                <div class="text-xs truncate relative py-2 px-4 rounded-full w-fit" :class="`text-${color(v.state)}`">
                  <span class="inset-x-0 inset-y-0 opacity-10 absolute" :class="`bg-${color(v.state)}`"></span>
                  {{ v.state }}
                </div>
              </td>
              <td>
                {{ v.counterparty?.port_id }}/{{ v.counterparty?.channel_id }}
              </td>
              <td>{{ v.connection_hops.join(', ') }}</td>
              <td>{{ v.version }}</td>
              <td>{{ v.ordering }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <div v-if="channel_id">
      <h3 class=" card-title capitalize">Transactions ({{ channel_id }} {{ port_id }} {{ direction }}) </h3>
      <table class="table">
        <thead>
          <tr>
            <td> {{ $t('ibc.height') }}</td>
            <td>{{ $t('ibc.txhash') }}</td>
            <td> {{ $t('ibc.messages') }}</td>
            <td>{{ $t('ibc.time') }}</td>
          </tr>
        </thead>
        <tbody>
          <tr v-for="resp in txs?.tx_responses">
            <td>{{ resp.height }}</td>
            <td>
              <div class="text-xs truncate text-primary dark:invert">
                <RouterLink :to="`/${chainStore.chainName}/tx/${resp.txhash}`">{{ resp.txhash }}</RouterLink>
              </div>
            </td>
            <td>
              <div class="flex">
                {{ format.messages(resp.tx.body.messages) }}
                <Icon v-if="resp.code === 0" icon="mdi-check" class="text-success text-lg" />
                <Icon v-else icon="mdi-multiply" class="text-error text-lg" />
              </div>
            </td>
            <td>{{ format.toLocaleDate(resp.timestamp) }}</td>
          </tr>
        </tbody>
      </table>
      <PaginationBar :limit="page.limit" :total="txs.pagination?.total" :callback="pageload" />
    </div>
  </div>
</template>

<style scoped>
.ibc-route {
  display:grid; grid-template-columns:minmax(0,1fr) auto minmax(0,1fr); align-items:center;
  gap:20px; padding:32px 18px; text-align:center; font-size:13px;
  color:var(--text-secondary); overflow-wrap:anywhere;
  background:radial-gradient(ellipse at 50% 140%,var(--soft),transparent 70%), var(--surface);
}
.ibc-route strong { display:block; font-size:26px; font-weight:720; letter-spacing:-.03em; color:var(--text-main); }
.ibc-route span { display:inline-block; max-width:100%; }
.ibc-route span+span::before { content:'·'; margin:0 6px; }
.route-state { display:grid; place-items:center; gap:8px; font-weight:700; font-size:12px; letter-spacing:.04em; }
.route-state svg { width:76px; }
.route-state.text-success { color:var(--green); }
.table-sm thead td { background:var(--bg-active); border-radius:10px; }
@media (max-width:760px) {
  .ibc-route { gap:6px; padding:22px 10px; font-size:11px; }
  .ibc-route span+span::before { content:none; }
  .table-sm td:first-child { width:46%; }
  .table-sm td { white-space:normal; overflow-wrap:anywhere; }
  .ibc-route strong { font-size:clamp(15px,4.7vw,21px); margin-bottom:5px; }
  .ibc-route span { display:block; font-size:11px; }
  .route-state { font-size:10px; gap:6px; }
  .route-state svg { width:36px; }
}
.vota-page .table-sm td { padding:14px 12px; }
.table-sm td:first-child { color:var(--text-secondary); }
.table-sm td:not(:first-child) { text-align:right; }
.table-sm thead td { font-weight:500; text-align:left; }
</style>
