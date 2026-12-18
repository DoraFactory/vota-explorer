<script lang="ts" setup>
import {
  useBlockchain,
  useFormatter,
  useStakingStore,
  useTxDialog,
} from '@/stores';
import TransactionHistory from '@/components/TransactionHistory.vue';
import DynamicComponent from '@/components/dynamic/DynamicComponent.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { computed, ref, shallowRef, watch } from 'vue';
import AccountQueryNotice from '@/components/AccountQueryNotice.vue';
import type { CosmosRestClient } from '@/libs/client';
import { accountReader } from '@/libs/accountSnapshot';
import { HttpError } from '@/libs/http';
import { useI18n } from 'vue-i18n';
import 'vue-json-pretty/lib/styles.css';
import type {
  AuthAccount,
  Delegation,
  DelegatorRewards,
  UnbondingResponses,
} from '@/types';
import type { Coin } from '@cosmjs/amino';
import Countdown from '@/components/Countdown.vue';

import type { Holdings } from '@/modules/wallet/utils';

const props = defineProps<{ address: string; chain: string; holdings?: Holdings; loading?: boolean }>();
const emit = defineEmits<{ (event: 'refresh'): void }>();

const { t } = useI18n();
const blockchain = useBlockchain();
const stakingStore = useStakingStore();
const dialog = useTxDialog();
const format = useFormatter();
type QueryState = 'loading' | 'ready' | 'error';

function accountQuery<T>(initial: T, read: () => Promise<T>) {
  const data = shallowRef<T>(initial);
  const state = ref<QueryState>('loading');
  let revision = 0;
  async function load() {
    const current = ++revision;
    state.value = 'loading';
    data.value = initial;
    try {
      const result = await read();
      if (current !== revision) return;
      data.value = result;
      state.value = 'ready';
    } catch {
      if (current === revision) state.value = 'error';
    }
  }
  return { data, state, load };
}

const { data: account, state: accountState, load: loadInfo } = accountQuery<AuthAccount | null>(null, async () => {
  try {
    const result = await blockchain.rpc.getAuthAccount(props.address);
    if (!result.account) throw new Error('Missing account data');
    return result.account;
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null;
    throw error;
  }
});
let snapshot: ReturnType<typeof accountReader>;
const verified = ref(false);
function assetQuery<T>(initial: T, read: (reader: CosmosRestClient, address: string) => Promise<T>) {
  return accountQuery(initial, () => {
    const address = props.address;
    return snapshot.then(reader => read(reader, address));
  });
}
const { data: balances, state: balanceState, load: loadBalances } = assetQuery<Coin[]>([], async (reader, address) =>
  (await reader.getBankBalances(address)).balances);
const { data: delegations, state: delegationState, load: loadDelegations } = assetQuery<Delegation[]>([], async (reader, address) =>
  (await reader.getStakingDelegations(address)).delegation_responses);
const { data: unbonding, state: unbondingState, load: loadUnbonding } = assetQuery<UnbondingResponses[]>([], async (reader, address) =>
  (await reader.getStakingDelegatorUnbonding(address)).unbonding_responses);
const { data: rewards, state: rewardState, load: loadRewards } = assetQuery<DelegatorRewards>({ rewards: [], total: [] }, async (reader, address) => {
  const result = await reader.getDistributionDelegatorRewards(address);
  if (!Array.isArray(result?.rewards) || !Array.isArray(result.total)) throw new Error('Missing rewards data');
  return result;
});
const assetQueries = [
  { state: balanceState, load: loadBalances }, { state: delegationState, load: loadDelegations },
  { state: unbondingState, load: loadUnbonding }, { state: rewardState, load: loadRewards },
];
const assetState = computed(() => {
  if (assetQueries.some(query => query.state.value === 'error')) return 'error';
  if (assetQueries.some(query => query.state.value === 'loading')) return 'loading';
  return verified.value ? 'ready' : 'error';
});
function retryAssets() {
  if (props.holdings) {
    emit('refresh');
    return;
  }
  // A retry starts a fresh snapshot for all four sections, never just one.
  verified.value = false;
  const current = accountReader(blockchain.rpc);
  snapshot = current;
  current.then(reader => {
    if (snapshot === current) verified.value = !!reader?.snapshotHeight;
  });
  assetQueries.forEach(query => query.load());
}
const historyRevision = ref(0);
const bondDenom = computed(() => stakingStore.params.bond_denom || blockchain.current?.assets[0]?.base || '');
const bondSymbol = computed(() => blockchain.current?.assets.find(a => a.base === bondDenom.value)?.symbol || bondDenom.value);
const unbondingTotal = computed(() => unbonding.value.reduce((total, record) =>
  record.entries.reduce((sum, entry) => sum + BigInt(entry.balance), total), BigInt(0)).toString());

