<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import { fromBase64, toHex } from '@cosmjs/encoding';
import BlockTabs from '@/components/explorer/BlockTabs.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import TxsElement from '@/components/dynamic/TxsElement.vue';
import JsonPretty from 'vue-json-pretty';
import 'vue-json-pretty/lib/styles.css';
import { useRouter } from 'vue-router';
import { useBaseStore, useFormatter, useStakingStore } from '@/stores';
import { consensusPubkeyToHexAddress } from '@/libs';
import type { Block } from '@/types';
import Countdown from '@chenfengyuan/vue-countdown';

const props = defineProps(['height', 'chain']);

const store = useBaseStore();
const staking = useStakingStore();
const format = useFormatter();
const current = ref({} as Block);
const router = useRouter();
const height = computed(() => Number(props.height || 0));
const latest = computed(() => Number(store.latest?.block?.header.height || 0));
const isFutureBlock = computed(() => height.value > latest.value);
const failed = ref(false);
const hashFormat = ref<'hex' | 'base64'>('hex');
const copiedKey = ref('');
const rawExpanded = ref(false);
let copyTimer: ReturnType<typeof setTimeout> | undefined;

// Keep navigation responsive and ignore late data from a previous block.
watch([height, isFutureBlock], async ([number, future], _, cleanup) => {
  current.value = {} as Block;
  failed.value = false;
  rawExpanded.value = false;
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
  const seconds = remainingBlocks.value * Number((store.blocktime / 1000).toFixed()) * 1000;
  return seconds;
});

const estimateDate = computed(() => new Date(new Date().getTime() + estimateTime.value));

const edit = ref(false);
const newHeight = ref(props.height);
watch(height, (number) => {
  newHeight.value = number;
  edit.value = false;
});
function updateTarget() {
  const number = Number(newHeight.value);
  if (!Number.isSafeInteger(number) || number < 1) return;
  router.push('/' + props.chain + '/block/' + number);
}

function formatHash(value?: string) {
  if (!value) return '—';
  if (hashFormat.value === 'base64') return value;
  if (/^[0-9a-fA-F]{40,}$/.test(value)) return value.toUpperCase();
  try {
    return toHex(fromBase64(value)).toUpperCase();
  } catch {
    return value;
  }
}

function toConsensusHex(address?: string) {
  if (!address) return '';
  if (/^[0-9a-fA-F]{40}$/.test(address)) return address.toUpperCase();
  try {
    return toHex(fromBase64(address)).toUpperCase();
  } catch {
    return address.toUpperCase();
  }
}

const validatorsByConsensusHex = computed(() => {
  const map = new Map<string, { moniker: string; operatorAddress: string }>();
  for (const v of staking.validators || []) {
    try {
      const hex = consensusPubkeyToHexAddress(v.consensus_pubkey).toUpperCase();
      if (hex) {
        map.set(hex, {
          moniker: v.description?.moniker || v.operator_address,
          operatorAddress: v.operator_address,
        });
      }
    } catch { /* skip malformed pubkey */ }
  }
  return map;
});

function resolveValidator(consensusAddr?: string) {
  const hex = toConsensusHex(consensusAddr);
  if (!hex) return null;
  const hit = validatorsByConsensusHex.value.get(hex);
  if (hit) {
    return {
      moniker: hit.moniker,
      operatorAddress: hit.operatorAddress,
      initial: hit.moniker.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() || '•',
      hex,
    };
  }
  const fallback = format.validator(consensusAddr || '') || hex;
  return {
    moniker: fallback,
    operatorAddress: '',
    initial: fallback.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() || '•',
    hex,
  };
}

const header = computed(() => current.value.block?.header);
const lastCommit = computed(() => current.value.block?.last_commit);
const txCount = computed(() => current.value.block?.data?.txs?.length || 0);
const proposer = computed(() => resolveValidator(header.value?.proposer_address));
const blockHash = computed(() => formatHash(current.value.block_id?.hash));

type SigStatus = 'commit' | 'nil' | 'absent';
function classifyFlag(flag: unknown): SigStatus {
  const s = String(flag ?? '');
  if (s === 'BLOCK_ID_FLAG_COMMIT' || s === '2') return 'commit';
  if (s === 'BLOCK_ID_FLAG_NIL' || s === '3') return 'nil';
  return 'absent';
}

