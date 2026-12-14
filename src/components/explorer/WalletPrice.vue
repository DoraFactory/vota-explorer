<script setup lang="ts">
import { computed, ref, watch } from 'vue';
const props = defineProps<{ id: string; quantity: string }>();
const options = ['usd', 'cny', 'eur', 'hkd', 'jpy', 'sgd', 'krw', 'btc', 'eth'];
const stored = localStorage.getItem('currency') || '';
const currency = ref(options.includes(stored) ? stored : 'usd');
const price = ref<number>();
const change = ref<number>();
const series = ref<number[]>([]);
watch(
  [currency, () => props.id],
  async ([unit, id], _, cleanup) => {
    const request = new AbortController();
    cleanup(() => request.abort());
    price.value = undefined;
    change.value = undefined;
    series.value = [];
    try {
      const params = new URLSearchParams({ vs_currency: unit, ids: id, sparkline: 'true' });
      const res = await fetch('https://api.coingecko.com/api/v3/coins/markets?' + params, {
        signal: request.signal,
      });
      if (!res.ok) return;
      const [item] = await res.json();
      if (request.signal.aborted || item?.id !== id || !Number.isFinite(item.current_price)) return;
      price.value = item.current_price;
      if (Number.isFinite(item.price_change_percentage_24h)) change.value = item.price_change_percentage_24h;
      series.value = item.sparkline_in_7d?.price || [];
    } catch {
      /* Optional market data never blocks on-chain balances. */
    }
  },
  { immediate: true }
);
const points = computed(() => {
  const low = Math.min(...series.value);
  const delta = Math.max(...series.value) - low || 1;
  return series.value.map((value, i) => i + ',' + (29 - ((value - low) * 28) / delta)).join(' ');
});
function save() {
  localStorage.setItem('currency', currency.value);
}
</script>

<template>
  <div class="price">
    <strong>{{
      price == null
        ? '—'
        : '≈ ' +
          (price * Number(quantity.replace(/,/g, ''))).toLocaleString('en-US', {
            maximumSignificantDigits: 7,
          })
    }}</strong>
    <select v-model="currency" aria-label="Currency" @change="save">
      <option v-for="unit in options" :key="unit" :value="unit">{{ unit.toUpperCase() }}</option>
    </select>
    <span v-if="change != null">24h {{ change.toFixed(2) }}%</span>
    <svg v-if="points" :viewBox="'0 0 ' + series.length + ' 30'" aria-label="7d">
      <polyline :points="points" />
    </svg>
  </div>
</template>
<style scoped>
.price {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
select {
  background: var(--raised);
  border-radius: 8px;
  padding: 5px;
}
svg {
  width: 100px;
  stroke: var(--accent);
  stroke-width: 2;
  fill: none;
}
</style>
