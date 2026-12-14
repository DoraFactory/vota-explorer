<script setup lang="ts">
import { computed } from 'vue';
import { useBankStore, useBaseStore, useBlockchain, useFormatter, useMintStore, useStakingStore } from '@/stores';
import DoraPrice from './DoraPrice.vue';
import Glyph from './Glyph.vue';
import BlockFeed from './BlockFeed.vue';
import NavbarSearch from '@/layouts/components/NavbarSearch.vue';
import { useBlockFeed } from './useBlockFeed';
const base = useBaseStore();
const bank = useBankStore();
const staking = useStakingStore();
const mint = useMintStore();
const chain = useBlockchain();
const format = useFormatter();
const { blocks, interval, syncing } = useBlockFeed();
const bonded = computed(() => staking.pool?.bonded_tokens);
const ratio = computed(() => {
  if (!bonded.value || !Number(bank.supply.amount)) return null;
  const percent = Number(bonded.value) / Number(bank.supply.amount) * 100;
  return percent >= 0 && percent <= 100 ? percent : null;
});
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
const metrics = computed(() => {
  const block = base.latest?.block;
  const height = blocks.value[0]?.header.height ?? block?.header.height;
  return [
    { name: 'height', icon: 'layers', value: height ? Number(height).toLocaleString('en-US') : null },
    { name: 'time', icon: 'clock', value: interval.value, unit: 's' },
    { name: 'validators', icon: 'nodes', value: block?.last_commit?.signatures?.length },
    { name: 'bonded', icon: 'lock', value: bonded.value ? compact.format(Number(bonded.value) / 1e18) : null },
  ] as const;
});
</script>
<template>
  <div class="v-hero">
    <img class="block-art" src="@/assets/dora-block.webp" alt="" fetchpriority="high" />
    <div class="hero-copy">
      <h1>Dora Vota <span>{{ $t('explorer.title') }}</span></h1>
      <NavbarSearch inline hero />
    </div>
  </div>
  <section class="v-card overview-stats">
    <DoraPrice />
    <dl class="v-metrics">
      <div v-for="metric in metrics" :key="metric.name">
        <dt><Glyph :name="metric.icon" />{{ $t('explorer.' + metric.name) }}</dt>
        <dd>{{ metric.value ?? '—' }}<small v-if="'unit' in metric && metric.value">{{ metric.unit }}</small></dd>
      </div>
    </dl>
  </section>
  <div class="v-dashboard">
    <section class="v-card">
      <div class="v-card-head">
        <h2>{{ $t('explorer.latest') }} <span v-if="base.feedStatus === 'live'" class="v-dot ready"></span>
          <small v-else class="feed-status" role="status">{{ $t('explorer.feed.' + base.feedStatus) }}</small></h2>
        <RouterLink class="v-link" :to="'/' + chain.chainName + '/block'">{{ $t('explorer.view') }} <Glyph name="arrow" /></RouterLink>
      </div>
      <BlockFeed :syncing="syncing" :blocks="blocks.slice(0,6)" />
    </section>
    <section class="v-card supply-chart">
      <div class="v-card-head">
        <h2>{{ $t('explorer.supply') }}</h2>
        <RouterLink class="v-link" :to="'/' + chain.chainName + '/supply'" :aria-label="$t('module.supply')"><Glyph name="external"/></RouterLink>
      </div>
      <div class="supply-figure">
        <svg viewBox="0 0 200 200" fill="none" stroke-width="16" aria-hidden="true">
          <circle cx="100" cy="100" r="87" stroke="var(--stroke)"/>
          <circle v-if="ratio !== null" cx="100" cy="100" r="87" stroke="var(--bright)" stroke-linecap="round"
            transform="rotate(-90 100 100)" pathLength="100" :stroke-dasharray="ratio + ' 100'" />
          <circle cx="100" cy="100" r="71" stroke="var(--muted)" stroke-opacity=".5" stroke-width="4" pathLength="100" stroke-dasharray=".22 1.78"/>
        </svg>
        <strong>{{ ratio !== null ? ratio.toFixed(2) + '%' : '—' }}</strong>
        <span>{{ $t('explorer.ratio') }}</span>
      </div>
      <dl>
        <div><dt>{{ $t('explorer.total') }}</dt><dd>{{ bank.supply?.amount ? format.formatTokenAmount(bank.supply) : '—' }}</dd></div>
        <div><dt>{{ $t('explorer.circulation') }}</dt><dd>{{ bank.circulateSupply?.amount ? format.formatTokenAmount(bank.circulateSupply) : '—' }}</dd></div>
        <div><dt>{{ $t('explorer.bonded') }}</dt><dd>{{ bonded ? format.formatTokenAmount({ amount: bonded, denom: 'peaka' }) : '—' }}</dd></div>
        <div><dt>{{ $t('explorer.inflation') }}</dt><dd>{{ mint.loaded ? format.formatDecimalToPercent(mint.inflation) : '—' }}</dd></div>
      </dl>
    </section>
  </div>
