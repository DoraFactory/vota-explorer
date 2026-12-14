<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useBlockchain } from '@/stores';
import { PageRequest, type Coin, type DenomTrace } from '@/types';
import Glyph from '@/components/explorer/Glyph.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import { bondedShare, supplyAmount } from '@/libs/supply';

defineProps(['chain']);
const network = useBlockchain();
const rows = ref<Coin[]>([]);
const total = ref<string>();
const native = ref<string>();
const bonded = ref<string>();
const traces = ref<Record<string, DenomTrace>>({});
const expanded = ref('');
const copied = ref('');
const failed = ref(false);
const loading = ref(false);
const page = ref(1);
const limit = 20;
const ratio = computed(() => bondedShare(native.value, bonded.value));
const base = computed(() => network.current?.assets[0]?.base);
const short = (denom: string) => denom.length > 23 ? denom.slice(0,12) + '…' + denom.slice(-7) : denom;
const ibc = (denom: string) => /^ibc\/[a-f0-9]{64}$/i.test(denom);

let revision = 0;
async function load(number: number) {
  const request = ++revision;
  const client = network.rpc;
  const current = () => request === revision && client === network.rpc;
  page.value = number;
  expanded.value = copied.value = '';
  failed.value = false;
  loading.value = true;
  rows.value = [];
  const query = new PageRequest();
  query.limit = limit;
  query.setPage(number);
  try {
    const data = await client.getBankSupply(query);
    if (!current()) return;
    total.value = data.pagination?.total;
    const coins = data.supply;
    rows.value = [...coins].sort((a,b) => Number(b.denom === base.value) - Number(a.denom === base.value));
    const local = coins.find(x => x.denom === base.value);
    native.value = local?.amount;
    if (!local && base.value) {
      client.getBankSupplyByDenom(base.value).then(({amount}) => {
        if (current() && amount.denom === base.value) native.value = amount.amount;
      }).catch(() => {});
    }
    const pending = coins.filter(x => ibc(x.denom) && !traces.value[x.denom]);
    async function resolveTrace() {
      while (current() && pending.length) {
        const {denom} = pending.shift()!;
        try {
          const result = await client.getIBCAppTransferDenom(denom.slice(4));
          if (current()) traces.value[denom] = result.denom_trace;
        } catch { /* Keep the exact voucher ID and amount if the trace cannot be verified. */ }
      }
    }
    for (let i = 0; i < 4; i++) void resolveTrace();
  } catch {
    if (current()) failed.value = true;
  } finally {
    if (current()) loading.value = false;
  }
}
watch(() => network.rpc, (client, _, cleanup) => {
  total.value = native.value = bonded.value = undefined;
  traces.value = {};
  let active = true;
  cleanup(() => { active = false; revision++; });
  void load(1);
  client.getStakingPool().then(({pool}) => {
    if (active) bonded.value = pool.bonded_tokens;
  }).catch(() => {});
}, { immediate:true });

async function copy(denom: string) {
  try {
    await navigator.clipboard.writeText(denom);
    copied.value = denom;
  } catch { copied.value = 'error'; }
}
</script>

