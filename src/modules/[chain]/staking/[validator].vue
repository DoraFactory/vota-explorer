<script setup lang="ts">
import {
  useBlockchain,
  useFormatter,
  useMintStore,
  useStakingStore,
  useTxDialog,
  useWalletStore,
} from '@/stores';
import { onMounted, computed, ref, watch } from 'vue';
import Glyph from '@/components/explorer/Glyph.vue';
import TransactionHistory from '@/components/TransactionHistory.vue';
import ValidatorDelegators from '@/components/ValidatorDelegators.vue';
import { HttpError } from '@/libs/http';
import ConsensusKeyBadge from '@/components/explorer/ConsensusKeyBadge.vue';
import CommissionRate from '@/components/ValidatorCommissionRate.vue';
import {
  consensusPubkeyToHexAddress,
  operatorAddressToAccount,
  pubKeyToValcons,
  valoperToPrefix,
} from '@/libs';
import type { Coin, Delegation, Validator } from '@/types';

const props = defineProps(['validator', 'chain']);

const staking = useStakingStore();
const blockchain = useBlockchain();
const format = useFormatter();
const dialog = useTxDialog();
const walletStore = useWalletStore();

const validator: string = props.validator;

const v = ref({} as Validator);
const cache = JSON.parse(localStorage.getItem('avatars') || '{}');
const avatars = ref(cache || {});
const identity = ref('');
const avatarLoaded = ref(false);
const rewards = ref([] as Coin[] | undefined);
const commission = ref([] as Coin[] | undefined);
const addresses = ref(
  {} as {
    account: string;
    operAddress: string;
    hex: string;
    valCons: string;
  }
);
const selfBond = ref<Coin>();
const delegatorBonded = ref({} as Delegation);

addresses.value.account = operatorAddressToAccount(validator);
staking.fetchValidatorDelegation(validator, addresses.value.account)
  .then(result => { selfBond.value = result?.delegation_response?.balance; })
  .catch(error => {
    if (error instanceof HttpError && error.status === 404) {
      selfBond.value = { amount: '0', denom: staking.params.bond_denom || blockchain.current?.assets[0]?.base || 'peaka' };
    }
  });

const apr = computed(() => {
  const rate = v.value.commission?.commission_rates.rate || 0;
  const inflation = useMintStore().inflation;
  if (Number(inflation)) {
    return format.percent((1 - Number(rate)) * Number(inflation));
  }
  return '—';
});

const selfRate = computed(() => {
  if (selfBond.value?.amount === '0') return '0%';
  return format.calculatePercent(selfBond.value?.amount, v.value.tokens);
});

const hasDelegatorBonded = computed(() => {
  return Number(delegatorBonded.value.balance?.amount || 0) > 0;
});

const monikerInitial = computed(() =>
  v.value.description?.moniker?.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() || '•'
);

const bondStatusText = computed(() => v.value.status?.replace('BOND_STATUS_', '') || '—');
const isBonded = computed(() => v.value.status === 'BOND_STATUS_BONDED' && !v.value.jailed);

const minSelfText = computed(() => {
  if (!v.value.min_self_delegation) return '—';
  return format.formatToken(
    { amount: v.value.min_self_delegation, denom: staking.params.bond_denom || blockchain.current?.assets[0]?.base || 'peaka' },
    true,
    '0,0.[0000]'
  );
});

const loadDelegatorBonded = async () => {
  if (!validator || !walletStore.currentAddress) {
    delegatorBonded.value = {} as Delegation;
    return;
  }

  try {
    const res = await staking.fetchValidatorDelegation(
      validator,
      walletStore.currentAddress
    );
    delegatorBonded.value = res?.delegation_response || ({} as Delegation);
  } catch {
    delegatorBonded.value = {} as Delegation;
  }
};

watch(
  () => walletStore.currentAddress,
  () => {
    loadDelegatorBonded();
  },
  { immediate: true }
);

const logoUrl = computed(() => {
  if (!identity.value) return '';
  const url = avatars.value[identity.value] || '';
  if (!url || url === 'undefined') return '';
  return url.startsWith('http')
    ? url
    : `https://s3.amazonaws.com/keybase_processed_uploads/${url}`;
});

watch(logoUrl, () => {
  avatarLoaded.value = false;
});

