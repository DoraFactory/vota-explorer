<script setup lang="ts">
import { computed } from 'vue';
import { useBaseStore } from '@/stores';
import SegmentedControl from './SegmentedControl.vue';

const props = defineProps<{ chain: string; active: 'blocks' | 'future' | 'transactions' }>();
const base = useBaseStore();
const path = computed(() => `/${props.chain}/block`);
const latest = computed(() => Number(base.latest?.block?.header?.height || 0));
</script>

<template>
  <div class="block-controls">
    <SegmentedControl :aria-label="$t('module.blocks')">
      <RouterLink class="tab" :class="{ 'tab-active': active === 'blocks' }"
        :to="path" :aria-current="active === 'blocks' ? 'page' : undefined">
        {{ $t('block.recent') }}
      </RouterLink>
      <span v-if="active === 'future' || !latest" class="tab" :class="{ 'tab-active': active === 'future' }"
        :aria-current="active === 'future' ? 'page' : undefined" :aria-disabled="!latest">
        {{ $t('block.future') }}
      </span>
      <RouterLink v-else class="tab" :to="`${path}/${latest + 10000}`">{{ $t('block.future') }}</RouterLink>
      <RouterLink class="tab" :class="{ 'tab-active': active === 'transactions' }"
        :to="{ path, query: { tab: 'transactions' } }" :aria-current="active === 'transactions' ? 'page' : undefined">
        {{ $t('account.transactions') }}
      </RouterLink>
    </SegmentedControl>
    <slot />
  </div>
</template>

<style scoped>
.block-controls { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:18px; }
.tab[aria-disabled=true] { opacity:.55; cursor:wait; }
</style>
