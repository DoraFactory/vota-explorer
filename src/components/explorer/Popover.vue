<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
defineProps<{ label: string }>();
const root = ref<HTMLElement>();
const button = ref<HTMLButtonElement>();
const open = ref(false);
function outside(event: Event) {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}
function escape() {
  open.value = false;
  button.value?.focus();
}
onMounted(() => {
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
});
onUnmounted(() => {
  document.removeEventListener('pointerdown', outside);
  document.removeEventListener('focusin', outside);
});
</script>
<template>
  <div ref="root" class="v-pop" @keydown.esc="escape">
    <button ref="button" class="v-trigger" :aria-label="label" :aria-expanded="open" @click="open = !open">
      <slot name="trigger" :open="open" />
    </button>
    <div v-if="open" class="v-floating" @click="open = false"><slot /></div>
  </div>
</template>