const signatures = computed(() => {
  const list = lastCommit.value?.signatures || [];
  return list.map((sig, idx) => {
    const status = classifyFlag(sig.block_id_flag);
    const val = resolveValidator(sig.validator_address);
    return {
      index: idx + 1,
      status,
      validator: val,
      timestamp: sig.timestamp,
      signature: sig.signature || '',
      formattedSignature: sig.signature ? formatHash(sig.signature) : '',
    };
  });
});

const commitSummary = computed(() => {
  let committed = 0;
  let nil = 0;
  let absent = 0;
  for (const s of signatures.value) {
    if (s.status === 'commit') committed++;
    else if (s.status === 'nil') nil++;
    else absent++;
  }
  const total = signatures.value.length;
  const pct = total > 0 ? Math.round((committed / total) * 100) : 0;
  return { committed, nil, absent, total, pct };
});

const headerHashRows = computed(() => {
  const h = header.value;
  if (!h) return [];
  return [
    { key: 'parent_block', labelKey: 'block.parent_block', value: formatHash(h.last_block_id?.hash) },
    { key: 'app_hash', labelKey: 'block.app_hash', value: formatHash(h.app_hash) },
    { key: 'data_hash', labelKey: 'block.data_hash', value: formatHash(h.data_hash) },
    { key: 'validators_hash', labelKey: 'block.validators_hash', value: formatHash(h.validators_hash) },
    { key: 'next_validators_hash', labelKey: 'block.next_validators_hash', value: formatHash(h.next_validators_hash) },
    { key: 'consensus_hash', labelKey: 'block.consensus_hash', value: formatHash(h.consensus_hash) },
    { key: 'last_commit_hash', labelKey: 'block.last_commit_hash', value: formatHash(h.last_commit_hash) },
    { key: 'last_results_hash', labelKey: 'block.last_results_hash', value: formatHash(h.last_results_hash) },
    { key: 'evidence_hash', labelKey: 'block.evidence_hash', value: formatHash(h.evidence_hash) },
    { key: 'part_set', labelKey: 'block.part_set', value: formatHash(current.value.block_id?.part_set_header?.hash) },
  ];
});

async function copyValue(key: string, value: string) {
  if (!value || value === '—') return;
  try {
    await navigator.clipboard.writeText(value);
    copiedKey.value = key;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { copiedKey.value = ''; }, 1400);
  } catch { /* clipboard unavailable */ }
}

