<script lang="ts" setup>
import { onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useBlockchain } from '@/stores';
import { decodeAddress } from '@/libs/address';
import Glyph from '@/components/explorer/Glyph.vue';
import { useMediaQuery } from '@vueuse/core';
const compactHero = useMediaQuery('(max-width: 960px)');
const props = defineProps<{ inline?: boolean; hero?: boolean }>();
const router = useRouter();
const chain = useBlockchain();
const dialog = ref<HTMLDialogElement>();
const field = ref<HTMLInputElement>();
const query = ref('');
const invalid = ref(false);
function confirm() {
  const key = query.value.trim();
  const prefix = chain.current?.bech32Prefix;
  let path = '';
  if (/^[0-9a-f]{64}$/i.test(key)) path = 'tx/' + key.toUpperCase();
  else if (/^[1-9]\d{0,18}$/.test(key)) path = 'block/' + key;
  else if (prefix) {
    try {
      const decoded = decodeAddress(key);
      if (decoded.prefix === prefix && [20, 32].includes(decoded.data.length)) path = 'account/' + key.toLowerCase();
      else if (decoded.prefix === prefix + 'valoper' && decoded.data.length === 20) path = 'staking/' + key.toLowerCase();
    } catch { /* Invalid Bech32 input is reported inline below. */ }
  }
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
  e.preventDefault();
  focusSearch();
}
onMounted(() => { window.addEventListener('keydown', shortcut); });
onUnmounted(() => window.removeEventListener('keydown', shortcut));
</script>
<template>
  <button v-if="!inline" class="v-trigger" :aria-label="$t('explorer.search')" @click="focusSearch"><Glyph name="search" /></button>
  <component :is="inline ? 'div' : 'dialog'" :ref="(el: any) => { if (!inline) dialog = el }"
    :class="inline ? 'v-inline-search' : 'v-search-dialog'" @click.self="dialog?.close()">
    <form class="v-search" role="search" @submit.prevent="confirm">
      <Glyph name="search" />
      <input ref="field" v-model="query" :aria-label="$t('explorer.searchFor')" :placeholder="$t(hero && !compactHero ? 'explorer.searchFor' : 'explorer.searchShort')"
        autocomplete="off" spellcheck="false" :aria-invalid="invalid" @input="invalid = false">
      <kbd v-if="!query">/</kbd>
      <button v-if="hero || query" :aria-label="$t('explorer.search')"><Glyph name="arrow" /></button>
      <span v-if="invalid" role="alert">{{ $t('explorer.invalid') }}</span>
    </form>
  </component>
</template>
