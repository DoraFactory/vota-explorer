<script lang="ts" setup>
import {
  useBlockchain,
  useFormatter,
  useStakingStore,
  useTxDialog,
} from '@/stores';
import TransactionHistory from '@/components/TransactionHistory.vue';
import DynamicComponent from '@/components/dynamic/DynamicComponent.vue';
import DonutChart from '@/components/charts/DonutChart.vue';
import { computed, ref, shallowRef, watch } from 'vue';
import AccountQueryNotice from '@/components/AccountQueryNotice.vue';
import type { CosmosRestClient } from '@/libs/client';
import { accountReader } from '@/libs/accountSnapshot';
import { HttpError } from '@/libs/http';
import { useI18n } from 'vue-i18n';
import { Icon } from '@iconify/vue';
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
const emit = defineEmits<{ (event:'refresh'): void }>();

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

const labels = computed(() => ['account.balance', 'account.delegation', 'account.rewards', 'account.unbonding_delegations'].map(key => t(key)));

const totalAmount = computed(() => {
  return totalAmountByCategory.value.reduce((p, c) => c + p, 0);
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
  <div>
    <template v-if="!holdings">
    <!-- address -->
    <div class="bg-base-100 px-4 pt-3 pb-4 rounded mb-4 shadow">
      <div class="flex items-center">
        <!-- img -->
        <div class="inline-flex relative w-11 h-11 rounded-md">
          <div
            class="w-11 h-11 absolute rounded-md opacity-10 bg-primary"
          ></div>
          <div
            class="w-full inline-flex items-center align-middle flex-none justify-center"
          >
            <Icon
              icon="mdi-qrcode"
              class="text-primary"
              style="width: 27px; height: 27px"
            />
          </div>
        </div>
        <!-- content -->
        <div class="flex flex-1 flex-col truncate pl-4">
          <h2 class="text-sm card-title">{{ $t('account.address') }}:</h2>
          <span class="text-xs truncate"> {{ address }}</span>
        </div>
      </div>
    </div>

    <!-- Assets -->
    <div class="bg-base-100 px-4 pt-3 pb-4 rounded mb-4 shadow">
      <div class="flex justify-between">
        <h2 class="card-title mb-4">{{ $t('account.assets') }}</h2>
        <!-- button -->
        <div class="flex justify-end mb-4 pr-5">
            <label
              for="send"
              class="btn btn-primary btn-sm mr-2"
              @click="dialog.open('send', {}, updateEvent)"
              >{{ $t('account.btn_send') }}</label
            >
            <label
              for="transfer"
              class="btn btn-primary btn-sm"
              @click="
                dialog.open(
                  'transfer',
                  {
                    chain_name: blockchain.current?.prettyName,
                  },
                  updateEvent
                )
              "
              >{{ $t('account.btn_transfer') }}</label
            >
          </div>
      </div>
      <AccountQueryNotice :state="assetState" :subject="$t('account.assets')" @retry="retryAssets" />
      <div v-if="assetState !== 'loading'" class="grid md:!grid-cols-3">
        <div v-if="assetState === 'ready'" class="md:!col-span-1">
          <h3 class="text-sm font-semibold">{{ $t('explorer.asset_breakdown', { symbol: bondSymbol }) }}</h3>
          <DonutChart :series="totalAmountByCategory" :labels="labels" />
        </div>
        <div class="mt-4 md:!col-span-2 md:!mt-0 md:!ml-4">          
          <!-- list-->
          <div class="">
            <!--balances  -->
            <div
              class="flex items-center px-4 mb-2"
              v-for="(balanceItem, index) in balances"
              :key="index"
            >
              <div
                class="w-9 h-9 rounded overflow-hidden flex items-center justify-center relative mr-4"
              >
                <Icon icon="mdi-account-cash" class="text-info" size="20" />
                <div
                  class="absolute top-0 bottom-0 left-0 right-0 bg-info opacity-20"
                ></div>
              </div>
              <div class="flex-1">
                <div class="text-sm font-semibold">
                  {{ format.formatToken(balanceItem) }}
                </div>
                <div v-if="assetState === 'ready' && balanceItem.denom === bondDenom" class="text-xs">
                  {{ format.calculatePercent(balanceItem.amount, totalAmount) }}
                </div>
              </div>
              <div v-if="format.price(balanceItem.denom)"
                class="text-xs truncate relative py-1 px-3 rounded-full w-fit text-primary dark:invert mr-2"
              >
                <span
                  class="inset-x-0 inset-y-0 opacity-10 absolute bg-primary dark:invert text-sm"
                ></span>
                {{ format.dollarValue(balanceItem) }}
              </div>
            </div>
            <!--delegations  -->
            <div
              class="flex items-center px-4 mb-2"
              v-for="(delegationItem, index) in delegations"
              :key="index"
            >
              <div
                class="w-9 h-9 rounded overflow-hidden flex items-center justify-center relative mr-4"
              >
                <Icon icon="mdi-user-clock" class="text-warning" size="20" />
                <div
                  class="absolute top-0 bottom-0 left-0 right-0 bg-warning opacity-20"
                ></div>
              </div>
              <div class="flex-1">
                <div class="text-sm font-semibold">
                  {{ format.formatToken(delegationItem?.balance) }}
                </div>
                <div v-if="assetState === 'ready'" class="text-xs">
                  {{
                    format.calculatePercent(
                      delegationItem?.balance?.amount,
                      totalAmount
                    )
                  }}
                </div>
              </div>
              <div v-if="format.price(delegationItem.balance.denom)"
                class="text-xs truncate relative py-1 px-3 rounded-full w-fit text-primary dark:invert mr-2"
              >
                <span
                  class="inset-x-0 inset-y-0 opacity-10 absolute bg-primary dark:invert text-sm"
                ></span>
                {{ format.dollarValue(delegationItem.balance) }}
              </div>
            </div>
            <!-- rewards.total -->
            <div
              class="flex items-center px-4 mb-2"
              v-for="(rewardItem, index) in rewards.total"
              :key="index"
            >
              <div
                class="w-9 h-9 rounded overflow-hidden flex items-center justify-center relative mr-4"
              >
                <Icon
                  icon="mdi-account-arrow-up"
                  class="text-success"
                  size="20"
                />
                <div
                  class="absolute top-0 bottom-0 left-0 right-0 bg-success opacity-20"
                ></div>
              </div>
              <div class="flex-1">
                <div class="text-sm font-semibold">
                  {{ format.formatToken(rewardItem) }}
                </div>
                <div v-if="assetState === 'ready' && rewardItem.denom === bondDenom" class="text-xs">{{ format.calculatePercent(rewardItem.amount, totalAmount) }}</div>
              </div>
              <div v-if="format.price(rewardItem.denom)"
                class="text-xs truncate relative py-1 px-3 rounded-full w-fit text-primary dark:invert mr-2"
              >
                <span
                  class="inset-x-0 inset-y-0 opacity-10 absolute bg-primary  dark:invert text-sm"
                ></span>{{ format.dollarValue(rewardItem) }}
                
              </div>
            </div>
            <!-- mdi-account-arrow-right -->
            <div v-if="unbondingState === 'ready'" class="flex items-center px-4">
              <div
                class="w-9 h-9 rounded overflow-hidden flex items-center justify-center relative mr-4"
              >
                <Icon
                  icon="mdi-account-arrow-right"
                  class="text-error"
                  size="20"
                />
                <div
                  class="absolute top-0 bottom-0 left-0 right-0 bg-error opacity-20"
                ></div>
              </div>
              <div class="flex-1">
                <div class="text-sm font-semibold">
                  {{
                    format.formatToken({
                      amount: String(unbondingTotal),
                      denom: bondDenom,
                    })
                  }}
                </div>
                <div v-if="assetState === 'ready'" class="text-xs">
                  {{ format.calculatePercent(unbondingTotal, totalAmount) }}
                </div>
              </div>
              <div v-if="format.price(unbondingCoin.denom)"
                class="text-xs truncate relative py-1 px-3 rounded-full w-fit text-primary dark:invert mr-2"
              >
                <span class="inset-x-0 inset-y-0 opacity-10 absolute bg-primary dark:invert"></span>
                {{ format.dollarValue(unbondingCoin) }}
              </div>
            </div>
          </div>
          <div v-if="totalValue !== '—'" class="mt-4 text-lg font-semibold mr-5 pl-5 border-t pt-4 text-right">
            {{ $t('account.total_value') }}: {{ totalValue }}
          </div>
        </div>
      </div>
    </div>

    </template>
    <!-- Delegations -->
    <div class="bg-base-100 px-4 pt-3 pb-4 rounded mb-4 shadow">
      <div class="flex justify-between">
        <h2 class="card-title mb-4">{{ $t('account.delegations') }}</h2>
        <div class="flex justify-end mb-4">
          <label
            for="delegate"
            class="btn btn-primary btn-sm mr-2"
            @click="dialog.open('delegate', {}, updateEvent)"
            >{{ $t('account.btn_delegate') }}</label
          >
          <label
            for="withdraw"
            class="btn btn-primary btn-sm"
            @click="dialog.open('withdraw', {}, updateEvent)"
            >{{ $t('account.btn_withdraw') }}</label
          >
        </div>
      </div>
      <AccountQueryNotice :state="delegationState" :subject="$t('account.delegations')" @retry="retryAssets" />
      <div v-if="delegationState === 'ready'" class="overflow-x-auto">
        <table class="table w-full text-sm table-zebra">
          <thead>
            <tr>
              <th class="py-3">{{ $t('account.validator') }}</th>
              <th class="py-3">{{ $t('account.delegation') }}</th>
              <th class="py-3">{{ $t('account.rewards') }}</th>
              <th class="py-3">{{ $t('account.action') }}</th>
            </tr>
          </thead>
          <tbody class="text-sm">
            <tr v-if="delegations.length === 0"><td colspan="10"><div class="text-center">{{ $t('account.no_delegations') }}</div></td></tr>
            <tr v-for="(v, index) in delegations" :key="index">
              <td class="text-caption text-primary py-3">
                <RouterLink
                  :to="`/${chain}/staking/${v.delegation.validator_address}`"
                  >{{
                    format.validatorFromBech32(v.delegation.validator_address) || v.delegation.validator_address
                  }}</RouterLink
                >
              </td>
              <td class="py-3">
                {{ format.formatToken(v.balance, true, '0,0.[000000]') }}
              </td>
              <td class="py-3">
                {{
                  rewardState !== 'ready' ? '—' : format.formatTokens(
                    rewards?.rewards?.find(
                      (x) =>
                        x.validator_address === v.delegation.validator_address
                    )?.reward, true, '0,0.[0000]'
                  )
                }}
              </td>
              <td class="py-3">
                <div v-if="v.balance" class="flex justify-end">
                  <label
                    for="delegate"
                    class="btn btn-primary btn-xs mr-2"
                    @click="
                      dialog.open(
                        'delegate',
                        {
                          validator_address: v.delegation.validator_address,
                        },
                        updateEvent
                      )
                    "
                    >{{ $t('account.btn_delegate') }}</label
                  >
                  <label
                    for="redelegate"
                    class="btn btn-primary btn-xs mr-2"
                    @click="
                      dialog.open(
                        'redelegate',
                        {
                          validator_address: v.delegation.validator_address,
                        },
                        updateEvent
                      )
                    "
                    >{{ $t('account.btn_redelegate') }}</label
                  >
                  <label
                    for="unbond"
                    class="btn btn-primary btn-xs"
                    @click="
                      dialog.open(
                        'unbond',
                        {
                          validator_address: v.delegation.validator_address,
                        },
                        updateEvent
                      )
                    "
                    >{{ $t('account.btn_unbond') }}</label
                  >
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Unbonding Delegations -->
    <div
      class="bg-base-100 px-4 pt-3 pb-4 rounded mb-4 shadow"
      v-if="unbondingState !== 'ready' || unbonding.length"
    >
      <h2 class="card-title mb-4">{{ $t('account.unbonding_delegations') }}</h2>
      <AccountQueryNotice :state="unbondingState" :subject="$t('account.unbonding_delegations')" @retry="retryAssets" />
      <div v-if="unbondingState === 'ready'" class="overflow-x-auto">
        <table class="table text-sm w-full">
          <thead>
            <tr>
              <th class="py-3">{{ $t('account.creation_height') }}</th>
              <th class="py-3">{{ $t('account.initial_balance') }}</th>
              <th class="py-3">{{ $t('account.balance') }}</th>
              <th class="py-3">{{ $t('account.completion_time') }}</th>
            </tr>
          </thead>
          <tbody class="text-sm" v-for="(v, index) in unbonding" :key="index">
              <tr>
                <td class="text-caption text-primary py-3 bg-slate-200" colspan="10">
                  <RouterLink
                    :to="`/${chain}/staking/${v.validator_address}`"
                    >{{
                      v.validator_address
                    }}</RouterLink
                  >
                </td>
              </tr>
              <tr v-for="entry in v.entries">
                <td class="py-3">{{ entry.creation_height }}</td>
                <td class="py-3">
                  {{
                    format.formatToken(
                      {
                        amount: entry.initial_balance,
                        denom: bondDenom,
                      },
                      true,
                      '0,0.[00]'
                    )
                  }}
                </td>
                <td class="py-3">
                  {{
                    format.formatToken(
                      {
                        amount: entry.balance,
                        denom: bondDenom,
                      },
                      true,
                      '0,0.[00]'
                    )
                  }}
                </td>
                <td class="py-3">
                  <Countdown :time="new Date(entry.completion_time).getTime() - new Date().getTime()" />
                </td>
              </tr>
          </tbody>          
        </table>
      </div>
    </div>

    <TransactionHistory :key="historyRevision + blockchain.endpoint.address" kind="account" :chain="chain" :address="address" />

    <!-- Account -->
    <details class="bg-base-100 px-4 pt-3 pb-4 rounded mb-4 shadow" :open="!holdings">
      <summary class="cursor-pointer font-semibold">{{ $t('holdings.chainDetails') }}</summary>
      <AccountQueryNotice :state="accountState" :subject="$t('account.acc')" @retry="loadInfo" />
      <template v-if="accountState === 'ready'">
        <DynamicComponent v-if="account" :value="account" />
        <p v-else>{{ $t('account.error') }}</p>
      </template>
    </details>
  </div>
</template>
