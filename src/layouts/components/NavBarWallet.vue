<script setup lang="ts">
import { useBaseStore, useBlockchain, useWalletStore } from '@/stores';
import Popover from '@/components/explorer/Popover.vue';
import Glyph from '@/components/explorer/Glyph.vue';
import { ref, computed } from 'vue';

const walletStore = useWalletStore();
const chainStore = useBlockchain();
const baseStore = useBaseStore();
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
