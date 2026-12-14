<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useBankStore, useBaseStore, useBlockchain, useMintStore, useParamStore, useStakingStore } from '@/stores';
import { bondedShare, supplyAmount } from '@/libs/supply';
import { percentText } from '@/libs/parameterDisplay';
import CardParameter from '@/components/CardParameter.vue';
import SegmentedControl from '@/components/explorer/SegmentedControl.vue';
import Glyph from '@/components/explorer/Glyph.vue';

const network = useBlockchain();
const store = useParamStore();
const base = useBaseStore();
const mint = useMintStore();
const bank = useBankStore();
const staking = useStakingStore();
const tabs = ['params.networkTab','index.app_versions','index.node_info'];
const compactTabs = ['params.networkTab','params.appTab','params.nodeTab'];
const tab = ref(0);
const search = ref('');
watch(() => network.rpc, () => {
  search.value = '';
  store.initial();
}, { immediate:true });

const stats = computed(() => {
  const total = bank.supply?.amount;
  const bonded = staking.pool?.bonded_tokens;
  const ratio = bondedShare(total,bonded);
  return [
    ['explorer.height',base.latest?.block?.header.height ? Number(base.latest.block.header.height).toLocaleString('en-US') : '—'],
    ['explorer.bonded', bonded ? supplyAmount(bonded,true) : '—'],
    ['explorer.total',total ? supplyAmount(total,true) + ' DORA' : '—'],
    ['params.bonded_ratio',ratio == null ? '—' : ratio.toFixed(2) + '%'],
    ['explorer.inflation',mint.loaded ? percentText(mint.inflation) : '—'],
  ];
});
const application = computed(() => {
  if (!store.node) return;
  const { build_deps, ...fields } = store.node.application_version;
  return fields;
});
const dependencies = computed(() => {
  const query = search.value.trim().toLowerCase();
  return (store.node?.application_version.build_deps || []).filter(d =>
    [d.path,d.version,d.sum].some(value => value?.toLowerCase().includes(query)));
});
const node = computed(() => {
  if (!store.node) return;
  const { protocol_version, other, ...fields } = store.node.default_node_info;
  return { fields, protocol: { ...protocol_version, ...other } };
});
</script>

<template>
  <div class="parameter-page">
    <section class="v-card summary-panel">
      <div class="network-id"><Glyph name="globe" />{{ $t('params.chain_id') }} <strong>{{ base.currentChainId || network.current?.chainId || '—' }}</strong></div>
      <dl>
        <div v-for="[key,value] in stats" :key="key"><dt>{{ $t(key) }}</dt><dd>{{ value }}</dd></div>
      </dl>
    </section>
    <div class="toolbar">
      <SegmentedControl :aria-label="$t('module.parameters')">
        <button v-for="(label,i) in tabs" :key="label" class="tab" :class="{'tab-active':tab === i}"
          :aria-pressed="tab === i" @click="tab = i" :aria-label="$t(label)">
          <span class="full">{{ $t(label) }}</span><span class="compact">{{ $t(compactTabs[i]) }}</span>
        </button>
      </SegmentedControl>
      <button v-if="Object.values(store.errors).some(Boolean)" class="retry" @click="store.initial()"><Glyph name="refresh" />{{ $t('market.retry') }}</button>
    </div>
    <div v-if="tab === 0" class="sections">
      <div class="stacked">
        <CardParameter :title="$t('module.staking')" icon="layers" :fields="store.groups.staking" :failed="store.errors.staking" />
        <CardParameter :title="$t('params.slashing')" icon="shield" :fields="store.groups.slashing" :failed="store.errors.slashing" />
        <CardParameter :title="$t('params.distribution')" icon="chart" :fields="store.groups.distribution" :failed="store.errors.distribution" />
      </div>
      <CardParameter v-if="!network.current?.excludes?.includes('governance')" :title="$t('module.governance')" icon="vote" :fields="store.groups.gov" :failed="store.errors.gov" />
    </div>
    <div v-else-if="tab === 1" class="sections">
      <CardParameter :title="$t('index.app_versions')" icon="layers" :fields="application" :failed="store.errors.node" />
      <section v-if="store.node" class="v-card dependencies">
        <h2>{{ $t('params.build_deps') }} <small>{{ dependencies.length }}</small></h2>
        <label><Glyph name="search"/><input type="search" v-model="search" :aria-label="$t('params.search')" :placeholder="$t('params.search')" /></label>
        <div class="dep-list">
          <details v-for="dep in dependencies" :key="dep.path">
            <summary><span>{{ dep.path }}</span><strong>{{ dep.version }}</strong><Glyph name="down"/></summary>
            <code>{{ dep.sum }}</code>
          </details>
          <p v-if="!dependencies.length">{{ $t('params.empty') }}</p>
        </div>
      </section>
    </div>
    <div v-else class="sections">
      <CardParameter :title="$t('index.node_info')" icon="nodes" :fields="node?.fields" :failed="store.errors.node" />
      <CardParameter v-if="node" :title="$t('params.protocol')" icon="activity" :fields="node.protocol" />
    </div>
  </div>
