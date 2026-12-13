<script lang="ts" setup>
import { onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useBlockchain } from '@/stores';
import Glyph from '@/components/explorer/Glyph.vue';
import { useMediaQuery } from '@vueuse/core';
const small = useMediaQuery('(max-width: 760px)');
const props = defineProps<{ inline?: boolean; hero?: boolean; compact?: boolean }>();
const router = useRouter();
const chain = useBlockchain();
const dialog = ref<HTMLDialogElement>();
const field = ref<HTMLInputElement>();
const query = ref('');
const invalid = ref(false);
function confirm() {
  const key = query.value.trim();
  const path = /^[a-f0-9]{64}$/i.test(key) ? 'tx/' + key.toUpperCase()
    : /^\d+$/.test(key) ? 'block/' + key
    : /^[a-z\d]+1[a-z\d]{38,58}$/.test(key) ? 'account/' + key : '';
  if (!path || !chain.current) {
    invalid.value = true;
    return;
  }
  dialog.value?.close();
  query.value = '';
  invalid.value = false;
  router.push('/' + chain.chainName + '/' + path);
}
function focusSearch() {
  dialog.value?.showModal();
  field.value?.focus();
}
function shortcut(e: KeyboardEvent) {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open],.modal-toggle:checked') ||
      (e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]')) return;
  if (props.compact && window.innerWidth > 760) return;
  if (props.inline && !props.hero && window.innerWidth <= 760) return;
  e.preventDefault();
  focusSearch();
}
onMounted(() => { window.addEventListener('keydown', shortcut); });
onUnmounted(() => window.removeEventListener('keydown', shortcut));
</script>
<template>
  <button v-if="!inline" class="v-trigger" :class="{ 'v-narrow-search': compact }" :aria-label="$t('explorer.search')" @click="focusSearch"><Glyph name="search" /></button>
  <component :is="inline ? 'div' : 'dialog'" :ref="(el: any) => { if (!inline) dialog = el }"
    :class="inline ? 'v-inline-search' : 'v-search-dialog'" @click.self="dialog?.close()">
    <form class="v-search" role="search" @submit.prevent="confirm">
      <Glyph name="search" />
      <input ref="field" v-model="query" :aria-label="$t('explorer.searchFor')" :placeholder="$t(hero && !small ? 'explorer.searchFor' : 'explorer.searchShort')"
        autocomplete="off" spellcheck="false" :aria-invalid="invalid" @input="invalid = false">
      <kbd v-if="!query && (!inline || hero)">/</kbd>
      <button v-if="hero || query" :aria-label="$t('explorer.search')"><Glyph name="arrow" /></button>
      <span v-if="invalid" role="alert">{{ $t('explorer.invalid') }}</span>
    </form>
  </component>
</template>