function shorten(text: string, head = 14, tail = 10) {
  if (!text || text.length <= head + tail + 3) return text;
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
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
      <h2><Glyph name="clock" />#{{ height.toLocaleString() }}</h2>
      <Countdown class="timer" :time="Math.max(0, estimateTime)" v-slot="{ days, hours, minutes, seconds }">
        <span>{{ days }}<small>d</small></span>
        <span>{{ hours }}<small>h</small></span>
        <span>{{ minutes }}<small>m</small></span>
        <span>{{ seconds }}<small>s</small></span>
      </Countdown>
      <p>{{ $t('block.estimated_time') }} <strong>{{ format.toLocaleDate(estimateDate) }}</strong></p>
      <button class="target" :aria-expanded="edit" @click="edit = !edit">
        {{ $t('block.countdown_for_block') }}
        <strong>#{{ height.toLocaleString() }} <Glyph name="down" /></strong>
      </button>
      <div v-if="edit" class="target-editor">
        <label for="target-height">{{ $t('block.countdown_for_block_input') }}</label>
        <div class="flex gap-2">
          <input id="target-height" min="1" step="1" class="input input-bordered flex-1 min-w-0" v-model="newHeight" type="number" />
          <button class="btn btn-primary" @click="updateTarget()">{{ $t('block.btn_update') }}</button>
        </div>
      </div>
      <dl>
        <div><dt>{{ $t('block.current_height') }}</dt><dd>#{{ Number(store.latest?.block?.header.height).toLocaleString() }}</dd></div>
        <div><dt>{{ $t('block.remaining_blocks') }}</dt><dd>{{ remainingBlocks.toLocaleString() }}</dd></div>
        <div><dt>{{ $t('block.average_block_time') }}</dt><dd>{{ (store.blocktime / 1000).toFixed(1) }}s</dd></div>
      </dl>
    </section>
  </div>

  <div v-else class="block-page">
    <!-- Hero Summary -->
    <section class="v-card block-hero">
      <div class="hero-top">
        <div class="hero-title-group">
          <span class="hero-cube" aria-hidden="true"><Glyph name="cube" /></span>
          <div>
            <div class="hero-heading">
              <h2>#{{ height.toLocaleString() }}</h2>
              <span v-if="header?.chain_id" class="chain-pill">{{ header.chain_id }}</span>
            </div>
            <time v-if="header?.time" class="hero-time" :datetime="header.time">
              {{ format.toLocaleDate(header.time) }} · {{ format.toDay(header.time, 'from') }}
            </time>
          </div>
        </div>
        <div v-if="props.height" class="block-stepper">
          <RouterLink
            v-if="height > 1"
            :to="`/${store.blockchain.chainName}/block/${height - 1}`"
            :aria-label="String(height - 1)"
            :title="'#' + (height - 1)"
          >
            <Glyph name="arrow" class="rotate-180" />
          </RouterLink>
          <RouterLink
            :to="`/${store.blockchain.chainName}/block/${height + 1}`"
            :aria-label="String(height + 1)"
            :title="'#' + (height + 1)"
          >
            <Glyph name="arrow" />
          </RouterLink>
        </div>
      </div>

      <!-- Block Hash Strip -->
      <div class="hash-strip">
        <span class="hash-label">{{ $t('block.block_hash') }}</span>
        <bdi class="hash-value font-mono">{{ blockHash }}</bdi>
        <div class="hash-tools">
          <button
            type="button"
            class="fmt-toggle"
            @click="hashFormat = hashFormat === 'hex' ? 'base64' : 'hex'"
          >
            {{ hashFormat === 'hex' ? 'HEX' : 'B64' }}
          </button>
          <button
            type="button"
            class="copy-btn"
            :class="{ copied: copiedKey === 'block_hash' }"
            :aria-label="$t('supplyList.copy')"
            :title="$t('supplyList.copy')"
            @click="copyValue('block_hash', blockHash)"
          >
            <Glyph :name="copiedKey === 'block_hash' ? 'check' : 'copy'" />
          </button>
        </div>
      </div>

      <!-- 4 Key Metrics -->
      <dl class="block-metrics">
        <div>
          <dt><Glyph name="nodes" />{{ $t('block.proposer') }}</dt>
          <dd class="proposer-dd">
            <template v-if="proposer">
              <span class="mini-avatar" aria-hidden="true">{{ proposer.initial }}</span>
              <RouterLink
                v-if="proposer.operatorAddress"
                :to="`/${chain}/staking/${proposer.operatorAddress}`"
                class="proposer-link truncate"
              >
                {{ proposer.moniker }}
              </RouterLink>
              <span v-else class="truncate font-mono text-sm">{{ shorten(proposer.moniker, 10, 8) }}</span>
            </template>
            <span v-else>—</span>
          </dd>
        </div>
        <div>
          <dt><Glyph name="activity" />{{ $t('account.transactions') }}</dt>
          <dd>
            <span>{{ txCount.toLocaleString() }}</span>
          </dd>
        </div>
        <div>
          <dt><Glyph name="shield" />{{ $t('block.signed_validators') }}</dt>
          <dd>
            <span>{{ commitSummary.committed }}<small class="metric-sub"> / {{ commitSummary.total }}</small></span>
            <span v-if="commitSummary.total > 0" class="metric-pill" :class="commitSummary.pct === 100 ? 'ok' : 'warn'">
              {{ commitSummary.pct }}%
            </span>
          </dd>
        </div>
        <div>
          <dt><Glyph name="layers" />{{ $t('block.commit_round') }}</dt>
          <dd>
            <span>{{ lastCommit?.round ?? 0 }}</span>
            <span v-if="header?.version" class="metric-note">
              v{{ header.version.block }} · app {{ header.version.app || 0 }}
            </span>
          </dd>
        </div>
      </dl>
    </section>

    <!-- Transactions -->
    <section class="v-card">
      <header class="v-card-head block-card-head">
        <div class="head-left">
          <h3><Glyph name="activity" />{{ $t('account.transactions') }}</h3>
          <span class="count-pill">{{ txCount }}</span>
        </div>
      </header>
      <TxsElement v-if="txCount > 0" :value="current.block.data.txs" />
      <div v-else class="empty-inset">
        {{ $t('account.no_transactions') }}
      </div>
    </section>

    <!-- Validator Signatures (Last Commit) -->
    <section class="v-card">
      <header class="v-card-head block-card-head">
        <div class="head-left">
          <h3><Glyph name="shield" />{{ $t('block.signatures') }}</h3>
          <span class="count-pill">{{ commitSummary.committed }} / {{ commitSummary.total }}</span>
        </div>
        <div class="commit-badges">
          <RouterLink
            v-if="lastCommit?.height && Number(lastCommit.height) > 0"
            :to="`/${chain}/block/${lastCommit.height}`"
            class="parent-link"
          >
            {{ $t('block.parent_block') }} #{{ Number(lastCommit.height).toLocaleString() }} ↗
          </RouterLink>
          <span class="sig-pill commit">{{ $t('block.committed') }} {{ commitSummary.committed }}</span>
          <span v-if="commitSummary.nil > 0" class="sig-pill nil">{{ $t('block.nil_vote') }} {{ commitSummary.nil }}</span>
          <span v-if="commitSummary.absent > 0" class="sig-pill absent">{{ $t('block.absent') }} {{ commitSummary.absent }}</span>
        </div>
      </header>

      <div v-if="signatures.length" class="sig-table-wrap">
        <table class="table sig-table w-full">
          <thead>
            <tr>
              <th scope="col" class="col-idx">#</th>
              <th scope="col">{{ $t('staking.validator') }}</th>
              <th scope="col">{{ $t('staking.status') }}</th>
              <th scope="col">{{ $t('block.timestamp') }}</th>
              <th scope="col" class="text-right">{{ $t('block.signature') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="sig in signatures" :key="`${sig.index}-${sig.validator?.hex || ''}`">
              <td class="col-idx" data-label="#">{{ sig.index }}</td>
              <td :data-label="$t('staking.validator')">
                <div class="sig-val">
                  <span class="mini-avatar sm" aria-hidden="true">{{ sig.validator?.initial || '•' }}</span>
                  <RouterLink
                    v-if="sig.validator?.operatorAddress"
                    :to="`/${chain}/staking/${sig.validator.operatorAddress}`"
                    class="sig-val-link truncate"
                  >
                    {{ sig.validator.moniker }}
                  </RouterLink>
                  <span v-else class="font-mono text-xs text-secondary truncate">
                    {{ sig.validator?.moniker ? shorten(sig.validator.moniker, 10, 8) : '—' }}
                  </span>
                </div>
              </td>
              <td :data-label="$t('staking.status')">
                <span class="sig-pill" :class="sig.status">
                  <i class="dot" />
                  {{ sig.status === 'commit' ? $t('block.committed') : sig.status === 'nil' ? $t('block.nil_vote') : $t('block.absent') }}
                </span>
              </td>
              <td :data-label="$t('block.timestamp')" class="sig-time">
                {{ sig.timestamp ? format.toLocaleDate(sig.timestamp) : '—' }}
              </td>
              <td :data-label="$t('block.signature')" class="text-right">
                <div v-if="sig.formattedSignature" class="sig-hash-cell">
                  <span class="font-mono sig-hash" :title="sig.formattedSignature">
                    {{ shorten(sig.formattedSignature, 12, 8) }}
                  </span>
                  <button
                    type="button"
                    class="copy-btn sm"
                    :class="{ copied: copiedKey === `sig-${sig.index}` }"
                    :aria-label="$t('supplyList.copy')"
                    @click="copyValue(`sig-${sig.index}`, sig.formattedSignature)"
                  >
                    <Glyph :name="copiedKey === `sig-${sig.index}` ? 'check' : 'copy'" />
                  </button>
                </div>
                <span v-else class="text-secondary">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty-inset">
        {{ $t('block.no_signatures') }}
      </div>
    </section>

    <!-- Collapsible Header & Cryptographic Hashes -->
    <details class="v-card block-fold">
      <summary class="fold-summary">
        <span class="fold-title"><Glyph name="layers" />{{ $t('block.header_hashes') }}</span>
        <span class="fold-meta">
          <span v-if="current.block_id?.part_set_header?.total != null" class="count-pill">
            {{ $t('block.part_set') }}: {{ current.block_id.part_set_header.total }}
          </span>
          <Glyph name="down" class="fold-chevron" />
        </span>
      </summary>
      <div class="hash-grid">
        <div v-for="item in headerHashRows" :key="item.key" class="hash-tile">
          <div class="hash-tile-head">
            <span>{{ $t(item.labelKey) }}</span>
            <button
              v-if="item.value !== '—'"
              type="button"
              class="copy-btn sm"
              :class="{ copied: copiedKey === item.key }"
              :aria-label="$t('supplyList.copy')"
              @click="copyValue(item.key, item.value)"
            >
              <Glyph :name="copiedKey === item.key ? 'check' : 'copy'" />
            </button>
          </div>
          <code class="hash-tile-val font-mono">{{ item.value }}</code>
        </div>
      </div>
    </details>

    <!-- Collapsible Raw Block JSON -->
    <details class="v-card block-fold" @toggle="rawExpanded = ($event.target as HTMLDetailsElement).open">
      <summary class="fold-summary">
        <span class="fold-title"><Glyph name="cube" />{{ $t('block.raw_block') }}</span>
        <span class="fold-meta">
          <Glyph name="down" class="fold-chevron" />
        </span>
      </summary>
      <div v-if="rawExpanded" class="raw-json-wrap">
        <JsonPretty :data="current" :deep="2" />
      </div>
    </details>
  </div>
</template>

<style scoped>
.block-message {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px;
  gap: 12px;
  color: var(--text-secondary);
  flex-wrap: wrap;
}
.block-message svg { color: var(--accent); }

.block-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  font-variant-numeric: tabular-nums;
}

/* Hero Card */
.block-hero {
  padding: clamp(18px, 2.8vw, 28px);
  background:
    radial-gradient(ellipse at top left, color-mix(in srgb, var(--accent) 8%, transparent), transparent 52%),
    var(--surface);
}
.hero-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.hero-title-group {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
}
.hero-cube {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  background: var(--soft);
  color: var(--accent);
  border: 1px solid color-mix(in srgb, var(--accent) 22%, transparent);
  flex: none;
}
.hero-cube svg { width: 22px; height: 22px; }
.hero-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.hero-heading h2 {
  font-size: clamp(22px, 2.6vw, 28px);
  font-weight: 760;
  letter-spacing: -0.04em;
  line-height: 1.15;
}
.chain-pill {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--bg-active);
  border: 1px solid var(--stroke);
}
.hero-time {
  display: block;
  margin-top: 4px;
  font-size: 13px;
  color: var(--text-secondary);
}

.block-stepper {
  display: flex;
  align-items: center;
  padding: 3px;
  border: 1px solid var(--stroke);
  background: var(--bg-active);
  border-radius: 14px;
}
.block-stepper:has(a + a)::before {
  content: '';
  width: 1px;
  height: 16px;
  background: var(--stroke);
}
.block-stepper a {
  width: 40px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 10px;
}
.block-stepper a:first-child { order: -1; }
.block-stepper a:hover { background: var(--raised); color: var(--accent); }
.block-stepper a:active { background: var(--soft); }
.block-stepper svg { width: 17px; }

/* Hash Strip */
.hash-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 20px 0 22px;
  padding: 10px 14px;
  border-radius: 14px;
  background: var(--track);
  border: 1px solid var(--line);
}
.hash-label {
  font-size: 13px;
  font-weight: 550;
  color: var(--text-secondary);
  flex: none;
}
.hash-value {
  font-size: 13.5px;
  color: var(--text-main);
  overflow-wrap: anywhere;
  min-width: 0;
  flex: 1;
}
.hash-tools {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}
.fmt-toggle {
  padding: 4px 9px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.04em;
  color: var(--text-secondary);
  background: var(--surface);
  border: 1px solid var(--stroke);
  cursor: pointer;
}
.fmt-toggle:hover {
  color: var(--accent);
  border-color: color-mix(in srgb, var(--accent) 40%, var(--stroke));
}
.copy-btn {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 9px;
  color: var(--text-secondary);
  background: var(--surface);
  border: 1px solid var(--stroke);
  cursor: pointer;
  flex: none;
  transition: color 0.15s, border-color 0.15s;
}
.copy-btn svg { width: 15px; height: 15px; }
.copy-btn:hover { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 40%, var(--stroke)); }
.copy-btn.copied { color: var(--green); border-color: color-mix(in srgb, var(--green) 45%, var(--stroke)); }
.copy-btn.sm { width: 26px; height: 26px; border-radius: 7px; }
.copy-btn.sm svg { width: 13px; height: 13px; }

