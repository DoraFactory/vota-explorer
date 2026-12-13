<script setup lang="ts">
import { useBaseStore, useBlockchain, useWalletStore } from '@/stores';
import Popover from '@/components/explorer/Popover.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { ref, computed, onMounted, onUnmounted } from 'vue';

const walletStore = useWalletStore();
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
let showCopyToast = ref(0);
async function copyAdress(address: string) {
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
const tipMsg = computed(() => {
  return showCopyToast.value === 2
    ? { class: 'error', msg: 'Copy Error!' }
    : { class: 'success', msg: 'Copy Success!' };
});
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
    <div class="v-pop-title">{{ walletStore.connectedWallet?.wallet }}</div>
    <button class="break-all" @click.stop="copyAdress(walletStore.currentAddress)">
      {{ showCopyToast ? tipMsg.msg : walletStore.currentAddress }}
    </button>
    <RouterLink to="/wallet/accounts">{{ $t('explorer.accounts') }}</RouterLink>
    <RouterLink to="/wallet/portfolio">{{ $t('explorer.portfolio') }}</RouterLink>
    <button class="text-error" @click="walletStore.disconnect()">{{ $t('explorer.disconnect') }}</button>
  </Popover>
  <Teleport to="body">
    <ping-connect-wallet :chain-id="baseStore.currentChainId || (chainStore.chainName === 'doravotatestnet' ? 'vota-testnet' : '')" :hd-path="chainStore.defaultHDPath"
      :addr-prefix="chainStore.current?.bech32Prefix || 'cosmos'" @connect="walletStateChange"
      @keplr-config="walletStore.suggestChain()" />
  </Teleport>
</template>

<style>
.ping-connect-btn,
.ping-connect-dropdown {
  display: none !important;
}
</style>
