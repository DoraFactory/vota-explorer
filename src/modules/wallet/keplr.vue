<script setup lang="ts">
import { ref, computed } from 'vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { useI18n } from 'vue-i18n';
import { useDashboard, type ChainConfig, useBlockchain } from '@/stores';
import { CosmosRestClient } from '@/libs/client';
import { onMounted } from 'vue';

const { t } = useI18n();
const pending = ref(false);
const approved = ref(false);
const error = ref('');
const conf = ref('');
const dashboard = useDashboard();
const selected = ref({} as ChainConfig);

onMounted(() => {
  const chainStore = useBlockchain();
  selected.value = chainStore.current || Object.values(dashboard.chains)[0];
  initParamsForKeplr().catch(() => {
    error.value = t('holdings.unavailable');
  });
});
async function initParamsForKeplr() {
  const chain = selected.value;
  if (!chain.endpoints?.rest?.at(0)) throw new Error('Endpoint does not set');
  const client = CosmosRestClient.newDefault(chain.endpoints.rest?.at(0)?.address || '');
  const b = await client.getBaseBlockLatest();
  const chainid = b.block.header.chain_id;

  const gasPriceStep = chain.keplrPriceStep || {
    low: 0.01,
    average: 0.025,
    high: 0.03,
  };
  const coinDecimals =
    chain.assets[0].denom_units.find((x) => x.denom === chain.assets[0].symbol.toLowerCase())?.exponent || 6;
  conf.value = JSON.stringify(
    {
      chainId: chainid,
      chainName: chain.chainName,
      rpc: chain.endpoints?.rpc?.at(0)?.address,
      rest: chain.endpoints?.rest?.at(0)?.address,
      bip44: {
        coinType: Number(chain.coinType),
      },
      coinType: Number(chain.coinType),
      bech32Config: {
        bech32PrefixAccAddr: chain.bech32Prefix,
        bech32PrefixAccPub: `${chain.bech32Prefix}pub`,
        bech32PrefixValAddr: `${chain.bech32Prefix}valoper`,
        bech32PrefixValPub: `${chain.bech32Prefix}valoperpub`,
        bech32PrefixConsAddr: `${chain.bech32Prefix}valcons`,
        bech32PrefixConsPub: `${chain.bech32Prefix}valconspub`,
      },
      currencies: [
        {
          coinDenom: chain.assets[0].symbol,
          coinMinimalDenom: chain.assets[0].base,
          coinDecimals,
          coinGeckoId: chain.assets[0].coingecko_id || 'unknown',
        },
      ],
      feeCurrencies: [
        {
          coinDenom: chain.assets[0].symbol,
          coinMinimalDenom: chain.assets[0].base,
          coinDecimals,
          coinGeckoId: chain.assets[0].coingecko_id || 'unknown',
          gasPriceStep,
        },
      ],
      gasPriceStep,
      stakeCurrency: {
        coinDenom: chain.assets[0].symbol,
        coinMinimalDenom: chain.assets[0].base,
        coinDecimals,
        coinGeckoId: chain.assets[0].coingecko_id || 'unknown',
      },
      features: chain.keplrFeatures || [],
    },
    null,
    '\t'
  );
}

const network = computed(() => (conf.value ? JSON.parse(conf.value) : null));
async function suggest() {
  error.value = '';
  const keplr = (window as Window & { keplr?: { experimentalSuggestChain(config: unknown): Promise<void> } })
    .keplr;
  if (!keplr) {
    error.value = t('holdings.install');
    return;
  }
  pending.value = true;
  try {
    await keplr.experimentalSuggestChain(network.value);
    approved.value = true;
  } catch (e) {
    error.value = String(e);
  } finally {
    pending.value = false;
  }
}
</script>
<template>
  <div class="v-section-heading">
    <h1>{{ $t('holdings.keplr') }}</h1>
  </div>
  <section class="v-card setup">
    <template v-if="network">
      <h2>{{ selected.prettyName || selected.chainName }}</h2>
      <dl>
        <div>
          <dt>{{ $t('holdings.network') }}</dt>
          <dd>{{ network.chainId }}</dd>
        </div>
        <div>
          <dt>RPC</dt>
          <dd>{{ network.rpc }}</dd>
        </div>
        <div>
          <dt>REST</dt>
          <dd>{{ network.rest }}</dd>
        </div>
      </dl>
      <details>
        <summary>{{ $t('holdings.details') }}</summary>
        <textarea
          :value="conf"
          readonly
          class="textarea"
          rows="12"
          :aria-label="$t('holdings.details')"
        ></textarea>
      </details>
      <button class="v-primary" :disabled="pending || approved" @click="suggest">
        <Glyph :name="approved ? 'check' : 'wallet'" />{{
          $t(approved ? 'holdings.approved' : 'holdings.keplr')
        }}
      </button>
    </template>
    <p v-else-if="!error" role="status">…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <RouterLink class="v-link" to="/wallet/accounts"
      >{{ $t('explorer.accountDetails') }} <Glyph name="arrow"
    /></RouterLink>
  </section>
</template>
<style scoped>
.setup {
  padding: clamp(18px, 3vw, 34px);
  display: grid;
  justify-items: start;
  gap: 20px;
  overflow-wrap: anywhere;
}
dl,
details,
textarea {
  width: 100%;
  min-width: 0;
}
dl > div {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 16px 0;
  border-top: 1px solid var(--line);
}
dt {
  width: 130px;
  color: var(--text-secondary);
}
dd {
  font-weight: 580;
}
summary {
  cursor: pointer;
  font-weight: 620;
}
textarea {
  margin-top: 14px;
  font: 13px/1.6 monospace;
}
[role='alert'] {
  color: var(--danger-ink);
}
</style>