function loadAccount() {
  loadInfo();
  if (!props.holdings) retryAssets();
}
watch(() => [props.address, blockchain.endpoint.address], loadAccount, { immediate: true });
// The connected wallet already loaded these details at the same height as
// its balance. Only public address pages need an independent asset query.
watch(() => [props.holdings, props.loading], () => {
  const values = props.holdings;
  if (!values) return;
  const missing = props.loading ? 'loading' : 'error';
  delegations.value = values.delegations ?? [];
  delegationState.value = values.delegations ? 'ready' : missing;
  unbonding.value = values.releases ?? [];
  unbondingState.value = values.releases ? 'ready' : missing;
  rewards.value = values.rewardDetails ?? { rewards: [], total: [] };
  rewardState.value = Array.isArray(values.rewardDetails?.rewards) ? 'ready' : missing;
}, { immediate: true, deep: true });

const totalAmountByCategory = computed(() => {
  function nativeAmount(coins: Coin[]) {
    return coins.reduce((sum, coin) => coin.denom === bondDenom.value ? sum + Number(coin.amount) : sum, 0);
  }
  return [
    nativeAmount(balances.value),
    nativeAmount(delegations.value.map(row => row.balance)),
    nativeAmount(rewards.value.total || []),
    Number(unbondingTotal.value),
  ];
});

const totalAmount = computed(() => {
  return totalAmountByCategory.value.reduce((p, c) => p + c, 0);
});

const allocationColors = ['var(--green)', 'var(--bright)', 'var(--violet-ink)', 'var(--danger-ink)'];
const allocationLegend = computed(() => [
  { key: 'balance', label: t('account.available_balance'), color: allocationColors[0], amount: totalAmountByCategory.value[0] },
  { key: 'delegation', label: t('account.staked_balance'), color: allocationColors[1], amount: totalAmountByCategory.value[1] },
  { key: 'rewards', label: t('account.staking_rewards'), color: allocationColors[2], amount: totalAmountByCategory.value[2] },
  { key: 'unbonding', label: t('account.unbonding_balance'), color: allocationColors[3], amount: totalAmountByCategory.value[3] },
]);

const allocationRing = computed(() => {
  const sum = totalAmount.value;
  if (!(sum > 0)) return 'var(--stroke)';
  let cursor = 0;
  const stops: string[] = [];
  totalAmountByCategory.value.forEach((amt, idx) => {
    const share = (amt / sum) * 100;
    if (share <= 0) return;
    const start = cursor;
    cursor += share;
    stops.push(`${allocationColors[idx]} ${start.toFixed(4)}% ${cursor.toFixed(4)}%`);
  });
  return stops.length ? `conic-gradient(${stops.join(', ')})` : 'var(--stroke)';
});

const unbondingCoin = computed(() => ({ amount: unbondingTotal.value, denom: bondDenom.value }));
const totalValue = computed(() => {
  if (assetState.value !== 'ready') return '—';
  const coins = [...balances.value, ...delegations.value.map(row => row.balance),
    ...(rewards.value.total || []), unbondingCoin.value].filter(coin => Number(coin.amount) > 0);
  if (!coins.length || coins.some(coin => !format.price(coin.denom))) return '—';
  const value = coins.reduce((sum, coin) => sum + format.tokenValueNumber(coin), 0);
  if (value > 0 && value < 0.01) return '<$0.01';
  return '$' + value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
});

