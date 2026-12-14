<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { newestQuote, fetchDoraQuote, type DoraQuote } from '@/libs/doraQuote';
import DoraTrend from './DoraTrend.vue';
import Glyph from './Glyph.vue';
import { useIndexModule } from '@/modules/[chain]/indexStore';

const market = useIndexModule();
const value = ref<DoraQuote>();
const loading = ref(true);
const now = ref(Date.now());
const quote = computed(() => newestQuote(value.value, market.coinInfo, now.value));
const delayed = computed(() => quote.value && now.value - quote.value.asOf * 1000 >= 600000);
const clock = computed(() => new Date((quote.value?.asOf || 0) * 1000));
const change = computed(() => quote.value?.change);
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumSignificantDigits: 6,
});
const percent = new Intl.NumberFormat('en-US', {
  signDisplay: 'exceptZero',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
let timer: number;
let lastCheck = 0;
async function refresh(retry = false) {
  now.value = Date.now();
  if (document.hidden || (!retry && now.value - lastCheck < (quote.value ? 120000 : 30000))) return;
  lastCheck = now.value;
  loading.value = true;
  value.value = await fetchDoraQuote(retry);
  now.value = Date.now();
  loading.value = false;
}
const onVisible = () => refresh();
onMounted(() => {
  refresh();
  timer = window.setInterval(refresh, 30000);
  document.addEventListener('visibilitychange', onVisible);
});
onUnmounted(() => {
  window.clearInterval(timer);
  document.removeEventListener('visibilitychange', onVisible);
});
</script>

<template>
  <div class="dora-price">
    <div class="spot">
      <div class="pair">
        <img src="../../assets/logo.svg" alt="" width="34" height="34" />
        <strong>DORA <span>/ USD</span></strong>
        <span class="reference">{{ $t('market.reference') }}</span>
      </div>
      <div v-if="quote" class="quote">
        <strong>{{ usd.format(quote.usd) }}</strong>
        <span v-if="change != null && Number.isFinite(change)" class="change" :class="{ negative: change < 0 }">
          {{ percent.format(change) }}% · 24h
        </span>
      </div>
      <span v-else class="unavailable" role="status">
        {{ $t(loading ? 'market.loading' : 'market.unavailable') }}
        <button v-if="!loading" class="retry" @click="refresh(true)">
          <Glyph name="refresh" />{{ $t('market.retry') }}
        </button>
      </span>
      <div v-if="quote" class="source">
        <span v-if="delayed" class="delayed">{{ $t('market.delayed') }}</span>
        <time :datetime="clock.toISOString()" :title="clock.toLocaleString()"
          >{{ clock.toISOString().slice(11, 16) }} UTC</time
        >
        <a
          :href="
            quote.source === 'CoinGecko'
              ? 'https://www.coingecko.com/en/coins/dora-factory'
              : 'https://coins.llama.fi/prices/current/coingecko:dora-factory-2'
          "
          target="_blank"
          rel="noopener noreferrer"
          >{{ quote.source }}<Glyph name="external"
        /></a>
      </div>
    </div>
    <DoraTrend :usd="usd" :percent="percent" />
  </div>
</template>
<style scoped>
.dora-price,
.pair,
.quote,
.source,
.source a {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.dora-price {
  border-bottom: 1px solid var(--line);
  padding: 17px 0;
  margin: 0 clamp(22px, 2.4vw, 40px) 25px;
  display:grid;
  grid-template-columns: minmax(270px, 30%) minmax(0, 1fr);
  gap: 18px 32px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: var(--text-secondary);
}
.spot { display:grid; gap:9px; }
.unavailable, .retry {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.retry {
  color: var(--accent);
  font-weight: 630;
  border-radius: 10px;
  padding: 6px 10px;
  background: var(--raised);
}
.retry:hover { background: var(--bg-active); }
.retry svg { width: 15px; }
strong {
  color: var(--text-main);
  font-size: 16px;
  font-weight: 690;
  letter-spacing: -0.02em;
}
strong span {
  color: var(--text-secondary);
  font-weight: 520;
}
.reference,
.change {
  font-size: 12px;
  font-weight: 620;
  border-radius: 9px;
  padding: 4px 9px;
}
.reference {
  background: var(--raised);
}
.quote strong {
  font-size: clamp(24px, 2.2vw, 32px);
  letter-spacing: -0.03em;
}
.change {
  color: var(--green);
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.negative {
  color: var(--danger-ink);
}
.source {
  font-size: 12px;
}
.source a {
  gap: 3px;
  font-weight: 610;
}
.source a:hover,
.delayed {
  color: var(--accent);
}
.source svg {
  width: 14px;
  height: 14px;
}
@media (max-width: 960px) {
  .dora-price {
    gap: 8px 14px;
  }
  .source {
    gap: 6px;
  }
}
@media (max-width: 760px) {
  .dora-price {
    margin: 0 16px 18px;
    padding: 15px 0;
    grid-template-columns:minmax(0,1fr);
    gap: 16px;
  }
  .pair img {
    width: 26px;
    height: 26px;
  }
  .pair,
  .quote {
    gap: 8px;
  }
  .source {
    width: 100%;
    margin-left: 0;
    gap: 10px;
  }
  .source a {
    margin-left: auto;
  }
}
@media (max-width: 374px) {
  .dora-price {
    margin-inline: 11px;
  }
  .quote strong {
    font-size: 20px;
  }
  .change {
    padding-inline: 6px;
    font-size: 11px;
  }
}
</style>
