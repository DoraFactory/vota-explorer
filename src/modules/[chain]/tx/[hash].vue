<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useBlockchain, useFormatter } from '@/stores';
import type { Tx, TxResponse } from '@/types';
import { HttpError } from '@/libs/http';
import { detectPqcTransaction } from '@/libs/pqcTx';
import Glyph from '@/components/explorer/Glyph.vue';
import JsonPretty from 'vue-json-pretty';
import 'vue-json-pretty/lib/styles.css';

const props = defineProps<{ hash: string; chain: string }>();
const blockchain = useBlockchain();
const format = useFormatter();
const tx = ref<{ tx: Tx; tx_response: TxResponse }>();
const receipt = computed(() => tx.value?.tx_response);
const state = ref<'loading' | 'missing' | 'error' | 'ready'>('loading');
const expanded = ref(false);
const feedback = ref('');
let revision = 0;
async function load() {
  const request = ++revision;
  state.value = 'loading';
  tx.value = undefined;
  expanded.value = false;
  feedback.value = '';
  try {
    const data = await blockchain.rpc.getTx(props.hash);
    if (request !== revision) return;
    if (data?.tx_response?.txhash?.toUpperCase() !== props.hash.toUpperCase()
      || !Number.isInteger(data.tx_response.code) || !Array.isArray(data.tx?.body?.messages)) {
      throw new Error('Invalid transaction response');
    }
    tx.value = data;
    state.value = 'ready';
  } catch (error) {
    if (request === revision) state.value = error instanceof HttpError && error.status === 404 ? 'missing' : 'error';
  }
}
watch(() => [props.chain, props.hash, blockchain.endpoint?.address], load, { immediate: true });

async function copyHash(hash: string) {
  const request = revision;
  try {
    await navigator.clipboard.writeText(hash);
    if (request === revision) feedback.value = 'copied';
  } catch {
    if (request === revision) feedback.value = 'copyError';
  }
}
const actions: Record<string, string> = {
  '/cosmos.staking.v1beta1.MsgDelegate': 'delegate',
  '/cosmos.staking.v1beta1.MsgUndelegate': 'undelegate',
  '/cosmos.staking.v1beta1.MsgBeginRedelegate': 'redelegate',
  '/cosmos.bank.v1beta1.MsgSend': 'send',
  '/ibc.applications.transfer.v1.MsgTransfer': 'transfer',
  '/cosmos.distribution.v1beta1.MsgWithdrawDelegatorReward': 'withdraw',
  '/doravota.pqcauth.v1.MsgRegisterKey': 'registerPqc',
  '/doravota.pqcauth.v1.MsgRotateKey': 'rotatePqc',
  '/doravota.pqcauth.v1.MsgRotateRecoveryKey': 'rotateRecoveryPqc',
  '/doravota.pqcauth.v1.MsgSetProtection': 'setProtection',
  '/doravota.pqcauth.v1.MsgRecoverKey': 'recoverPqc',
  '/doravota.pqcauth.v1.MsgCancelRecovery': 'cancelRecoveryPqc',
  '/doravota.pqcauth.v1.MsgRevokeKey': 'revokePqc',
};
const roles = {
  from_address: 'from', to_address: 'to', sender: 'from', receiver: 'to',
  owner: 'owner',
  delegator_address: 'delegator', validator_address: 'validator',
  validator_src_address: 'source', validator_dst_address: 'destination',
};
const pqcInfo = computed(() => detectPqcTransaction(tx.value?.tx, receipt.value));
const formatBytes = (n: number) => `${n.toLocaleString()} B`;
const messages = computed(() => (tx.value?.tx.body.messages || []).map((msg) => {
  const type = msg['@type'];
  const action = actions[type];
  const fields: Record<string, unknown> = msg;
  const amount = fields.amount ?? fields.token;
  const coins = (Array.isArray(amount) ? amount : [amount]).filter(c => c?.denom && c.amount != null);
  const parties = Object.entries(roles).flatMap(([key, role]) => {
    const address = fields[key];
    if (typeof address !== 'string') return [];
    const route = /^doravaloper1[a-z0-9]+$/.test(address) ? 'staking' : /^dora1[a-z0-9]+$/.test(address) ? 'account' : '';
    return [{ role, address, path: route && key !== 'receiver' ? '/' + props.chain + '/' + route + '/' + address : '' }];
  });
  return { type, action, parties, amount: format.formatTokens(coins, true, ''), msg };
}));
const gas = computed(() => {
  const used = Number(receipt.value?.gas_used), limit = Number(receipt.value?.gas_wanted);
  return limit > 0 && used >= 0 ? Math.round(100 * used / limit) : null;
});
</script>