/* Metrics Strip */
.block-metrics {
  display: grid;
  grid-template-columns: 1.3fr 0.85fr 1.15fr 1fr;
  padding-top: 20px;
  border-top: 1px solid var(--line);
}
.block-metrics > div {
  padding-inline: clamp(12px, 1.8vw, 24px);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
}
.block-metrics > div:first-child { padding-left: 0; }
.block-metrics > div + div { border-left: 1px solid var(--stroke); }
.block-metrics dt {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 550;
  color: var(--text-secondary);
}
.block-metrics dt svg { width: 15px; height: 15px; color: var(--accent); flex: none; }
.block-metrics dd {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  font-size: clamp(18px, 1.8vw, 22px);
  font-weight: 720;
  letter-spacing: -0.03em;
  min-width: 0;
  flex-wrap: wrap;
}
.proposer-dd { font-size: clamp(16px, 1.5vw, 19px) !important; flex-wrap: nowrap !important; }
.proposer-link { color: var(--accent); }
.proposer-link:hover { text-decoration: underline; }
.metric-sub { font-size: 0.72em; font-weight: 550; color: var(--text-secondary); }
.metric-note { font-size: 12px; font-weight: 500; color: var(--text-secondary); }
.metric-pill {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 650;
  letter-spacing: 0;
}
.metric-pill.ok { color: var(--green); background: color-mix(in srgb, var(--green) 14%, transparent); }
.metric-pill.warn { color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, transparent); }

