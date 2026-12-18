<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import { useBlockchain } from '@/stores';
import { displayCoin } from '@/libs/coinDisplay';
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

function displayBalance({ amount, denom }: Coin, pattern?: string) {
  const asset = blockchain.current?.assets.find(asset => asset.base === denom);
  const unit = asset?.denom_units.find(unit => unit.denom.toLowerCase() === asset.display.toLowerCase());
  return displayCoin(amount, denom, asset?.symbol || denom, unit?.exponent || 0, true, pattern);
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
  <section aria-labelledby="validator-delegators" class="v-card delegators-card mt-5 overflow-hidden">
    <div class="v-card-head">
      <h2 id="validator-delegators">
        {{ $t('staking.delegators') }}
        <span v-if="total > 0" class="count-pill">{{ total.toLocaleString() }}</span>
      </h2>
    </div>
    <div v-if="rows.length" class="overflow-x-auto">
      <table class="table delegators-table w-full">
        <thead>
          <tr>
            <th scope="col">{{ $t('account.address') }}</th>
            <th scope="col" aria-sort="descending" class="text-right">
              {{ $t('staking.delegated_amount') }} <span aria-hidden="true">↓</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.delegation.delegator_address">
            <td :data-label="$t('account.address')" class="addr-cell">
              <RouterLink class="font-mono addr-link" :to="`/${chain}/account/${row.delegation.delegator_address}`">
                {{ row.delegation.delegator_address }}
              </RouterLink>
            </td>
            <td
              :data-label="$t('staking.delegated_amount')"
              class="text-right amount-cell"
              :title="displayBalance(row.balance)"
            >
              {{ displayBalance(row.balance, '0,0.[00]') }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="loading || failed || !rows.length || rows.length < total" class="delegators-foot" aria-live="polite">
      <p v-if="loading" class="text-secondary">{{ $t('staking.loading_delegators') }}</p>
      <p v-else-if="failed" class="err-text">{{ $t('staking.delegators_error') }}</p>
      <p v-else-if="!rows.length" class="text-secondary">{{ $t('staking.no_delegators') }}</p>
      <button v-if="failed" type="button" class="btn btn-outline btn-sm" @click="loadRanking">
        {{ $t('staking.retry') }}
      </button>
      <button v-else-if="!loading && rows.length < total" type="button" class="btn btn-outline btn-sm" @click="showMore">
        {{ $t('index.more') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.count-pill {
  display: inline-flex;
  align-items: center;
  margin-left: 8px;
  padding: 2px 9px;
  border-radius: 99px;
  background: var(--raised);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  vertical-align: middle;
}
.delegators-table th:first-child,
.delegators-table td:first-child {
  padding-left: 24px;
}
.delegators-table th:last-child,
.delegators-table td:last-child {
  padding-right: 24px;
}
.addr-cell {
  white-space: normal;
  word-break: break-all;
}
.addr-link {
  color: var(--accent);
  font-size: 13px;
}
.addr-link:hover {
  text-decoration: underline;
}
.amount-cell {
  font-weight: 620;
  white-space: nowrap;
}
.delegators-foot {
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
  .delegators-table thead {
    display: none;
  }
  .delegators-table,
  .delegators-table tbody,
  .delegators-table tr {
    display: block;
  }
  .delegators-table tr {
    padding: 12px 18px;
    border-top: 1px solid var(--line);
  }
  .delegators-table td {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 10px;
    padding: 4px 0 !important;
    border: none;
    text-align: right;
  }
  .delegators-table td::before {
    content: attr(data-label);
    color: var(--text-secondary);
    font-size: 12px;
    flex: none;
  }
  .delegators-foot {
    padding: 14px 18px;
  }
}
</style>
