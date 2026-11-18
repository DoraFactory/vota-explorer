<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useWalletStore, useBlockchain, useTxDialog } from '@/stores';
import { getPqc, pqc, runPqc } from '@/pqc';
const { locale } = useI18n();
const zh = computed(() => ['cn','zh','zh-CN'].includes(locale.value));
const t = (cn: string, en: string) => zh.value ? cn : en;
const wallet = useWalletStore(), chain = useBlockchain(), tx = useTxDialog();
const snapshot = ref<any>(null), loading = ref(false), error = ref('');
const supported = computed(() => chain.chainName === 'doravotatestnet');
const policy = computed(() => snapshot.value?.policy?.policy);
const pendingChange = computed(() => !!policy.value && BigInt(policy.value.pending_effective_height || '0') > 0n);
const required = computed(() => !!snapshot.value && (policy.value?.self_enforced || snapshot.value.params.effective_enforcement_mode === 'ENFORCEMENT_MODE_REQUIRED' || (snapshot.value.params.effective_enforcement_mode === 'ENFORCEMENT_MODE_REQUIRED_FOR_REGISTERED' && !!policy.value)));
const pending = ref<any>(null);
const heading = computed(() => !wallet.currentAddress ? t('连接钱包，查看保护状态','Connect your wallet to check protection') : loading.value ? t('正在查询保护状态','Checking protection') : !snapshot.value ? t('保护状态暂不可用','Protection status unavailable') : pendingChange.value ? t('保护变更等待生效','Protection change awaiting activation') : !policy.value ? t('尚未注册 PQC 保护','PQC protection is not registered') : required.value ? t('PQC 保护已开启','PQC protection is active') : t('保护已关闭，密钥注册保留','Protection is off; registered keys are retained'));
let version = 0;
async function refresh() {
  const v = ++version, owner = wallet.currentAddress;
  snapshot.value = null; error.value = ''; pending.value = null;
  if (!owner || !supported.value) return;
  loading.value = true;
  try { const client = await getPqc(); if (v !== version) return; pending.value = client.pending(owner); const state = await client.refresh(owner); if (v !== version) return; snapshot.value = state; pending.value = client.pending(owner); }
  catch (e: any) { if (v === version) error.value = e.message; }
  finally { if (v === version) loading.value = false; }
}
watch(() => [wallet.currentAddress, chain.chainName, pqc.revision], refresh, { immediate: true });
async function connect() { if(wallet.connectedWallet?.wallet !== 'Keplr') { error.value=t('请先连接 Keplr 钱包。','Connect Keplr before using the PQC signer.'); return; } await runPqc(client => client.connect(wallet.currentAddress)); await refresh(); }
async function manage(kind: string) { if(wallet.connectedWallet?.wallet !== 'Keplr') { error.value=t('请先连接 Keplr 钱包。','Connect Keplr before using the PQC signer.'); return; } await runPqc(client => client.manage(kind, wallet.currentAddress)); await refresh(); }
async function openTransfer() {
  if (pqc.busy) return;
  tx.open('send', {});
  await nextTick();
  const toggle = document.getElementById('send');
  if (!(toggle instanceof HTMLInputElement)) {
    error.value = t('转账窗口暂未就绪，请刷新页面后重试。', 'The transfer form is not ready. Refresh the page and try again.');
    return;
  }
  if (!toggle.checked) toggle.click();
}
const pluginReady = ref(false);
async function checkPlugin() { pluginReady.value = false; const ok = await runPqc(async client => { await client.signer.request('ping'); return true; }); pluginReady.value = !!ok; }
const explorerTx = computed(() => {
  const hash = pending.value?.txhash || pqc.receipt?.txhash;
  return hash ? '/doravotatestnet/tx/' + hash : '';
});
</script>
<template>
  <div class="max-w-5xl mx-auto space-y-6">
    <div><h1 class="text-3xl font-bold">PQCAuth</h1><p class="mt-3 opacity-70">{{ t('为你的账户增加 PQC 签名保护。密钥由 PQC 签名器插件保管。','Add PQC signing protection to your account. PQC keys stay in the signer extension.') }}</p></div>
    <div v-if="!supported" class="alert">{{ t('本地联调仅支持 Dora Vota 测试网。','This local integration supports the Dora Vota testnet only.') }}</div>
    <template v-else>
      <section class="bg-base-100 dark:bg-gray-800 rounded-2xl p-7 border border-gray-200 dark:border-gray-700">
        <div class="flex justify-between gap-4 flex-wrap"><h2 class="text-2xl font-semibold">{{ heading }}</h2><button v-if="wallet.currentAddress" class="btn btn-sm" :disabled="loading || pqc.busy" @click="refresh">{{ t('刷新状态','Refresh status') }}</button></div>
        <p v-if="!wallet.currentAddress" class="mt-4">{{ t('点击右上角连接钱包，然后回到这里继续。','Use Connect wallet in the upper-right corner, then continue here.') }}</p>
        <p v-else class="font-mono text-sm break-all mt-4 opacity-70">{{ wallet.currentAddress }}</p>
        <p v-if="error" class="mt-5 text-error">{{ error }}</p>
        <p v-if="snapshot" class="mt-3 text-sm opacity-60">vota-testnet · {{ t('区块','Block') }} {{ snapshot.height }}</p>
        <p v-if="pendingChange" class="mt-5">{{ t('链上变更尚未生效，请稍后刷新。','The chain change is not active yet. Refresh shortly.') }}</p>
        <div v-if="wallet.currentAddress && snapshot && !pendingChange && !pending" class="mt-6 flex flex-wrap gap-3">
          <button class="btn btn-outline" :disabled="pqc.busy" @click="connect">{{ t('连接 PQC 签名器','Connect PQC Signer') }}</button>
          <button v-if="!policy" class="btn btn-primary" :disabled="pqc.busy" @click="manage('register')">{{ t('开启 PQC 保护','Enable PQC protection') }}</button>
          <button v-else-if="!policy.self_enforced" class="btn btn-primary" :disabled="pqc.busy" @click="manage('enable')">{{ t('重新开启保护','Re-enable protection') }}</button>
          <button v-if="policy && required" class="btn btn-primary" :disabled="pqc.busy" @click="openTransfer">{{ t('转账','Send DORA') }}</button>
          <button v-if="policy?.self_enforced && snapshot.params.effective_enforcement_mode === 'ENFORCEMENT_MODE_OPTIONAL'" class="btn btn-ghost" :disabled="pqc.busy" @click="manage('disable')">{{ t('关闭保护','Turn off protection') }}</button>
        </div>
      </section>
      <section v-if="pending || pqc.receipt" class="bg-base-100 dark:bg-gray-800 rounded-2xl p-7 border border-gray-200 dark:border-gray-700">
        <h2 class="text-xl font-semibold">{{ pending ? t('等待交易结果','Transaction pending') : t('最近的交易','Latest transaction') }}</h2>
        <p class="font-mono text-sm break-all my-4">{{ pending?.txhash || pqc.receipt?.txhash }}</p>
        <p v-if="pending" class="mb-4">{{ t('请先查询这笔交易的结果，不要重复提交。','Check this transaction before submitting another one.') }}</p>
        <button class="btn btn-sm mr-4" :disabled="loading || pqc.busy" @click="refresh">{{ t('查询结果','Check result') }}</button>
        <p v-if="pending && (!pending.timeoutHeight || !pending.sequence || !pending.accountNumber || (snapshot && BigInt(snapshot.height) > BigInt(pending.timeoutHeight)))" class="mb-4">
          {{ t('请用上方哈希在区块浏览器核对交易回执。结果不明确时保留此记录，避免重复发送。', 'Use the hash above to check the receipt in a block explorer. While the result is uncertain this record prevents duplicate submission.') }}
        </p>
        <RouterLink v-if="explorerTx" :to="explorerTx" class="link">{{ t('查看交易','View transaction') }}</RouterLink>
      </section>
      <section class="bg-base-100 dark:bg-gray-800 rounded-2xl p-7 border border-gray-200 dark:border-gray-700">
        <div class="flex flex-wrap gap-4 items-center mb-6"><button class="btn btn-outline btn-sm" :disabled="pqc.busy" @click="checkPlugin">{{ t('检查签名器连接','Check signer connection') }}</button><span v-if="pluginReady" class="text-success">{{ t('已检测到 Dora PQC Signer','Dora PQC Signer detected') }}</span></div>
        <h2 class="text-xl font-semibold">{{ t('如何使用','How it works') }}</h2>
        <ol class="list-decimal ml-5 mt-5 space-y-4 opacity-80"><li>{{ t('连接 Keplr。普通账户可以继续正常转账，不需要安装 PQC 插件。','Connect Keplr. Ordinary accounts can continue transferring without the PQC extension.') }}</li><li>{{ t('要开启保护，请连接 Dora PQC Signer，在插件中创建或导入密钥、保存并核对备份。','To enable protection, connect Dora PQC Signer. Create or import keys and check backups inside the extension.') }}</li><li>{{ t('注册时先在插件核对，再到 Keplr 确认。保护生效后，转账和质押会自动唤起两次确认。','Review registration in the signer, then confirm in Keplr. Once active, transfers and delegation automatically request both approvals.') }}</li></ol>
        <p class="mt-5 opacity-70">{{ t('本次联调支持转账、质押、解除质押、重新委托、奖励与佣金领取、治理投票、提案存款和 IBC 转账。每笔交易均按链上保护状态选择签名方式。','Transfers, delegation, undelegation, redelegation, rewards, commission, governance votes, proposal deposits and IBC transfers use account-aware signing.') }}</p>
      </section>
    </template>
  </div>
</template>
<route>{ meta: { i18n: 'pqcauth', order: 2.5, pqcTestnetOnly: true } }</route>