onMounted(() => {
  if (validator) {
    staking.fetchValidator(validator).then((res) => {
      v.value = res.validator;
      identity.value = res.validator?.description?.identity || '';
      if (identity.value && !avatars.value[identity.value]) {
        staking.keybase(identity.value).then((d) => {
          if (Array.isArray(d.them) && d.them.length > 0) {
            const uri = String(d.them[0]?.pictures?.primary?.url).replace(
              'https://s3.amazonaws.com/keybase_processed_uploads/',
              ''
            );
            if (uri && uri !== 'undefined') {
              avatars.value[identity.value] = uri;
              localStorage.setItem('avatars', JSON.stringify(avatars.value));
            }
          }
        });
      }
      const prefix = valoperToPrefix(v.value.operator_address) || '<Invalid>';
      addresses.value.hex = consensusPubkeyToHexAddress(
        v.value.consensus_pubkey
      );
      addresses.value.valCons = pubKeyToValcons(
        v.value.consensus_pubkey,
        prefix
      );
    });
    blockchain.rpc
      .getDistributionValidatorOutstandingRewards(validator)
      .then((res) => {
        rewards.value = res.rewards?.rewards?.sort(
          (a, b) => Number(b.amount) - Number(a.amount)
        );
        res.rewards?.rewards?.forEach((x) => {
          if (x.denom.startsWith('ibc/')) {
            format.fetchDenomTrace(x.denom);
          }
        });
      });
    blockchain.rpc.getDistributionValidatorCommission(validator).then((res) => {
      commission.value = res.commission?.commission?.sort(
        (a, b) => Number(b.amount) - Number(a.amount)
      );
      res.commission?.commission?.forEach((x) => {
        if (x.denom.startsWith('ibc/')) {
          format.fetchDenomTrace(x.denom);
        }
      });
    });
  }
});

const copiedKey = ref('');
const copyError = ref(false);
let copyTimer: ReturnType<typeof setTimeout> | undefined;

const copyValue = async (key: string, text?: string) => {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    copiedKey.value = key;
    copyError.value = false;
  } catch {
    copiedKey.value = '';
    copyError.value = true;
  }
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copiedKey.value = '';
    copyError.value = false;
  }, 1400);
};
</script>

