<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import BlockTabs from '@/components/explorer/BlockTabs.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import TxsElement from '@/components/dynamic/TxsElement.vue';
import DynamicComponent from '@/components/dynamic/DynamicComponent.vue';
import { useRouter } from 'vue-router';
import { useBaseStore, useFormatter } from '@/stores';
import type { Block } from '@/types';
import Countdown from '@chenfengyuan/vue-countdown';

const props = defineProps(['height', 'chain']);

const store = useBaseStore();
const format = useFormatter()
const current = ref({} as Block)
const router = useRouter();
const height = computed(() => Number(props.height || 0))
const latest = computed(() => Number(store.latest?.block?.header.height || 0));
const isFutureBlock = computed(() => height.value > latest.value);
const failed = ref(false);

// Keep navigation responsive and ignore late data from a previous block.
watch([height, isFutureBlock], async ([number, future], _, cleanup) => {
  current.value = {} as Block;
  failed.value = false;
  if (future) return;
  let stale = false;
  cleanup(() => { stale = true; });
  try {
    const data = await store.fetchBlock(number);
    if (!stale) {
      if (Number(data?.block?.header?.height) === number) current.value = data;
      else failed.value = true;
    }
  } catch {
    if (!stale) failed.value = true;
  }
}, { immediate: true });

const remainingBlocks = computed(() => latest.value ? height.value - latest.value : 0);

const estimateTime = computed(() => {
  const seconds = remainingBlocks.value * Number((store.blocktime / 1000).toFixed()) * 1000
  return seconds
})

const estimateDate = computed(() => {
  return new Date(new Date().getTime() + estimateTime.value)
})

const edit = ref(false)
const newHeight = ref(props.height)
watch(height, number => {
  newHeight.value = number;
  edit.value = false;
});
function updateTarget() {
  const number = Number(newHeight.value);
  if (!Number.isSafeInteger(number) || number < 1) return;
  router.push('/' + props.chain + '/block/' + number);
}
</script>
<template>
  <BlockTabs v-if="isFutureBlock" :chain="chain" active="future" />
  <div v-if="failed || !latest || (!isFutureBlock && !current.block)" class="v-card block-message" role="status">
    <Glyph name="cube" />
    {{ $t(failed ? 'block.unavailable' : 'explorer.empty') }}
    <RouterLink v-if="failed" class="v-link" :to="`/${chain}/block`">{{ $t('block.recent') }}</RouterLink>
  </div>
  <div v-else-if="isFutureBlock">
    <section v-if="remainingBlocks > 0" class="v-card future-block">
      <h2><Glyph name="clock" />#{{ height }}</h2>
      <Countdown class="timer" :time="Math.max(0, estimateTime)" v-slot="{ days, hours, minutes, seconds }">
        <span>{{ days }}<small>d</small></span>
        <span>{{ hours }}<small>h</small></span>
        <span>{{ minutes }}<small>m</small></span>
        <span>{{ seconds }}<small>s</small></span>
      </Countdown>
      <p>{{ $t('block.estimated_time') }} <strong>{{ format.toLocaleDate(estimateDate) }}</strong></p>
      <button class="target" :aria-expanded="edit" @click="edit = !edit">
        {{ $t('block.countdown_for_block') }}
        <strong>#{{ height }} <Glyph name="down" /></strong>
      </button>
      <div v-if="edit" class="target-editor">
        <label for="target-height">{{ $t('block.countdown_for_block_input') }}</label>
        <div class="flex gap-2">
          <input id="target-height" min="1" step="1" class="input input-bordered flex-1 min-w-0" v-model="newHeight" type="number" />
          <button class="btn btn-primary" @click="updateTarget()">{{ $t('block.btn_update') }}</button>
        </div>
      </div>
      <dl>
        <div><dt>{{ $t('block.current_height') }}</dt><dd>#{{ store.latest?.block?.header.height }}</dd></div>
        <div><dt>{{ $t('block.remaining_blocks') }}</dt><dd>{{ remainingBlocks }}</dd></div>
        <div><dt>{{ $t('block.average_block_time') }}</dt><dd>{{ (store.blocktime / 1000).toFixed(1) }}s</dd></div>
      </dl>
    </section>
  </div>
  <div v-else class="block-details">
    <section class="v-card">
      <header class="v-card-head">
        <h2 class="height"><Glyph name="cube" />#{{ height }}</h2>
        <div v-if="props.height" class="block-stepper">
          <RouterLink v-if="height > 1" :to="`/${store.blockchain.chainName}/block/${height - 1}`"
            :aria-label="String(height - 1)" :title="'#' + (height - 1)">
            <Glyph name="arrow" class="rotate-180" />
          </RouterLink>
          <RouterLink :to="`/${store.blockchain.chainName}/block/${height + 1}`"
            :aria-label="String(height + 1)" :title="'#' + (height + 1)">
            <Glyph name="arrow" />
          </RouterLink>
        </div>
      </header>
      <DynamicComponent :value="current.block_id" />
    </section>
    <section class="v-card">
      <header class="v-card-head">
        <h2><Glyph name="layers" />{{ $t('block.block_header') }}</h2>
      </header>
      <DynamicComponent :value="current.block?.header" />
    </section>
    <section class="v-card">
      <header class="v-card-head">
        <h2><Glyph name="activity" />{{ $t('account.transactions') }}</h2>
      </header>
      <TxsElement v-if="current.block?.data?.txs?.length" :value="current.block.data.txs" />
      <p v-else class="p-6 text-center text-secondary">{{ $t(current.block ? 'account.no_transactions' : 'explorer.empty') }}</p>
    </section>
    <section class="v-card">
      <header class="v-card-head">
        <h2><Glyph name="shield" />{{ $t('block.last_commit') }}</h2>
      </header>
      <DynamicComponent :value="current.block?.last_commit" />
    </section>
  </div>
