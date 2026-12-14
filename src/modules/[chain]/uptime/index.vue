<script lang="ts" setup>
import SegmentedControl from '@/components/explorer/SegmentedControl.vue';
import { ref, watch, shallowReactive, computed, onUnmounted } from 'vue';
import { fromHex, toBase64 } from '@cosmjs/encoding';
import {
  useFormatter,
  useStakingStore,
  useBaseStore,
  useBlockchain,
} from '@/stores';
import UptimeBar from '@/components/UptimeBar.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { commitSigners, signingWindow } from '@/libs/uptime';
import type { Block, SlashingParam, SigningInfo } from '@/types';
import { consensusPubkeyToHexAddress, valconsToBase64 } from '@/libs';

defineProps(['chain']);

const stakingStore = useStakingStore();
const format = useFormatter();
const baseStore = useBaseStore();
const chainStore = useBlockchain();

const keyword = ref('');

const slashingParam = ref({} as SlashingParam);

const signingInfo = ref({} as Record<string, SigningInfo>);

const filterOptout = ref(false);
// filter validators by keywords
const validators = computed(() => {
  if (keyword.value)
    return stakingStore.validators.filter(
      (x) => x.description.moniker.toLowerCase().includes(keyword.value.toLowerCase())
    );
  return stakingStore.validators;
});

const list = computed(() => {
  const window = Number(slashingParam.value.signed_blocks_window || 0);
  const vset = validators.value.map((v) => {
    const address = consensusPubkeyToHexAddress(v.consensus_pubkey);
    const signing = signingInfo.value[address];
    return {
      v,
      signing,
      hex: address ? toBase64(fromHex(address)) : '',
      uptime:
        signing && window > 0
          ? (window - Number(signing.missed_blocks_counter ?? 0)) / window
          : undefined,
    };
  });
  return filterOptout.value ? vset.filter((x) => x.signing) : vset;
});

const history = new AbortController();
const votes = shallowReactive(new Map<number, Set<string>>());
const last = computed(() => Math.max(0, Number(baseStore.latest?.block?.header?.height || 0) - 1));
const slots = computed(() => signingWindow(last.value, votes));
const loaded = computed(() => slots.value.filter(slot => slot.signed).length);
const fetching = ref(false);
const statsFailed = ref(false);
const windowSize = computed(() => Number(slashingParam.value.signed_blocks_window || 0));

function record(block: Block, height: number) {
  if (block?.block?.header?.chain_id !== baseStore.currentChainId ||
      Number(block?.block?.header?.height) !== height + 1 || height <= last.value - 50) return;
  const signed = commitSigners(block.block.last_commit, height);
  if (signed) votes.set(height, signed);
}

async function fill() {
  if (fetching.value || !last.value || history.signal.aborted) return;
  const start = last.value;
  const missing = slots.value.filter(slot => !slot.signed);
  if (!missing.length) return;
  fetching.value = true;
  const client = chainStore.rpc;
  async function worker() {
    while (!history.signal.aborted && client === chainStore.rpc && missing.length) {
      const {height} = missing.pop()!;
      if (votes.has(height) || height <= last.value - 50) continue;
      const request = new AbortController();
      const abort = () => request.abort();
      history.signal.addEventListener('abort', abort);
      const timeout = setTimeout(abort, 6500);
      try {
        const block = await client.getBaseBlockAt(height + 1, request.signal);
        if (!request.signal.aborted && client === chainStore.rpc) record(block, height);
      } catch { /* Leave a neutral slot for the next retry. */ }
      finally {
        clearTimeout(timeout);
        history.signal.removeEventListener('abort', abort);
      }
    }
  }
  await Promise.all(Array.from({length: 6}, worker));
  fetching.value = false;
  if (start !== last.value || client !== chainStore.rpc) void fill();
}

async function stats() {
  const client = chainStore.rpc;
  try {
    const [data, params] = await Promise.all([client.getSlashingSigningInfos(), client.getSlashingParams()]);
    if (history.signal.aborted || client !== chainStore.rpc) return;
    signingInfo.value = Object.fromEntries(data.info.map(i => [valconsToBase64(i.address), i]));
    slashingParam.value = params.params;
    statsFailed.value = false;
  } catch { statsFailed.value = true; }
}
function retry() {
  if (!last.value) baseStore.fetchLatest().catch(() => {});
  else void fill();
  void stats();
}
watch(() => chainStore.rpc, () => {
  votes.clear();
  signingInfo.value = {};
  slashingParam.value = {} as SlashingParam;
  void stats();
}, { immediate: true });
watch([last, () => chainStore.rpc], ([height]) => {
  if (!height) { votes.clear(); return; }
  for (const h of votes.keys()) if (h <= height - 50 || h > height) votes.delete(h);
  for (const block of baseStore.recents) {
    const h = Number(block.block.header.height) - 1;
    if (!votes.has(h)) record(block, h);
  }
  record(baseStore.latest, height);
  void fill();
}, { immediate: true });
const refresh = setInterval(() => {
  if (!document.hidden) void stats();
}, 30000);
onUnmounted(() => {
  clearInterval(refresh);
  history.abort();
});