.mini-avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 700;
  color: var(--accent);
  background: var(--soft);
  border: 1px solid var(--stroke);
  flex: none;
}
.mini-avatar.sm { width: 24px; height: 24px; font-size: 11px; }

/* Card Heads */
.block-card-head {
  border-bottom: 1px solid var(--line);
  padding: 16px 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.head-left {
  display: flex;
  align-items: center;
  gap: 10px;
}
.head-left h3 {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 16px;
  font-weight: 680;
  letter-spacing: -0.02em;
}
.head-left h3 svg { width: 18px; height: 18px; color: var(--accent); }
.count-pill {
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--bg-active);
  border: 1px solid var(--stroke);
  white-space: nowrap;
  flex: none;
}

.empty-inset {
  margin: 18px 22px;
  padding: 22px 16px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--bg-active);
  color: var(--muted);
  font-size: 13.5px;
  text-align: center;
}

/* Commit Signatures */
.commit-badges {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.parent-link {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--accent);
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--soft);
}
.parent-link:hover { text-decoration: underline; }

.sig-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.sig-pill .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.sig-pill.commit {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 13%, transparent);
}
.sig-pill.nil {
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 14%, transparent);
}
.sig-pill.absent {
  color: var(--danger-ink);
  background: color-mix(in srgb, var(--danger-ink) 14%, transparent);
}

