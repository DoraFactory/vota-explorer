<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue';
import { Icon } from '@iconify/vue';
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
  <section class="mt-5 mb-4 bg-base-100 shadow rounded p-4">
    <h2 class="card-title mb-4">{{ $t(kind === 'account' ? 'account.transactions' : 'explorer.staking_activity') }}</h2>
    <div v-if="txs.length" class="overflow-x-auto">
      <table class="table w-full text-sm">
        <thead>
          <tr>
            <th class="py-3">{{ $t('account.height') }}</th>
            <th class="py-3">{{ $t('account.hash') }}</th>
            <th class="py-3">{{ $t('account.messages') }}</th>
            <th class="py-3">{{ $t('account.time') }}</th>
          </tr>
        </thead>
        <tbody class="text-sm">
          <tr v-for="v in txs" :key="v.txhash">
            <td class="text-sm py-3">
              <RouterLink :to="`/${chain}/block/${v.height}`" class="text-primary dark:invert">{{
                v.height
              }}</RouterLink>
            </td>
            <td class="truncate py-3" style="max-width: 200px">
              <RouterLink :to="`/${chain}/tx/${v.txhash}`" class="text-primary dark:invert">
                {{ v.txhash }}
              </RouterLink>
            </td>
            <td class="flex items-center py-3">
              <div class="mr-2">
                {{ format.messages(v.tx.body.messages) }}
              </div>
              <Icon
                v-if="v.code === 0"
                icon="mdi-check"
                class="text-success text-lg"
              />
              <Icon v-else icon="mdi-multiply" class="text-error text-lg" />
            </td>
            <td class="py-3">{{ format.toLocaleDate(v.timestamp) }} <span class=" text-xs">({{ format.toDay(v.timestamp, 'from') }})</span> </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div aria-live="polite">
      <p v-if="loading">{{ $t('explorer.tx_loading') }}</p>
      <p v-else-if="failed" class="text-error">{{ $t('explorer.history_error') }}</p>
      <p v-else-if="!txs.length">{{ $t('account.no_transactions') }}</p>
    </div>
    <button v-if="!loading && (failed || more)" class="btn btn-outline btn-sm mt-3" @click="load">
      {{ $t(failed ? 'staking.retry' : 'index.more') }}
    </button>
  </section>
</template>
