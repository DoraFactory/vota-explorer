<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useWalletStore, useBlockchain, useTxDialog } from '@/stores';
import { getPqc, pqc, runPqc, checkPqcSigner, connectPqc } from '@/pqc';
import { assertSelectedKeplrAccount } from '@/pqc/walletIdentity';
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
function blockNumber(value: unknown): bigint {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,19})$/.test(value)) throw Error('Invalid recovery status');
  const n = BigInt(value);
  if (n > BigInt('18446744073709551615')) throw Error('Invalid recovery status');
  return n;
}
const pendingChange = computed(() => !!policy.value && (policy.value.pending_effective_height ?? '0') !== '0');
const required = computed(() => !!snapshot.value && (policy.value?.self_enforced || snapshot.value.params.effective_enforcement_mode === 'ENFORCEMENT_MODE_REQUIRED' || (snapshot.value.params.effective_enforcement_mode === 'ENFORCEMENT_MODE_REQUIRED_FOR_REGISTERED' && !!policy.value)));
const pending = ref<any>(null);
const cancellableHash = ref('');
const waitingWindow = ref<{reviewHeight: string; lastInclusionHeight: string; overlap: boolean} | null>(null);
const historyResult = ref('');
const checkingHash = ref('');
const unresolved = ref<Array<{ txhash: string }>>([]);
const pause = computed(() => snapshot.value?.params?.effective_emergency_mode);
const paused = computed(() => pause.value === 'EMERGENCY_MODE_PAUSE_PQC_TRANSACTIONS');
const keysPaused = computed(() => paused.value || pause.value === 'EMERGENCY_MODE_PAUSE_NEW_KEYS');
function showState(client: any, owner: string, state: any) {
  cancellableHash.value = '';
  pending.value = client.pending(owner);
  unresolved.value = client.unresolved(owner);
  snapshot.value = state;
  waitingWindow.value = null;
  if (pending.value && recovering.value && blocksLeft.value) {
    if (client.canCancelPastPending(owner, state)) cancellableHash.value = pending.value.txhash;
    else waitingWindow.value = client.cancellationWindow(owner, state);
  }
}
const recovering = computed(() => pendingChange.value &&
  policy.value.pending_change_kind === 'POLICY_CHANGE_KIND_RECOVER_SIGNING');
