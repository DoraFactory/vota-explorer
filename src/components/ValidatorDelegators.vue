<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useBlockchain } from '@/stores';
import { numberWithCommas } from '@/libs/utils';
import { Decimal } from '@cosmjs/math';
import type { Coin, Delegation } from '@/types';

const props = defineProps<{ chain: string; validator: string }>();
const blockchain = useBlockchain();
const rows = ref<Delegation[]>([]);
const nextKey = ref<string>();
const loading = ref(false);
const failed = ref(false);

function displayBalance({ amount, denom }: Coin) {
  const asset = blockchain.current?.assets.find(asset => asset.base === denom);
  const unit = asset?.denom_units.find(unit => unit.denom.toLowerCase() === asset.display.toLowerCase());
  // Show sub-millionth balances in base units so they stay legible.
  if (!asset || !unit || amount.length <= unit.exponent - 6) return `${numberWithCommas(amount)} ${denom}`;
  const value = Decimal.fromAtomics(amount, unit.exponent).toString();
  return `${numberWithCommas(value)} ${asset.symbol}`;
}

async function loadPage() {
  if (loading.value) return;
  loading.value = true;
  failed.value = false;
  try {
    const page = await blockchain.rpc.getStakingValidatorsDelegations(props.validator, {
      limit: 10,
      key: nextKey.value,
    });
    const seen = new Set(rows.value.map(row => row.delegation.delegator_address));
    rows.value.push(...page.delegation_responses.filter(row => !seen.has(row.delegation.delegator_address)));
    nextKey.value = page.pagination?.next_key || undefined;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(loadPage);
</script>

<template>
  <section aria-labelledby="validator-delegators" class="mt-5 bg-base-100 shadow rounded p-4">
    <h2 id="validator-delegators" class="text-lg mb-4 font-semibold">{{ $t('staking.delegators') }}</h2>
    <table v-if="rows.length" class="table w-full">
      <thead>
        <tr>
          <th scope="col">{{ $t('account.address') }}</th>
          <th scope="col" class="text-right">{{ $t('staking.delegated_amount') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.delegation.delegator_address">
          <td class="whitespace-normal break-all">
            <RouterLink class="font-mono text-primary" :to="`/${chain}/account/${row.delegation.delegator_address}`">
              {{ row.delegation.delegator_address }}
            </RouterLink>
          </td>
          <td class="text-right tabular-nums">{{ displayBalance(row.balance) }}</td>
        </tr>
      </tbody>
    </table>
    <div aria-live="polite" class="text-sm">
      <p v-if="loading">{{ $t('staking.loading_delegators') }}</p>
      <p v-else-if="failed" class="text-error">{{ $t('staking.delegators_error') }}</p>
      <p v-else-if="!rows.length">{{ $t('staking.no_delegators') }}</p>
    </div>
    <button v-if="failed || nextKey" type="button" class="btn btn-outline btn-sm mt-3" :disabled="loading" @click="loadPage">
      {{ failed ? $t('staking.retry') : $t('index.more') }}
    </button>
  </section>
</template>
