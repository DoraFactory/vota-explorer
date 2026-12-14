<script lang="ts" setup>
import { ref, shallowRef, watch, onMounted, onUnmounted } from 'vue';
import { recentTransactions, type RecentTransaction } from '@/libs/recentTransactions';
import BlockFeed from '@/components/explorer/BlockFeed.vue';
import SegmentedControl from '@/components/explorer/SegmentedControl.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { useBlockFeed } from '@/components/explorer/useBlockFeed';
import { useBaseStore, useBlockchain, useFormatter } from '@/stores';

defineProps(['chain']);
const tab = ref('blocks');
const base = useBaseStore();
const format = useFormatter();
const network = useBlockchain();
const controls = ref<HTMLElement>();
const size = ref(10);
function fitPage() {
  if (!controls.value) return;
  const bottom = controls.value.getBoundingClientRect().bottom + window.scrollY;
  // Controls gap, table header and bottom gutter, then one 59px row per block.
  size.value = Math.max(6, Math.min(20, Math.floor((window.innerHeight - bottom - 76) / 59)));
}
onMounted(() => {
  fitPage();
  window.addEventListener('resize', fitPage);
});
onUnmounted(() => window.removeEventListener('resize', fitPage));
const { blocks, interval, syncing } = useBlockFeed(() => size.value);

const transactions = shallowRef<RecentTransaction[]>([]);
const partial = ref(false);
const failed = ref(false);
const loading = ref(false);
const retry = ref(0);
function retryHistory() {
  if (!base.currentChainId) void base.fetchLatest().catch(() => {});
  retry.value++;
}
watch([tab, () => network.chainName, () => network.current?.endpoints?.rpc?.[0]?.address,
  () => base.currentChainId, () => !base.currentChainId && base.blockStatus === 'unavailable', retry], ([active, , rpc, id], _, cleanup) => {
  transactions.value = [];
  partial.value = false;
  failed.value = false;
  loading.value = false;
  if (active !== 'transactions') return;
  if (!id || !rpc) {
    failed.value = !rpc || base.blockStatus === 'unavailable';
    loading.value = !failed.value;
    return;
  }
  const controller = new AbortController();
  async function refresh() {
    if (loading.value || document.hidden || !rpc) return;
    loading.value = true;
    failed.value = false;
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), 15000);
    const stop = () => timeout.abort();
    controller.signal.addEventListener('abort', stop);
    try {
      const result = await recentTransactions(rpc, Number(base.latest.block.header.height), timeout.signal);
      if (controller.signal.aborted) return;
      transactions.value = result.rows;
      partial.value = result.partial;
    } catch {
      if (!controller.signal.aborted) failed.value = true;
    } finally {
      clearTimeout(timer);
      controller.signal.removeEventListener('abort', stop);
      if (!controller.signal.aborted) loading.value = false;
    }
  }
  void refresh();
  const timer = setInterval(refresh, 30000);
  document.addEventListener('visibilitychange', refresh);
  cleanup(() => {
    controller.abort();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', refresh);
  });
});
</script>

<template>
  <div>
    <div ref="controls" class="block-controls">
      <SegmentedControl :aria-label="$t('module.blocks')">
        <button class="tab" :class="{ 'tab-active': tab === 'blocks' }"
          :aria-pressed="tab === 'blocks'" @click="tab = 'blocks'">{{ $t('block.recent') }}</button>
        <RouterLink class="tab" :to="`/${chain}/block/${Number(base.latest?.block?.header.height || 0) + 10000}`">
          {{ $t('block.future') }}
        </RouterLink>
        <button class="tab" :class="{ 'tab-active': tab === 'transactions' }"
          :aria-pressed="tab === 'transactions'" @click="tab = 'transactions'">{{ $t('account.transactions') }}</button>
      </SegmentedControl>
      <span class="interval" v-if="interval && tab === 'blocks'">
        <Glyph name="activity" />{{ $t('block.average_block_time') }} <strong>{{ interval }}s</strong>
      </span>
    </div>

    <section v-show="tab === 'blocks'" class="v-card overflow-hidden">
      <BlockFeed :syncing="syncing" :blocks="blocks" />
    </section>

    <section v-show="tab === 'transactions'" class="v-card recent-txs overflow-hidden">
      <table v-if="transactions.length" class="table w-full">
        <thead>
          <tr>
            <th>{{ $t('account.height') }}</th>
            <th>{{ $t('account.hash') }}</th>
            <th>{{ $t('account.messages') }}</th>
            <th>{{ $t('block.fees') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in transactions" :key="item.hash">
            <td :data-label="$t('account.height')">
              <RouterLink :to="`/${chain}/block/${item.height}`">{{ item.height }}</RouterLink>
            </td>
            <td :data-label="$t('account.hash')">
              <RouterLink class="hash" :title="item.hash" :to="`/${chain}/tx/${item.hash}`">{{ item.hash }}</RouterLink>
            </td>
            <td :data-label="$t('account.messages')">{{ item.tx ? format.messages(item.tx.body.messages) : '—' }}</td>
            <td :data-label="$t('block.fees')">{{ format.formatTokens(item.tx?.authInfo.fee?.amount) || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-else-if="!failed && !partial" class="p-8 text-center text-secondary" role="status">
        {{ $t(loading ? 'explorer.tx_loading' : 'account.no_transactions') }}
      </div>
      <p v-if="failed" class="tx-caption" role="alert">
        {{ $t('explorer.history_error') }}
        <button class="btn btn-sm" @click="retryHistory">{{ $t('market.retry') }}</button>
      </p>
      <p v-else-if="!loading || transactions.length" class="tx-caption">
        <Glyph name="clock" />{{ $t(partial ? 'block.partial_tx' : 'block.only_tx') }}
      </p>
    </section>
  </div>
</template>

<style scoped>
.block-controls, .interval, .tx-caption { display:flex; align-items:center; }
.block-controls { justify-content:space-between; gap:12px; margin-bottom:18px; }
.interval, .tx-caption { color:var(--text-secondary); font-size:13px; font-weight:500; gap:9px; }
.interval svg { color:var(--green); }
.interval strong { color:var(--text-main); font-size:16px; font-variant-numeric:tabular-nums; }
.recent-txs table { table-layout:fixed; }
.recent-txs th:nth-child(2) { width:42%; }
.recent-txs td { white-space:normal; overflow-wrap:anywhere; }
.recent-txs a { color:var(--accent); font-weight:650; }
.recent-txs a:hover { text-decoration:underline; }
.hash { display:block; white-space:nowrap; text-overflow:ellipsis; overflow:hidden; }
.tx-caption { background:var(--bg-active); padding:14px 20px; border-top:1px solid var(--line); }
.tx-caption svg { width:17px; flex:none; }
@media(max-width:760px) {
  .interval, .recent-txs thead { display:none; }
  .recent-txs :is(table,tbody,tr) { display:block; }
  .recent-txs tr { padding:12px 16px; }
  .recent-txs tr + tr { border-top:1px solid var(--line); }
  .recent-txs table td {
    display:grid; grid-template-columns:30% minmax(0,1fr); gap:8px;
    padding:5px 0; border:none; font-size:13px; text-align:right;
  }
  .recent-txs td::before { content:attr(data-label); color:var(--text-secondary); text-align:left; }
}
</style>

<route>
  {
    meta: {
      i18n: 'blocks',
      order: 5
    }
  }
</route>