// The first possible inclusion height is tip + 1 and activation is exclusive.
const blocksLeft = computed(() => {
  if (!recovering.value) return BigInt(0);
  try {
    const left = blockNumber(policy.value.pending_effective_height) - blockNumber(snapshot.value.height) - BigInt(1);
    return left > BigInt(0) ? left : BigInt(0);
  } catch { return null; }
});
const canCancel = computed(() => {
  if (!recovering.value || (pending.value && (!cancellableHash.value || pending.value.txhash !== cancellableHash.value)) || loading.value || !blocksLeft.value) return false;
  const p = policy.value, active = snapshot.value.policy.active_signing_key;
  try {
    return !!active && p.owner === wallet.currentAddress &&
      active.inactive_from_height === p.pending_effective_height &&
      blockNumber(p.pending_signing_key_id) > blockNumber(active.key_id) &&
      blockNumber(p.pending_policy_version) === blockNumber(p.policy_version) + BigInt(1);
  } catch { return false; }
});
const heading = computed(() => !wallet.currentAddress ? t('连接钱包，查看保护状态','Connect your wallet to check protection') : loading.value ? t('正在查询保护状态','Checking protection') : !snapshot.value ? t('保护状态暂不可用','Protection status unavailable') : pendingChange.value ? t('保护变更等待生效','Protection change awaiting activation') : !policy.value ? t('尚未注册 PQC 保护','PQC protection is not registered') : required.value ? t('PQC 保护已开启','PQC protection is active') : t('保护已关闭，密钥注册保留','Protection is off; registered keys are retained'));
let version = 0;
async function refresh() {
  const v = ++version, owner = wallet.currentAddress;
  snapshot.value = null; error.value = ''; pending.value = null; cancellableHash.value = ''; unresolved.value = [];
  if (!owner || !supported.value) { loading.value = false; return; }
  loading.value = true;
  try {
    if (wallet.connectedWallet?.wallet === 'Keplr') await assertSelectedKeplrAccount((window as any).keplr, owner);
    if (v !== version) return;
    const client = await getPqc();
    if (v !== version) return;
    pending.value = client.pending(owner);
    const state = await client.refresh(owner);
    if (v !== version) return;
    showState(client, owner, state);
  }
  catch (e: any) { if (v === version) error.value = e.message; }
  finally { if (v === version) loading.value = false; }
}
watch(() => [wallet.currentAddress, chain.chainName, pqc.revision], refresh, { immediate: true });
// Refresh only while recovery is pending. Never send a transaction on a timer.
watch(snapshot, (state, _, cleanup) => {
  if (!recovering.value) return;
  const v = version, owner = wallet.currentAddress;
  const poll = async () => {
    if (v !== version || snapshot.value !== state) return;
    if (pqc.busy || document.hidden) { timer = setTimeout(poll, 5000); return; }
    try {
      const client = await getPqc();
      if (v !== version) return;
      if (pqc.busy) { timer = setTimeout(poll, 5000); return; }
      const next = await client.refresh(owner);
      if (v !== version) return;
      showState(client, owner, next);
    } catch (e: any) {
      if (v === version) { snapshot.value = null; error.value = e.message; }
    }
  };
  let timer = setTimeout(poll, 5000);
  cleanup(() => clearTimeout(timer));
});
const connectionState = ref<'idle'|'connecting'|'connected'|'error'>('idle'), connectionError = ref('');
let connectionVersion = 0, mounted = true;
watch(() => [wallet.currentAddress, chain.chainName, pqc.revision], () => { connectionVersion++; checkingHash.value = ''; historyResult.value = ''; connectionState.value = 'idle'; connectionError.value = ''; }, { flush: 'sync' });
const connectionMessage = computed(() => {
  if (connectionState.value === 'connecting') return t('正在读取 Keplr 当前账户，请按钱包提示授权，然后在 PQC 插件中确认连接。此步骤不签署交易。', 'Reading the current Keplr account. Follow the wallet prompts, then approve the connection in PQC Signer. No transaction is signed.');
  if (connectionState.value === 'connected') return t('账户已连接到 PQC 签名器。', 'Account connected to PQC Signer.');
  const message = connectionError.value;
  if (message === 'SIGNER_UPDATE_REQUIRED') return t('请先更新 PQC Signer 并刷新页面，再连接此账户。','Update PQC Signer and reload the page before connecting this account.');
  if (/Select the connected software Keplr account/.test(message)) return t('Keplr 当前账户与页面账户不匹配，或当前使用了不支持的硬件账户。请在右上角重新连接对应的 Keplr 软件账户。', 'The Keplr account does not match this page, or it is an unsupported hardware account. Reconnect the matching Keplr software account in the upper-right corner.');
  if (/Connect Keplr/.test(message)) return t('请先在右上角连接 Keplr 钱包。', 'Connect Keplr in the upper-right corner first.');
  if (/rejected|closed|expired/i.test(message)) return t('连接已取消或已过期，可重新连接。', 'The connection was cancelled or expired. You can connect again.');
  if (/PQC Signer is unavailable|Install PQC Signer/.test(message)) return t('未检测到 PQC 插件，请安装或启用后刷新页面。', 'PQC Signer is unavailable. Install or enable it, then reload this page.');
  if (/Account or network changed/.test(message)) return t('账户或网络已切换，请重新连接。', 'The account or network changed. Connect again.');
  return message;
});
async function connect() {
  if (pqc.busy || connectionState.value === 'connecting') return;
  const owner = wallet.currentAddress, v = ++connectionVersion;
  connectionState.value = 'connecting'; connectionError.value = '';
  const guard = () => { if (!mounted || v !== connectionVersion) throw Error('Account or network changed. Start again.'); };
  try { await connectPqc(owner, guard); guard(); connectionState.value = 'connected'; }
  catch (e: any) {
    if (mounted && v === connectionVersion) {
      connectionError.value = e.code === 'SIGNER_UPDATE_REQUIRED' ? e.code : e.message || String(e);
      connectionState.value = 'error';
    }
  }
}
async function manage(kind: string) {
  if (pqc.busy || (kind === 'cancelRecovery' ? !canCancel.value : pending.value || pendingChange.value)) return;
  if (kind === 'rotate' && wrongRotationOwner.value) return;
  if (wallet.connectedWallet?.wallet !== 'Keplr') {
    error.value = t('请先连接 Keplr 钱包。','Connect Keplr before using the PQC signer.');
    return;
  }
  const owner = wallet.currentAddress, revision = pqc.revision;
  const guard = () => {
    if (!mounted || wallet.currentAddress !== owner || pqc.revision !== revision)
      throw Error(t('账户已切换或页面已关闭，请再次核对。','Account changed or page closed. Review the operation again.'));
  };
  await runPqc(client => { guard(); return client.manage(kind, owner, guard); });
  if (mounted && wallet.currentAddress === owner && pqc.revision === revision) await refresh();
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
async function checkArchived(hash: string) {
  if (checkingHash.value || pqc.busy) return;
  const owner = wallet.currentAddress, revision = pqc.revision;
  const current = () => mounted && wallet.currentAddress === owner && pqc.revision === revision;
  checkingHash.value = hash;
  historyResult.value = '';
  try {
    const client = await getPqc();
    if (!current()) return;
    const receipt = await client.settleArchived(owner, hash, () => {
      if (!current()) throw Error('Account changed or page closed.');
    });
    if (!current()) return;
    unresolved.value = client.unresolved(owner);
    historyResult.value = hash + ' · ' + (!receipt ? t('暂未查到回执，已保留原交易哈希，请勿重复发送。', 'No receipt yet. The transaction hash is saved. Do not resend.') :
      receipt.state === 'confirmed' ? t('已确认', 'Confirmed') : t('链上执行失败', 'Failed on chain'));
  } catch {
    if (current()) historyResult.value = t('无法核对回执，已保留原记录。','Could not verify the receipt. The record was retained.');
  } finally {
    if (current()) checkingHash.value = '';
  }
}
const pluginState = ref<'idle'|'checking'|'ready'|'update'|'error'>('idle');
let pluginVersion = 0;
async function checkPlugin() {
  if (pluginState.value === 'checking') return;
  const v = ++pluginVersion; pluginState.value = 'checking';
  try { const current = await checkPqcSigner(); if (mounted && v === pluginVersion) pluginState.value = current ? 'ready' : 'update'; }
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
    <div><h1 class="text-3xl font-bold">PQCAuth</h1><p class="mt-3 opacity-70">{{ t('使用 PQC 签名器签署交易，请将恢复密钥离线保管。','Sign transactions with PQC Signer. Keep your recovery key offline.') }}</p></div>
    <div v-if="!supported" class="alert">{{ t('本地联调仅支持 Dora Vota 测试网。','This local integration supports the Dora Vota testnet only.') }}</div>
    <template v-else>
      <section class="bg-base-100 dark:bg-gray-800 rounded-2xl p-7 border border-gray-200 dark:border-gray-700">
        <div class="flex justify-between gap-4 flex-wrap"><h2 class="text-2xl font-semibold">{{ heading }}</h2><button v-if="wallet.currentAddress" class="btn btn-sm" :disabled="loading || pqc.busy" @click="refresh">{{ t('刷新状态','Refresh status') }}</button></div>
        <p v-if="!wallet.currentAddress" class="mt-4">{{ t('点击右上角连接钱包，然后回到这里继续。','Use Connect wallet in the upper-right corner, then continue here.') }}</p>
        <p v-else class="font-mono text-sm break-all mt-4 opacity-70">{{ wallet.currentAddress }}</p>
        <p v-if="rotationOwner" class="mt-4 break-all" role="status">{{ wrongRotationOwner ? t('请在 Keplr 切换到要轮换密钥的账户：','Select this account in Keplr to rotate its signing key:') + ' ' + rotationOwner : snapshot && !policy ? t('此账户尚未注册 PQC 密钥，注册后才能轮换。','Register this account’s PQC keys before rotating.') : t('选择「轮换签名密钥」，然后在插件中保存新密钥的备份。','Choose Rotate signing key, then save the new backup in PQC Signer.') }}</p>
        <p v-if="error" class="mt-5 text-error">{{ error }}</p>
        <p v-if="snapshot" class="mt-3 text-sm opacity-60">vota-testnet · {{ t('区块','Block') }} {{ snapshot.height }}</p>
        <p v-if="snapshot && !pendingChange" class="mt-2 text-sm">{{ snapshot.slhEnabled ? t('当前链支持 ML-DSA-65 和 SLH-DSA-SHA2-128s。','Available on this chain: ML-DSA-65 and SLH-DSA-SHA2-128s.') : t('当前链尚未启用 SLH-DSA，可使用 ML-DSA-65。','SLH-DSA is not enabled on this chain. ML-DSA-65 is available.') }}</p>
        <p v-if="snapshot && !policy" class="mt-2 text-sm">{{ t('请保存签名密钥备份。仅剩恢复备份时，需要使用 dorad 命令行工具和原钱包签名来恢复。','Keep your signing backup. Recovery with only the recovery backup requires dorad and the original wallet signature.') }}</p>
        <p v-if="keysPaused" class="mt-4 text-warning">{{ paused ? t('PQC 交易已暂停，仍可取消待生效的恢复。','PQC transactions paused. Pending recovery can still be cancelled.') : t('新密钥注册与轮换已暂停。','Key registration and rotation are paused.') }}</p>
        <section v-if="recovering" class="mt-5 rounded-xl border border-warning p-5 space-y-3">
          <h3 class="font-semibold text-lg">{{ t('签名密钥恢复中','Signing key recovery pending') }}</h3>
          <dl class="grid gap-3 sm:grid-cols-3">
            <div><dt class="text-sm opacity-70">{{ t('新签名密钥 ID','New signing key ID') }}</dt><dd class="font-mono">{{ policy.pending_signing_key_id }}</dd></div>
            <div><dt class="text-sm opacity-70">{{ t('生效区块','Activation block') }}</dt><dd class="font-mono">{{ policy.pending_effective_height }}</dd></div>
            <div><dt class="text-sm opacity-70">{{ t('可取消的剩余区块数','Blocks left to cancel') }}</dt><dd class="font-mono">{{ blocksLeft?.toString() ?? '—' }}</dd></div>
          </dl>
          <p v-if="blocksLeft?.toString() === '0'">{{ t('已过取消截止高度，请刷新状态。','The cancellation window has closed. Refresh the status.') }}</p>
          <div v-else-if="waitingWindow" role="status">
            <p v-if="!waitingWindow.overlap" class="text-warning">{{ t('等待旧交易过期将错过取消窗口，请立即查询原交易回执。', 'There is no time to cancel after expiry. Check the original receipt now.') }}</p>
            <p>{{ t('若仍未查到回执，最早可在区块 ' + waitingWindow.reviewHeight + ' 复核。取消交易最晚须在区块 ' + waitingWindow.lastInclusionHeight + ' 入链。', 'Without a receipt, the earliest review is at block ' + waitingWindow.reviewHeight + '. Cancellation must be included by block ' + waitingWindow.lastInclusionHeight + '.') }}</p>
          </div>
          <template v-else-if="canCancel">
            <p v-if="cancellableHash" class="text-warning">{{ t('旧交易已过期，序号已使用，结果仍未知。取消恢复需单独签名，旧交易不会重发。','An expired transaction used an earlier sequence. Its result is unknown. Cancellation requires new approvals and will not resend it.') }}</p>
            <p>{{ t('如果不是你发起的恢复，请立即取消。交易必须在生效区块之前上链。','Cancel immediately if you did not request this change. The transaction must be included before activation.') }}</p>
            <div class="flex flex-wrap gap-3">
              <button class="btn btn-warning" :disabled="pqc.busy" @click="manage('cancelRecovery')">{{ t('取消恢复','Cancel recovery') }}</button>
              <button class="btn btn-outline" :disabled="pqc.busy" @click="connect">{{ t('连接 PQC 签名器','Connect PQC Signer') }}</button>
            </div>
          </template>
          <p v-else-if="!pending">{{ t('无法核对恢复状态，请刷新后重试。','Unable to confirm the recovery details. Refresh and retry.') }}</p>
        </section>
        <p v-else-if="pendingChange" class="mt-5">{{ t('链上变更尚未生效，请稍后刷新。','The chain change is not active yet. Refresh shortly.') }}</p>
        <div v-if="wallet.currentAddress && snapshot && !pendingChange && !pending" class="mt-6 flex flex-wrap gap-3">
          <button class="btn btn-outline" :disabled="pqc.busy" @click="connect">{{ connectionState === 'connecting' ? t('正在连接…','Connecting…') : t('连接 PQC 签名器','Connect PQC Signer') }}</button>
          <button v-if="!policy" class="btn btn-primary" :disabled="pqc.busy || keysPaused" @click="manage('register')">{{ t('开启 PQC 保护','Enable PQC protection') }}</button>
          <button v-else-if="!policy.self_enforced" class="btn btn-primary" :disabled="pqc.busy || paused" @click="manage('enable')">{{ t('重新开启保护','Re-enable protection') }}</button>
          <button v-if="policy && required" class="btn btn-primary" :disabled="pqc.busy || paused" @click="openTransfer">{{ t('转账','Send DORA') }}</button>
          <button v-if="policy" class="btn btn-outline" :disabled="pqc.busy || keysPaused || wrongRotationOwner" @click="manage('rotate')">{{ t('轮换签名密钥','Rotate signing key') }}</button>
          <button v-if="policy?.self_enforced && snapshot.params.effective_enforcement_mode === 'ENFORCEMENT_MODE_OPTIONAL'" class="btn btn-ghost" :disabled="pqc.busy || paused" @click="manage('disable')">{{ t('关闭保护','Turn off protection') }}</button>
        </div>
        <p v-if="wallet.currentAddress && snapshot && !pendingChange && !pending" class="mt-3 text-sm opacity-70">{{ t('连接时会读取 Keplr 当前账户的地址和公钥，用于匹配 PQC 密钥；不会签署或发送交易。', 'Connecting reads your current Keplr address and public key to match the PQC key. It does not sign or send a transaction.') }}</p>
        <p v-if="connectionState !== 'idle'" role="status" aria-live="polite" class="mt-3 text-sm" :class="connectionState === 'error' ? 'text-error' : connectionState === 'connected' ? 'text-success' : ''">{{ connectionMessage }}</p>
      </section>
      <section v-if="unresolved.length" class="rounded-xl border p-4">
        <h2>{{ t('历史交易结果未知，请勿重新发送','Unresolved transactions · Do not resend') }}</h2>
        <div v-for="r in unresolved" :key="r.txhash" class="mt-3 flex flex-wrap items-center gap-3">
          <router-link class="break-all font-mono link" :to="'/doravotatestnet/tx/' + r.txhash">{{ r.txhash }}</router-link>
          <button class="btn btn-sm" :disabled="!!checkingHash || pqc.busy" @click="checkArchived(r.txhash)">{{ t('查询结果','Check result') }}</button>
        </div>
      </section>
      <section v-if="historyResult" role="status" class="bg-base-100 dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
        <h2 class="font-semibold">{{ t('历史交易查询结果', 'Previous transaction result') }}</h2>
        <p class="mt-2 text-sm leading-relaxed break-words">{{ historyResult }}</p>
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
          <span role="status" aria-live="polite" class="text-sm" :class="pluginState === 'ready' ? 'text-success' : pluginState === 'error' ? 'text-error' : pluginState === 'update' ? 'text-warning' : ''">{{ pluginState === 'update' ? t('请更新 PQC Signer，以支持加密备份和暂停期间取消恢复。','Update PQC Signer for encrypted backups and cancellation during a pause.') : pluginState === 'ready' ? t('已检测到 Dora PQC Signer','Dora PQC Signer detected') : pluginState === 'checking' ? t('正在检测插件，无需连接钱包。','Checking the extension. No wallet connection needed.') : pluginState === 'error' ? t('插件未响应，请确认已安装或启用，刷新页面后重试。','The extension did not respond. Check that it is installed and enabled, then reload and retry.') : t('仅检测插件是否可用，不会唤起 Keplr。','Checks extension availability only. Does not open Keplr.') }}</span>
        </div>
        <h2 class="text-xl font-semibold">{{ t('如何使用','How it works') }}</h2>
        <ol class="list-decimal ml-5 mt-5 space-y-4 opacity-80"><li>{{ t('连接 Keplr。普通账户可以继续正常转账，不需要安装 PQC 插件。','Connect Keplr. Ordinary accounts can continue transferring without the PQC extension.') }}</li><li>{{ t('要开启保护，请连接 Dora PQC Signer，在插件中创建或导入密钥、保存并核对备份。','To enable protection, connect Dora PQC Signer. Create or import keys and check backups inside the extension.') }}</li><li>{{ t('注册时先在插件核对，再到 Keplr 确认。保护生效后，转账和质押会自动唤起两次确认。','Review registration in the signer, then confirm in Keplr. Once active, transfers and delegation automatically request both approvals.') }}</li></ol>
        <p class="mt-5 opacity-70">{{ t('本次联调支持转账、质押、解除质押、重新委托、奖励与佣金领取、治理投票、提案存款和 IBC 转账。每笔交易均按链上保护状态选择签名方式。','Transfers, delegation, undelegation, redelegation, rewards, commission, governance votes, proposal deposits and IBC transfers use account-aware signing.') }}</p>
      </section>
    </template>
  </div>
</template>
<route>{ meta: { i18n: 'pqcauth', order: 2.5, pqcTestnetOnly: true } }</route>
