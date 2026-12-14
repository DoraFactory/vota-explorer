<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useBlockchain, useStakingStore } from '@/stores';
import { consensusPubkeyToHexAddress } from '@/libs';
import { readConsensus } from '@/libs/consensus';
import Glyph from '@/components/explorer/Glyph.vue';

const chain = useBlockchain();
const staking = useStakingStore();
const { t } = useI18n();
const endpoints = computed(() => chain.current?.endpoints?.rpc ?? []);
const selected = ref('');
const endpoint = computed(() => endpoints.value.find(item => item.address === selected.value)?.address || endpoints.value[0]?.address);
const info = shallowRef<ReturnType<typeof readConsensus>>();
const updated = ref('');
const failed = ref(false);
const busy = ref(false);
const refresh = ref(0);
const names = computed(() => new Map(staking.validators.map(v =>
  [consensusPubkeyToHexAddress(v.consensus_pubkey).toUpperCase(), v.description.moniker]
)));
function name(address?: string) {
  return address ? names.value.get(address) || address.slice(0, 8) + '…' + address.slice(-4) : '—';
}
const labels = ['consensus.prevote', 'consensus.precommit'];
const percent = (n: number) => n > 0 && n < 0.01 ? '<0.01%' : n.toLocaleString(undefined, {maximumFractionDigits:2}) + '%';

watch(() => chain.chainName, () => {
  selected.value = '';
  if (!staking.validators.length) staking.fetchAcitveValdiators().catch(() => {});
}, { immediate:true });

watch([endpoint, () => chain.chainName, refresh], ([url, network], previous, cleanup) => {
  if (previous?.[0] !== url || previous?.[1] !== network) {
    info.value = undefined;
    failed.value = false;
  }
  if (!url) { failed.value = true; busy.value = false; return; }
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let request: AbortController;
  cleanup(() => { stopped = true; clearTimeout(timer); request?.abort(); });
  async function load(path: string) {
    const response = await fetch(String(url).replace(/\/$/, '') + '/' + path, { signal:request.signal, cache:'no-store' });
    if (!response.ok) throw Error('RPC unavailable');
    return readConsensus((await response.json()).result.round_state);
  }
  async function poll() {
    busy.value = true;
    request = new AbortController();
    const timeout = setTimeout(() => request.abort(), 9000);
    try {
      // Read the validator order and vote bits atomically. Some public nodes
      // restrict the detailed endpoint, so still offer the aggregate view.
      const next = await load('dump_consensus_state').catch(error => {
        if (stopped || request.signal.aborted) throw error;
        return load('consensus_state');
      });
      if (stopped) return;
      info.value = next;
      updated.value = new Date().toLocaleTimeString();
      failed.value = false;
    } catch {
      if (!stopped) failed.value = true;
    } finally {
      clearTimeout(timeout);
      if (!stopped) {
        busy.value = false;
        timer = setTimeout(poll, 6000);
      }
    }
  }
  poll();
}, { immediate:true });
</script>

