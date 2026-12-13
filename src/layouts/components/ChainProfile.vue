<script setup lang="ts">
import { useBlockchain, useBaseStore, type Endpoint } from '@/stores';
import { useRouter } from 'vue-router';
import Popover from '@/components/explorer/Popover.vue';
import Glyph from '@/components/explorer/Glyph.vue';
const chain = useBlockchain();
const base = useBaseStore();
const router = useRouter();
function changeEndpoint(item: Endpoint) {
  chain.setRestEndpoint(item);
  if (chain.current) router.push('/' + chain.current.chainName);
}
</script>
<template>
  <Popover class="v-network" :label="$t('explorer.network')">
    <template #trigger>
      <span class="v-dot" :class="{ ready: base.feedStatus === 'live' && !chain.connErr }"></span>
      {{ $t(chain.chainName === 'doravotatestnet' ? 'explorer.testnet' : 'explorer.mainnet') }}
      <Glyph name="down" />
    </template>
    <div class="v-pop-title">{{ base.currentChainId || chain.chainName }} · #{{ base.latest?.block?.header?.height || '—' }}</div>
    <div v-if="base.feedStatus !== 'live'" class="px-2 pb-2 text-sm" role="status">{{ $t('explorer.feed.' + base.feedStatus) }}</div>
    <div v-if="chain.connErr" class="text-error p-2">{{ chain.connErr }}</div>
    <button v-for="item in chain.current?.endpoints?.rest" :key="item.address" @click="changeEndpoint(item)">
      <span>{{ item.provider }}<small>{{ item.address }}</small></span>
      <Glyph v-if="item.address === chain.endpoint?.address" name="check" />
    </button>
  </Popover>
</template>