<template>
  <div class="receipt">
    <section v-if="!tx || !receipt" class="v-card" aria-live="polite">
      <h2>{{ $t('tx.title') }}</h2>
      <p class="my-2">{{ $t('explorer.tx_' + state, { network: props.chain }) }}</p>
      <button v-if="state !== 'loading'" class="btn btn-outline btn-sm" @click="load">{{ $t('staking.retry') }}</button>
    </section>
    <template v-else>
      <section class="v-card summary" :class="[
        { failed: receipt.code !== 0 },
        pqcInfo ? 'pqc-' + pqcInfo.theme : '',
      ]">
        <header>
          <div class="status-group">
            <h2><span class="seal"><Glyph :name="receipt.code === 0 ? 'check' : 'close'" /></span>
              {{ $t(receipt.code === 0 ? 'tx.confirmed' : 'tx.failed') }}</h2>
            <span v-if="pqcInfo" class="pqc-pill" :class="pqcInfo.theme">
              <Glyph name="shield" />
              <template v-if="pqcInfo.kind === 'native'">
                <span>{{ $t('tx.pqc_badge') }}</span>
                <span class="pqc-sep" aria-hidden="true">·</span>
                <span class="pqc-algo">{{ pqcInfo.algorithm }}</span>
              </template>
              <template v-else-if="pqcInfo.kind === 'hybrid'">
                <span>{{ $t('tx.pqc_badge_pqcauth') }}</span>
                <span class="pqc-sep" aria-hidden="true">·</span>
                <span class="pqc-algo">{{ pqcInfo.algorithm }}</span>
              </template>
              <template v-else>
                <span>{{ $t('tx.pqc_badge_pqcauth') }}</span>
                <span class="pqc-sep" aria-hidden="true">·</span>
                <span class="pqc-algo">{{ $t('tx.pqc_key_proof_short') }}</span>
              </template>
            </span>
          </div>
          <time :datetime="receipt.timestamp">{{ format.toLocaleDate(receipt.timestamp) }} · {{ format.toDay(receipt.timestamp, 'from') }}</time>
        </header>
        <p v-if="receipt.code" class="reason">{{ receipt.codespace }} #{{ receipt.code }} · {{ receipt.raw_log }}</p>
        <div class="hash">
          <span>{{ $t('tx.tx_hash') }}</span><bdi>{{ receipt.txhash }}</bdi>
          <button :aria-label="$t('supplyList.copy')" :title="$t('supplyList.copy')" @click="copyHash(receipt!.txhash)">
            <Glyph :name="feedback === 'copied' ? 'check' : 'copy'" />
          </button>
          <small aria-live="polite">{{ feedback ? $t('tx.' + feedback) : '' }}</small>
        </div>
        <dl class="tx-metrics">
          <div><dt>{{ $t('account.height') }}</dt><dd><RouterLink :to="'/' + chain + '/block/' + receipt.height">#{{ receipt.height }} ↗</RouterLink></dd></div>
          <div><dt>{{ $t('tx.fee') }}</dt><dd>{{ format.formatTokens(tx.tx.auth_info?.fee?.amount, true, '') || '—' }}</dd></div>
          <div><dt>{{ $t('tx.gasUsage') }}</dt><dd>{{ receipt.gas_used }} <span>/ {{ receipt.gas_wanted }}</span></dd>
            <progress v-if="gas !== null" max="100" :value="gas" :aria-label="$t('tx.gasUsage')" />
          </div>
        </dl>
        <div v-if="pqcInfo" class="pqc-strip" :class="pqcInfo.theme">
          <div class="pqc-strip-left">
            <span class="pqc-strip-icon" aria-hidden="true">
              <svg v-if="pqcInfo.kind === 'native'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="2" />
                <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(30 12 12)" />
                <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(90 12 12)" />
                <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(150 12 12)" />
              </svg>
              <Glyph v-else-if="pqcInfo.kind === 'hybrid'" name="shield" />
              <Glyph v-else name="key" />
            </span>
            <div class="pqc-strip-copy">
              <div class="pqc-strip-title">
                <template v-if="pqcInfo.kind === 'native'">
                  <span>{{ $t('tx.pqc_native_title') }}</span>
                  <span class="pqc-tag">{{ $t('tx.pqc_native_tag') }}</span>
                </template>
                <template v-else-if="pqcInfo.kind === 'hybrid'">
                  <span>{{ $t('tx.pqc_hybrid_title') }}</span>
                  <span class="pqc-tag">{{ $t('tx.pqc_hybrid_tag') }}</span>
                  <span class="pqc-tag">{{ pqcInfo.algorithm }}</span>
                </template>
                <template v-else>
                  <span>{{ $t('tx.pqc_proof_title') }}</span>
                  <span class="pqc-tag">{{ $t(pqcInfo.proofType === 'register' ? 'tx.pqc_proof_register_tag' : 'tx.pqc_proof_recover_tag') }}</span>
                  <span class="pqc-tag">{{ pqcInfo.signingAlgorithm }}</span>
                </template>
              </div>
              <p class="pqc-strip-sub">
                <template v-if="pqcInfo.kind === 'native'">
                  {{ $t('tx.pqc_native_desc', { standard: pqcInfo.standard }) }}
                </template>
                <template v-else-if="pqcInfo.kind === 'hybrid'">
                  {{ $t('tx.pqc_hybrid_desc', { algorithm: pqcInfo.algorithm, standard: pqcInfo.standard }) }}
                </template>
                <template v-else>
                  {{ $t(
                    pqcInfo.confirmed ? 'tx.pqc_proof_desc_verified' : 'tx.pqc_proof_desc_attached',
                    {
                      roles: pqcInfo.signingAlgorithm === pqcInfo.recoveryAlgorithm || !pqcInfo.recoveryAlgorithm
                        ? $t('tx.pqc_proof_roles_same', { algorithm: pqcInfo.signingAlgorithm })
                        : $t('tx.pqc_proof_roles_diff', { signing: pqcInfo.signingAlgorithm, recovery: pqcInfo.recoveryAlgorithm }),
                    }
                  ) }}
                </template>
              </p>
            </div>
          </div>
          <div class="pqc-strip-chips">
            <template v-if="pqcInfo.kind === 'native'">
              <span class="pqc-chip">{{ $t('tx.pqc_chip_pubkey') }} <b>{{ formatBytes(pqcInfo.pubkeyBytes) }}</b></span>
              <span v-if="pqcInfo.sigBytes" class="pqc-chip">{{ $t('tx.pqc_chip_sig') }} <b>{{ formatBytes(pqcInfo.sigBytes) }}</b></span>
              <span class="pqc-chip">{{ pqcInfo.pubkeyType }}</span>
            </template>
            <template v-else-if="pqcInfo.kind === 'hybrid'">
              <span class="pqc-chip">{{ $t('tx.pqc_chip_key') }} <b>#{{ pqcInfo.keyId }}</b></span>
              <span class="pqc-chip">{{ $t('tx.pqc_chip_policy') }} <b>v{{ pqcInfo.policyVersion }}</b></span>
              <span class="pqc-chip">{{ $t('tx.pqc_chip_sig') }} <b>{{ formatBytes(pqcInfo.sigBytes) }}</b></span>
            </template>
            <template v-else>
              <span v-if="pqcInfo.signingKeyId" class="pqc-chip">{{ $t('tx.pqc_chip_signing') }} <b>#{{ pqcInfo.signingKeyId }}</b></span>
              <span v-if="pqcInfo.recoveryKeyId" class="pqc-chip">{{ $t('tx.pqc_chip_recovery') }} <b>#{{ pqcInfo.recoveryKeyId }}</b></span>
              <span class="pqc-chip">PoP <b>{{ $t(pqcInfo.confirmed ? 'tx.pqc_chip_pop_verified' : 'tx.pqc_chip_pop_attached') }}</b></span>
            </template>
          </div>
        </div>
        <div class="memo"><span>{{ $t('tx.memo') }}</span><bdi>{{ tx.tx.body.memo || '—' }}</bdi></div>
      </section>
      <section class="v-card">
        <h2>{{ $t('account.messages') }} <small>{{ messages.length }}</small></h2>
        <p v-if="!messages.length">{{ $t('tx.no_messages') }}</p>
        <article v-for="(item, i) in messages" :key="i">
          <header><h3>{{ item.action ? $t('tx.' + item.action) : item.type?.split('.').pop() }}</h3><strong>{{ item.amount }}</strong></header>
          <dl v-for="party in item.parties" :key="party.role" class="party">
            <dt>{{ $t('tx.' + party.role) }}</dt>
            <dd><RouterLink v-if="party.path" :to="party.path">{{ party.address }}</RouterLink><bdi v-else>{{ party.address }}</bdi></dd>
          </dl>
          <details :open="!item.action || item.action === 'transfer'">
            <summary>{{ item.type }}</summary>
            <pre>{{ JSON.stringify(item.msg, null, 2) }}</pre>
          </details>
        </article>
      </section>
      <details class="v-card" @toggle="expanded = ($event.target as HTMLDetailsElement).open">
        <summary>{{ $t('tx.raw') }}</summary>
        <div v-if="expanded" class="data"><JsonPretty :data="tx" :deep="3" /></div>
      </details>
    </template>
  </div>