<template>
  <div class="consensus">
    <div v-if="failed || !info" class="v-card notice" role="status">
      {{ t(failed ? (info ? 'consensus.stale' : 'consensus.failed') : 'consensus.loading') }}
      <button v-if="failed" class="btn btn-sm" :disabled="busy" @click="refresh++">{{ t('consensus.refresh') }}</button>
    </div>
    <template v-if="info">
      <section class="v-card overview">
        <header>
          <div>
            <span class="caption"><Glyph name="cube" />{{ t('consensus.height') }}</span>
            <h2>{{ BigInt(info.height).toLocaleString() }}</h2>
          </div>
          <div class="timestamp">
            <span :class="{fresh:!failed}">{{ t('consensus.live') }} {{ updated }}</span>
            <button :disabled="busy" :aria-label="t('consensus.refresh')" @click="refresh++"><Glyph name="refresh" :class="{spin:busy}"/></button>
          </div>
        </header>
        <dl>
          <div><dt>{{ t('consensus.stage') }}</dt><dd class="stage">{{ t('consensus.steps').split(',')[info.step-1] }}</dd></div>
          <div><dt>{{ t('consensus.round') }}</dt><dd>{{ info.round }}</dd></div>
          <div><dt>{{ t('consensus.proposer') }}</dt><dd :title="info.proposer">{{ name(info.proposer) }}</dd></div>
        </dl>
      </section>
      <section class="v-card votes">
        <h3>{{ t('consensus.votes') }}</h3>
        <div v-for="(vote,i) in info.votes" :key="i" class="meter">
          <div><b>{{ t(labels[i]) }}</b><strong>{{ percent(vote.percent) }}</strong></div>
          <div class="track"><i :style="{width:vote.percent+'%'}"></i></div>
          <small>{{ !vote.count && info.step <= 2 ? t('consensus.before') : t('consensus.participants',{count:vote.count,total:info.size}) }}</small>
        </div>
        <p>{{ t('consensus.note') }}</p>
      </section>
      <section class="v-card members">
        <header><h3>{{ t('consensus.members') }} <small>{{ info.size }}</small></h3><p v-if="info.rows.length">{{ t('consensus.hint') }}</p></header>
        <table v-if="info.rows.length">
          <thead><tr><th>{{ t('consensus.validator') }}</th><th>{{ t('consensus.power') }}</th><th v-for="label in labels" :key="label">{{ t(label) }}</th></tr></thead>
          <tbody>
            <tr v-for="row in info.rows" :key="row.address">
              <th scope="row" :title="row.address">
                {{ name(row.address) }}
                <span v-if="row.address===info.proposer" class="proposer">{{ t('consensus.proposer') }}</span>
                <small class="mobile-share">{{ t('consensus.power') }} · {{ percent(row.share) }}</small>
              </th>
              <td><div class="weight"><span><i :style="{width:row.share+'%'}"></i></span>{{ percent(row.share) }}</div></td>
              <td v-for="(received,i) in row.received" :key="i">
                <span class="flag" :class="{received}"><Glyph v-if="received" name="check"/>{{ t(received?'consensus.received': info.step===8?'consensus.none':'consensus.waiting') }}</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-else>{{ t('consensus.limited') }}</p>
      </section>
    </template>
    <details class="v-card source">
      <summary>{{ t('consensus.source') }}</summary>
      <label>{{ t('consensus.rpc') }}
        <select :value="endpoint" @change="selected=($event.target as HTMLSelectElement).value">
          <option v-for="rpc in endpoints" :key="rpc.address" :value="rpc.address">{{ rpc.address }}</option>
        </select>
      </label>
      <div v-for="(vote,i) in info?.votes" :key="i">{{ t(labels[i]) }} · {{ vote.received }} / {{ vote.total }}</div>
    </details>
  </div>