</template>

<style scoped>
.parameter-page { --inset:clamp(18px,2vw,28px); font-variant-numeric:tabular-nums; }
.summary-panel { padding:22px var(--inset) 26px; background:radial-gradient(ellipse at 0 0,#fb832119,transparent 58%),var(--surface); }
.network-id,.toolbar,.retry,.dependencies label,summary { display:flex; align-items:center; gap:10px; }
.network-id { color:var(--text-secondary); font-size:14px; font-weight:550; }
.network-id svg,.retry { color:var(--accent); }
.network-id strong,.dependencies small { font-size:13px; font-weight:640; color:var(--accent); background:var(--soft); border-radius:8px; padding:4px 10px; }
.summary-panel dl { display:grid; grid-template-columns:1fr 1.15fr 1.5fr .9fr .75fr; margin-top:22px; }
.summary-panel dl>div+div { border-left:1px solid var(--stroke); padding-left:clamp(16px,2vw,30px); }
dt { color:var(--text-secondary); font-size:14px; font-weight:510; }
dd { font-size:clamp(18px,1.65vw,24px); font-weight:720; letter-spacing:-.035em; margin-top:5px; }
.toolbar { margin:24px 0 18px; justify-content:space-between; flex-wrap:wrap; }
.sections,.stacked { display:grid; align-items:start; gap:20px; min-width:0; grid-template-columns:minmax(0,1fr); }
.sections { grid-template-columns:repeat(2,minmax(0,1fr)); }
.dependencies { padding:24px var(--inset) 12px; }
.dependencies small { margin-left:6px; }
.dependencies label { border-radius:11px; background:var(--bg-active); border:1px solid var(--stroke); margin:18px 0 6px; padding:10px 12px; font-size:14px; color:var(--text-secondary); }
.dependencies label:focus-within { border-color:var(--accent); }
.dependencies input { min-width:0; flex:1; outline:none; background:none; color:var(--text-main); }
.dep-list { max-height:400px; overflow:auto; overflow-wrap:anywhere; font-size:13px; }
details+details { border-top:1px solid var(--line); }
summary { cursor:pointer; padding:14px 0; list-style:none; }
summary::-webkit-details-marker { display:none; }
summary strong { margin-left:auto; color:var(--accent); }
summary svg { flex:none; width:15px; }
details[open] svg { transform:rotate(180deg); }
code { display:block; padding-bottom:14px; color:var(--text-secondary); user-select:all; }
.compact { display:none; }
@media(max-width:520px) {
  .compact { display:inline; }
  .full { display:none; }
  .toolbar .v-segments { flex-wrap:nowrap; }
}
@media(max-width:1050px) {
  .summary-panel dl { grid-template-columns:repeat(3,minmax(0,1fr)); gap:16px; }
  .summary-panel dl>div+div { padding-left:0; border:none; }
}
@media(max-width:800px) {
  .sections { grid-template-columns:minmax(0,1fr); }
  .stacked,.sections { gap:16px; }
}
@media(max-width:700px) {
  .summary-panel { padding-block:18px; }
  .summary-panel dl { grid-template-columns:repeat(2,minmax(0,1fr)); margin-top:16px; gap:14px 8px; }
  .summary-panel dl>div:nth-child(3) { grid-column:1/-1; }
  dt { font-size:13px; }
  dd { font-size:clamp(15px,4.4vw,19px); }
  .toolbar { margin:16px 0; }
}
</style>
<route>
{ meta: { i18n: 'parameters', order: 50 } }
</route>