<template>
  <div class="supply-view">
    <section class="v-card supply-hero">
      <div class="main-stat">
        <h2><img src="../../../assets/logo.svg" alt="" width="26" height="26" />{{ $t('explorer.total') }}</h2>
        <div class="quantity">{{ native ? supplyAmount(native,true) : '—' }} <span>DORA</span></div>
        <p>1 DORA = 10¹⁸ peaka</p>
      </div>
      <div class="stake-stat">
        <div class="meter">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" stroke="var(--stroke)" />
            <circle v-if="ratio" cx="60" cy="60" r="52" stroke="var(--bright)" pathLength="100"
              :stroke-dasharray="ratio + ' 100'" transform="rotate(-90 60 60)" />
            <circle class="ticks" cx="60" cy="60" r="42" stroke="var(--muted)" stroke-dasharray="1 4.28" />
          </svg>
          <strong>{{ ratio == null ? '—' : ratio.toFixed(2) + '%' }}</strong>
        </div>
        <div>
          <p>{{ $t('explorer.bonded') }}</p>
          <strong>{{ bonded ? supplyAmount(bonded,true) : '—' }}</strong>
          <RouterLink :to="'/' + chain + '/staking'">{{ $t('module.staking') }} <Glyph name="arrow" /></RouterLink>
        </div>
      </div>
    </section>

    <section class="v-card ledger" :aria-busy="loading">
      <h2>{{ $t('supplyList.assets') }} <small v-if="total">{{ total }}</small></h2>
      <div class="labels asset-grid">
        <span>{{ $t('supplyList.asset') }}</span><span>{{ $t('supplyList.origin') }}</span>
        <span>{{ $t('holdings.amount') }}</span>
      </div>
      <p v-if="loading" role="status">{{ $t('explorer.query_loading',{ section:$t('module.supply') }) }}</p>
      <p v-else-if="failed" role="alert">{{ $t('explorer.query_error',{ section:$t('module.supply') }) }}
        <button @click="load(page)">{{ $t('market.retry') }}</button>
      </p>
      <p v-else-if="!rows.length">{{ $t('supplyList.empty') }}</p>
      <article v-for="coin in rows" :key="coin.denom">
        <button class="asset-grid asset" :aria-expanded="expanded === coin.denom"
          @click="expanded = expanded === coin.denom ? '' : coin.denom; copied = ''">
          <span class="asset-name">
            <img v-if="coin.denom === base" src="../../../assets/logo.svg" alt="" />
            <i v-else><Glyph :name="ibc(coin.denom) ? 'globe' : 'layers'" /></i>
            <span>
              <strong>{{ coin.denom === base ? 'DORA' : traces[coin.denom]?.base_denom || (ibc(coin.denom) ? $t('supplyList.voucher') : short(coin.denom)) }}</strong>
              <code>{{ short(coin.denom) }}</code>
            </span>
          </span>
          <span class="origin">
            <b v-if="coin.denom === base">{{ $t('supplyList.native') }}</b>
            <template v-else-if="ibc(coin.denom)"><b>IBC</b>{{ traces[coin.denom]?.path.split('/')[1] }}</template>
            <template v-else>—</template>
          </span>
          <span class="amount">{{ supplyAmount(coin.amount,coin.denom === base) }}
            <small>{{ coin.denom === base ? 'DORA' : traces[coin.denom]?.base_denom || $t('supplyList.units') }}</small>
          </span>
          <Glyph class="chevron" name="down" />
        </button>
        <dl v-if="expanded === coin.denom">
          <dt>{{ $t('holdings.denom') }}</dt>
          <dd><code>{{ coin.denom }}</code><button @click="copy(coin.denom)">
            <Glyph :name="copied === coin.denom ? 'check' : 'copy'" />
            {{ $t(copied === coin.denom ? 'supplyList.copied' : copied === 'error' ? 'supplyList.manual' : 'supplyList.copy') }}
          </button></dd>
          <template v-if="traces[coin.denom]"><dt>{{ $t('supplyList.path') }}</dt>
            <dd><code>{{ traces[coin.denom].path }}/{{ traces[coin.denom].base_denom }}</code></dd></template>
          <dt>{{ $t('supplyList.raw') }}</dt><dd><code>{{ coin.amount }}</code></dd>
        </dl>
      </article>
      <PaginationBar v-if="Number(total) > limit" :key="network.chainName" :limit="limit" :total="total" :callback="load" />
    </section>
  </div>
</template>
<route>
  { meta: { i18n: 'supply', order: 17 } }
</route>

