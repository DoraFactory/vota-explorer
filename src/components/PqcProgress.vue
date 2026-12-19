<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue';
import { useI18n } from 'vue-i18n';
import { pqc } from '@/pqc';
import { steps, signerErrorText } from '@/pqc/messages';
const { locale } = useI18n();
const zh = computed(() => ['cn', 'zh', 'zh-CN'].includes(locale.value));
const dialog = ref<HTMLDialogElement>();
const text = computed(() => { const s = steps[pqc.step] || steps.checking; return zh.value ? s.slice(2) : s.slice(0, 2); });
watch(() => pqc.visible, async visible => { await nextTick(); if (visible && !dialog.value?.open) dialog.value?.showModal(); else if (!visible) dialog.value?.close(); });
const displayError = computed(() => {
  if (!zh.value) return pqc.error;
  if (/PQC Signer is unavailable|Install PQC Signer/.test(pqc.error)) return '未检测到 PQC 签名器。请先安装或启用 Dora PQC Signer，再刷新页面重试。';
  if (/not supported for protected accounts/.test(pqc.error)) return '此操作暂未接入 PQC 双签，没有签署或发送交易。';
  if (/Account or network changed|Keplr account changed/.test(pqc.error)) return '账户或网络已切换，请重新发起操作。';
  if (/transaction is pending/.test(pqc.error)) return '上一笔交易的结果尚未确定，请先到 PQCAuth 查询结果，不要重复提交。';
  if (/Request rejected/.test(pqc.error)) return '你已取消签名请求。';
  return signerErrorText(pqc.error, true);
});
function close() { pqc.visible = false; }
</script>
<template>
  <dialog ref="dialog" class="pqc-progress" @cancel.prevent="!pqc.busy && close()">
    <div class="pqc-dialog-body">
      <div class="pqc-status-card" :class="{ failed: !!pqc.error || !!(pqc.receipt?.code), done: !pqc.busy && !pqc.error && !pqc.receipt?.code }">
        <span v-if="pqc.busy" class="pqc-spinner" aria-hidden="true"></span>
        <span v-else-if="pqc.error || pqc.receipt?.code" class="pqc-seal err" aria-hidden="true">✕</span>
        <span v-else class="pqc-seal ok" aria-hidden="true">✓</span>
        <h2 class="pqc-title">{{ text[0] }}</h2>
        <p class="pqc-desc">{{ text[1] }}</p>
      </div>
      <p v-if="pqc.error" class="pqc-error">{{ displayError }}</p>
      <p v-if="pqc.receipt?.raw_log && pqc.receipt?.code" class="pqc-error">{{ pqc.receipt.raw_log }}</p>
      <p v-if="pqc.receipt?.txhash" class="pqc-hash font-mono">{{ zh ? '交易哈希' : 'Transaction hash' }}: {{ pqc.receipt.txhash }}</p>
      <button v-if="!pqc.busy" class="btn btn-primary w-full mt-4" @click="close">{{ zh ? '知道了' : 'Close' }}</button>
    </div>
  </dialog>
</template>
<style scoped>
.pqc-progress {
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(480px, calc(100vw - 32px));
  max-height: 90vh;
  border: 1px solid var(--stroke);
  border-radius: 22px;
  background: radial-gradient(ellipse at top left, rgba(255, 135, 57, 0.06), transparent 54%), var(--pqc-dialog-bg, var(--surface));
  color: var(--pqc-dialog-text, var(--text-main));
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.62), inset 0 1px 0 var(--highlight);
  padding: 0;
  z-index: 100000;
}
.pqc-dialog-body { padding: 24px 26px; }
.pqc-progress::backdrop { background: rgba(5, 6, 9, 0.72); backdrop-filter: blur(8px); }
.pqc-status-card {
  padding: 24px 20px 20px;
  border-radius: 16px;
  border: 1px solid color-mix(in srgb, var(--accent) 28%, var(--stroke));
  background: radial-gradient(ellipse at top, rgba(255, 145, 76, 0.1), transparent 66%), var(--bg-active);
  text-align: center;
}
.pqc-status-card.done {
  border-color: color-mix(in srgb, var(--green) 34%, var(--stroke));
  background: radial-gradient(ellipse at top, rgba(76, 217, 165, 0.12), transparent 66%), var(--bg-active);
}
.pqc-status-card.failed {
  border-color: color-mix(in srgb, var(--danger-ink) 34%, var(--stroke));
  background: radial-gradient(ellipse at top, rgba(255, 107, 107, 0.11), transparent 66%), var(--bg-active);
}
.pqc-spinner {
  display: block;
  width: 42px;
  height: 42px;
  margin: 0 auto 14px;
  border-radius: 50%;
  border: 2.5px solid color-mix(in srgb, var(--accent) 22%, transparent);
  border-top-color: var(--accent);
  animation: pqc-spin 0.9s linear infinite;
}
@keyframes pqc-spin { to { transform: rotate(360deg); } }
.pqc-seal {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin: 0 auto 14px;
  border-radius: 50%;
  font-size: 19px;
  font-weight: 800;
}
.pqc-seal.ok {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 15%, transparent);
  border: 1px solid color-mix(in srgb, var(--green) 36%, transparent);
}
.pqc-seal.err {
  color: var(--danger-ink);
  background: color-mix(in srgb, var(--danger-ink) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--danger-ink) 35%, transparent);
}
.pqc-title { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; margin-bottom: 8px; }
.pqc-desc { font-size: 14px; line-height: 1.6; color: var(--text-secondary); }
.pqc-error {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(255, 107, 107, 0.1);
  border: 1px solid rgba(255, 151, 151, 0.3);
  color: var(--danger-ink);
  font-size: 13px;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.pqc-hash {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--track);
  border: 1px solid var(--line);
  color: var(--text-secondary);
  font-size: 12.5px;
  line-height: 1.6;
  word-break: break-all;
  user-select: all;
}
</style>