</template>

<style scoped>
.block-message { display:flex; align-items:center; justify-content:center; padding:32px; gap:12px; color:var(--text-secondary); flex-wrap:wrap; }
.block-message svg { color:var(--accent); }
.block-details { display:grid; grid-template-columns:minmax(0,1fr); gap:18px; }
.block-details .v-card-head { border-bottom:1px solid var(--stroke); padding-block:15px; }
h2 { display:flex; align-items:center; gap:10px; }
h2 svg { color:var(--accent); flex:none; }
.v-card h2.height { font-size:clamp(20px,3vw,25px); letter-spacing:-.04em; font-variant-numeric:tabular-nums; }
.height svg { width:34px; height:34px; padding:6px; background:var(--soft); border-radius:11px; }
.block-stepper { display:flex; align-items:center; padding:3px; border:1px solid var(--stroke); background:var(--bg-active); border-radius:14px; }
.block-stepper:has(a+a):before { content:''; width:1px; height:16px; background:var(--stroke); }
.block-stepper a { width:42px; height:36px; display:grid; place-items:center; border-radius:10px; }
.block-stepper a:first-child { order:-1; }
.block-stepper a:hover { background:var(--raised); color:var(--accent); }
.block-stepper a:active { background:var(--soft); }
.block-stepper svg { width:18px; }
.block-details :deep(.table-compact:not(.table-xs) > tbody > tr > td:first-child) {
  padding-left:24px; color:var(--text-secondary); font-size:13px; font-weight:550;
}
.block-details :deep(.table-compact:not(.table-xs) > tbody > tr > td:last-child) { padding-right:24px; }
.block-details :deep(.tabs) { margin:0; }
.block-details :deep(.break-words) { min-width:0; overflow-wrap:anywhere; }
.block-details :deep(.cursor-pointer svg) { color:var(--accent); }
.future-block { padding:clamp(18px,4vw,36px); max-width:620px; margin:auto; font-variant-numeric:tabular-nums; }
.future-block h2 { justify-content:center; font-size:22px; }
.timer { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin:24px 0 16px; }
.timer span {
  padding:12px 0; border-radius:14px; background:var(--bg-active);
  font-size:clamp(23px,6vw,42px); letter-spacing:-.04em; font-weight:700; text-align:center;
}
.timer small { font-size:.55em; color:var(--accent); margin-left:3px; }
.future-block p { text-align:center; color:var(--text-secondary); margin-bottom:28px; }
.future-block p strong { color:var(--text-main); }
.target, dl div { display:flex; align-items:center; justify-content:space-between; gap:10px; padding-block:14px; border-top:1px solid var(--line); }
.target { text-align:left; width:100%; }
.target strong { display:flex; align-items:center; gap:6px; color:var(--accent); }
.target[aria-expanded=true] svg { transform:rotate(180deg); }
.target-editor { background:var(--bg-active); padding:14px; border-radius:14px; margin-bottom:14px; }
.target-editor label { display:block; margin-bottom:10px; }
dd { font-weight:650; }
dl div:last-child { padding-bottom:0; }
@media(max-width:680px) {
  .block-details :deep(.table-compact:not(.table-xs)) { table-layout:fixed; }
  .block-details .v-card-head { padding:14px 16px; gap:6px; }
  .block-stepper a { width:36px; }
  .block-details :deep(.table-compact:not(.table-xs) > tbody > tr) { display:grid; grid-template-columns:minmax(0,1fr); padding:14px 16px; }
  .block-details :deep(.table-compact:not(.table-xs) > tbody > tr > td:is(:first-child,:last-child)) {
    width:auto; min-width:0; padding:2px 0; border:none; white-space:normal;
  }
}
</style>
