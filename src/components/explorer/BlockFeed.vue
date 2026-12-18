<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useFormatter, useBlockchain } from '@/stores';
import type { FeedRow } from '@/libs/blockFeed';
import Glyph from './Glyph.vue';
defineProps<{ blocks: FeedRow[]; syncing: boolean }>();
const format = useFormatter();
const chain = useBlockchain();
const now = ref(Date.now());
let timer: ReturnType<typeof setInterval>;
onMounted(() => { timer = setInterval(() => now.value = Date.now(), 1000); });
onUnmounted(() => clearInterval(timer));
function age(time: string) {
  const seconds = Math.max(0, Math.floor((now.value - Date.parse(time)) / 1000));
  if (seconds < 60) return seconds + 's';
  if (seconds < 3600) return Math.floor(seconds/60) + 'm';
  return format.toDay(time, 'long');
}
function proposerName(address: string) {
  return format.validator(address) || address;
}
function proposerInitial(address: string) {
  const name = proposerName(address);
  return name?.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() || '•';
}
</script>
<template>
  <div class="v-feed">
    <div class="v-feed-row v-columns">
      <span>{{ $t('explorer.height') }}</span><span>{{ $t('explorer.proposer') }}</span>
      <span>{{ $t('explorer.txs') }}</span><span>{{ $t('explorer.age') }}</span>
    </div>
    <RouterLink class="v-feed-row" v-for="block in blocks" :key="block.header.height"
      :to="'/' + chain.chainName + '/block/' + block.header.height">
      <strong><Glyph name="cube" />{{ Number(block.header.height).toLocaleString() }}</strong>
      <span class="proposer-cell" :title="block.header.proposer_address">
        <i class="proposer-badge" aria-hidden="true">{{ proposerInitial(block.header.proposer_address) }}</i>
        <span class="truncate">{{ proposerName(block.header.proposer_address) }}</span>
      </span>
      <span class="tx-count-cell">
        <span v-if="block.transactions > 0" class="tx-pill">{{ block.transactions }}</span>
        <span v-else class="tx-zero">0</span>
      </span>
      <time :title="block.header.time" :datetime="block.header.time">{{ age(block.header.time) }}</time>
    </RouterLink>
    <div v-if="syncing" class="v-feed-sync" role="status">
      <Glyph name="refresh" />{{ $t('explorer.feed.history') }}
    </div>
    <div v-if="!blocks.length" class="p-8 text-center text-secondary">{{ $t('explorer.empty') }}</div>
  </div>
</template>
<style scoped>
.v-feed { font-variant-numeric:tabular-nums; overflow:hidden; border-radius:0 0 20px 20px; }
.v-feed-sync { display:flex; align-items:center; gap:8px; padding:16px 24px; background:var(--bg-active); border-top:1px solid var(--line); font-size:13px; color:var(--text-secondary); }
.v-feed-sync svg { width:16px; color:var(--accent); }
.v-feed-row { display:grid; grid-template-columns:28% 1fr 14% 18%; align-items:center; gap:8px; padding:0 24px; min-height:59px; border-top:1px solid var(--line); }
.v-feed-row>:last-child { text-align:right; color:var(--text-secondary); font-size:13px; }
.v-feed-row>:nth-child(3) { text-align:center; }
.v-feed-row strong { display:flex; align-items:center; gap:11px; color:var(--accent); font-weight:670; }
.v-feed-row svg { width:19px; color:var(--accent); transition:transform .23s var(--ease); }
.proposer-cell { display:flex; align-items:center; gap:10px; min-width:0; }
.proposer-badge {
  width:26px; height:26px; border-radius:50%; display:grid; place-items:center;
  font-style:normal; font-size:11.5px; font-weight:700; color:var(--accent);
  background:var(--soft); border:1px solid var(--stroke); flex:none;
}
.tx-count-cell { display:flex; justify-content:center; }
.tx-pill {
  display:inline-flex; align-items:center; justify-content:center;
  min-width:28px; padding:2px 9px; border-radius:999px;
  font-size:12px; font-weight:700; color:var(--green);
  background:color-mix(in srgb, var(--green) 14%, transparent);
}
.tx-zero { color:var(--muted); font-weight:500; }
a.v-feed-row { font-weight:540; }
a:hover { background:var(--bg-active); }
a:hover svg { transform:translateY(-2px); }
a:focus-visible { outline-offset:-3px; }
.v-columns:first-child { border-top:0; }
.v-columns, .v-columns>:last-child { font-size:13px; color:var(--text-secondary); font-weight:590; }
.v-columns { min-height:42px; background:var(--bg-active); }
@media(max-width:760px) {
  .v-feed-row { padding:0 16px; grid-template-columns:minmax(5.5rem,29%) minmax(0,1fr) 13% 14%; font-size:13px; }
  .v-feed-row svg, .proposer-badge { display:none; }
  .v-columns { font-size:12px; }
  .v-feed-row>:last-child { font-size:12px; }
}
@media(max-width:374px) {
  .v-feed-row { padding-inline:12px; font-size:12px; grid-template-columns:82px minmax(0,1fr) 15% 14%; }
  .v-columns { font-size:11px; }
}
</style>