</template>
<route>{ meta: { i18n: 'consensus' } }</route>
<style scoped>
.consensus { display:grid; grid-template-columns:1fr 1.12fr; gap:18px; font-variant-numeric:tabular-nums; --pad:clamp(20px,2.1vw,30px); }
.consensus>.v-card { min-width:0; padding:var(--pad); }
.overview { display:flex; flex-direction:column; justify-content:space-between; gap:28px; background:radial-gradient(ellipse at 0% 0%,color-mix(in srgb,var(--accent) 12%,transparent),transparent 72%),var(--surface); }
header,.timestamp,.caption,.meter>div { display:flex; align-items:center; gap:9px; }
header,.meter>div { justify-content:space-between; flex-wrap:wrap; }
header { align-items:flex-start; }
.caption,dt,.timestamp,small,p,thead { font-size:14px; color:var(--text-secondary); font-weight:510; line-height:1.55; }
.caption svg,.stage,.proposer { color:var(--accent); }
h2 { font-size:clamp(36px,3.8vw,54px); line-height:1.15; font-weight:755; letter-spacing:-.045em; margin-top:7px; }
h3 { font-size:21px; font-weight:695; line-height:1.3; letter-spacing:-.025em; }
.timestamp { font-size:13px; }
.fresh:before,.flag:not(.received):before { content:''; display:inline-block; width:7px; height:7px; border-radius:50%; margin-right:7px; background:var(--green); vertical-align:2px; }
.timestamp button { background:var(--raised); border:1px solid var(--stroke); border-radius:12px; padding:10px; }
.timestamp button:hover { color:var(--accent); }
.timestamp svg { width:17px; height:17px; }
@media(prefers-reduced-motion:no-preference){.spin { animation:rotate 1s linear infinite; }}
@keyframes rotate { to { transform:rotate(360deg); } }
dl { display:grid; grid-template-columns:1.4fr .7fr 1.15fr; padding-top:21px; border-top:1px solid var(--stroke); gap:15px; }
dd { font-size:17px; font-weight:655; margin:5px 0 0; overflow-wrap:anywhere; letter-spacing:-.015em; }
.votes { display:grid; grid-template-columns:1fr 1fr; gap:19px 28px; }
.votes h3,.votes p,.members,.source,.notice { grid-column:1/-1; }
.meter b { font-size:15px; font-weight:610; }
.meter strong { font-size:23px; letter-spacing:-.03em; }
.track { background:var(--stroke); height:8px; border-radius:8px; margin:10px 0; overflow:hidden; }
.track i { display:block; height:100%; background:var(--accent); border-radius:inherit; }
.meter:nth-child(3) i { background:var(--green); }
p,small { font-size:13px; }
.votes p { padding-top:15px; border-top:1px solid var(--stroke); }
.members header { align-items:center; margin-bottom:19px; }
.members h3 small,.proposer { background:var(--raised); padding:4px 8px; margin-left:6px; border-radius:8px; vertical-align:middle; }
table { width:100%; table-layout:fixed; border-collapse:separate; border-spacing:0; font-size:15px; }
th,td { text-align:center; font-weight:550; padding:13px 10px; overflow-wrap:anywhere; }
th:first-child { width:36%; text-align:left; padding-left:16px; }
thead th { background:var(--raised); font-size:13px; }
thead th:first-child { border-radius:12px 0 0 12px; }
thead th:last-child { border-radius:0 12px 12px 0; }
tbody tr+tr>* { border-top:1px solid var(--line); }
tbody tr:hover { background:var(--bg-active); }
tbody th { font-weight:635; }
.mobile-share { display:none; }
.weight { display:flex; align-items:center; justify-content:space-between; margin:auto; width:min(100%,150px); gap:8px; }
.weight span { height:6px; flex:1; background:var(--stroke); border-radius:6px; }
.weight i { display:block; min-width:1px; background:var(--accent); height:100%; border-radius:inherit; }
.proposer { display:inline-block; font-size:12px; background:var(--soft); }
.flag { display:inline-flex; align-items:center; color:var(--text-secondary); font-size:14px; }
.flag:not(.received):before { background:var(--muted); opacity:.65; }
.received { color:var(--green); gap:5px; }
.flag svg { width:16px; height:16px; }
.source summary { cursor:pointer; font-weight:625; }
.source label { display:grid; gap:6px; margin:14px 0; }
.source select { width:100%; min-width:0; padding:11px; background:var(--raised); border-radius:10px; }
.source div { font-size:14px; color:var(--text-secondary); }
@media(max-width:1000px){
  .consensus { grid-template-columns:minmax(0,1fr); gap:14px; }
}
@media(max-width:600px){
  .consensus { --pad:16px; }
  .overview { gap:16px; }
  .overview header { position:relative; }
  .timestamp { font-size:12px; }
  .timestamp button { position:absolute; right:0; top:0; }
  dl { gap:9px; padding-top:16px; grid-template-columns:1.25fr .6fr 1.1fr; }
  dt,.meter small { font-size:12px; }
  dd,.meter b { font-size:14px; }
  .votes { gap:16px; }
  .meter>div:first-child { display:grid; gap:1px; }
  h3 { font-size:19px; }
  .members header { margin-bottom:12px; }
  th:first-child { width:46%; padding-left:3px; }
  tr>:nth-child(2) { display:none; }
  .mobile-share { display:block; font-size:11px; margin-top:3px; }
  th,td { font-size:13px; padding:13px 2px; }
  thead th,.flag { font-size:12px; }
  .flag:not(.received):before,.flag svg { display:none; }
  .proposer { display:block; width:fit-content; margin:4px 0 0; font-size:11px; padding:2px 6px; }
}
</style>
