<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { useBlockchain, useFormatter } from '@/stores';
import { transactionHistory } from '@/libs/transactionHistory';
import type { TxResponse } from '@/types';

const props = defineProps<{ chain: string; address: string; kind: 'account' | 'validator' }>();
const blockchain = useBlockchain();
const format = useFormatter();
const txs = shallowRef<TxResponse[]>([]);
const more = ref(true);
const loading = ref(false);
const failed = ref(false);
let nextPage: ReturnType<typeof transactionHistory>;

async function load() {
  if (loading.value) return;
  loading.value = true;
  failed.value = false;
  try {
    nextPage ??= transactionHistory(blockchain.rpc, props.kind, props.address);
    const page = await nextPage();
    txs.value = txs.value.concat(page.rows);
    more.value = page.more;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(load);
</script>
<template>
  <section class="v-card tx-history mt-5 mb-5 overflow-hidden">
    <div class="v-card-head">
      <h2>{{ $t(kind === 'account' ? 'account.transactions' : 'explorer.staking_activity') }}</h2>
    </div>
    <div v-if="txs.length" class="overflow-x-auto">
      <table class="table tx-table w-full">
        <thead>
          <tr>
            <th>{{ $t('account.height') }}</th>
            <th>{{ $t('account.hash') }}</th>
            <th>{{ $t('account.messages') }}</th>
            <th class="text-right">{{ $t('account.time') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="v in txs" :key="v.txhash">
            <td :data-label="$t('account.height')">
              <RouterLink :to="`/${chain}/block/${v.height}`" class="tx-link font-semibold">
                {{ Number(v.height).toLocaleString('en-US') }}
              </RouterLink>
            </td>
            <td :data-label="$t('account.hash')" class="hash-cell">
              <RouterLink :to="`/${chain}/tx/${v.txhash}`" :title="v.txhash" class="tx-link font-mono hash-text">
                {{ v.txhash }}
              </RouterLink>
            </td>
            <td :data-label="$t('account.messages')">
              <span class="msg-cell">
                <span class="tx-badge" :class="v.code === 0 ? 'ok' : 'fail'" :aria-label="v.code === 0 ? 'Success' : 'Failed'">
                  <Glyph :name="v.code === 0 ? 'check' : 'close'" />
                </span>
                <span class="msg-text">{{ format.messages(v.tx.body.messages) }}</span>
              </span>
            </td>
            <td :data-label="$t('account.time')" class="text-right time-cell">
              <span>{{ format.toLocaleDate(v.timestamp) }}</span>
              <small>{{ format.toDay(v.timestamp, 'from') }}</small>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="loading || failed || !txs.length || more" class="tx-foot" aria-live="polite">
      <p v-if="loading" class="text-secondary">{{ $t('explorer.tx_loading') }}</p>
      <p v-else-if="failed" class="err-text">{{ $t('explorer.history_error') }}</p>
      <p v-else-if="!txs.length" class="text-secondary">{{ $t('account.no_transactions') }}</p>
      <button v-if="!loading && (failed || more)" type="button" class="btn btn-outline btn-sm" @click="load">
        {{ $t(failed ? 'staking.retry' : 'index.more') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.tx-table th:first-child,
.tx-table td:first-child {
  padding-left: 24px;
}
.tx-table th:last-child,
.tx-table td:last-child {
  padding-right: 24px;
}
.tx-link {
  color: var(--accent);
}
.tx-link:hover {
  text-decoration: underline;
}
.hash-cell {
  max-width: 240px;
}
.hash-text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}
.msg-cell {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.tx-badge {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: inline-grid;
  place-items: center;
  flex: none;
}
.tx-badge svg {
  width: 12px;
  height: 12px;
  stroke-width: 2.6;
}
.tx-badge.ok {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 14%, transparent);
}
.tx-badge.fail {
  color: var(--danger-ink);
  background: color-mix(in srgb, var(--danger-ink) 14%, transparent);
}
.time-cell {
  white-space: nowrap;
  font-size: 13px;
}
.time-cell small {
  display: block;
  font-size: 12px;
  color: var(--muted);
}
.tx-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 16px 24px;
  border-top: 1px solid var(--line);
  font-size: 13px;
}
.err-text {
  color: var(--danger-ink);
}
@media (max-width: 760px) {
  .tx-table thead {
    display: none;
  }
  .tx-table,
  .tx-table tbody,
  .tx-table tr {
    display: block;
  }
  .tx-table tr {
    padding: 12px 18px;
    border-top: 1px solid var(--line);
  }
  .tx-table td {
    display: grid;
    grid-template-columns: 32% minmax(0, 1fr);
    gap: 8px;
    padding: 5px 0 !important;
    border: none;
    text-align: right;
  }
  .tx-table td::before {
    content: attr(data-label);
    color: var(--text-secondary);
    text-align: left;
    font-size: 12px;
  }
  .hash-cell {
    max-width: none;
  }
  .msg-cell {
    justify-content: flex-end;
  }
  .tx-foot {
    padding: 14px 18px;
  }
}
</style>