.sig-table-wrap {
  max-height: 440px;
  overflow: auto;
}
.sig-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--surface);
  border-bottom: 1px solid var(--stroke);
}
.sig-table .col-idx {
  width: 48px;
  color: var(--muted);
  font-size: 12.5px;
}
.sig-val {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.sig-val-link {
  color: var(--text-main);
  font-weight: 600;
}
.sig-val-link:hover { color: var(--accent); }
.sig-time {
  font-size: 13px;
  color: var(--text-secondary);
  white-space: nowrap;
}
.sig-hash-cell {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}
.sig-hash {
  font-size: 12.5px;
  color: var(--text-secondary);
}

/* Collapsible Details */
.block-fold { overflow: hidden; }
.fold-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 22px;
  cursor: pointer;
  list-style: none;
}
.fold-summary::-webkit-details-marker { display: none; }
.fold-title {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 15.5px;
  font-weight: 660;
}
.fold-title svg { width: 18px; height: 18px; color: var(--accent); }
.fold-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--text-secondary);
}
.fold-chevron {
  width: 17px;
  height: 17px;
  transition: transform 0.2s var(--ease);
}
.block-fold[open] .fold-chevron { transform: rotate(180deg); }

.hash-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 18px 22px 22px;
  border-top: 1px solid var(--line);
}
.hash-tile {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--bg-active);
  border: 1px solid var(--line);
  min-width: 0;
}
.hash-tile-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  font-weight: 550;
  color: var(--text-secondary);
  margin-bottom: 6px;
}
.hash-tile-val {
  display: block;
  font-size: 12.5px;
  color: var(--text-main);
  overflow-wrap: anywhere;
  line-height: 1.5;
}

