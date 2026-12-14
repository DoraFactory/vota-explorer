<script lang="ts" setup>
import { watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Popover from '@/components/explorer/Popover.vue';
import Glyph from '@/components/explorer/Glyph.vue';
const { locale } = useI18n({ useScope: 'global' });
const languages = { en: 'English', cn: '中文', id: 'Bahasa Indonesia' };
watch(() => String(locale.value), value => {
  document.documentElement.lang = value === 'cn' ? 'zh-CN' : value;
  localStorage.setItem('lang', value);
}, { immediate: true });
</script>
<template>
  <Popover :label="$t('explorer.language')">
    <template #trigger><Glyph name="globe" /></template>
    <button v-for="(label, code) in languages" :key="code" @click="locale = code">
      {{ label }}<Glyph v-if="locale === code" name="check" />
    </button>
  </Popover>
</template>