<style scoped>
.supply-view { display:grid; grid-template-columns:minmax(0,1fr); gap:22px; font-variant-numeric:tabular-nums; --pad:clamp(20px,2.4vw,36px); }
.supply-hero,.stake-stat,.supply-view h2,.ledger dd,.asset-name,.origin,.stake-stat a,.ledger dd button { display:flex; align-items:center; }
.supply-hero { justify-content:space-between; padding:var(--pad); background:radial-gradient(ellipse at 2% 0%,#ff812018,transparent 58%),var(--surface); }
.supply-hero h2,.supply-hero p,.labels,.asset-name code,.amount small,.ledger dt,.ledger p { color:var(--text-secondary); font-size:14px; font-weight:500; }
.supply-hero h2 { gap:10px; font-size:16px; }
.quantity { font-size:clamp(32px,3.55vw,52px); font-weight:740; letter-spacing:-.05em; line-height:1.2; margin:12px 0 9px; }
.quantity span { font-size:.47em; letter-spacing:-.02em; color:var(--accent); }
.main-stat p { font-size:13px; }
.stake-stat { width:42%; gap:clamp(16px,2vw,32px); padding-left:5%; border-left:1px solid var(--stroke); }
.stake-stat strong { display:block; font-size:clamp(20px,1.8vw,28px); letter-spacing:-.035em; font-weight:690; margin:3px 0 10px; }
.stake-stat a,.ledger dd button,.ledger p button { gap:7px; color:var(--accent); font-size:14px; font-weight:640; width:fit-content; }
.stake-stat a svg,.ledger dd button svg { width:16px; height:16px; transition:transform .18s; }
.stake-stat a:hover svg { transform:translateX(4px); }
.meter { display:grid; place-items:center; width:clamp(98px,10vw,138px); flex:none; }
.meter>* { grid-area:1/1; }
.meter svg { width:100%; fill:none; stroke-width:9; }
.meter .ticks { stroke-width:4; opacity:.5; }
.meter strong { font-size:clamp(15px,1.3vw,19px); margin:0; }
.ledger { overflow:hidden; }
.ledger h2,.ledger p { padding:22px var(--pad); gap:12px; }
.ledger h2 small,.origin b { border-radius:8px; padding:4px 9px; background:var(--soft); color:var(--accent); font-size:12px; font-weight:640; letter-spacing:0; }
.asset-grid { display:grid; grid-template-columns:minmax(0,1.1fr) minmax(0,.8fr) minmax(0,1.2fr) 24px; align-items:center; gap:20px; padding:0 var(--pad); width:100%; text-align:left; }
.labels { min-height:44px; background:var(--bg-active); font-size:13px; }
.labels span:last-child,.amount { text-align:right; }
article { border-top:1px solid var(--line); }
.asset { padding-block:19px; transition:background .16s; }
.asset:hover,.asset[aria-expanded=true] { background:var(--bg-active); }
.asset-name { gap:14px; min-width:0; }
.asset-name>span { min-width:0; overflow-wrap:anywhere; }
.asset-name img,.asset-name i { width:40px; height:40px; flex:none; }
.asset-name i { display:grid; place-items:center; color:var(--violet-ink); background:color-mix(in srgb,var(--violet-ink) 12%,transparent); border-radius:50%; }
.asset-name i svg { width:22px; height:22px; }
.asset-name strong,.amount { font-size:16px; font-weight:660; letter-spacing:-.02em; overflow-wrap:anywhere; }
.asset-name code,.amount small { display:block; margin-top:3px; font-size:13px; letter-spacing:0; }
.origin { gap:10px; font-size:14px; font-weight:540; }
.asset-name:has(i)+.origin b { background:var(--raised); color:var(--text-secondary); }
.chevron { color:var(--muted); width:18px; transition:transform .2s; }
.asset[aria-expanded=true] .chevron { transform:rotate(180deg); }
.ledger dl { background:var(--bg-active); padding:0 var(--pad) 22px; display:grid; grid-template-columns:max-content minmax(0,1fr); align-items:baseline; gap:12px 26px; }
.ledger dd { gap:12px; flex-wrap:wrap; font-size:13px; overflow-wrap:anywhere; }
.ledger dd code { user-select:all; }
@media(max-width:900px) {
  .stake-stat { padding-left:20px; width:auto; }
  .asset-grid { gap:12px; }
  .asset-name code { font-size:11px; }
}
@media(max-width:760px) {
  .supply-view { gap:16px; --pad:18px; }
  .supply-hero { display:block; }
  .quantity { font-size:clamp(24px,7vw,36px); }
  .stake-stat { margin-top:18px; padding:18px 0 0; border-top:1px solid var(--line); border-left:0; }
  .meter { width:90px; }
  .stake-stat strong { margin-bottom:3px; }
  .labels { display:none; }
  .ledger h2 { padding-block:17px; }
  .asset { grid-template-columns:minmax(0,1fr) auto; gap:12px 4px; padding-block:16px; }
  .asset-name { gap:9px; }
  .asset-name i,.asset-name img { height:32px; width:32px; }
  .chevron { grid-area:1/2; }
  .origin { grid-area:2/1; font-size:12px; padding-left:41px; }
  .amount { grid-area:3/1/4/-1; text-align:left; padding-left:41px; }
  .amount small { display:inline; margin-left:3px; }
  .ledger dl { grid-template-columns:minmax(0,1fr); gap:6px; }
  .ledger dd { margin-bottom:6px; }
}
</style>
