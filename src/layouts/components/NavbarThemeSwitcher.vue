<script setup lang="ts">
import { watch } from 'vue';
import { useBaseStore } from '@/stores';
import Glyph from '@/components/explorer/Glyph.vue';
const base = useBaseStore();
watch(() => base.theme, theme => {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.classList.toggle('light', theme === 'light');
  root.dataset.theme = theme;
  localStorage.setItem('theme', theme);
}, { immediate: true });
</script>
<template>
  <button class="v-trigger" :aria-label="$t('explorer.theme')" @click="base.theme = base.theme === 'dark' ? 'light' : 'dark'">
    <Glyph :name="base.theme === 'dark' ? 'sun' : 'moon'" />
  </button>
</template>