const tab = ref('2');
function changeTab(v: string) {
  tab.value = v;
}
</script>

<template>
  <div>
    <SegmentedControl class="mb-5" :aria-label="$t('module.uptime')">
      <button class="tab" :class="{ 'tab-active': tab === '3' }"
        :aria-pressed="tab === '3'" @click="changeTab('3')">{{ $t('uptime.overall') }}</button>
      <button class="tab" :class="{ 'tab-active': tab === '2' }"
        :aria-pressed="tab === '2'" @click="changeTab('2')">{{ $t('module.blocks') }}</button>
      <RouterLink class="tab" :to="`/${chain}/uptime/customize`">{{ $t('uptime.customize') }}</RouterLink>
    </SegmentedControl>
    <section class="v-card monitor">
      <div class="tools">
        <h2>{{ $t('uptime.validators') }} <small>{{ list.length }}</small></h2>
        <label v-if="chainStore.isConsumerChain">
          <input type="checkbox" v-model="filterOptout" class="checkbox" />
          {{ $t('uptime.only_consumer_set') }}
        </label>
        <label class="filter"><Glyph name="search" />
          <input type="search" v-model.trim="keyword" :aria-label="$t('holdings.filter')" :placeholder="$t('holdings.filter')" />
        </label>
      </div>
      <div v-if="statsFailed || (tab === '2' && (baseStore.blockStatus === 'unavailable' || (!fetching && loaded < slots.length)))" class="notice" role="status">
        {{ $t('uptime.incomplete') }} <button @click="retry">{{ $t('market.retry') }}</button>
      </div>
      <div v-if="tab === '2'" class="summary">
        <span class="height-range"><Glyph name="cube" />
          <template v-if="slots.length">#{{ slots[0].height }} → #{{ last }}</template>
          <template v-else>{{ $t('explorer.feed.loading') }}</template>
          <small v-if="fetching">{{ loaded }}/{{ slots.length }}</small>
        </span>
        <div class="legend">
          <span v-for="state in ['signed','absent','unknown']" :key="state" :class="state">{{ $t('uptime.' + state) }}</span>
        </div>
      </div>
      <div v-if="!list.length" class="notice" role="status">{{ keyword || filterOptout ? $t('uptime.no_results') : $t('explorer.feed.loading') }}</div>
      <template v-else-if="tab === '2'">
        <div class="grid-row columns">
          <span>{{ $t('account.validator') }}</span>
          <span>{{ $t('uptime.recent', { count: slots.length || 50 }) }}</span>
          <span>{{ $t('uptime.missing_blocks') }}<small v-if="windowSize">{{ windowSize.toLocaleString() }} {{ $t('module.blocks') }}</small></span>
          <span>{{ $t('module.uptime') }}<small v-if="windowSize">{{ windowSize.toLocaleString() }} {{ $t('module.blocks') }}</small></span>
        </div>
        <div class="grid-row entry" v-for="{v,signing,hex,uptime} in list" :key="v.operator_address">
          <RouterLink class="identity" :title="v.description.moniker" :to="'/' + chain + '/staking/' + v.operator_address">
            <span aria-hidden="true">{{ v.description.moniker.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() || '•' }}</span>
            <strong class="truncate">{{ v.description.moniker }}</strong>
          </RouterLink>
          <UptimeBar :blocks="slots" :validator="hex" :chain="chain" />
          <span class="miss" :class="{warn:Number(signing?.missed_blocks_counter) > 0}">
            <small>{{ $t('uptime.missing_blocks') }}</small> {{ signing ? signing.missed_blocks_counter ?? 0 : '—' }}
          </span>
          <strong class="rate">{{ uptime == null ? '—' : (100 * uptime).toFixed(2) + '%' }}</strong>
        </div>
        <p class="note" v-if="windowSize">{{ $t('uptime.window_note', {count: windowSize.toLocaleString()}) }}</p>
      </template>
      <div v-else class="overflow-x-auto">
        <table class="table table-compact w-full mt-5">
          <thead class="capitalize">
            <tr>
              <td>{{ $t('account.validator') }}</td>
              <td class="text-right">{{ $t('module.uptime') }}</td>
              <td>{{ $t('uptime.last_jailed_time') }}</td>
              <td class="text-right">{{ $t('holdings.offset') }}</td>
              <td class="text-right">{{ $t('uptime.start_height') }}</td>
              <td>{{ $t('uptime.tombstoned') }}</td>
            </tr>
          </thead>
          <tr v-for="({ v, signing, uptime }, i) in list" :key="v.operator_address" class="hover">
            <td>
              <div class="truncate max-w-sm">
                {{ i + 1 }}. {{ v.description.moniker }}
              </div>
            </td>
            <td class="text-right">
              <span
                v-if="signing"
                class=""
                :class="
                  uptime && uptime > 0.95 ? 'text-green-500' : 'text-red-500'
                "
              >
                <div
                  class="tooltip"
                  :data-tip="`${signing.missed_blocks_counter} missing blocks`"
                >
                  {{ format.percent(uptime) }}
                </div>
              </span>
            </td>
            <td>
              <span v-if="signing && signing.jailed_until && !signing.jailed_until.startsWith('1970')">
                <div
                  class="tooltip"
                  :data-tip="format.toDay(signing?.jailed_until, 'long')"
                >
                  <span>{{ format.toDay(signing?.jailed_until, 'from') }}</span>
                </div>
              </span>
            </td>
            <td class="text-xs text-right">
              {{ signing?.index_offset }}
            </td>
            <td class="text-right">{{ signing?.start_height }}</td>
            <td class="capitalize">{{ signing?.tombstoned }}</td>
          </tr>
          <tfoot>
            <tr>
              <td colspan="2" class="text-right">
                {{ $t('uptime.minimum_uptime') }}:
                <span
                  class="lowercase tooltip"
                  :data-tip="`Window size: ${slashingParam.signed_blocks_window}`"
                  ><span class="ml-2 btn btn-error btn-xs">{{
                    format.percent(slashingParam.min_signed_per_window)
                  }}</span>
                </span>
              </td>
              <td colspan="8"></td>
            </tr>
          </tfoot>
        </table>
      </div>

    </section>
  </div>