</template>
<style scoped>
.v-hero { position:relative; isolation:isolate; display:flex; align-items:center; min-height:300px; margin:-36px calc(50% - 50vw) -48px; padding:0 max(calc((100vw - 1280px)/2),56px) 36px; background:#0b0c0f; overflow:hidden; }
.block-art {
  position:absolute; right:max(0px,50% - 810px); top:0; width:810px; max-width:none;
  pointer-events:none; mask-image:linear-gradient(to right,transparent,#000 22%,#000 85%,transparent 100%);
}
@media(max-width:1620px) {
  .block-art { right:0; mask-image:linear-gradient(to right,transparent,#000 27%); }
}
@media(max-width:1350px) {
  .block-art { right:calc(24vw - 330px); mask-image:linear-gradient(to right,transparent 15%,#000 48%); }
}
.v-hero:after { content:''; position:absolute; inset:0; background:linear-gradient(transparent 78%,#0c0d10); pointer-events:none; }
.hero-copy { position:relative; z-index:1; width:min(580px,54vw); color:white; }
h1 { font-size:clamp(42px,3.8vw,60px); line-height:1.13; font-weight:770; letter-spacing:-.04em; margin-bottom:28px; }
h1 span { color:#ff9647; }
h1:lang(zh) span { letter-spacing:-.015em; }
.hero-copy :deep(.v-search) { --stroke:#414045; --muted:#a9a9b3; --text-secondary:#b6b7c1; background:#202126ef; min-height:60px; padding:8px 9px 8px 20px; box-shadow:0 10px 24px #0001; font-size:15px; }
.hero-copy :deep(.v-search button) { width:42px; height:42px; }
.hero-copy :deep([role=alert]) { background:var(--surface); padding:7px 12px; border-radius:8px; }
.v-metrics,.v-dashboard { display:grid; }
.overview-stats { position:relative; margin-bottom:22px; }
.v-metrics { grid-template-columns:repeat(4,1fr); padding-bottom:26px; }
.v-metrics div { padding:0 clamp(22px,2.4vw,40px); }
.v-metrics div+div { border-left:1px solid var(--stroke); }
dt { display:flex; align-items:center; gap:9px; color:var(--text-secondary); font-size:14px; }
dt svg { width:18px; color:var(--accent); }
.v-metrics dd { font-size:32px; letter-spacing:-.03em; font-weight:730; font-variant-numeric:tabular-nums; line-height:1.2; margin-top:10px; }
dd small { color:var(--muted); font-size:20px; margin-left:4px; }
.v-dashboard { grid-template-columns:minmax(0,1.9fr) minmax(350px,1fr); gap:22px; margin-bottom:22px; }
.feed-status { display:inline-block; font-size:12px; font-weight:550; letter-spacing:0; color:var(--accent); background:color-mix(in srgb,var(--accent) 10%,transparent); padding:3px 8px; border-radius:8px; vertical-align:middle; }
h2 .v-dot { margin:0 0 4px 7px; }
.supply-figure { display:flex; flex-direction:column; justify-content:center; align-items:center; position:relative; height:204px; margin:0 auto 15px; font-size:13px; color:var(--text-secondary); }
.supply-figure svg { position:absolute; inset:0; width:100%; height:100%; }
.supply-figure strong { font-weight:740; font-size:30px; letter-spacing:-.035em; color:var(--text-main); }
.supply-chart dl { padding:0 24px 12px; }
.supply-chart dl div { display:flex; justify-content:space-between; padding:9px 0; gap:8px; font-weight:610; font-variant-numeric:tabular-nums; }
.supply-chart dt { font-weight:480; }
.supply-chart dl div+div { border-top:1px solid var(--line); }
@media(max-width:1260px) { .v-hero { padding-inline:32px; } }
@media(max-width:960px) {
  .v-dashboard { grid-template-columns:1fr; }
  .hero-copy { width:56vw; }
  .v-metrics dd { font-size:24px; }
}
@media(max-width:760px) {
  .v-hero { padding:0 18px 25px; margin-top:-22px; margin-bottom:-20px; min-height:220px; }
  .block-art { width:450px; right:calc(21vw - 184px); mask-image:linear-gradient(to right,transparent 24%,black 53%); }
  .hero-copy { width:100%; }
  h1 span { display:block; }
  h1 { font-size:clamp(28px,8.6vw,40px); margin-bottom:20px; }
  .hero-copy :deep(.v-search) { font-size:13px; min-height:52px; gap:8px; padding:6px 6px 6px 12px; }
  .hero-copy :deep(.v-search button) { width:36px; height:36px; }
  .hero-copy :deep(kbd) { display:none; }
  .v-metrics { grid-template-columns:repeat(2,minmax(0,1fr)); padding-bottom:20px; row-gap:20px; }
  .v-metrics div { padding:0 16px; display:flex; flex-direction:column; justify-content:space-between; }
  .v-metrics div:nth-child(odd) { border:none; }
  .v-metrics dd { font-size:23px; margin-top:8px; }
  .v-metrics dt { font-size:13px; font-weight:550; gap:6px; }
  .overview-stats, .v-dashboard { margin-bottom:16px; }
  .v-dashboard { gap:16px; }
}
@media(max-width:374px) {
  .v-metrics div { padding:0 11px; }
  .v-metrics dt { font-size:12px; gap:5px; }
  .v-metrics dd { font-size:20px; }
  .v-metrics dt svg { width:16px; flex:none; }
  .v-card-head h2 { font-size:17px; }
  .supply-chart dl { padding-inline:14px; font-size:13px; }
}
</style>
