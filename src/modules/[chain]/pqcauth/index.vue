<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useWalletStore, useBlockchain, useTxDialog } from '@/stores';
import type { ConnectionStage } from '@/pqc';
import { signerErrorText } from '@/pqc/messages';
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
const status = computed(() => {
  if (loading.value) return 'loading';
  if (!snapshot.value) return 'unknown';
  if (pendingChange.value) return 'pending';
  if (!policy.value) return 'new';
  return required.value ? 'active' : 'off';
});
const heading = computed(() => ({
  loading: t('正在核对保护状态','Checking protection'),
  unknown: t('保护状态暂不可用','Protection status unavailable'),
  pending: t('保护变更等待生效','Protection change pending'),
  new: t('未注册 PQC 保护','PQC not registered'),
  active: t('PQC 保护已开启','PQC protection active'),
  off: t('PQC 保护已关闭','PQC protection off'),
})[status.value]);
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
const connectionStage = ref<ConnectionStage>('keplr');
let connectionVersion = 0, mounted = true;
watch(() => [wallet.currentAddress, chain.chainName, pqc.revision], () => { connectionVersion++; checkingHash.value = ''; historyResult.value = ''; connectionState.value = 'idle'; connectionError.value = ''; }, { flush: 'sync' });
const connectionMessage = computed(() => {
  if (connectionState.value === 'connecting') {
    if (connectionStage.value === 'keplr') return t('正在核对 Keplr 账户。如果弹出 Keplr，请解锁或允许读取账户。此步骤无需签名。', 'Reading the current Keplr account. If Keplr opens, unlock it or allow account access. No transaction is signed.');
    if (connectionStage.value === 'detect') return t('Keplr 账户已核对。正在检测 PQC Signer…', 'Keplr account checked. Looking for PQC Signer…');
    return t('请在 PQC Signer 中确认连接。如果没看到窗口，从 Chrome 工具栏打开 PQC Signer，选择「返回未完成的请求」。', 'Confirm the connection in PQC Signer. If the window is hidden, open PQC Signer from the Chrome toolbar and choose “Return to open request”.');
  }
  if (connectionState.value === 'connected') return t('账户已连接到 PQC 签名器。', 'Account connected to PQC Signer.');
  const message = connectionError.value;
  if (message === 'SIGNER_UPDATE_REQUIRED') return t('请先更新 PQC Signer 并刷新页面，再连接此账户。','Update PQC Signer and reload the page before connecting this account.');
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
  if (/PQC Signer is unavailable|Install PQC Signer/.test(message)) return t('未检测到 PQC Signer。请检查 Chrome 扩展是否已安装并启用，然后重试。', 'PQC Signer was not detected. Check that the Chrome extension is installed and enabled, then retry.');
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
  catch (e: any) {
    if (mounted && v === connectionVersion) {
      connectionError.value = e.code === 'SIGNER_UPDATE_REQUIRED' ? e.code : e.message || String(e);
      connectionState.value = 'error';
    }
  }
}
const canStart = computed(() => !!wallet.currentAddress && supported.value && !!snapshot.value &&
  !loading.value && !pending.value && !pendingChange.value && !policy.value?.self_enforced);
const startDisabled = computed(() => pqc.busy || connectionState.value === 'connecting' ||
  (policy.value ? paused.value : keysPaused.value));
async function startProtection() {
  if (!canStart.value || startDisabled.value) return;
  if (connectionState.value !== 'connected') return connect();
  await manage(policy.value ? 'enable' : 'register');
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
onUnmounted(() => { mounted = false; version++; connectionVersion++; });
const explorerTx = computed(() => {
  const hash = pending.value?.txhash || pqc.receipt?.txhash;
  return hash ? '/doravotatestnet/tx/' + hash : '';
});
function algorithm(value: unknown) {
  if (value === 'ALGORITHM_ML_DSA_65' || value === 1) return 'ML-DSA-65';
  if (value === 'ALGORITHM_SLH_DSA_SHA2_128S' || value === 2) return 'SLH-DSA-SHA2-128s';
  return t('未返回算法', 'Algorithm not reported');
}
const detecting = ref(false);
const detectionHint = ref('');
async function beginConnection() {
  if (detecting.value || pqc.busy || wallet.currentAddress || !supported.value) return;
  const v = connectionVersion;
  detecting.value = true;
  detectionHint.value = '';
  try {
    const current = await checkPqcSigner();
    if (!mounted || v !== connectionVersion || wallet.currentAddress) return;
    if (!current) {
      detectionHint.value = t('请更新 PQC Signer 后重试。已有账户可从右上角连接 Keplr。', 'Update PQC Signer and retry. Existing accounts can connect Keplr from the top bar.');
      return;
    }
    detectionHint.value = t('已检测到插件。请选择 Keplr 账户，再确认连接。', 'Extension detected. Select your Keplr account, then confirm the connection.');
    const toggle = document.getElementById('PingConnectWallet') as HTMLInputElement | null;
    if (toggle && !toggle.checked) toggle.click();
  } catch {
    if (mounted && v === connectionVersion) detectionHint.value = t('未检测到 PQC Signer。请检查 Chrome 扩展是否已安装并启用，然后重试。', 'PQC Signer was not detected. Check that the Chrome extension is installed and enabled, then retry.');
  } finally { detecting.value = false; }
}
watch(() => [wallet.currentAddress, chain.chainName, pqc.revision], () => { detectionHint.value = ''; });
</script>
<template>
  <div class="pqc-center">
    <header class="pqc-hero" :class="{ compact: wallet.currentAddress }">
      <img class="pqc-art" src="@/assets/pqc-links.webp" alt="" />
      <div>
        <div class="pqc-network" v-if="supported"><span></span>vota-testnet</div>
        <h1>PQC<span>Auth</span></h1>
        <p>{{ t('为现有账户添加后量子签名保护。使用 PQC Signer 和 Keplr 共同确认交易。','Add a post-quantum signature to your account. Approve protected transactions with PQC Signer and Keplr.') }}</p>
        <button v-if="supported && !wallet.currentAddress" class="v-primary" :disabled="detecting || pqc.busy" @click="beginConnection">
          {{ detecting ? t('正在检测…','Checking…') : t('连接 PQC Signer','Connect PQC Signer') }}<Glyph name="arrow" />
        </button>
        <p v-if="!wallet.currentAddress && detectionHint" class="detection-hint" role="status">{{ detectionHint }}</p>
      </div>
    </header>
    <div v-if="!supported" class="v-card p-6">{{ t('PQCAuth 当前仅支持 Dora Vota 测试网。','PQCAuth is available on the Dora Vota testnet only.') }}</div>
    <div v-else class="pqc-layout pqc-stack">
        <section v-if="!wallet.currentAddress" class="v-card pqc-setup">
          <h2>{{ t('如何开启保护','Set up protection') }}</h2>
          <ol>
            <li>
              <h3>{{ t('连接 PQC Signer','Connect PQC Signer') }}</h3>
              <p>{{ t('点击上方按钮，检测浏览器中的 PQC Signer 插件。','Use the button above to check for the PQC Signer extension in your browser.') }}</p>
            </li>
            <li>
              <h3>{{ t('选择要保护的账户','Select the account to protect') }}</h3>
              <p>{{ t('在 Keplr 中选择 Dora Vota 账户，再到 PQC Signer 确认连接。请核对密钥备份。','Choose your Dora Vota account in Keplr, then confirm the connection in PQC Signer and check your key backups.') }}</p>
            </li>
            <li>
              <h3>{{ t('开启 PQC 保护','Enable PQC protection') }}</h3>
              <p>{{ t('先在 PQC Signer 核对注册信息，再到 Keplr 确认。交易上链后可在本页管理保护。','Review the registration in PQC Signer and confirm in Keplr. Once confirmed on-chain, manage protection here.') }}</p>
            </li>
          </ol>
          <div class="pqc-note" v-if="rotationOwner">{{ t('请连接要轮换密钥的账户','Connect the account selected for rotation') }} · {{ rotationOwner }}</div>
        </section>
        <section v-else class="v-card pqc-account" :data-state="status">
          <div class="pqc-row">
            <h2 class="protection" role="status">
              <i aria-hidden="true"><Glyph v-if="status === 'active'" name="check" /></i>{{ heading }}
            </h2>
            <button class="btn btn-outline btn-sm" :disabled="loading || pqc.busy" @click="refresh"><Glyph name="refresh" :class="{ spinning: loading }" />{{ t('刷新','Refresh') }}</button>
          </div>
          <div class="pqc-address">
            <Glyph name="wallet" />
            <RouterLink :to="'/doravotatestnet/account/' + wallet.currentAddress">{{ wallet.currentAddress }}</RouterLink>
            <span v-if="snapshot">#{{ snapshot.height }}</span>
          </div>
          <p v-if="status === 'off'" class="mt-3">{{ t('已注册的密钥仍然保留。','Your registered keys are retained.') }}</p>
          <div v-if="loading" class="pqc-keys loading-keys" aria-busy="true">
            <div v-for="(label,index) in [t('签名密钥','Signing key'), t('恢复密钥','Recovery key')]" :key="label">
              <div><Glyph :name="index ? 'lock' : 'key'" />{{ label }}</div>
              <strong>{{ t('正在读取…','Loading…') }}</strong>
            </div>
          </div>
        <p v-if="rotationOwner" class="pqc-note" role="status">{{ wrongRotationOwner ? t('请在 Keplr 切换到要轮换密钥的账户：','Select this account in Keplr to rotate its signing key:') + ' ' + rotationOwner : snapshot && !policy ? t('此账户尚未注册 PQC 密钥，注册后才能轮换。','Register this account’s PQC keys before rotating.') : t('选择「轮换签名密钥」，然后在插件中保存新密钥的备份。','Choose Rotate signing key, then save the new backup in PQC Signer.') }}</p>
        <p v-if="error" class="pqc-note text-error" role="alert">{{ error }}</p>

          <section v-if="snapshot && !policy && !pendingChange" class="pqc-algorithms">
            <h3><Glyph name="layers" />{{ t('链上可用算法','Available algorithms') }}</h3>
            <ul>
              <li><strong>ML-DSA-65</strong><span>{{ t('基于格','Lattice-based') }}</span></li>
              <li v-if="snapshot.slhEnabled"><strong>SLH-DSA-SHA2-128s</strong><span>{{ t('基于哈希','Hash-based') }}</span></li>
            </ul>
          </section>
        <p v-if="snapshot && !policy" class="pqc-note">{{ t('先在 PQC Signer 创建或导入密钥，核对两份备份后再开启保护。仅剩恢复备份时，需要使用 dorad 和原钱包签名。','Create or import your keys in PQC Signer and verify both backups before enabling protection. Recovery with only the recovery backup requires dorad and your original wallet signature.') }}</p>
        <p v-if="keysPaused" class="pqc-note text-warning">{{ paused ? t('PQC 交易已暂停，仍可取消待生效的恢复。','PQC transactions paused. Pending recovery can still be cancelled.') : t('新密钥注册与轮换已暂停。','Key registration and rotation are paused.') }}</p>
        <section v-if="recovering" class="pqc-recovery mt-5 space-y-3">
          <h3 class="font-semibold text-lg">{{ t('签名密钥恢复中','Signing key recovery pending') }}</h3>
          <dl class="grid gap-3 grid-cols-3">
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
            </div>
          </template>
          <p v-else-if="!pending">{{ t('无法核对恢复状态，请刷新后重试。','Unable to confirm the recovery details. Refresh and retry.') }}</p>
        </section>
        <p v-else-if="pendingChange" class="mt-5">{{ t('链上变更尚未生效，请稍后刷新。','The chain change is not active yet. Refresh shortly.') }}</p>
          <div class="pqc-keys" v-if="policy">
            <div>
              <div><Glyph name="key"/>{{ t('签名密钥','Signing key') }}<span v-if="snapshot.policy.active_signing_key">#{{ snapshot.policy.active_signing_key.key_id }}</span></div>
              <strong>{{ algorithm(snapshot.policy.active_signing_key?.algorithm) }}</strong>
            </div>
            <div>
              <div><Glyph name="lock"/>{{ t('恢复密钥','Recovery key') }}<span>#{{ policy.recovery_key_id }}</span></div>
              <strong>{{ algorithm(snapshot.recoveryKey?.algorithm) }}</strong>
            </div>
          </div>
        <div v-if="wallet.currentAddress && snapshot && !pendingChange && !pending" class="pqc-actions">
          <button v-if="canStart" class="btn btn-primary start-protection" :disabled="startDisabled" @click="startProtection">
            <template v-if="connectionState === 'connecting'"><Glyph name="refresh" class="spinning" />{{ t('正在连接…','Connecting…') }}</template>
            <template v-else-if="connectionState !== 'connected'">{{ t('连接 PQC Signer','Connect PQC Signer') }}<Glyph name="arrow" /></template>
            <template v-else>{{ policy ? t('重新开启保护','Re-enable protection') : t('开启 PQC 保护','Enable PQC protection') }}<Glyph name="arrow" /></template>
          </button>
          <button v-if="policy && required" class="btn btn-primary" :disabled="pqc.busy || paused" @click="openTransfer"><Glyph name="arrow" />{{ t('转账','Send DORA') }}</button>
          <button v-if="policy" class="btn btn-outline" :disabled="pqc.busy || keysPaused || wrongRotationOwner" @click="manage('rotate')"><Glyph name="refresh" />{{ t('轮换签名密钥','Rotate signing key') }}</button>
          <button v-if="policy?.self_enforced && snapshot.params.effective_enforcement_mode === 'ENFORCEMENT_MODE_OPTIONAL'" class="btn pqc-danger" :disabled="pqc.busy || paused" @click="manage('disable')"><Glyph name="shieldOff" />{{ t('关闭保护','Turn off protection') }}</button>
        </div>
        <p v-if="canStart" class="signer-hint" role="status" :class="{ 'text-error': connectionState === 'error', 'text-success': connectionState === 'connected' }">
          {{ connectionState === 'idle' ? t('连接只核对账户，不会签名或发送交易。','Connecting checks your account without signing or sending a transaction.') : connectionMessage }}
        </p>
      </section>
        <section class="v-card pqc-info">
          <h2><Glyph name="lock" />{{ t('备份与恢复','Backup & recovery') }}</h2>
          <div class="backup-path">
            <h3>{{ t('有签名密钥备份','Signing key backup') }}</h3>
            <p>{{ t('在 PQC Signer 中导入备份。加密文件需使用导出时的密码。','Import the file in PQC Signer. For an encrypted backup, use the password from when you exported it.') }}</p>
          </div>
          <div class="backup-path">
            <h3>{{ t('仅有恢复密钥备份','Recovery key backup only') }}</h3>
            <p>{{ t('恢复密钥请离线保存。恢复需要 dorad 命令行工具和原钱包签名。','Keep the recovery key offline. Recovery requires the dorad CLI and a signature from the original wallet.') }}</p>
          </div>
        <details class="pqc-help">
          <summary>{{ t('哪些交易需要双重确认？','Which actions need two approvals?') }}<Glyph name="down" /></summary>
          <p>{{ t('保护生效后，转账、质押、解除质押、重新委托、奖励与佣金领取、治理投票、提案存款和 IBC 转账均按链上策略签名。普通账户可以继续使用 Keplr。','Protected transfers, staking, unstaking, redelegation, rewards, commission, governance votes, proposal deposits and IBC transfers use both signatures. Ordinary accounts can keep using Keplr alone.') }}</p>
        </details>
        </section>
      <section v-if="unresolved.length" class="v-card pqc-history">
        <h2>{{ t('历史交易结果未知，请勿重新发送','Unresolved transactions · Do not resend') }}</h2>
        <div v-for="r in unresolved" :key="r.txhash" class="mt-3 flex flex-wrap items-center gap-3">
          <router-link class="break-all font-mono link" :to="'/doravotatestnet/tx/' + r.txhash">{{ r.txhash }}</router-link>
          <button class="btn btn-sm" :disabled="!!checkingHash || pqc.busy" @click="checkArchived(r.txhash)">{{ t('查询结果','Check result') }}</button>
        </div>
      </section>
      <section v-if="historyResult" role="status" class="v-card pqc-history">
        <h2 class="font-semibold">{{ t('历史交易查询结果', 'Previous transaction result') }}</h2>
        <p class="mt-2 text-sm leading-relaxed break-words">{{ historyResult }}</p>
      </section>
      <section v-if="pending || pqc.receipt" class="v-card pqc-history">
        <h2 class="text-xl font-semibold">{{ pending ? t('等待交易结果','Transaction pending') : t('最近的交易','Latest transaction') }}</h2>
        <p class="font-mono text-sm break-all my-4">{{ pending?.txhash || pqc.receipt?.txhash }}</p>
        <p v-if="pending" class="mb-4">{{ t('请先查询这笔交易的结果，不要重复提交。','Check this transaction before submitting another one.') }}</p>
        <button class="btn btn-outline btn-sm mr-4 mb-3" :disabled="loading || pqc.busy" @click="refresh">{{ t('查询结果','Check result') }}</button>
        <p v-if="pending && (!pending.timeoutHeight || !pending.sequence || !pending.accountNumber || (snapshot && BigInt(snapshot.height) > BigInt(pending.timeoutHeight)))" class="mb-4">
          {{ t('请用上方哈希在区块浏览器核对交易回执。结果不明确时保留此记录，避免重复发送。', 'Use the hash above to check the receipt in a block explorer. While the result is uncertain this record prevents duplicate submission.') }}
        </p>
        <RouterLink v-if="explorerTx" :to="explorerTx" class="link">{{ t('查看交易','View transaction') }}</RouterLink>
      </section>


    </div>
  </div>
</template>
<route>{ meta: { i18n: 'pqcauth', order: 2.5, pqcTestnetOnly: true } }</route>
<style scoped>
.pqc-center { overflow-wrap:anywhere; }
.pqc-hero {
  isolation:isolate; position:relative; overflow:hidden; border-radius:22px; border:1px solid #ffffff15;
  background:#121319;
  padding:40px 46px; margin-bottom:22px; color:#fff;
}
.pqc-hero>div:not(.pqc-art) { max-width:50%; }
.pqc-network { display:flex; gap:9px; align-items:center; font-size:12px; color:#ffb579; font-weight:500; letter-spacing:.025em; }
.pqc-network span { height:6px; width:6px; border-radius:100%; background:#ff8a36; }
.pqc-hero h1 { font-weight:770; font-size:56px; letter-spacing:-.04em; line-height:1.13; margin:9px 0 12px; }
.pqc-hero h1 span { color:#ff8a3d; }
.pqc-hero p { color:#c8c8d0; max-width:485px; font-size:16px; }
.pqc-hero button { margin-top:24px; min-height:46px; }
.pqc-hero .detection-hint { font-size:14px; margin-top:12px; color:#ffbd86; }
.pqc-hero button svg:last-child { margin-left:12px; width:18px; }
.pqc-hero .pqc-art {
  position:absolute; z-index:-1; right:1%; top:0; width:60%; height:100%; object-fit:contain; mix-blend-mode:lighten;
  mask-image:radial-gradient(ellipse 52% 64%,black 64%,transparent 100%);
  pointer-events:none;
}
.pqc-hero.compact { padding-block:26px; }
.compact h1 { font-size:36px; margin-bottom:7px; }
.compact p { font-size:14px; }
.pqc-stack { display:grid; min-width:0; }
.pqc-layout { grid-template-columns:minmax(0,1.8fr) minmax(350px,1fr); gap:20px; }
.pqc-history { grid-column:1/-1; }
.pqc-info { align-self:stretch; }
.pqc-account { display:flex; flex-direction:column; }
.pqc-account .pqc-keys { flex:1; align-content:center; }
.pqc-info .backup-path { padding-left:16px; border-color:var(--soft); }
.pqc-stack>.v-card { padding:26px; }
.pqc-stack>section p,.pqc-help p { color:var(--text-secondary); font-size:14px; line-height:1.65; }
.pqc-stack .text-warning { color:var(--accent); }
.pqc-stack .text-error { color:var(--fallback-er, #e75858); }
.pqc-stack .text-success { color:var(--green); }
.pqc-setup h2,.pqc-account h2 { font-size:23px; font-weight:710; }
.pqc-setup ol { counter-reset:stage; margin-top:30px; }
.pqc-setup li { counter-increment:stage; position:relative; padding:2px 0 32px 61px; }
.pqc-setup li:last-child { padding-bottom:0; }
.pqc-setup li:before { content:counter(stage,decimal-leading-zero); position:absolute; left:0; top:0; width:42px; height:42px; display:grid; place-items:center; color:var(--accent); font-weight:600; background:var(--soft); border:1px solid color-mix(in srgb,var(--accent) 18%,transparent); border-radius:14px; }
.pqc-setup li:not(:last-child):after { content:''; position:absolute; top:50px; bottom:8px; left:20px; border-left:1px dashed var(--stroke); }
.pqc-setup h3 { font-weight:665; font-size:17px; letter-spacing:-.015em; margin-bottom:6px; }
.pqc-setup p { max-width:570px; }
.pqc-row,.pqc-address,.pqc-info h2,.pqc-keys>div>div,.pqc-actions,.pqc-help summary { display:flex; align-items:center; gap:12px; }
.pqc-address,.pqc-row,.pqc-actions { flex-wrap:wrap; }
.pqc-account .pqc-row,.pqc-help summary { justify-content:space-between; }
.pqc-info h2 svg,.pqc-keys svg { color:var(--accent); }
.pqc-info p,.pqc-help p { margin-top:12px; }
.pqc-help { margin-top:18px; border-top:1px solid var(--stroke); padding-top:16px; font-size:14px; }
.pqc-stack .signer-hint { margin-top:12px; text-align:center; }
.backup-path { margin-top:19px; padding-left:15px; border-left:2px solid var(--stroke); }
.backup-path h3 { font-size:15px; font-weight:650; }
.backup-path p { margin-top:4px; }
.pqc-account { --state:var(--text-secondary); }
.pqc-account[data-state=active] { --state:var(--green); background:linear-gradient(115deg,color-mix(in srgb,var(--state) 8%,transparent),transparent 52%),var(--surface); }
.pqc-account[data-state=pending],.pqc-account[data-state=loading] { --state:var(--accent); }
.pqc-account h2.protection { display:inline-flex; align-items:center; gap:9px; color:var(--state); padding:8px 13px; font-size:16px; line-height:1.3; border-radius:20px; background:color-mix(in srgb,currentColor 9%,transparent); border:1px solid color-mix(in srgb,currentColor 20%,transparent); }
.protection i { flex:none; width:8px; height:8px; border-radius:50%; background:currentColor; }
[data-state=active] .protection i { width:19px; height:19px; display:grid; place-items:center; }
.protection svg { width:14px; height:14px; color:var(--surface); stroke-width:3; }
[data-state=active] .pqc-address svg { color:var(--green); }
.loading-keys strong { color:var(--text-secondary); font-size:14px; }
.loading-keys strong:after { content:''; display:block; margin-top:9px; height:4px; border-radius:6px; background:linear-gradient(95deg,var(--stroke) 25%,var(--accent),var(--stroke) 75%); background-size:220% 100%; animation:read 1.5s linear infinite; }
.spinning { animation:rotate 1s linear infinite; }
@keyframes rotate { to { transform:rotate(360deg); } }
@keyframes read { from { background-position:100% 0; } to { background-position:-100% 0; } }
@media(prefers-reduced-motion:reduce) { .spinning,.loading-keys strong:after { animation:none; } }
.pqc-help summary { cursor:pointer; font-weight:600; }
.pqc-help summary::-webkit-details-marker { display:none; }
.pqc-help[open] svg { transform:rotate(180deg); }
.pqc-address { background:var(--bg-active); font:13px/1.6 ui-monospace, monospace; padding:13px; margin-top:18px; border-radius:12px; gap:10px; }
.pqc-address a { flex:1; min-width:145px; }
.pqc-address a:hover { color:var(--accent); }
.pqc-address svg,.pqc-address span { color:var(--muted); }
.pqc-keys { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-top:20px; }
.pqc-keys>div { padding:16px; background:var(--bg-active); border:1px solid var(--stroke); border-radius:15px; }
.pqc-keys>div>div { color:var(--text-secondary); font-size:13px; gap:8px; }
.pqc-keys span { margin-left:auto; font-variant-numeric:tabular-nums; background:var(--raised); border-radius:7px; padding:2px 7px; }
.pqc-keys strong { display:block; margin-top:9px; font-size:16px; letter-spacing:-.015em; font-weight:670; }
.pqc-algorithms { margin:22px 0 4px; }
.pqc-algorithms h3 { display:flex; align-items:center; gap:9px; font-size:17px; font-weight:680; letter-spacing:-.025em; }
.pqc-algorithms h3 svg { color:var(--accent); width:19px; height:19px; }
.pqc-algorithms ul { display:flex; flex-wrap:wrap; gap:10px; margin-top:12px; }
.pqc-algorithms li {
  display:flex;
  align-items:center;
  flex-wrap:wrap;
  gap:6px 12px;
  padding:10px 14px;
  background:var(--bg-active);
  border:1px solid var(--stroke);
  border-radius:12px;
}
.pqc-algorithms strong { font-size:15px; font-weight:700; letter-spacing:.01em; }
.pqc-algorithms span { color:var(--accent); background:var(--soft); border-radius:6px; padding:3px 8px; font-size:12px; font-weight:590; }
.pqc-note { padding:14px 16px; background:var(--bg-active); border-radius:12px; margin-top:16px; border-left:3px solid var(--accent); }
.pqc-note.text-success { border-color:var(--green); }
.pqc-recovery { border:1px solid var(--accent); border-radius:14px; padding:18px; }
.pqc-recovery dl { padding:13px; border-radius:10px; background:var(--bg-active); }
.pqc-recovery dl>div { display:flex; flex-direction:column; justify-content:space-between; }
.pqc-recovery dt { font-size:12px; }
.pqc-recovery dd { margin-top:4px; font-size:17px; overflow-wrap:anywhere; }
.pqc-actions { border-top:1px solid var(--stroke); padding-top:20px; margin-top:20px; gap:10px; }
.pqc-stack .btn { min-height:42px; height:auto; padding-block:9px; font-size:14px; }
.pqc-actions .btn { flex:1 1 auto; }
.pqc-actions .pqc-danger {
  color:var(--danger-ink,#ff9797);
  border:1px solid color-mix(in srgb,currentColor 22%,transparent);
  background:color-mix(in srgb,currentColor 7%,transparent);
}
.pqc-actions .pqc-danger:hover:not(:disabled) { background:color-mix(in srgb,currentColor 13%,transparent); }
.pqc-stack .btn-sm { min-height:36px; font-size:13px; }
.pqc-stack .btn svg { width:16px; height:16px; }
.pqc-history .font-mono { background:var(--raised); padding:12px; border-radius:10px; display:block; }
.pqc-history .link { color:var(--accent); }
@media(max-width:920px) {
  .pqc-layout { grid-template-columns:1fr; gap:16px; }
  .pqc-hero { padding:30px; }
  .pqc-hero h1 { font-size:42px; }
}
@media(max-width:660px) {
  .pqc-hero,.pqc-hero.compact { padding:23px 20px; border-radius:18px; margin-bottom:16px; }
  .pqc-hero>div:not(.pqc-art) { max-width:100%; }
  .pqc-hero h1 { font-size:36px; margin:8px 0 24px; }
  .pqc-hero .pqc-art { width:57%; height:105px; right:0; }
  .pqc-hero p { font-size:14px; }
  .pqc-hero button { width:100%; margin-top:18px; }
  .pqc-stack>.v-card { padding:19px; }
  .pqc-keys { gap:8px; grid-template-columns:repeat(2,minmax(0,1fr)); }
  .pqc-keys>div { padding:11px; }
  .pqc-keys>div>div { gap:5px; font-size:12px; flex-wrap:wrap; }
  .pqc-keys strong { font-size:14px; }
  .pqc-account .pqc-row { gap:7px; }
  .pqc-account h2.protection { font-size:13px; padding:8px 10px; }
  .pqc-account .pqc-row .btn { padding-inline:9px; font-size:12px; }
  .pqc-hero.compact { display:flex; align-items:center; min-height:104px; }
  .pqc-hero.compact h1 { margin:2px 0 0; font-size:30px; }
  .pqc-hero.compact p { display:none; }
  .pqc-recovery { padding:14px; }
  .pqc-recovery dl { padding:10px; gap:5px; }
  .pqc-setup ol { margin-top:23px; }
  .pqc-setup li { padding-left:46px; padding-bottom:20px; }
  .pqc-setup li:before { width:33px; height:33px; border-radius:11px; font-size:13px; }
  .pqc-setup li:not(:last-child):after { top:40px; left:16px; }
  .pqc-actions .btn { flex:1 1 148px; padding-inline:9px; gap:6px; min-height:44px; }
}
@media(max-width:500px) {
  .pqc-algorithms li { width:100%; justify-content:space-between; }
  .pqc-keys { grid-template-columns:1fr; }
  .pqc-keys>div { display:flex; align-items:center; justify-content:space-between; gap:7px; flex-wrap:wrap; padding:14px 12px; }
  .pqc-keys strong { margin:0; font-size:13px; }
  .pqc-keys span { padding:2px 4px; }
  .pqc-keys>div>div>svg { width:15px; }
  .pqc-actions .btn { flex-basis:100%; }
}
@media(max-width:359px) {
  .pqc-hero h1 { font-size:31px; }
}
</style>
