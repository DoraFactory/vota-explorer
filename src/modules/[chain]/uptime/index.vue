<script lang="ts" setup>
import { ref, watch, shallowReactive, computed, onUnmounted } from 'vue';
import { fromHex, toBase64 } from '@cosmjs/encoding';
import {
  useStakingStore,
  useBaseStore,
  useBlockchain,
} from '@/stores';
import UptimeBar from '@/components/UptimeBar.vue';
import SegmentedControl from '@/components/explorer/SegmentedControl.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { commitSigners, signingWindow } from '@/libs/uptime';
import type { Block, SlashingParam, SigningInfo } from '@/types';
import { consensusPubkeyToHexAddress, valconsToBase64 } from '@/libs';

defineProps(['chain']);

const stakingStore = useStakingStore();
const baseStore = useBaseStore();
const chainStore = useBlockchain();

const keyword = ref('');
const statusFilter = ref<'all' | 'missed'>('all');
const sortMode = ref<'default' | 'missed'>('default');
const hoveredHeight = ref(0);

const slashingParam = ref({} as SlashingParam);
const signingInfo = ref({} as Record<string, SigningInfo>);
const filterOptout = ref(false);

function normalizeProposerToBase64(address?: string) {
  if (!address) return '';
  if (/^[0-9a-fA-F]{40}$/.test(address)) {
    try { return toBase64(fromHex(address)); } catch { return address; }
  }
  return address;
}

const allEntries = computed(() => {
  const window = Number(slashingParam.value.signed_blocks_window || 0);
  const vset = stakingStore.validators.map((v) => {
    const address = consensusPubkeyToHexAddress(v.consensus_pubkey);
    const signing = signingInfo.value[address];
    const missed = signing ? Number(signing.missed_blocks_counter ?? 0) : 0;
    return {
      v,
      signing,
      missed,
      hex: address ? toBase64(fromHex(address)) : '',
      uptime:
        signing && window > 0
          ? (window - missed) / window
          : undefined,
    };
  });
  return filterOptout.value ? vset.filter((x) => x.signing) : vset;
});

const withMissedCount = computed(() => allEntries.value.filter((x) => x.missed > 0).length);

const avgUptime = computed(() => {
  const valid = allEntries.value.filter((x) => x.uptime !== undefined);
  if (!valid.length) return '—';
  const sum = valid.reduce((acc, x) => acc + (x.uptime ?? 0), 0);
  return ((sum / valid.length) * 100).toFixed(2) + '%';
});

const minSignedPct = computed(() => {
  const raw = Number(slashingParam.value.min_signed_per_window || 0);
  return raw > 0 ? `${Math.round(raw * 100)}%` : '';
});

const list = computed(() => {
  let rows = allEntries.value;
  if (keyword.value) {
    const q = keyword.value.toLowerCase();
    rows = rows.filter((x) => x.v.description.moniker.toLowerCase().includes(q));
  }
  if (statusFilter.value === 'missed') {
    rows = rows.filter((x) => x.missed > 0);
  }
  if (sortMode.value === 'missed') {
    return [...rows].sort((a, b) => b.missed - a.missed);
  }
  return rows;
});

const history = new AbortController();
const votes = shallowReactive(new Map<number, Set<string>>());
const proposers = shallowReactive(new Map<number, string>());
const last = computed(() => Math.max(0, Number(baseStore.latest?.block?.header?.height || 0) - 1));
const slots = computed(() => signingWindow(last.value, votes));
const loaded = computed(() => slots.value.filter((slot) => slot.signed).length);
const fetching = ref(false);
const statsFailed = ref(false);
const windowSize = computed(() => Number(slashingParam.value.signed_blocks_window || 0));

const midpointHeight = computed(() => {
  if (!slots.value.length) return 0;
  return slots.value[Math.floor(slots.value.length / 2)].height;
});

function record(block: Block, height: number) {
  const blockHeight = Number(block?.block?.header?.height);
  if (block?.block?.header?.chain_id !== baseStore.currentChainId) return;
  if (block?.block?.header?.proposer_address && blockHeight > last.value - 50 && blockHeight <= last.value) {
    proposers.set(blockHeight, normalizeProposerToBase64(block.block.header.proposer_address));
  }
  if (blockHeight !== height + 1 || height <= last.value - 50) return;
  const signed = commitSigners(block.block.last_commit, height);
  if (signed) votes.set(height, signed);
}

