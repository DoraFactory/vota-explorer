<script setup lang="ts">
defineProps<{ state: 'loading' | 'error' | 'ready'; subject: string }>();
defineEmits<{ (event: 'retry'): void }>();
</script>

<template>
  <div v-if="state !== 'ready'" class="py-3 text-sm" aria-live="polite">
    <span :class="{ 'text-error': state === 'error' }">
      {{ $t(state === 'error' ? 'explorer.query_error' : 'explorer.query_loading', { section: subject }) }}
    </span>
    <button v-if="state === 'error'" type="button" class="btn btn-outline btn-sm ml-2" @click="$emit('retry')">
      {{ $t('staking.retry') }}
    </button>
  </div>
</template>
