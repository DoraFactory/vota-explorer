<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import { useBlockchain } from '@/stores';
import { numberWithCommas } from '@/libs/utils';
import { Decimal } from '@cosmjs/math';
import type { Coin, Delegation } from '@/types';

const props = defineProps<{ chain: string; validator: string }>();
const blockchain = useBlockchain();
const displayPageSize = 10;
const ranked = shallowRef<Delegation[]>([]);
const officialNodes: Record<string, string> = {
  doravotatestnet: 'https://vota-testnet-rest.dorafactory.org',
  doravota: 'https://vota-rest.dorafactory.org',
};
const sharedRanking = (blockchain.endpoint.address || '').replace(/\/$/, '') === officialNodes[props.chain] &&
  (location.hostname.endsWith('.dorafactory.org') || location.hostname.endsWith('.vercel.app'));
let height = '';
const total = ref(0);
const visibleCount = ref(displayPageSize);
const rows = computed(() => sharedRanking ? ranked.value : ranked.value.slice(0, visibleCount.value));
let active = true;
onUnmounted(() => { active = false; });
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

// The staking endpoint pages by address. Finish the scan before showing the top ten.
async function loadRanking() {
  if (loading.value) return;
  loading.value = true;
  failed.value = false;
  const client = blockchain.rpc;
  const byAddress = new Map<string, Delegation>();
  const cursors = new Set<string>();
  let key: string | undefined;
  try {
    if (sharedRanking) {
      const query = new URLSearchParams({ network: props.chain, validator: props.validator, offset: String(ranked.value.length) });
      if (height) query.set('height', height);
      const response = await fetch('/api/delegators?' + query);
      if (!response.ok) throw new Error('Ranking unavailable');
      const page = await response.json();
      if (!active) return;
      if (!Array.isArray(page.rows) || (height && page.height !== height)) throw new Error('Invalid ranking page');
      const additions = page.rows.map((row: { address: string; amount: string; denom: string }) => ({
        delegation: { delegator_address: row.address, validator_address: props.validator, shares: '' },
        balance: { amount: row.amount, denom: row.denom },
      }));
      height = page.height;
      total.value = page.total;
      ranked.value = ranked.value.concat(additions);
      return;
    }
    do {
      const page = await client.getStakingValidatorsDelegations(props.validator, { limit: 1000, key });
      if (!active) return;
      for (const row of page.delegation_responses) {
        byAddress.set(row.delegation.delegator_address, row);
      }
      key = page.pagination?.next_key || undefined;
      if (key) {
        if (cursors.has(key)) throw Error('Repeated delegation page');
        cursors.add(key);
      }
    } while (key);
    ranked.value = Array.from(byAddress.values()).sort((a, b) => {
      const left = BigInt(a.balance.amount);
      const right = BigInt(b.balance.amount);
      if (left !== right) return left > right ? -1 : 1;
      return a.delegation.delegator_address.localeCompare(b.delegation.delegator_address);
    });
    total.value = ranked.value.length;
  } catch {
    if (active) failed.value = true;
  } finally {
    if (active) loading.value = false;
  }
}
function showMore() {
  if (sharedRanking) loadRanking();
  else visibleCount.value += displayPageSize;
}
onMounted(loadRanking);
</script>

<template>
  <section aria-labelledby="validator-delegators" class="mt-5 bg-base-100 shadow rounded p-4">
    <h2 id="validator-delegators" class="text-lg mb-4 font-semibold">{{ $t('staking.delegators') }}</h2>
    <table v-if="rows.length" class="table w-full">
      <thead>
        <tr>
          <th scope="col">{{ $t('account.address') }}</th>
          <th scope="col" aria-sort="descending" class="text-right">{{ $t('staking.delegated_amount') }} <span aria-hidden="true">↓</span></th>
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
    <button v-if="failed" type="button" class="btn btn-outline btn-sm mt-3" @click="loadRanking">
      {{ $t('staking.retry') }}
    </button>
    <button v-else-if="!loading && rows.length < total" type="button" class="btn btn-outline btn-sm mt-3" @click="showMore">
      {{ $t('index.more') }}
    </button>
  </section>
</template>
