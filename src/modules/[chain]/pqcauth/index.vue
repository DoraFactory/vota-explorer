<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useWalletStore, useBlockchain, useTxDialog } from '@/stores';
import type { ConnectionStage } from '@/pqc';
import { signerErrorText } from '@/pqc/messages';
import { getPqc, pqc, runPqc, checkPqcSigner, connectPqc } from '@/pqc';
const { locale } = useI18n();
const zh = computed(() => ['cn','zh','zh-CN'].includes(locale.value));
const t = (cn: string, en: string) => zh.value ? cn : en;
const wallet = useWalletStore(), chain = useBlockchain(), tx = useTxDialog();
const snapshot = ref<any>(null), loading = ref(false), error = ref('');
const supported = computed(() => chain.chainName === 'doravotatestnet');
const route = useRoute();
const rotationOwner = computed(() => typeof route.query.rotateFor === 'string' ? route.query.rotateFor : '');
const wrongRotationOwner = computed(() => !!rotationOwner.value && rotationOwner.value !== wallet.currentAddress);
const policy = computed(() => snapshot.value?.policy?.policy);
const pendingChange = computed(() => !!policy.value && BigInt(policy.value.pending_effective_height || '0') > 0n);
const required = computed(() => !!snapshot.value && (policy.value?.self_enforced || snapshot.value.params.effective_enforcement_mode === 'ENFORCEMENT_MODE_REQUIRED' || (snapshot.value.params.effective_enforcement_mode === 'ENFORCEMENT_MODE_REQUIRED_FOR_REGISTERED' && !!policy.value)));
const pending = ref<any>(null);
const heading = computed(() => !wallet.currentAddress ? t('连接钱包，查看保护状态','Connect your wallet to check protection') : loading.value ? t('正在查询保护状态','Checking protection') : !snapshot.value ? t('保护状态暂不可用','Protection status unavailable') : pendingChange.value ? t('保护变更等待生效','Protection change awaiting activation') : !policy.value ? t('尚未注册 PQC 保护','PQC protection is not registered') : required.value ? t('链上 PQC 保护已启用','On-chain PQC protection is active') : t('保护已关闭，密钥注册保留','Protection is off; registered keys are retained'));
let version = 0;
async function refresh() {
  const v = ++version, owner = wallet.currentAddress;
  snapshot.value = null; error.value = ''; pending.value = null;
  if (!owner || !supported.value) { loading.value = false; return; }
  loading.value = true;
  try { const client = await getPqc(); if (v !== version) return; pending.value = client.pending(owner); const state = await client.refresh(owner); if (v !== version) return; snapshot.value = state; pending.value = client.pending(owner); }
  catch (e: any) { if (v === version) error.value = e.message; }
  finally { if (v === version) loading.value = false; }
}
watch(() => [wallet.currentAddress, chain.chainName, pqc.revision], refresh, { immediate: true });
const connectionState = ref<'idle'|'connecting'|'connected'|'error'>('idle'), connectionError = ref('');
const connectionStage = ref<ConnectionStage>('keplr');
const connectionButton = computed(() => {
  switch (connectionState.value) {
    case 'connected': return t('✓ PQC Signer 已连接', '✓ PQC Signer connected');
    case 'error': return t('重新连接 PQC Signer', 'Reconnect PQC Signer');
    case 'connecting': return t('正在连接…', 'Connecting…');
    default: return t('连接 PQC Signer', 'Connect PQC Signer');
  }
});
let connectionVersion = 0, mounted = true;
watch(() => [wallet.currentAddress, chain.chainName, pqc.revision], () => { connectionVersion++; connectionState.value = 'idle'; connectionError.value = ''; }, { flush: 'sync' });
const connectionMessage = computed(() => {
  if (connectionState.value === 'connecting') {
    if (connectionStage.value === 'keplr') return t('正在核对 Keplr 账户。如果弹出 Keplr，请解锁或允许读取账户。此步骤无需签名。', 'Reading the current Keplr account. If Keplr opens, unlock it or allow account access. No transaction is signed.');
    if (connectionStage.value === 'detect') return t('Keplr 账户已核对。正在检测 PQC Signer…', 'Keplr account checked. Looking for PQC Signer…');
    return t('请在 PQC Signer 中确认连接。如果没看到窗口，从 Chrome 工具栏打开 PQC Signer，选择「返回未完成的请求」。', 'Confirm the connection in PQC Signer. If the window is hidden, open PQC Signer from the Chrome toolbar and choose “Return to open request”.');
  }
  if (connectionState.value === 'connected') return t('账户已连接到 PQC 签名器。', 'Account connected to PQC Signer.');
  const message = connectionError.value;
  if (/Select the connected software Keplr account/.test(message)) return t('Keplr 当前账户与页面账户不匹配，或当前使用了不支持的硬件账户。请在右上角重新连接对应的 Keplr 软件账户。', 'The Keplr account does not match this page, or it is an unsupported hardware account. Reconnect the matching Keplr software account in the upper-right corner.');
  if (/Connect Keplr/.test(message)) return t('请先在右上角连接 Keplr 钱包。', 'Connect Keplr in the upper-right corner first.');
  if (connectionStage.value === 'keplr' && /reject|denied|cancel|closed/i.test(message)) return t('Keplr 账户授权已取消，尚未向 PQC Signer 发起连接。', 'Keplr account access was cancelled. No request was sent to PQC Signer.');
  if (connectionStage.value === 'signer') {
    if (/^Signer request expired/i.test(message)) return t('PQC Signer 的连接请求已超时，请重新连接。', 'The PQC Signer connection request timed out. Reconnect to try again.');
    if (/^Request rejected$|^Signer window closed$/i.test(message)) return t('PQC Signer 的连接确认已取消，可以重新连接。', 'Connection approval was cancelled in PQC Signer. You can reconnect.');
  }
  if (/did not respond|interrupted|closed or expired|closed or unavailable/i.test(message)) return connectionStage.value === 'keplr'
    ? t('未能从 Keplr 读取账户，请检查钱包后重新连接。', 'Could not read the Keplr account. Check the wallet and reconnect.')
    : t('未收到 PQC Signer 的连接结果，请检查插件后重新连接。', 'No connection result was received from PQC Signer. Check the extension and reconnect.');
  if (/PQC Signer is unavailable|Install PQC Signer/.test(message)) return t('未检测到 PQC 插件，请安装或启用后刷新页面。', 'PQC Signer is unavailable. Install or enable it, then reload this page.');
  if (/Account or network changed/.test(message)) return t('账户或网络已切换，请重新连接。', 'The account or network changed. Connect again.');
  const source = connectionStage.value === 'keplr' ? 'Keplr' : 'PQC Signer';
  return source + ' · ' + signerErrorText(message, zh.value);
});
async function connect() {
  if (pqc.busy || connectionState.value === 'connecting') return;
  const owner = wallet.currentAddress, v = ++connectionVersion;
  connectionStage.value = 'keplr';
  connectionState.value = 'connecting'; connectionError.value = '';
  const guard = () => { if (!mounted || v !== connectionVersion) throw Error('Account or network changed. Start again.'); };
  try { await connectPqc(owner, guard, stage => { connectionStage.value = stage; }); guard(); connectionState.value = 'connected'; }
  catch (e: any) { if (mounted && v === connectionVersion) { connectionError.value = e.message || String(e); connectionState.value = 'error'; } }
}
async function manage(kind: string) {
  if (kind === 'rotate' && wrongRotationOwner.value) return;
  if (wallet.connectedWallet?.wallet !== 'Keplr') {
    error.value = t('请先连接 Keplr 钱包。','Connect Keplr before using the PQC signer.');
    return;
  }
  const owner = wallet.currentAddress, revision = pqc.revision;
  await runPqc(client => {
    if (!mounted || wallet.currentAddress !== owner || pqc.revision !== revision)
      throw Error(t('账户已切换，请再次核对。','Account changed. Review the operation again.'));
    return client.manage(kind, owner);
  });
  await refresh();
}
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
const pluginState = ref<'idle'|'checking'|'ready'|'error'>('idle');
let pluginVersion = 0;
async function checkPlugin() {
  if (pluginState.value === 'checking') return;
  const v = ++pluginVersion; pluginState.value = 'checking';
  try { await checkPqcSigner(); if (mounted && v === pluginVersion) pluginState.value = 'ready'; }
  catch { if (mounted && v === pluginVersion) pluginState.value = 'error'; }
}
onUnmounted(() => { mounted = false; version++; connectionVersion++; pluginVersion++; });
const explorerTx = computed(() => {
  const hash = pending.value?.txhash || pqc.receipt?.txhash;
  return hash ? '/doravotatestnet/tx/' + hash : '';
});
</script>
<template>
  <div class="max-w-5xl mx-auto space-y-6">
    <div><h1 class="text-3xl font-bold">PQCAuth</h1><p class="mt-3 opacity-70">{{ t('为你的账户增加 PQC 签名保护。密钥由 PQC 签名器插件保管。','Add PQC signing protection to your account. PQC keys stay in the signer extension.') }}</p></div>
    <div v-if="!supported" class="alert">{{ t('PQC 签名目前适用于 Dora Vota 测试网。','PQC signing is available on the Dora Vota testnet.') }}</div>
    <template v-else>
      <section class="bg-base-100 dark:bg-gray-800 rounded-2xl p-7 border border-gray-200 dark:border-gray-700">
        <div class="flex justify-between gap-4 flex-wrap"><h2 class="text-2xl font-semibold">{{ heading }}</h2><button v-if="wallet.currentAddress" class="btn btn-sm" :disabled="loading || pqc.busy" @click="refresh">{{ t('刷新状态','Refresh status') }}</button></div>
        <p v-if="!wallet.currentAddress" class="mt-4">{{ t('点击右上角连接钱包，然后回到这里继续。','Use Connect wallet in the upper-right corner, then continue here.') }}</p>
        <p v-else class="font-mono text-sm break-all mt-4 opacity-70">{{ wallet.currentAddress }}</p>
        <p v-if="rotationOwner" class="mt-4 break-all" role="status">{{ wrongRotationOwner ? t('请在 Keplr 切换到要轮换密钥的账户：','Select this account in Keplr to rotate its signing key:') + ' ' + rotationOwner : snapshot && !policy ? t('此账户尚未注册 PQC 密钥，注册后才能轮换。','Register this account’s PQC keys before rotating.') : t('选择「轮换签名密钥」，然后在插件中保存新密钥的备份。','Choose Rotate signing key, then save the new backup in PQC Signer.') }}</p>
        <p v-if="error" class="mt-5 text-error">{{ signerErrorText(error, zh) }}</p>
        <p v-if="snapshot" class="mt-3 text-sm opacity-60">vota-testnet · {{ t('区块','Block') }} {{ snapshot.height }}</p>
        <p v-if="pendingChange" class="mt-5">{{ t('链上变更尚未生效，请稍后刷新。','The chain change is not active yet. Refresh shortly.') }}</p>
        <div v-if="wallet.currentAddress && snapshot && !pendingChange && !pending" class="mt-6 flex flex-wrap gap-3">
          <button class="btn btn-outline" :disabled="pqc.busy" @click="connect">{{ connectionButton }}</button>
          <button v-if="!policy" class="btn btn-primary" :disabled="pqc.busy" @click="manage('register')">{{ t('开启 PQC 保护','Enable PQC protection') }}</button>
          <button v-else-if="!policy.self_enforced" class="btn btn-primary" :disabled="pqc.busy" @click="manage('enable')">{{ t('重新开启保护','Re-enable protection') }}</button>
          <button v-if="policy && required" class="btn btn-primary" :disabled="pqc.busy" @click="openTransfer">{{ t('转账','Send DORA') }}</button>
          <button v-if="policy" class="btn btn-outline" :disabled="pqc.busy || wrongRotationOwner" @click="manage('rotate')">{{ t('轮换签名密钥','Rotate signing key') }}</button>
          <button v-if="policy?.self_enforced && snapshot.params.effective_enforcement_mode === 'ENFORCEMENT_MODE_OPTIONAL'" class="btn btn-ghost" :disabled="pqc.busy" @click="manage('disable')">{{ t('关闭保护','Turn off protection') }}</button>
        </div>
        <div v-if="wallet.currentAddress && snapshot && !pendingChange && !pending && connectionState === 'idle'" class="mt-4 text-sm">
          <p class="font-semibold">{{ t('① 核对 Keplr 账户 → ② 确认连接 PQC Signer', '① Check Keplr account → ② Confirm in PQC Signer') }}</p>
          <p class="mt-1 opacity-75">{{ t('Keplr 可能会提示解锁或授权读取账户。连接无需签名，也不产生手续费。', 'Keplr may ask you to unlock or allow account access. Connecting requires no signature or network fee.') }}</p>
        </div>
        <p v-if="connectionState !== 'idle'" role="status" aria-live="polite" class="mt-3 text-sm" :class="connectionState === 'error' ? 'text-error' : connectionState === 'connected' ? 'text-success' : ''">{{ connectionMessage }}</p>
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
        <div class="flex flex-wrap gap-4 items-center mb-6">
          <button class="btn btn-outline btn-sm" :disabled="pluginState === 'checking'" @click="checkPlugin">{{ pluginState === 'checking' ? t('正在检测…','Checking…') : t('检测 PQC 插件','Check PQC extension') }}</button>
          <span role="status" aria-live="polite" class="text-sm" :class="pluginState === 'ready' ? 'text-success' : pluginState === 'error' ? 'text-error' : ''">{{ pluginState === 'ready' ? t('已检测到 Dora PQC Signer','Dora PQC Signer detected') : pluginState === 'checking' ? t('正在检测插件，无需连接钱包。','Checking the extension. No wallet connection needed.') : pluginState === 'error' ? t('插件未响应，请确认已安装或启用，刷新页面后重试。','The extension did not respond. Check that it is installed and enabled, then reload and retry.') : t('仅检测插件是否可用，不会唤起 Keplr。','Checks extension availability only. Does not open Keplr.') }}</span>
        </div>
        <h2 class="text-xl font-semibold">{{ t('如何使用','How it works') }}</h2>
        <ol class="list-decimal ml-5 mt-5 space-y-4 opacity-80"><li>{{ t('连接 Keplr。普通账户可以继续正常转账，不需要安装 PQC 插件。','Connect Keplr. Ordinary accounts can continue transferring without the PQC extension.') }}</li><li>{{ t('要开启保护，请连接 Dora PQC Signer，在插件中创建或导入密钥、保存并核对备份。','To enable protection, connect Dora PQC Signer. Create or import keys and check backups inside the extension.') }}</li><li>{{ t('注册时先在插件核对，再到 Keplr 确认。保护生效后，转账和质押会自动唤起两次确认。','Review registration in the signer, then confirm in Keplr. Once active, transfers and delegation automatically request both approvals.') }}</li></ol>
        <p class="mt-5 opacity-70">{{ t('测试网支持转账、质押、解除质押、重新委托、奖励与佣金领取、治理投票、提案存款和 IBC 转账。每笔交易均按链上保护状态选择签名方式。','Transfers, delegation, undelegation, redelegation, rewards, commission, governance votes, proposal deposits and IBC transfers use account-aware signing.') }}</p>
      </section>
    </template>
  </div>
</template>
<route>{ meta: { i18n: 'pqcauth', order: 2.5, pqcTestnetOnly: true } }</route>