.raw-json-wrap {
  padding: 16px 22px 22px;
  border-top: 1px solid var(--line);
  background: var(--track);
  max-height: 520px;
  overflow: auto;
  font-size: 13.5px;
}

/* Future Block Countdown */
.future-block {
  padding: clamp(18px, 4vw, 36px);
  max-width: 620px;
  margin: auto;
  font-variant-numeric: tabular-nums;
}
.future-block h2 {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: 22px;
}
.future-block h2 svg { color: var(--accent); }
.timer { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 24px 0 16px; }
.timer span {
  padding: 12px 0;
  border-radius: 14px;
  background: var(--bg-active);
  font-size: clamp(23px, 6vw, 42px);
  letter-spacing: -0.04em;
  font-weight: 700;
  text-align: center;
}
.timer small { font-size: 0.55em; color: var(--accent); margin-left: 3px; }
.future-block p { text-align: center; color: var(--text-secondary); margin-bottom: 28px; }
.future-block p strong { color: var(--text-main); }
.target, .future-block dl div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-block: 14px;
  border-top: 1px solid var(--line);
}
.target { text-align: left; width: 100%; }
.target strong { display: flex; align-items: center; gap: 6px; color: var(--accent); }
.target[aria-expanded=true] svg { transform: rotate(180deg); }
.target-editor { background: var(--bg-active); padding: 14px; border-radius: 14px; margin-bottom: 14px; }
.target-editor label { display: block; margin-bottom: 10px; }
.future-block dd { font-weight: 650; }
.future-block dl div:last-child { padding-bottom: 0; }

@media (max-width: 960px) {
  .block-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    row-gap: 18px;
  }
  .block-metrics > div:nth-child(odd) {
    border-left: none;
    padding-left: 0;
  }
  .hash-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 760px) {
  .hash-strip {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px;
  }
  .hash-value {
    grid-row: 2;
    grid-column: 1 / -1;
    font-size: 12.5px;
  }
  .block-card-head, .fold-summary { padding: 14px 16px; }
  .empty-inset { margin: 14px 16px; }
  .hash-grid { padding: 14px 16px 16px; }
  .sig-table thead { display: none; }
  .sig-table, .sig-table tbody, .sig-table tr { display: block; }
  .sig-table tr { padding: 12px 16px; }
  .sig-table tr + tr { border-top: 1px solid var(--line); }
  .sig-table td {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 4px 0;
    border: none;
    width: auto !important;
    text-align: right;
  }
  .sig-table td::before {
    content: attr(data-label);
    color: var(--text-secondary);
    font-size: 12px;
    text-align: left;
  }
}
</style>
