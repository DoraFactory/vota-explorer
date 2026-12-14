<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from "vue";

const props = defineProps<{
  usd: Intl.NumberFormat;
  percent: Intl.NumberFormat;
}>();
type Series = { prices: [number, number][]; asOf: number };
const series = shallowRef<Series>();
const loading = ref(false);
const index = ref<number>();
const now = ref(Date.now());
let timer: number;
let next = 0;
const lastIndex = computed(() => (current.value?.prices.length ?? 1) - 1);
const day = new Intl.DateTimeFormat("en-GB", {
  month: "2-digit",
  day: "2-digit",
  timeZone: "UTC",
});
const shortDate = (time: number) =>
  day.format(time).split("/").reverse().join("/");
const current = computed(() =>
  series.value && now.value - series.value.asOf < 7200000
    ? series.value
    : undefined
);

async function refresh(force = false) {
  now.value = Date.now();
  if (document.hidden || loading.value || (!force && now.value < next)) return;
  loading.value = true;
  try {
    const response = await fetch("/api/dora-week", {
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw Error();
    const data: Series = await response.json();
    if (
      !Array.isArray(data.prices) ||
      data.prices.length < 2 ||
      data.asOf !== data.prices[data.prices.length - 1][0]
    )
      throw Error();
    series.value = data;
    index.value = undefined;
    next = Date.now() + 300000;
  } catch {
    next = Date.now() + 60000;
  } finally {
    now.value = Date.now();
    loading.value = false;
  }
}
function tick() {
  refresh();
}
onMounted(() => {
  tick();
  timer = window.setInterval(tick, 30000);
  document.addEventListener("visibilitychange", tick);
});
onUnmounted(() => {
  clearInterval(timer);
  document.removeEventListener("visibilitychange", tick);
});

const chart = computed(() => {
  if (!current.value) return;
  const { prices, asOf } = current.value;
  const [start, base] = prices[0];
  const values = prices.map((p) => p[1]);
  const low = Math.min(...values),
    high = Math.max(...values);
  const points = prices.map(([time, price]) => ({
    time,
    price,
    x: ((time - start) / (asOf - start)) * 100,
    y: high === low ? 50 : 92 - (84 * (price - low)) / (high - low),
  }));
  const path = points
    .map((p) => p.x.toFixed(3) + "," + p.y.toFixed(3))
    .join(" ");
  return {
    points,
    path,
    low,
    high,
    change: (values[values.length - 1] / base - 1) * 100,
    ticks: [0, 1, 2, 3, 4].map((i) =>
      shortDate(start + ((asOf - start) * i) / 4)
    ),
  };
});
const cursor = computed(() =>
  index.value == null ? undefined : chart.value?.points[index.value]
);
const readout = computed(() => {
  const point = cursor.value;
  if (!point) return "";
  return (
    shortDate(point.time) +
    " " +
    new Date(point.time).toISOString().slice(11, 16) +
    " UTC · " +
    props.usd.format(point.price)
  );
});
function inspect(event: PointerEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 100;
  index.value = chart.value?.points.reduce(
    (best, p, i, all) =>
      Math.abs(p.x - x) < Math.abs(all[best].x - x) ? i : best,
    0
  );
}
function move(delta: number) {
  const end = lastIndex.value;
  index.value = Math.max(0, Math.min(end, (index.value ?? end) + delta));
}
</script>

<template>
  <div class="trend">
    <div class="trend-title">
      <b>{{ $t("market.week") }}</b>
      <span v-if="chart" :class="{ down: chart.change < 0 }"
        >{{ percent.format(chart.change) }}%</span
      >
      <small v-if="cursor">{{ readout }}</small>
      <small v-else-if="chart">CoinGecko · UTC</small>
    </div>
    <div v-if="chart" class="plot">
      <div
        class="graph"
        tabindex="0"
        role="slider"
        :aria-label="'DORA / USD · ' + $t('market.week')"
        :aria-valuemin="0"
        :aria-valuemax="lastIndex"
        :aria-valuenow="index ?? lastIndex"
        :aria-valuetext="readout || usd.format(chart.points[lastIndex].price)"
        @pointermove="inspect"
        @pointerdown="inspect"
        @pointerleave="if ($event.pointerType === 'mouse') index = undefined;"
        @pointercancel="index = undefined"
        @focus="index ??= lastIndex"
        @blur="index = undefined"
        @keydown.left.prevent="move(-1)"
        @keydown.right.prevent="move(1)"
        @keydown.home.prevent="index = 0"
        @keydown.end.prevent="index = lastIndex"
        @keydown.esc="index = undefined"
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="dora-area" x1="0" y1="0" x2="0" y2="1">
              <stop stop-color="currentColor" stop-opacity=".29" />
              <stop offset="1" stop-color="currentColor" stop-opacity="0" />
            </linearGradient>
          </defs>
          <polygon
            :points="'0,100 ' + chart.path + ' 100,100'"
            fill="url(#dora-area)"
          />
          <polyline
            :points="chart.path"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            vector-effect="non-scaling-stroke"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        </svg>
        <i v-if="cursor" :style="{ left: cursor.x + '%' }"></i>
        <em
          :style="{
            left: (cursor?.x ?? 100) + '%',
            top: (cursor || chart.points[lastIndex]).y + '%',
          }"
        ></em>
      </div>
      <div class="scale">
        <span>{{ usd.format(chart.high) }}</span
        ><span v-if="chart.high !== chart.low">{{
          usd.format(chart.low)
        }}</span>
      </div>
      <div class="ticks">
        <span v-for="tick in chart.ticks" :key="tick">{{ tick }}</span>
      </div>
    </div>
    <div v-else class="empty" role="status">
      {{ $t(loading ? "market.loading" : "market.noTrend") }}
      <button v-if="!loading" @click="refresh(true)">
        {{ $t("market.retry") }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.trend {
  min-width: 0;
  border-left: 1px solid var(--stroke);
  padding-left: clamp(20px, 3vw, 42px);
}
.trend-title,
.ticks,
.scale,
.empty {
  display: flex;
  align-items: center;
}
.trend-title {
  gap: 8px;
  flex-wrap: wrap;
  line-height: 20px;
}
.trend-title b {
  color: var(--text-main);
  font-size: 14px;
  font-weight: 650;
}
.trend-title > span {
  font-weight: 650;
  color: var(--green);
}
.trend-title .down {
  color: var(--danger-ink);
}
.trend-title small {
  margin-left: auto;
  font-size: 12px;
}
.plot {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 14px;
  margin-top: 7px;
}
.graph {
  position: relative;
  height: 68px;
  color: var(--accent);
  cursor: crosshair;
  touch-action: pan-y;
  background: linear-gradient(var(--line), var(--line)) center / 100% 1px
    no-repeat;
}
.graph svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}
.graph em,
.graph i {
  position: absolute;
  pointer-events: none;
}
.graph i {
  top: 0;
  bottom: 0;
  border-left: 1px dashed currentColor;
}
.graph em {
  transform: translate(-50%, -50%);
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 0 4px var(--soft);
}
.ticks,
.scale {
  font-size: 11px;
  justify-content: space-between;
}
.scale {
  flex-direction: column;
  align-items: flex-end;
}
.empty {
  height: 96px;
  gap: 10px;
  justify-content: center;
}
.empty button {
  color: var(--accent);
  font-weight: 620;
}
@media (max-width: 760px) {
  .trend {
    border: 0;
    border-top: 1px solid var(--line);
    padding: 13px 0 0;
  }
  .trend-title small {
    font-size: 11px;
  }

  .ticks span:nth-child(even) {
    display: none;
  }
}
@media (max-width: 480px) {
  .trend-title:has(+ .plot .graph i) span {
    display: none;
  }
  .trend-title small {
    font-size: clamp(10px, 2.85vw, 12px);
  }
}
</style>