</template>

<style scoped>
.receipt { display:grid; grid-template-columns:minmax(0,1fr); gap:18px; font-size:16px; font-weight:550; overflow-wrap:anywhere; font-variant-numeric:tabular-nums }
.v-card { padding:clamp(18px,3vw,30px) }
.summary { --status:var(--green); --pqc-cyan:#7ad7ff; background:radial-gradient(ellipse at top left,color-mix(in srgb,var(--status) 9%,transparent),transparent 54%),var(--surface) }
.summary.pqc-native {
  background:
    radial-gradient(ellipse at top left,color-mix(in srgb,var(--status) 9%,transparent),transparent 48%),
    radial-gradient(ellipse at top right,color-mix(in srgb,var(--violet-ink) 11%,transparent),transparent 50%),
    var(--surface);
}
.summary.pqc-hybrid {
  background:
    radial-gradient(ellipse at top left,color-mix(in srgb,var(--status) 9%,transparent),transparent 48%),
    radial-gradient(ellipse at top right,rgba(122,215,255,.095),transparent 50%),
    var(--surface);
}
.failed { --status:var(--danger-ink) }
.reason { color:var(--status); margin-top:16px }
header,h2,.status-group,.memo,.hash,.seal,button { display:flex; align-items:center; gap:12px }
header { justify-content:space-between; flex-wrap:wrap }
.status-group { flex-wrap:wrap; gap:14px }
.summary h2 { font-size:27px; color:var(--status); letter-spacing:-.04em }
.seal { width:38px; height:38px; justify-content:center; border-radius:50%; background:color-mix(in srgb,var(--status) 15%,transparent) }
.seal svg { stroke-width:3 }
time,dt,.hash > span,.memo > span,.tx-metrics dd span,article summary { font-size:15px; color:var(--text-secondary); font-weight:570 }
.pqc-pill {
  display:inline-flex; align-items:center; gap:7px;
  padding:6px 12px; border-radius:999px;
  font-size:13px; font-weight:650; letter-spacing:-.01em; line-height:1.25;
  color:var(--violet-ink);
  background:color-mix(in srgb,var(--violet-ink) 11%,transparent);
  border:1px solid color-mix(in srgb,var(--violet-ink) 28%,transparent);
  box-shadow:0 0 18px color-mix(in srgb,var(--violet-ink) 10%,transparent), inset 0 1px 0 rgba(255,255,255,.08);
}
.pqc-pill svg { width:15px; height:15px; flex:none }
.pqc-pill .pqc-sep { opacity:.45 }
.pqc-pill .pqc-algo { font-size:13px; font-weight:720; letter-spacing:-.01em; color:#e8e2ff }
.pqc-pill.hybrid {
  color:var(--pqc-cyan);
  background:linear-gradient(90deg,rgba(122,215,255,.12),color-mix(in srgb,var(--violet-ink) 12%,transparent));
  border-color:rgba(138,200,255,.32);
  box-shadow:0 0 18px rgba(122,215,255,.10), inset 0 1px 0 rgba(255,255,255,.08);
}
.pqc-pill.hybrid .pqc-algo { color:#def4ff }
.pqc-strip {
  padding:14px 16px; margin-bottom:20px; border-radius:14px;
  background:linear-gradient(90deg,color-mix(in srgb,var(--violet-ink) 9%,transparent),color-mix(in srgb,var(--violet-ink) 2.5%,transparent) 55%,var(--track));
  border:1px solid color-mix(in srgb,var(--violet-ink) 23%,transparent);
  display:flex; align-items:center; justify-content:space-between; gap:14px 16px; flex-wrap:wrap;
}
.pqc-strip.hybrid {
  background:linear-gradient(90deg,rgba(122,215,255,.085),color-mix(in srgb,var(--violet-ink) 4%,transparent) 55%,var(--track));
  border-color:rgba(138,200,255,.24);
}
.pqc-strip-left { display:flex; align-items:center; gap:12px; min-width:0 }
.pqc-strip-icon {
  width:34px; height:34px; border-radius:10px; flex:none;
  display:grid; place-items:center;
  color:var(--violet-ink);
  background:color-mix(in srgb,var(--violet-ink) 14%,transparent);
}
.pqc-strip-icon svg { width:17px; height:17px }
.pqc-strip.hybrid .pqc-strip-icon { color:var(--pqc-cyan); background:rgba(122,215,255,.13) }
.pqc-strip-copy { min-width:0 }
.pqc-strip-title { display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:14.5px; font-weight:680; color:var(--text-main) }
.pqc-tag {
  font-size:11.5px; font-weight:680; padding:2px 8px; border-radius:6px; line-height:1.35;
  color:var(--violet-ink);
  background:color-mix(in srgb,var(--violet-ink) 14%,transparent);
  border:1px solid color-mix(in srgb,var(--violet-ink) 26%,transparent);
}
.pqc-strip.hybrid .pqc-tag {
  color:var(--pqc-cyan);
  background:rgba(122,215,255,.12);
  border-color:rgba(122,215,255,.28);
}
.pqc-strip-sub { font-size:12.5px; color:var(--text-secondary); margin-top:3px; font-weight:500; line-height:1.45 }
.pqc-strip-chips { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
.pqc-chip {
  font-family:ui-monospace,monospace; font-size:12px; font-weight:540; line-height:1.4;
  color:var(--text-secondary);
  padding:4px 10px; border-radius:8px;
  background:rgba(11,12,15,.58); border:1px solid var(--stroke);
}
.pqc-chip b { color:var(--violet-ink); font-weight:660 }
.pqc-strip.hybrid .pqc-chip b { color:var(--pqc-cyan) }
.hash { margin:22px 0; padding:10px 14px; border-radius:14px; background:var(--track); gap:14px }
.hash span,.memo span { flex:none }
.hash bdi,.party dd { font-family:ui-monospace,monospace; line-height:1.55 }
button { margin-left:auto; color:var(--accent); background:var(--soft); border-radius:10px; padding:9px; transition:transform .18s }
button:active { transform:scale(.94) }
small { color:var(--accent); font-size:14px }
small:empty { display:none }
h2 small { background:var(--soft); padding:3px 9px; border-radius:9px }
.tx-metrics { display:grid; grid-template-columns:1fr 1fr 1.15fr; margin:26px 0 }
.tx-metrics div+div { border-left:1px solid var(--stroke); padding-left:clamp(18px,3vw,38px) }
.tx-metrics dd,strong { font-size:clamp(21px,2vw,26px); font-weight:740; letter-spacing:-.035em; line-height:1.3; margin-top:6px }
progress { display:block; height:5px; width:100%; margin-top:10px; border-radius:5px; overflow:hidden; accent-color:var(--accent); background:var(--track) }
progress::-webkit-progress-bar { background:var(--track) }
progress::-webkit-progress-value { background:var(--accent); border-radius:5px }
a { color:var(--accent) }
a:hover { text-decoration:underline }
.memo,article { padding-top:20px; border-top:1px solid var(--line) }
.memo bdi { white-space:pre-wrap }
article { margin-top:20px }
article header { margin-bottom:16px }
h3 { font-weight:700; font-size:20px; letter-spacing:-.02em }
strong { margin:0 }
.party { display:grid; grid-template-columns: minmax(155px,18%) 1fr; gap:6px; padding:10px 0 }
.party a { color:var(--text-main) }
.party a:hover,summary:hover { color:var(--accent) }
summary { cursor:pointer; font-size:18px; font-weight:680 }
article summary { margin-top:12px }
pre,.data { white-space:pre-wrap; overflow:auto; background:var(--track); border-radius:12px; margin-top:16px; padding:16px; font-size:15px }
@media(max-width:760px) {
  .status-group { gap:10px }
  .pqc-pill { font-size:12px; padding:5px 10px }
  .pqc-strip { padding:12px 14px }
  .pqc-strip-left { align-items:flex-start }
  .pqc-chip { font-size:11.5px; padding:3px 8px }
  .hash { display:grid; grid-template-columns:1fr auto; gap:6px }
  .hash bdi { grid-row:2; grid-column:1/-1; font-size:15px }
  .tx-metrics { grid-template-columns:minmax(0,1fr); gap:18px }
  .tx-metrics div+div { border:0; padding:0 }
  .tx-metrics div { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:6px }
  .tx-metrics dd { margin:0; font-size:19px }
  progress { margin-top:2px }
  .party { grid-template-columns:1fr }
  .party dd { font-size:15px }
  .memo { align-items:baseline }
  time { font-size:14px }
}
</style>
