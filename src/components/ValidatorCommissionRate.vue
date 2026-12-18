<script setup lang="ts">
import { computed, type PropType } from 'vue';
import { useFormatter } from '@/stores';
import type { CommissionRate } from '@/types';

const props = defineProps({
  commission: { type: Object as PropType<CommissionRate> },
});

const format = useFormatter();

const rate = computed(() => Number(props.commission?.commission_rates?.rate || 0) * 100);
const change = computed(() => Number(props.commission?.commission_rates?.max_change_rate || 0) * 100);
const max = computed(() => Number(props.commission?.commission_rates?.max_rate || 0) * 100);

const formatPct = (n: number) =>
  Number.isFinite(n) ? `${Number(n.toFixed(2))}%` : '—';

// 260° arc gauge matching the obsidian/amber design language.
const arcSpan = 260;
const gaugeRatio = computed(() => {
  const cap = max.value > 0 ? max.value : 100;
  return Math.max(0, Math.min(1, rate.value / cap));
});
const maxRatio = computed(() => Math.max(0, Math.min(1, max.value / 100)));
const trackLength = (arcSpan / 360) * 100;
const rateLength = computed(() => gaugeRatio.value * trackLength);
const updatedText = computed(() =>
  props.commission?.update_time && !props.commission.update_time.startsWith('0001-')
    ? format.toDay(props.commission.update_time, 'short')
    : '—'
);
</script>

<template>
  <section class="v-card commission-card">
    <div class="commission-head">
      <h3>{{ $t('staking.commission_rate') }}</h3>
      <span class="updated">{{ $t('staking.updated_at', { time: updatedText }) }}</span>
    </div>

    <div class="gauge" aria-hidden="true">
      <svg viewBox="0 0 200 175" fill="none">
        <circle
          cx="100"
          cy="104"
          r="76"
          stroke="var(--stroke)"
          stroke-width="14"
          stroke-linecap="round"
          pathLength="100"
          :stroke-dasharray="`${trackLength} 100`"
          transform="rotate(140 100 104)"
        />
        <circle
          v-if="rateLength > 0"
          cx="100"
          cy="104"
          r="76"
          stroke="var(--bright)"
          stroke-width="14"
          stroke-linecap="round"
          pathLength="100"
          :stroke-dasharray="`${rateLength} 100`"
          transform="rotate(140 100 104)"
        />
        <circle
          cx="100"
          cy="104"
          r="61"
          stroke="var(--muted)"
          stroke-opacity=".35"
          stroke-width="3"
          pathLength="100"
          :stroke-dasharray="`0.22 1.78`"
          :stroke-dashoffset="100 - maxRatio * 20"
        />
      </svg>
      <div class="gauge-label">
        <strong>{{ formatPct(rate) }}</strong>
        <span>{{ $t('staking.commission_rate') }}</span>
      </div>
    </div>

    <dl class="commission-meta">
      <div>
        <dt><i class="dot dot-rate" />{{ $t('staking.rate_label') }}</dt>
        <dd>{{ formatPct(rate) }}</dd>
      </div>
      <div>
        <dt><i class="dot dot-change" />{{ $t('staking.daily_change') }}</dt>
        <dd>±{{ formatPct(change) }}</dd>
      </div>
      <div>
        <dt><i class="dot dot-max" />{{ $t('staking.max_rate') }}</dt>
        <dd>{{ formatPct(max) }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.commission-card {
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  font-variant-numeric: tabular-nums;
}
.commission-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.commission-head h3 {
  font-size: 18px;
  font-weight: 690;
  letter-spacing: -0.02em;
  color: var(--text-main);
}
.updated {
  font-size: 12px;
  color: var(--muted);
}
.gauge {
  position: relative;
  width: min(220px, 100%);
  aspect-ratio: 200 / 175;
  margin: 2px auto;
  display: grid;
  place-items: center;
}
.gauge svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.gauge-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding-top: 12px;
}
.gauge-label strong {
  font-size: 32px;
  font-weight: 740;
  letter-spacing: -0.035em;
  line-height: 1.1;
  color: var(--text-main);
}
.gauge-label span {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}
.commission-meta {
  display: grid;
  gap: 8px;
  border-top: 1px solid var(--line);
  padding-top: 14px;
}
.commission-meta > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
}
.commission-meta dt {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text-secondary);
}
.commission-meta dd {
  font-weight: 640;
  color: var(--text-main);
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}
.dot-rate {
  background: var(--bright);
}
.dot-change {
  background: var(--green);
}
.dot-max {
  background: var(--muted);
}
</style>