const copied = ref(false);
let copyTimer: ReturnType<typeof setTimeout> | undefined;
async function copyAddress() {
  if (!props.address) return;
  try {
    await navigator.clipboard.writeText(props.address);
    copied.value = true;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { copied.value = false; }, 1400);
  } catch { /* clipboard unavailable */ }
}

function formatCompactCoin(coin?: Coin) {
  if (!coin) return '—';
  return format.formatToken(coin, true, '0,0.[0000]');
}

function refreshHistory() {
  historyRevision.value++;
  loadInfo();
}
defineExpose({ refreshHistory });

function updateEvent() {
  refreshHistory();
  retryAssets();
}
</script>

<template>
  <div class="account-page">
    <template v-if="!holdings">
      <!-- Address Header -->
      <section class="v-card acc-head mb-5">
        <div class="acc-identity">
          <div class="acc-icon" aria-hidden="true">
            <Glyph name="wallet" />
          </div>
          <div class="acc-addr-wrap">
            <span class="acc-label">{{ $t('account.address') }}</span>
            <div class="acc-addr-row">
              <span class="acc-addr font-mono">{{ address }}</span>
              <button
                type="button"
                class="copy-pill"
                :class="{ copied }"
                :aria-label="$t('account.copy_address')"
                @click="copyAddress"
              >
                <Glyph :name="copied ? 'check' : 'copy'" />
                <span>{{ copied ? $t('account.copied') : $t('account.copy_address') }}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Assets -->
      <section class="v-card acc-assets mb-5">
        <div class="v-card-head acc-card-head">
          <h2>{{ $t('account.assets') }}</h2>
          <div class="acc-actions">
            <label
              for="send"
              class="btn btn-primary btn-sm"
              @click="dialog.open('send', {}, updateEvent)"
            >{{ $t('account.btn_send') }}</label>
            <label
              for="transfer"
              class="btn btn-outline btn-sm"
              @click="dialog.open('transfer', { chain_name: blockchain.current?.prettyName }, updateEvent)"
            >{{ $t('account.btn_transfer') }}</label>
          </div>
        </div>

        <div class="acc-assets-body">
          <AccountQueryNotice :state="assetState" :subject="$t('account.assets')" @retry="retryAssets" />

          <div v-if="assetState !== 'loading'" class="assets-grid">
            <!-- Allocation Ring -->
            <div v-if="assetState === 'ready'" class="allocation-panel">
              <h3>{{ $t('explorer.asset_breakdown', { symbol: bondSymbol }) }}</h3>
              <div class="alloc-ring" :style="{ background: allocationRing }">
                <div>
                  <strong>{{ totalValue !== '—' ? totalValue : formatCompactCoin({ amount: String(totalAmount), denom: bondDenom }) }}</strong>
                  <span>{{ totalValue !== '—' ? $t('account.total_value') : bondSymbol }}</span>
                </div>
              </div>
              <ul class="alloc-legend">
                <li v-for="item in allocationLegend" :key="item.key">
                  <i :style="{ background: item.color }" />
                  <span>{{ item.label }}</span>
                  <b>{{ totalAmount > 0 && item.amount > 0 ? format.calculatePercent(item.amount, totalAmount) : '0%' }}</b>
                </li>
              </ul>
            </div>

            <!-- Asset Breakdown Rows -->
            <div class="asset-list-panel">
              <div class="asset-rows">
                <!-- Available balances -->
                <div
                  v-for="(balanceItem, index) in balances"
                  :key="`bal-${index}`"
                  class="asset-row"
                >
                  <span class="row-icon" style="--tone: var(--green)"><Glyph name="wallet" /></span>
                  <div class="row-main">
                    <span class="row-kind">{{ $t('account.available_balance') }}</span>
                    <strong :title="format.formatToken(balanceItem)">{{ formatCompactCoin(balanceItem) }}</strong>
                  </div>
                  <div class="row-meta">
                    <span v-if="assetState === 'ready' && balanceItem.denom === bondDenom" class="row-pct">
                      {{ format.calculatePercent(balanceItem.amount, totalAmount) }}
                    </span>
                    <span v-if="format.price(balanceItem.denom)" class="usd-pill">
                      {{ format.dollarValue(balanceItem) }}
                    </span>
                  </div>
                </div>

                <!-- Delegations -->
                <div
                  v-for="(delegationItem, index) in delegations"
                  :key="`del-${index}`"
                  class="asset-row"
                >
                  <span class="row-icon" style="--tone: var(--bright)"><Glyph name="lock" /></span>
                  <div class="row-main">
                    <span class="row-kind">
                      {{ $t('account.staked_balance') }} · {{ format.validatorFromBech32(delegationItem.delegation.validator_address) || delegationItem.delegation.validator_address }}
                    </span>
                    <strong :title="format.formatToken(delegationItem?.balance)">{{ formatCompactCoin(delegationItem?.balance) }}</strong>
                  </div>
                  <div class="row-meta">
                    <span v-if="assetState === 'ready'" class="row-pct">
                      {{ format.calculatePercent(delegationItem?.balance?.amount, totalAmount) }}
                    </span>
                    <span v-if="format.price(delegationItem.balance.denom)" class="usd-pill">
                      {{ format.dollarValue(delegationItem.balance) }}
                    </span>
                  </div>
                </div>

                <!-- Rewards -->
                <div
                  v-for="(rewardItem, index) in rewards.total"
                  :key="`rew-${index}`"
                  class="asset-row"
                >
                  <span class="row-icon" style="--tone: var(--violet-ink)"><Glyph name="chart" /></span>
                  <div class="row-main">
                    <span class="row-kind">{{ $t('account.staking_rewards') }}</span>
                    <strong :title="format.formatToken(rewardItem)">{{ formatCompactCoin(rewardItem) }}</strong>
                  </div>
                  <div class="row-meta">
                    <span v-if="assetState === 'ready' && rewardItem.denom === bondDenom" class="row-pct">
                      {{ format.calculatePercent(rewardItem.amount, totalAmount) }}
                    </span>
                    <span v-if="format.price(rewardItem.denom)" class="usd-pill">
                      {{ format.dollarValue(rewardItem) }}
                    </span>
                  </div>
                </div>

                <!-- Unbonding -->
                <div v-if="unbondingState === 'ready' && BigInt(unbondingTotal) > 0n" class="asset-row">
                  <span class="row-icon" style="--tone: var(--danger-ink)"><Glyph name="clock" /></span>
                  <div class="row-main">
                    <span class="row-kind">{{ $t('account.unbonding_balance') }}</span>
                    <strong :title="format.formatToken(unbondingCoin)">{{ formatCompactCoin(unbondingCoin) }}</strong>
                  </div>
                  <div class="row-meta">
                    <span v-if="assetState === 'ready'" class="row-pct">
                      {{ format.calculatePercent(unbondingTotal, totalAmount) }}
                    </span>
                    <span v-if="format.price(unbondingCoin.denom)" class="usd-pill">
                      {{ format.dollarValue(unbondingCoin) }}
                    </span>
                  </div>
                </div>

                <p
                  v-if="!balances.length && !delegations.length && !(rewards.total?.length) && BigInt(unbondingTotal) === 0n"
                  class="empty-assets"
                >
                  {{ $t('account.no_assets') }}
                </p>
              </div>

              <div v-if="totalValue !== '—'" class="total-bar">
                <span>{{ $t('account.total_value') }}</span>
                <strong>{{ totalValue }}</strong>
              </div>
            </div>
          </div>
        </div>
      </section>
    </template>

    <!-- Delegations -->
    <section class="v-card mb-5 overflow-hidden">
      <div class="v-card-head acc-card-head">
        <h2>{{ $t('account.delegations') }}</h2>
        <div class="acc-actions">
          <label
            v-if="delegationState === 'ready' && delegations.length === 0"
            for="delegate"
            class="btn btn-primary btn-sm"
            @click="dialog.open('delegate', {}, updateEvent)"
          >{{ $t('account.btn_delegate') }}</label>
          <label
            v-if="delegations.length > 0"
            for="withdraw"
            class="btn btn-outline btn-sm"
            @click="dialog.open('withdraw', {}, updateEvent)"
          >{{ $t('account.btn_withdraw') }}</label>
        </div>
      </div>

      <div v-if="delegationState !== 'ready'" class="px-6 pb-5">
        <AccountQueryNotice :state="delegationState" :subject="$t('account.delegations')" @retry="retryAssets" />
      </div>
      <div v-else class="overflow-x-auto">
        <table class="table acc-table w-full">
          <thead>
            <tr>
              <th>{{ $t('account.validator') }}</th>
              <th class="text-right">{{ $t('account.delegation') }}</th>
              <th class="text-right">{{ $t('account.rewards') }}</th>
              <th class="text-right">{{ $t('account.action') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="delegations.length === 0">
              <td colspan="4" class="empty-cell">{{ $t('account.no_delegations') }}</td>
            </tr>
            <tr v-for="(v, index) in delegations" :key="index">
              <td :data-label="$t('account.validator')">
                <RouterLink
                  class="val-link"
                  :to="`/${chain}/staking/${v.delegation.validator_address}`"
                >
                  {{ format.validatorFromBech32(v.delegation.validator_address) || v.delegation.validator_address }}
                </RouterLink>
              </td>
              <td
                :data-label="$t('account.delegation')"
                class="text-right"
                :title="format.formatToken(v.balance)"
              >
                {{ format.formatToken(v.balance, true, '0,0.[0000]') }}
              </td>
              <td :data-label="$t('account.rewards')" class="text-right">
                {{
                  rewardState !== 'ready'
                    ? '—'
                    : format.formatTokens(
                        rewards?.rewards?.find(x => x.validator_address === v.delegation.validator_address)?.reward,
                        true,
                        '0,0.[0000]'
                      ) || '—'
                }}
              </td>
              <td :data-label="$t('account.action')" class="action-cell">
                <div v-if="v.balance" class="row-actions">
                  <label
                    for="delegate"
                    class="row-btn-accent"
                    @click="dialog.open('delegate', { validator_address: v.delegation.validator_address }, updateEvent)"
                  >{{ $t('account.btn_delegate') }}</label>
                  <label
                    for="redelegate"
                    class="btn btn-outline btn-xs"
                    @click="dialog.open('redelegate', { validator_address: v.delegation.validator_address }, updateEvent)"
                  >{{ $t('account.btn_redelegate') }}</label>
                  <label
                    for="unbond"
                    class="btn btn-outline btn-xs"
                    @click="dialog.open('unbond', { validator_address: v.delegation.validator_address }, updateEvent)"
                  >{{ $t('account.btn_unbond') }}</label>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Unbonding Delegations -->
    <section
      v-if="unbondingState !== 'ready' || unbonding.length"
      class="v-card mb-5 overflow-hidden"
    >
      <div class="v-card-head">
        <h2>{{ $t('account.unbonding_delegations') }}</h2>
      </div>
      <div v-if="unbondingState !== 'ready'" class="px-6 pb-5">
        <AccountQueryNotice :state="unbondingState" :subject="$t('account.unbonding_delegations')" @retry="retryAssets" />
      </div>
      <div v-else class="overflow-x-auto">
        <table class="table acc-table w-full">
          <thead>
            <tr>
              <th>{{ $t('account.creation_height') }}</th>
              <th class="text-right">{{ $t('account.initial_balance') }}</th>
              <th class="text-right">{{ $t('account.balance') }}</th>
              <th class="text-right">{{ $t('account.completion_time') }}</th>
            </tr>
          </thead>
          <tbody v-for="(v, index) in unbonding" :key="index">
            <tr class="unbond-group">
              <td colspan="4">
                <RouterLink class="val-link font-mono" :to="`/${chain}/staking/${v.validator_address}`">
                  {{ format.validatorFromBech32(v.validator_address) || v.validator_address }}
                </RouterLink>
              </td>
            </tr>
            <tr v-for="(entry, eIdx) in v.entries" :key="eIdx">
              <td :data-label="$t('account.creation_height')">{{ Number(entry.creation_height).toLocaleString('en-US') }}</td>
              <td :data-label="$t('account.initial_balance')" class="text-right">
                {{ format.formatToken({ amount: entry.initial_balance, denom: bondDenom }, true, '0,0.[00]') }}
              </td>
              <td :data-label="$t('account.balance')" class="text-right">
                {{ format.formatToken({ amount: entry.balance, denom: bondDenom }, true, '0,0.[00]') }}
              </td>
              <td :data-label="$t('account.completion_time')" class="text-right">
                <Countdown :time="new Date(entry.completion_time).getTime() - new Date().getTime()" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <TransactionHistory
      :key="historyRevision + blockchain.endpoint.address"
      kind="account"
      :chain="chain"
      :address="address"
    />

    <!-- On-chain Account Details -->
    <details class="v-card acc-details" :open="!holdings">
      <summary>
        <span>{{ $t('holdings.chainDetails') }}</span>
        <Glyph name="down" />
      </summary>
      <div class="acc-details-body">
        <AccountQueryNotice :state="accountState" :subject="$t('account.acc')" @retry="loadInfo" />
        <template v-if="accountState === 'ready'">
          <DynamicComponent v-if="account" :value="account" />
          <p v-else class="text-secondary">{{ $t('account.error') }}</p>
        </template>
      </div>
    </details>
  </div>
</template>

<style scoped>
.account-page {
  font-variant-numeric: tabular-nums;
}
.acc-head {
  padding: 20px 24px;
}
.acc-identity {
  display: flex;
  align-items: center;
  gap: 16px;
}
.acc-icon {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  flex: none;
  display: grid;
  place-items: center;
  background: var(--soft);
  border: 1px solid color-mix(in srgb, var(--accent) 24%, transparent);
  color: var(--accent);
}
.acc-icon svg {
  width: 22px;
  height: 22px;
}
.acc-addr-wrap {
  min-width: 0;
  flex: 1;
}
.acc-label {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 4px;
}
.acc-addr-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
}
.acc-addr {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-main);
  word-break: break-all;
}
.copy-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 10px;
  background: var(--raised);
  border: 1px solid var(--stroke);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.copy-pill:hover {
  color: var(--text-main);
  border-color: var(--muted);
}
.copy-pill.copied {
  color: var(--green);
  border-color: color-mix(in srgb, var(--green) 35%, transparent);
}
.copy-pill svg {
  width: 14px;
  height: 14px;
}
.acc-card-head {
  flex-wrap: wrap;
}
.acc-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.acc-assets-body {
  padding: 0 24px 24px;
}
.assets-grid {
  display: grid;
  grid-template-columns: minmax(250px, 310px) minmax(0, 1fr);
  gap: 28px;
  align-items: start;
}
.allocation-panel {
  padding: 20px;
  border-radius: 16px;
  background: var(--bg-active);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
}
.allocation-panel h3 {
  align-self: flex-start;
  font-size: 13px;
  font-weight: 620;
  color: var(--text-secondary);
}
.alloc-ring {
  width: 176px;
  height: 176px;
  border-radius: 50%;
  display: grid;
  place-items: center;
}
.alloc-ring > div {
  width: 130px;
  height: 130px;
  border-radius: 50%;
  background: var(--bg-active);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 10px;
}
.alloc-ring strong {
  font-size: 20px;
  font-weight: 740;
  letter-spacing: -0.025em;
  color: var(--text-main);
  line-height: 1.2;
}
.alloc-ring span {
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-secondary);
}
.alloc-legend {
  width: 100%;
  display: grid;
  gap: 8px;
}
.alloc-legend li {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
}
.alloc-legend i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
}
.alloc-legend b {
  margin-left: auto;
  font-weight: 640;
  color: var(--text-main);
}
.asset-list-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.asset-rows {
  display: flex;
  flex-direction: column;
}
.asset-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 13px 4px;
  border-bottom: 1px solid var(--line);
}
.asset-row:last-child {
  border-bottom: none;
}
.row-icon {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  flex: none;
  display: grid;
  place-items: center;
  color: var(--tone);
  background: color-mix(in srgb, var(--tone) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--tone) 20%, transparent);
}
.row-icon svg {
  width: 18px;
  height: 18px;
}
.row-main {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.row-kind {
  font-size: 12px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row-main strong {
  font-size: 15px;
  font-weight: 660;
  color: var(--text-main);
  overflow-wrap: anywhere;
}
.row-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: none;
}
.row-pct {
  font-size: 12px;
  color: var(--muted);
}
.usd-pill {
  padding: 4px 10px;
  border-radius: 99px;
  background: var(--raised);
  border: 1px solid var(--stroke);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 620;
  white-space: nowrap;
}
.empty-assets {
  padding: 24px 0;
  text-align: center;
  font-size: 14px;
  color: var(--muted);
}
.total-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 16px;
  margin-top: 8px;
  border-top: 1px solid var(--stroke);
  font-size: 14px;
  color: var(--text-secondary);
}
.total-bar strong {
  font-size: 20px;
  font-weight: 740;
  color: var(--text-main);
  letter-spacing: -0.02em;
}
.acc-table th:first-child,
.acc-table td:first-child {
  padding-left: 24px;
}
.acc-table th:last-child,
.acc-table td:last-child {
  padding-right: 24px;
}
.val-link {
  color: var(--accent);
  font-weight: 620;
}
.val-link:hover {
  text-decoration: underline;
}
.empty-cell {
  text-align: center;
  padding: 28px 16px !important;
  color: var(--muted);
}
.row-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.row-btn-accent {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 620;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, var(--soft));
  border: 1px solid color-mix(in srgb, var(--accent) 28%, transparent);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}