</template>
<route>
  {
    meta: {
      i18n: 'uptime',
      order: 8
    }
  }
</route>

<style scoped>
.monitor { font-variant-numeric:tabular-nums; --pad:clamp(16px,2vw,28px); }
.tools,.tools h2,.filter,.summary,.height-range,.legend,.legend span,.identity,.notice { display:flex; align-items:center; gap:10px; }
.tools,.summary { justify-content:space-between; flex-wrap:wrap; }
.tools { padding:22px var(--pad) 16px; }
.tools h2 { font-size:21px; font-weight:720; letter-spacing:-.03em; }
.tools small,.height-range small { padding:3px 9px; font-size:12px; line-height:18px; border-radius:9px; background:var(--soft); color:var(--accent); }
.filter { background:var(--bg-active); border:1px solid var(--stroke); border-radius:12px; padding:0 12px; width:290px; color:var(--text-secondary); }
.filter:focus-within { border-color:var(--accent); }
.filter input { width:100%; min-width:0; height:40px; outline:none; background:none; color:var(--text-main); font-size:14px; }
.filter svg,.height-range svg { width:17px; height:17px; flex:none; }
.height-range svg { color:var(--accent); }
.summary,.note,.notice { padding:0 var(--pad) 20px; font-size:13px; color:var(--text-secondary); }
.height-range { font-weight:600; }
.legend { gap:18px; flex-wrap:wrap; }
.legend span { gap:7px; }
.legend span:before { content:''; width:9px; height:9px; background:var(--slot); border-radius:3px; }
.monitor :deep(.signed) { --slot:#30bc94; }
.monitor :deep(.absent) { --slot:#f57472; }
.monitor :deep(.unknown) { --slot:var(--stroke); }
.grid-row { display:grid; grid-template-columns: minmax(160px,22%) 1fr minmax(118px,12%) minmax(84px,9%); gap:16px; align-items:center; padding:0 var(--pad); border-top:1px solid var(--line); font-size:14px; }
.grid-row>:nth-last-child(-n+2) { text-align:right; }
.columns { background:var(--bg-active); font-size:12px; font-weight:600; color:var(--text-secondary); min-height:42px; }
.columns small { display:block; font-size:11px; font-weight:450; }
.columns { padding-block:9px; }
.entry { min-height:60px; transition:background .15s; }
.entry:hover { background:var(--bg-active); }
.identity { min-width:0; gap:12px; }
.identity strong,.rate { font-weight:650; }
.identity:hover,.notice button { color:var(--accent); }
.identity span { flex:none; display:grid; place-items:center; width:32px; height:32px; border-radius:50%; font-weight:680; background:var(--raised); border:1px solid var(--stroke); color:var(--text-secondary); }
.miss { color:var(--text-secondary); }
.miss small { display:none; }
.warn { color:var(--danger-ink); font-weight:650; }
.note { padding-top:16px; border-top:1px solid var(--line); }
@media(max-width:900px) {
  .columns { display:none; }
  .entry { grid-template-columns:minmax(0,1fr) auto auto; padding-block:12px 6px; gap:4px 12px; font-size:13px; }
  .entry .timeline { grid-area:2/1/3/-1; }
  .miss small { display:inline; font-size:11px; }
  .identity { gap:7px; }
  .identity span { width:26px; height:26px; }
  .legend { gap:12px; font-size:12px; }
}
@media(max-width:540px) {
  .filter { width:100%; }
  .tools { padding-top:16px; }
  .summary { gap:14px; padding-bottom:14px; }
  .note { font-size:12px; }
}
</style>
