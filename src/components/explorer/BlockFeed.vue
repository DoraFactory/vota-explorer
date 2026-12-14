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
</script>
<template>
  <div class="v-feed">
    <div class="v-feed-row v-columns">
      <span>{{ $t('explorer.height') }}</span><span>{{ $t('explorer.proposer') }}</span>
      <span>{{ $t('explorer.txs') }}</span><span>{{ $t('explorer.age') }}</span>
    </div>
    <RouterLink class="v-feed-row" v-for="block in blocks" :key="block.header.height"
      :to="'/' + chain.chainName + '/block/' + block.header.height">
      <strong><Glyph name="cube" />{{ block.header.height }}</strong>
      <span class="truncate" :title="block.header.proposer_address">{{ format.validator(block.header.proposer_address) || block.header.proposer_address }}</span>
      <span>{{ block.transactions }}</span>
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
.v-feed-row { display:grid; grid-template-columns:30% 1fr 12% 21%; align-items:center; gap:4px; padding:0 24px; min-height:59px; border-top:1px solid var(--line); }
.v-feed-row>:last-child { text-align:right; color:var(--text-secondary); font-size:13px; }
.v-feed-row>:nth-child(3) { text-align:center; }
.v-feed-row strong { display:flex; align-items:center; gap:11px; color:var(--accent); font-weight:670; }
.v-feed-row svg { width:19px; color:var(--accent); transition:transform .23s var(--ease); }
a.v-feed-row { font-weight:540; }
a:hover { background:var(--bg-active); }
a:hover svg { transform:translateY(-2px); }
a:focus-visible { outline-offset:-3px; }
.v-columns:first-child { border-top:0; }
.v-columns, .v-columns>:last-child { font-size:13px; color:var(--text-secondary); font-weight:590; }
.v-columns { min-height:42px; background:var(--bg-active); }
@media(max-width:760px) {
  .v-feed-row { padding:0 16px; grid-template-columns:minmax(5rem,27%) minmax(0,1fr) 13% 14%; font-size:13px; }
  .v-feed-row svg { display:none; }
  .v-columns { font-size:12px; }
  .v-feed-row>:last-child { font-size:12px; }
}
@media(max-width:374px) {
  .v-feed-row { padding-inline:12px; font-size:12px; grid-template-columns:74px minmax(0,1fr) 16% 14%; }
  .v-columns { font-size:11px; }
}
</style>