.row-btn-accent:hover {
  background: var(--bright);
  border-color: var(--bright);
  color: #1d1006;
}
.unbond-group td {
  background: var(--bg-active) !important;
  border-top: 1px solid var(--line);
  padding-block: 10px !important;
}
.acc-details {
  padding: 0;
  overflow: hidden;
}
.acc-details summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  font-size: 17px;
  font-weight: 670;
  cursor: pointer;
  list-style: none;
}
.acc-details summary::-webkit-details-marker {
  display: none;
}
.acc-details summary svg {
  width: 18px;
  height: 18px;
  color: var(--text-secondary);
}
.acc-details[open] summary svg {
  transform: rotate(180deg);
}
.acc-details-body {
  padding: 0 24px 20px;
  border-top: 1px solid var(--line);
}
@media (max-width: 900px) {
  .assets-grid {
    grid-template-columns: 1fr;
    gap: 20px;
  }
}
@media (max-width: 760px) {
  .acc-head {
    padding: 16px 18px;
  }
  .acc-assets-body {
    padding: 0 18px 18px;
  }
  .acc-table thead {
    display: none;
  }
  .acc-table,
  .acc-table tbody,
  .acc-table tr {
    display: block;
  }
  .acc-table tr {
    padding: 12px 18px;
    border-top: 1px solid var(--line);
  }
  .acc-table td {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    padding: 5px 0 !important;
    border: none;
    text-align: right;
  }
  .acc-table td::before {
    content: attr(data-label);
    color: var(--text-secondary);
    font-size: 12px;
    text-align: left;
  }
  .acc-table .unbond-group td::before,
  .acc-table .empty-cell::before {
    display: none;
  }
  .acc-details summary {
    padding: 16px 18px;
  }
  .acc-details-body {
    padding: 0 18px 18px;
  }
}
</style>
