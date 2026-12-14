<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useWalletStore } from '@/stores';
import { useQRCode } from '@vueuse/integrations/useQRCode';
import Glyph from '@/components/explorer/Glyph.vue';

const wallet = useWalletStore();
function connect() {
  document.getElementById('PingConnectWallet')?.click();
}
const addr = computed(() => wallet.currentAddress);
const qr = useQRCode(addr, { width: 420, margin: 3 });
const feedback = ref('copy');
watch(addr, () => {
  feedback.value = 'copy';
});
async function copy() {
  const value = addr.value;
  try {
    await navigator.clipboard.writeText(value);
    if (value === addr.value) feedback.value = 'copied';
  } catch {
    feedback.value = 'copyError';
  }
}
</script>
<template>
  <div class="v-card receive">
    <h1>{{ $t('holdings.receive') }}</h1>
    <template v-if="addr">
      <img v-if="qr" :src="qr" :alt="addr" />
      <p>{{ addr }}</p>
      <button class="v-primary" aria-live="polite" @click="copy">{{ $t('holdings.' + feedback) }}</button>
    </template>
    <button v-else class="v-primary" @click="connect">{{ $t('explorer.connect') }}</button>
    <RouterLink class="v-link" to="/wallet/accounts"
      >{{ $t('explorer.accountDetails') }}<Glyph name="arrow"
    /></RouterLink>
  </div>
</template>
<style scoped>
.receive {
  max-width: 480px;
  margin: auto;
  padding: 32px 22px;
  display: grid;
  justify-items: center;
  gap: 20px;
  text-align: center;
}
h1 {
  font-size: 26px;
  font-weight: 710;
}
img {
  border-radius: 16px;
  width: 210px;
}
p {
  padding: 14px;
  border-radius: 14px;
  background: var(--raised);
  word-break: break-all;
  user-select: all;
}
</style>
