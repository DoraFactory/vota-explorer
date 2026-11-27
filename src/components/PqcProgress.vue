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
      <span v-if="pqc.busy" class="loading loading-spinner text-primary mb-5"></span>
      <h2 class="text-2xl font-bold mb-4">{{ text[0] }}</h2>
      <p class="opacity-80 leading-7">{{ text[1] }}</p>
      <p v-if="pqc.error" class="mt-5 p-4 rounded bg-error/10 break-words">{{ displayError }}</p>
      <p v-if="pqc.receipt?.raw_log && pqc.receipt?.code" class="mt-4 break-words">{{ pqc.receipt.raw_log }}</p>
      <p v-if="pqc.receipt?.txhash" class="mt-5 text-xs break-all">{{ zh ? '交易哈希' : 'Transaction hash' }}: {{ pqc.receipt.txhash }}</p>
      <button v-if="!pqc.busy" class="btn btn-primary mt-6" @click="close">{{ zh ? '知道了' : 'Close' }}</button>
    </div>
  </dialog>
</template>
<style scoped>
.pqc-progress { position:fixed; inset:0; margin:auto; width:min(540px,calc(100vw - 32px)); max-height:90vh; border:0; border-radius:20px; background:var(--pqc-dialog-bg,#fff); color:var(--pqc-dialog-text,#202030); padding:0; z-index:100000; }
.pqc-dialog-body { padding:32px; }
.pqc-progress::backdrop { background:rgba(10,14,30,.65); }
:global(.dark) .pqc-progress { --pqc-dialog-bg:#283149; --pqc-dialog-text:#e8eaf0; }
</style>
