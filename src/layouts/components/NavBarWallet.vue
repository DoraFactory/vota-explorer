<script setup lang="ts">
import { useBaseStore, useBlockchain, useWalletStore, useTxDialog } from '@/stores';
import Popover from '@/components/explorer/Popover.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { ref, onMounted, onUnmounted } from 'vue';

const walletStore = useWalletStore();
const dialog = useTxDialog();
const chainStore = useBlockchain();
const baseStore = useBaseStore();
// A changed Keplr identity needs a fresh connection, never reuse the previous balance or QR.
async function verifyWallet() {
  const connected = walletStore.connectedWallet;
  if (connected?.wallet !== 'Keplr') return;
  const chainId = baseStore.currentChainId;
  const provider = (window as Window & { keplr?: { getKey(chain: string): Promise<{ bech32Address: string }> } }).keplr;
  let address = '';
  try {
    if (provider && chainId) address = (await provider.getKey(chainId)).bech32Address;
  } catch { /* Keplr may be locked or access may have been revoked. */ }
  if (connected === walletStore.connectedWallet && (!address || address !== walletStore.currentAddress)) walletStore.disconnect();
}
onMounted(() => window.addEventListener('keplr_keystorechange', verifyWallet));
onUnmounted(() => window.removeEventListener('keplr_keystorechange', verifyWallet));
function walletStateChange(res: any) {
  walletStore.setConnectedWallet(res.detail?.value);
}
const showCopyToast = ref(0);
async function copyAddress(address: string) {
  try {
    await navigator.clipboard.writeText(address);
    showCopyToast.value = 1;
    setTimeout(() => {
      showCopyToast.value = 0;
    }, 1000);
  } catch (err) {
    showCopyToast.value = 2;
    setTimeout(() => {
      showCopyToast.value = 0;
    }, 1000);
  }
}
function openAction(action: 'send' | 'delegate') {
  const owner = walletStore.currentAddress;
  const endpoint = chainStore.endpoint?.address;
  if (!owner || !endpoint) return;
  dialog.open(action, {}, () => walletStore.loadMyAsset());
  // The custom element renders in a separate Vue app, after our own nextTick.
  requestAnimationFrame(() => {
    if (owner !== walletStore.currentAddress || endpoint !== chainStore.endpoint?.address || dialog.type !== action) return;
    const toggle = document.querySelector<HTMLInputElement>('ping-tx-dialog input#' + action);
    if (toggle && !toggle.checked) toggle.click();
  });
}
function openWallet() {
  document.getElementById('PingConnectWallet')?.click();
}
</script>

<template>
  <button v-if="!walletStore.currentAddress" class="v-primary v-wallet" :aria-label="$t('explorer.connect')" @click="openWallet">
    <Glyph name="wallet" /><span>{{ $t('explorer.connect') }}</span>
  </button>
  <Popover v-else class="v-connected" :label="walletStore.currentAddress">
    <template #trigger><Glyph name="wallet" /><span>{{ walletStore.currentAddress.slice(0, 8) }}…{{ walletStore.shortAddress }}</span><Glyph name="down" /></template>
    <div class="wallet-identity">
      <small><i class="v-dot"></i>{{ walletStore.connectedWallet?.wallet }} · {{ $t('account.address') }}</small>
      <button type="button" :aria-label="$t('holdings.copy')" @click.stop="copyAddress(walletStore.currentAddress)">
        <bdi>{{ walletStore.currentAddress }}</bdi><Glyph :name="showCopyToast === 1 ? 'check' : 'copy'" />
      </button>
      <small v-if="showCopyToast" role="status">{{ $t(showCopyToast === 1 ? 'holdings.copied' : 'holdings.copyError') }}</small>
    </div>
    <div v-if="chainStore.chainName && chainStore.endpoint?.address" class="wallet-actions">
      <button type="button" @click="openAction('send')"><Glyph name="arrow" />{{ $t('account.btn_send') }}</button>
      <button type="button" @click="openAction('delegate')"><Glyph name="layers" />{{ $t('account.btn_delegate') }}</button>
    </div>
    <RouterLink v-if="chainStore.chainName" :to="'/' + chainStore.chainName + '/account/' + walletStore.currentAddress">
      {{ $t('explorer.accountDetails') }}<Glyph name="right" />
    </RouterLink>
    <RouterLink to="/wallet/accounts">{{ $t('explorer.manageAddresses') }}</RouterLink>
    <RouterLink to="/wallet/portfolio">{{ $t('explorer.portfolio') }}</RouterLink>
    <button class="text-error wallet-disconnect" @click="walletStore.disconnect()">{{ $t('explorer.disconnect') }}</button>
  </Popover>
  <Teleport to="body">
    <ping-connect-wallet :chain-id="baseStore.currentChainId || (chainStore.chainName === 'doravotatestnet' ? 'vota-testnet' : '')" :hd-path="chainStore.defaultHDPath"
      :addr-prefix="chainStore.current?.bech32Prefix || 'cosmos'" @connect="walletStateChange"
      @keplr-config="walletStore.suggestChain()" />
  </Teleport>
</template>

<style>
.v-connected .v-floating { width:min(320px,calc(100vw - 28px)); }
.v-connected .wallet-identity { padding:12px; background:var(--raised); border-radius:11px; }
.wallet-identity .v-dot { background:var(--green); margin-right:7px; }
.v-connected .wallet-identity button { padding:6px 0 0; }
.wallet-identity bdi { font: 12px/1.55 ui-monospace, monospace; word-break:break-all; text-wrap:balance; user-select:all; }
.v-connected .wallet-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; padding:10px 0; border-bottom:1px solid var(--stroke); margin-bottom:4px; }
.v-connected .wallet-actions button { background:var(--soft); color:var(--accent); justify-content:center; gap:6px; padding-inline:4px; }
.v-connected .wallet-actions button:hover { background:var(--raised); }
.v-connected .wallet-actions button:active { transform:scale(.97); }
.v-connected .wallet-disconnect { border-top:1px solid var(--stroke); border-radius:0 0 10px 10px; margin-top:4px; }
.ping-connect-btn,
.ping-connect-dropdown {
  display: none !important;
}
</style>