<template>
  <div class="validator-page">
    <!-- Hero & Core Metrics -->
    <section class="v-card val-hero">
      <div class="val-top">
        <div class="val-identity">
          <div class="val-avatar" aria-hidden="true">
            <span>{{ monikerInitial }}</span>
            <img
              v-if="logoUrl"
              :key="logoUrl"
              :src="logoUrl"
              :class="{ loaded: avatarLoaded }"
              alt=""
              @load="avatarLoaded = true"
              @error="avatarLoaded = false"
            />
          </div>
          <div class="val-meta">
            <div class="val-title-row">
              <h2>{{ v.description?.moniker || '—' }}</h2>
              <ConsensusKeyBadge v-if="v.operator_address" :pubkey="v.consensus_pubkey" />
              <span class="val-pill" :class="{ bonded: isBonded, jailed: v.jailed }">
                {{ v.jailed ? $t('staking.jailed') : bondStatusText }}
              </span>
            </div>
            <div v-if="v.description?.identity" class="val-id-code font-mono">
              {{ v.description.identity }}
            </div>
            <div class="val-links">
              <a
                v-if="v.description?.website"
                :href="v.description.website"
                target="_blank"
                rel="noopener noreferrer"
                class="val-meta-link"
              >
                <Glyph name="globe" />
                <span>{{ v.description.website }}</span>
                <Glyph name="external" />
              </a>
              <a
                v-if="v.description?.security_contact"
                :href="'mailto:' + v.description.security_contact"
                class="val-meta-link"
              >
                <Glyph name="shield" />
                <span>{{ v.description.security_contact }}</span>
              </a>
            </div>
          </div>
        </div>

        <div class="val-actions">
          <label
            for="delegate"
            class="btn btn-primary"
            @click="dialog.open('delegate', { validator_address: v.operator_address })"
          >
            {{ $t('account.btn_delegate') }}
          </label>
          <label
            v-if="hasDelegatorBonded"
            for="redelegate"
            class="btn btn-outline"
            @click="dialog.open('redelegate', { validator_address: v.operator_address })"
          >
            {{ $t('account.btn_redelegate') }}
          </label>
        </div>
      </div>

      <p v-if="v.description?.details" class="val-bio">{{ v.description.details }}</p>

      <dl class="val-metrics">
        <div class="val-metric">
          <dt><Glyph name="layers" />{{ $t('staking.total_bonded') }}</dt>
          <dd>
            {{
              v.tokens
                ? format.formatToken2({ amount: v.tokens, denom: staking.params.bond_denom })
                : '—'
            }}
          </dd>
        </div>
        <div class="val-metric">
          <dt><Glyph name="lock" />{{ $t('staking.self_bonded') }}</dt>
          <dd>
            <template v-if="selfBond">
              {{ format.formatToken(selfBond, true, '0,0.[00]') }}
              <small>{{ selfRate }}</small>
            </template>
            <template v-else>—</template>
          </dd>
        </div>
        <div class="val-metric">
          <dt><Glyph name="chart" />{{ $t('staking.annual_profit') }}</dt>
          <dd>{{ apr }}</dd>
        </div>
        <div class="val-metric">
          <dt><Glyph name="shield" />{{ $t('staking.min_self') }}</dt>
          <dd :title="v.min_self_delegation ? `${v.min_self_delegation} ${staking.params.bond_denom}` : ''">
            {{ minSelfText }}
          </dd>
        </div>
        <div class="val-metric">
          <dt><Glyph name="cube" />{{ $t('staking.unbonding_height') }}</dt>
          <dd>
            {{ v.unbonding_height && v.unbonding_height !== '0' ? Number(v.unbonding_height).toLocaleString('en-US') : '—' }}
          </dd>
        </div>
        <div class="val-metric">
          <dt><Glyph name="clock" />{{ $t('staking.unbonding_time') }}</dt>
          <dd>
            {{ v.unbonding_time && !v.unbonding_time.startsWith('1970') && !v.unbonding_time.startsWith('0001') ? format.toDay(v.unbonding_time, 'from') : '—' }}
          </dd>
        </div>
      </dl>
    </section>

    <!-- Commission, Rewards & Addresses -->
    <div class="val-grid">
      <CommissionRate :commission="v.commission" />

      <section class="v-card rewards-card">
        <h3>{{ $t('staking.commissions_&_rewards') }}</h3>
        <div class="rewards-body">
          <div class="reward-group">
            <span class="group-label">{{ $t('staking.commissions') }}</span>
            <div v-if="commission?.length" class="token-pills">
              <span v-for="(item, idx) in commission" :key="`comm-${idx}`" class="token-pill">
                {{ format.formatToken2(item) }}
              </span>
            </div>
            <p v-else class="empty-note">{{ $t('staking.no_commissions') }}</p>
          </div>
          <div class="reward-group">
            <span class="group-label">{{ $t('staking.outstanding') }} {{ $t('account.rewards') }}</span>
            <div v-if="rewards?.length" class="token-pills">
              <span v-for="(item, idx) in rewards" :key="`rew-${idx}`" class="token-pill">
                {{ format.formatToken2(item) }}
              </span>
            </div>
            <p v-else class="empty-note">{{ $t('staking.no_rewards') }}</p>
          </div>
        </div>
        <label
          for="withdraw_commission"
          class="btn btn-outline w-full"
          @click="dialog.open('withdraw_commission', { validator_address: v.operator_address })"
        >
          {{ $t('account.btn_withdraw') }}
        </label>
      </section>

      <section class="v-card addr-card">
        <h3>{{ $t('staking.addresses') }}</h3>
        <dl class="addr-list">
          <div class="addr-item">
            <dt>
              <span>{{ $t('staking.account_addr') }}</span>
              <button
                v-if="addresses.account"
                type="button"
                class="copy-btn"
                :class="{ copied: copiedKey === 'account' }"
                :aria-label="$t('account.copy_address')"
                @click="copyValue('account', addresses.account)"
              >
                <Glyph :name="copiedKey === 'account' ? 'check' : 'copy'" />
              </button>
            </dt>
            <dd>
              <RouterLink class="addr-link font-mono" :to="`/${chain}/account/${addresses.account}`">
                {{ addresses.account || '—' }}
              </RouterLink>
            </dd>
          </div>

          <div class="addr-item">
            <dt>
              <span>{{ $t('staking.operator_addr') }}</span>
              <button
                v-if="v.operator_address"
                type="button"
                class="copy-btn"
                :class="{ copied: copiedKey === 'operator' }"
                :aria-label="$t('account.copy_address')"
                @click="copyValue('operator', v.operator_address)"
              >
                <Glyph :name="copiedKey === 'operator' ? 'check' : 'copy'" />
              </button>
            </dt>
            <dd class="font-mono">{{ v.operator_address || '—' }}</dd>
          </div>

          <div class="addr-item">
            <dt>
              <span>{{ $t('staking.hex_addr') }}</span>
              <button
                v-if="addresses.hex"
                type="button"
                class="copy-btn"
                :class="{ copied: copiedKey === 'hex' }"
                :aria-label="$t('account.copy_address')"
                @click="copyValue('hex', addresses.hex)"
              >
                <Glyph :name="copiedKey === 'hex' ? 'check' : 'copy'" />
              </button>
            </dt>
            <dd class="font-mono">{{ addresses.hex || '—' }}</dd>
          </div>

          <div class="addr-item">
            <dt>
              <span>{{ $t('staking.signer_addr') }}</span>
              <button
                v-if="addresses.valCons"
                type="button"
                class="copy-btn"
                :class="{ copied: copiedKey === 'valCons' }"
                :aria-label="$t('account.copy_address')"
                @click="copyValue('valCons', addresses.valCons)"
              >
                <Glyph :name="copiedKey === 'valCons' ? 'check' : 'copy'" />
              </button>
            </dt>
            <dd class="font-mono">{{ addresses.valCons || '—' }}</dd>
          </div>

          <div v-if="v.consensus_pubkey" class="addr-item">
            <dt>
              <span>{{ $t('staking.consensus_pub_key') }}</span>
              <button
                type="button"
                class="copy-btn"
                :class="{ copied: copiedKey === 'pubkey' }"
                :aria-label="$t('account.copy_address')"
                @click="copyValue('pubkey', JSON.stringify(v.consensus_pubkey))"
              >
                <Glyph :name="copiedKey === 'pubkey' ? 'check' : 'copy'" />
              </button>
            </dt>
            <dd>
              <details class="pubkey-details">
                <summary>{{ $t('staking.view_consensus_key') }}<Glyph name="down" /></summary>
                <pre>{{ JSON.stringify(v.consensus_pubkey, null, 2) }}</pre>
              </details>
            </dd>
          </div>
        </dl>
      </section>
    </div>

    <ValidatorDelegators
      :key="JSON.stringify([props.chain, props.validator, blockchain.endpoint.address])"
      :chain="props.chain"
      :validator="props.validator"
    />
    <TransactionHistory
      :key="blockchain.endpoint.address"
      kind="validator"
      :chain="props.chain"
      :address="validator"
    />

    <div v-if="copiedKey || copyError" class="copy-toast" role="status" aria-live="polite">
      <Glyph :name="copyError ? 'close' : 'check'" />
      <span>{{ copyError ? 'Copy failed' : $t('account.copied') }}</span>
    </div>
  </div>
