<script setup lang="ts">
import { computed } from 'vue';
import type { Key } from '@/types';
import { consensusKeyAlgorithm } from '@/libs/address';
import Glyph from './Glyph.vue';

const props = defineProps<{ pubkey?: Key | null }>();
const algorithm = computed(() => consensusKeyAlgorithm(props.pubkey));
</script>

<template>
  <span class="consensus-key" :data-algorithm="algorithm"
    :title="pubkey?.['@type'] || $t('staking.unknown_key')">
    <Glyph name="key" />
    <span class="sr-only">{{ $t('staking.consensus_key') }} </span>
    {{ algorithm || $t('staking.unknown_key') }}
  </span>
</template>

<style scoped>
.consensus-key {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  gap: 5px;
  padding: 4px 8px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 630;
  line-height: 1.25;
  white-space: nowrap;
  color: var(--text-secondary);
  background: color-mix(in srgb, currentColor 9%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 13%, transparent);
}
.consensus-key svg { width: 14px; height: 14px; }
.consensus-key[data-algorithm="ML-DSA-65"] { color: var(--violet-ink); }

@media (max-width: 820px) {
  .consensus-key { font-size: 11px; padding: 3px 6px; gap: 4px; border-radius: 6px; }
  .consensus-key svg { width: 12px; height: 12px; }
}
</style>