async function fill() {
  if (fetching.value || !last.value || history.signal.aborted) return;
  const start = last.value;
  const missing = slots.value.filter((slot) => !slot.signed);
  if (!missing.length) return;
  fetching.value = true;
  const client = chainStore.rpc;
  async function worker() {
    while (!history.signal.aborted && client === chainStore.rpc && missing.length) {
      const { height } = missing.pop()!;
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
  await Promise.all(Array.from({ length: 6 }, worker));
  fetching.value = false;
  if (start !== last.value || client !== chainStore.rpc) void fill();
}

async function stats() {
  const client = chainStore.rpc;
  try {
    const [data, params] = await Promise.all([client.getSlashingSigningInfos(), client.getSlashingParams()]);
    if (history.signal.aborted || client !== chainStore.rpc) return;
    signingInfo.value = Object.fromEntries(data.info.map((i) => [valconsToBase64(i.address), i]));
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
  proposers.clear();
  signingInfo.value = {};
  slashingParam.value = {} as SlashingParam;
  void stats();
}, { immediate: true });
watch([last, () => chainStore.rpc], ([height]) => {
  if (!height) { votes.clear(); proposers.clear(); return; }
  for (const h of votes.keys()) if (h <= height - 50 || h > height) votes.delete(h);
  for (const h of proposers.keys()) if (h <= height - 50 || h > height) proposers.delete(h);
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

function rateTone(uptime?: number) {
  if (uptime == null) return '';
  if (uptime >= 0.999) return 'good';
  if (uptime >= 0.95) return 'mid';
  return 'bad';
}
</script>

<template>
  <div class="uptime-page">
    <!-- 4-Column Network Health Summary -->
    <dl class="v-card uptime-stats">
      <div>
        <dt><Glyph name="nodes" />{{ $t('uptime.validators') }}</dt>
        <dd>{{ allEntries.length }}</dd>
      </div>
      <div>
        <dt><Glyph name="activity" />{{ $t('uptime.avg_uptime') }}</dt>
        <dd class="good">{{ avgUptime }}</dd>
      </div>
      <div>
        <dt><Glyph name="shield" />{{ $t('uptime.with_missed') }}</dt>
        <dd>
          <button
            type="button"
            class="missed-stat-btn"
            :class="{ alert: withMissedCount > 0, active: statusFilter === 'missed' }"
            @click="statusFilter = statusFilter === 'missed' ? 'all' : 'missed'"
          >
            {{ withMissedCount }}
          </button>
        </dd>
      </div>
      <div>
        <dt><Glyph name="layers" />{{ $t('uptime.slashing_window') }}</dt>
        <dd>
          {{ windowSize ? windowSize.toLocaleString() : '—' }}
          <span v-if="minSignedPct" class="window-sub">≥ {{ minSignedPct }}</span>
        </dd>
      </div>
    </dl>

    <section class="v-card monitor">
      <div class="tools">
        <div class="tools-left">
          <h2>{{ $t('uptime.validators') }} <small>{{ list.length }}</small></h2>
          <SegmentedControl :aria-label="$t('module.uptime')">
            <button
              class="tab"
              :class="{ 'tab-active': statusFilter === 'all' }"
              :aria-pressed="statusFilter === 'all'"
              @click="statusFilter = 'all'"
            >
              {{ $t('uptime.filter_all') }}
            </button>
            <button
              class="tab"
              :class="{ 'tab-active': statusFilter === 'missed' }"
              :aria-pressed="statusFilter === 'missed'"
              @click="statusFilter = 'missed'"
            >
              {{ $t('uptime.filter_missed') }} ({{ withMissedCount }})
            </button>
          </SegmentedControl>
          <label v-if="chainStore.isConsumerChain" class="consumer-check">
            <input type="checkbox" v-model="filterOptout" class="checkbox checkbox-sm" />
            {{ $t('uptime.only_consumer_set') }}
          </label>
        </div>

        <div class="tools-right">
          <button
            type="button"
            class="sort-toggle"
            :class="{ active: sortMode === 'missed' }"
            @click="sortMode = sortMode === 'missed' ? 'default' : 'missed'"
          >
            {{ sortMode === 'missed' ? $t('uptime.sort_missed') : $t('uptime.sort_default') }} ↕
          </button>
          <label class="filter">
            <Glyph name="search" />
            <input
              type="search"
              v-model.trim="keyword"
              :aria-label="$t('holdings.filter')"
              :placeholder="$t('holdings.filter')"
            />
          </label>
        </div>
      </div>

      <div v-if="statsFailed || baseStore.blockStatus === 'unavailable' || (!fetching && loaded < slots.length)" class="notice" role="status">
        {{ $t('uptime.incomplete') }} <button @click="retry">{{ $t('market.retry') }}</button>
      </div>

      <div class="summary">
        <span class="height-range">
          <Glyph name="cube" />
          <template v-if="slots.length">#{{ slots[0].height.toLocaleString() }} → #{{ last.toLocaleString() }}</template>
          <template v-else>{{ $t('explorer.feed.loading') }}</template>
          <small v-if="fetching">{{ loaded }}/{{ slots.length }}</small>
        </span>
        <div class="legend">
          <span v-for="state in ['proposed', 'signed', 'absent', 'unknown']" :key="state" :class="state">
            {{ $t('uptime.' + state) }}
          </span>
        </div>
      </div>

      <div v-if="!list.length" class="notice" role="status">
        {{ keyword || filterOptout || statusFilter === 'missed' ? $t('uptime.no_results') : $t('explorer.feed.loading') }}
      </div>
      <template v-else>
        <div class="grid-row columns">
          <span>{{ $t('account.validator') }}</span>
          <div class="ruler-col">
            <span>{{ $t('uptime.recent', { count: slots.length || 50 }) }}</span>
            <div v-if="slots.length" class="height-ticks font-mono">
              <span>#{{ slots[0].height.toLocaleString() }}</span>
              <span>#{{ midpointHeight.toLocaleString() }}</span>
              <span>#{{ last.toLocaleString() }}</span>
            </div>
          </div>
          <span>{{ $t('uptime.missing_blocks') }}<small v-if="windowSize">{{ windowSize.toLocaleString() }} {{ $t('module.blocks') }}</small></span>
          <span>{{ $t('module.uptime') }}<small v-if="windowSize">{{ windowSize.toLocaleString() }} {{ $t('module.blocks') }}</small></span>
        </div>

        <div class="grid-row entry" v-for="{ v, signing, missed, hex, uptime } in list" :key="v.operator_address">
          <RouterLink class="identity" :title="v.description.moniker" :to="'/' + chain + '/staking/' + v.operator_address">
            <span aria-hidden="true">{{ v.description.moniker.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() || '•' }}</span>
            <strong class="truncate">{{ v.description.moniker }}</strong>
          </RouterLink>
          <UptimeBar
            :blocks="slots"
            :validator="hex"
            :chain="chain"
            :proposers="proposers"
            :hovered-height="hoveredHeight"
            @hover="hoveredHeight = $event"
          />
          <span class="miss">
            <small>{{ $t('uptime.missing_blocks') }}</small>
            <span v-if="signing && missed > 0" class="miss-pill">{{ missed.toLocaleString() }}</span>
            <span v-else class="miss-zero">{{ signing ? 0 : '—' }}</span>
          </span>
          <strong class="rate" :class="rateTone(uptime)">
            {{ uptime == null ? '—' : (100 * uptime).toFixed(2) + '%' }}
          </strong>
        </div>
        <p class="note" v-if="windowSize">{{ $t('uptime.window_note', { count: windowSize.toLocaleString() }) }}</p>
      </template>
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
.uptime-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  font-variant-numeric: tabular-nums;
}

/* 4-Column Health Stats */
.uptime-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 22px 0;
}
.uptime-stats > div {
  padding-inline: clamp(16px, 2.2vw, 32px);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  border-inline-start: 1px solid var(--stroke);
}
.uptime-stats > div:first-child { border: none; }
.uptime-stats dt {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 550;
}
.uptime-stats dt svg { width: 17px; height: 17px; color: var(--accent); flex: none; }
.uptime-stats > div:nth-child(2) dt svg { color: var(--green); }
.uptime-stats dd {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-top: 10px;
  font-size: clamp(22px, 2.1vw, 29px);
  font-weight: 730;
  letter-spacing: -0.035em;
  line-height: 1.15;
}
.uptime-stats dd.good { color: var(--green); }
.window-sub { font-size: 13px; font-weight: 550; color: var(--text-secondary); letter-spacing: 0; }
.missed-stat-btn {
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  color: var(--green);
  cursor: pointer;
}
.missed-stat-btn.alert { color: var(--danger-ink); }
.missed-stat-btn:hover { text-decoration: underline; }

/* Monitor Card */
.monitor { --pad: clamp(16px, 2vw, 28px); }
.tools, .tools-left, .tools-right, .tools h2, .filter, .summary, .height-range, .legend, .legend span, .identity, .notice, .consumer-check {
  display: flex;
  align-items: center;
  gap: 10px;
}
.tools, .summary { justify-content: space-between; flex-wrap: wrap; }
.tools { padding: 20px var(--pad) 16px; gap: 14px; }
.tools-left, .tools-right { flex-wrap: wrap; gap: 12px; }
.tools h2 { font-size: 20px; font-weight: 720; letter-spacing: -0.03em; }
.tools small, .height-range small {
  padding: 3px 9px;
  font-size: 12px;
  line-height: 18px;
  border-radius: 9px;
  background: var(--soft);
  color: var(--accent);
}
.sort-toggle {
  height: 40px;
  padding: 0 12px;
  border-radius: 12px;
  background: var(--bg-active);
  border: 1px solid var(--stroke);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 560;
  cursor: pointer;
  white-space: nowrap;
}
.sort-toggle:hover, .sort-toggle.active {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--soft);
}
.filter {
  background: var(--bg-active);
  border: 1px solid var(--stroke);
  border-radius: 12px;
  padding: 0 12px;
  width: 240px;
  color: var(--text-secondary);
}
.filter:focus-within { border-color: var(--accent); }
.filter input { width: 100%; min-width: 0; height: 40px; outline: none; background: none; color: var(--text-main); font-size: 13.5px; }
.filter svg, .height-range svg { width: 16px; height: 16px; flex: none; }
.height-range svg { color: var(--accent); }

.summary, .note, .notice { padding: 0 var(--pad) 18px; font-size: 13px; color: var(--text-secondary); }
.height-range { font-weight: 600; }
.legend { gap: 18px; flex-wrap: wrap; }
.legend span { gap: 7px; font-size: 12.5px; }
.legend span::before { content: ''; width: 9px; height: 9px; background: var(--slot); border-radius: 3px; }
.monitor :deep(.proposed) { --slot: var(--bright); }
.monitor :deep(.signed) { --slot: #2ca983; }
.monitor :deep(.absent) { --slot: #f57472; }
.monitor :deep(.unknown) { --slot: var(--stroke); }

.grid-row {
  display: grid;
  grid-template-columns: minmax(160px, 21%) 1fr minmax(112px, 11%) minmax(88px, 9%);
  gap: 16px;
  align-items: center;
  padding: 0 var(--pad);
  border-top: 1px solid var(--line);
  font-size: 14px;
}
.grid-row > :nth-last-child(-n + 2) { text-align: right; }
.columns {
  background: var(--bg-active);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  min-height: 46px;
  padding-block: 10px;
}
.columns small { display: block; font-size: 11px; font-weight: 450; color: var(--muted); }
.ruler-col { display: flex; flex-direction: column; gap: 3px; }
.height-ticks {
  display: flex;
  justify-content: space-between;
  font-size: 10.5px;
  font-weight: 500;
  color: var(--muted);
}

.entry { min-height: 58px; transition: background 0.14s; }
.entry:hover { background: var(--bg-active); }
.identity { min-width: 0; gap: 11px; }
.identity strong { font-weight: 640; }
.identity:hover, .notice button { color: var(--accent); }
.identity span {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 700;
  background: var(--soft);
  border: 1px solid var(--stroke);
  color: var(--accent);
}

.miss small { display: none; }
.miss-zero { color: var(--muted); }
.miss-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 680;
  color: var(--danger-ink);
  background: color-mix(in srgb, var(--danger-ink) 14%, transparent);
}

.rate { font-weight: 660; }
.rate.good { color: var(--green); }
.rate.mid { color: var(--accent); }
.rate.bad { color: var(--danger-ink); }

.note { padding-top: 16px; border-top: 1px solid var(--line); }

@media (max-width: 900px) {
  .uptime-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 18px; padding: 18px 0; }
  .uptime-stats > div:nth-child(odd) { border: none; }
  .columns { display: none; }
  .entry { grid-template-columns: minmax(0, 1fr) auto auto; padding-block: 12px 8px; gap: 6px 12px; font-size: 13px; }
  .entry :deep(.timeline) { grid-area: 2 / 1 / 3 / -1; }
  .miss small { display: inline; font-size: 11px; color: var(--muted); margin-right: 4px; }
  .identity { gap: 8px; }
  .identity span { width: 26px; height: 26px; font-size: 11px; }
  .legend { gap: 12px; font-size: 12px; }
}
@media (max-width: 540px) {
  .tools-right { width: 100%; }
  .filter { flex: 1; width: auto; }
  .tools { padding-top: 16px; }
  .summary { gap: 12px; padding-bottom: 14px; }
  .note { font-size: 12px; }
}
</style>