</template>

<style scoped>
.validator-page {
  font-variant-numeric: tabular-nums;
}
.val-hero {
  padding: clamp(20px, 2.4vw, 30px);
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.val-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
}
.val-identity {
  display: flex;
  align-items: flex-start;
  gap: 18px;
  min-width: 0;
  flex: 1 1 320px;
}
.val-avatar {
  position: relative;
  width: 68px;
  height: 68px;
  border-radius: 18px;
  overflow: hidden;
  flex: none;
  display: grid;
  place-items: center;
  background: var(--soft);
  border: 1px solid color-mix(in srgb, var(--accent) 26%, transparent);
  color: var(--accent);
  font-size: 26px;
  font-weight: 740;
}
.val-avatar img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 0.2s;
}
.val-avatar img.loaded {
  opacity: 1;
}
.val-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.val-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
}
.val-title-row h2 {
  font-size: clamp(22px, 2vw, 28px);
  font-weight: 740;
  letter-spacing: -0.03em;
  line-height: 1.2;
  overflow-wrap: anywhere;
}
.val-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 99px;
  font-size: 12px;
  font-weight: 630;
  color: var(--text-secondary);
  background: var(--raised);
  border: 1px solid var(--stroke);
}
.val-pill::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.val-pill.bonded {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 11%, transparent);
  border-color: color-mix(in srgb, var(--green) 24%, transparent);
}
.val-pill.jailed {
  color: var(--danger-ink);
  background: color-mix(in srgb, var(--danger-ink) 12%, transparent);
  border-color: color-mix(in srgb, var(--danger-ink) 28%, transparent);
}
.val-id-code {
  font-size: 12px;
  color: var(--muted);
  word-break: break-all;
}
.val-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-top: 2px;
}
.val-meta-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}
.val-meta-link:hover {
  color: var(--accent);
}
.val-meta-link svg {
  width: 15px;
  height: 15px;
  flex: none;
  color: var(--muted);
}
.val-meta-link:hover svg {
  color: var(--accent);
}
.val-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.val-bio {
  font-size: 14px;
  line-height: 1.65;
  color: var(--text-secondary);
  padding-top: 16px;
  border-top: 1px solid var(--line);
}
.val-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}
.val-metric {
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--bg-active);
  border: 1px solid var(--line);
}
.val-metric dt {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 560;
  color: var(--text-secondary);
}
.val-metric dt svg {
  width: 15px;
  height: 15px;
  color: var(--accent);
  flex: none;
}
.val-metric dd {
  margin-top: 8px;
  font-size: 17px;
  font-weight: 690;
  letter-spacing: -0.02em;
  color: var(--text-main);
  overflow-wrap: anywhere;
}
.val-metric dd small {
  margin-left: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.val-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.15fr);
  gap: 18px;
  margin-top: 18px;
  align-items: stretch;
}
.rewards-card,
.addr-card {
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.rewards-card h3,
.addr-card h3 {
  font-size: 18px;
  font-weight: 690;
  letter-spacing: -0.02em;
}
.rewards-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.reward-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.group-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}
.token-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.token-pill {
  display: inline-flex;
  align-items: center;
  padding: 6px 11px;
  border-radius: 10px;
  background: var(--bg-active);
  border: 1px solid var(--stroke);
  font-size: 13px;
  font-weight: 630;
  color: var(--text-main);
}
.empty-note {
  font-size: 13px;
  color: var(--muted);
}
.addr-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.addr-item {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}
.addr-item:last-child {
  padding-bottom: 0;
  border-bottom: none;
}
.addr-item dt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 580;
  color: var(--text-secondary);
  margin-bottom: 4px;
}
.addr-item dd {
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-main);
  word-break: break-all;
}
.addr-link {
  color: var(--accent);
}
.addr-link:hover {
  text-decoration: underline;
}
.copy-btn {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: var(--muted);
  background: transparent;
}
.copy-btn:hover {
  background: var(--raised);
  color: var(--text-main);
}
.copy-btn.copied {
  color: var(--green);
}
.copy-btn svg {
  width: 14px;
  height: 14px;
}
.pubkey-details summary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  color: var(--accent);
  font-size: 12px;
  font-weight: 620;
  list-style: none;
}
.pubkey-details summary::-webkit-details-marker {
  display: none;
}
.pubkey-details summary svg {
  width: 14px;
  height: 14px;
}
.pubkey-details[open] summary svg {
  transform: rotate(180deg);
}
.pubkey-details pre {
  margin-top: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-active);
  border: 1px solid var(--line);
  font-size: 11px;
  white-space: pre-wrap;
  word-break: break-all;
  color: var(--text-secondary);
}
.copy-toast {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 70;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 12px;
  background: var(--raised);
  border: 1px solid var(--stroke);
  color: var(--green);
  font-size: 13px;
  font-weight: 620;
  box-shadow: 0 12px 36px #0006;
}
.copy-toast svg {
  width: 16px;
  height: 16px;
}
@media (max-width: 1080px) {
  .val-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .addr-card {
    grid-column: 1 / -1;
  }
}
@media (max-width: 760px) {
  .val-avatar {
    width: 54px;
    height: 54px;
    border-radius: 14px;
    font-size: 21px;
  }
  .val-actions {
    width: 100%;
  }
  .val-actions .btn {
    flex: 1 1 130px;
  }
  .val-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .val-metric {
    padding: 12px;
  }
  .val-metric dd {
    font-size: 15px;
  }
  .val-grid {
    grid-template-columns: 1fr;
    gap: 14px;
  }
  .rewards-card,
  .addr-card {
    padding: 18px;
  }
}
</style>
