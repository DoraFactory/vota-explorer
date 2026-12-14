<script setup lang="ts">
import { computed, ref } from 'vue';
import type { SigningSlot } from '@/libs/uptime';

const props = defineProps<{ blocks: SigningSlot[]; validator: string; chain: string }>();
const cursor = ref(-1);
const bars = computed(() => props.blocks.map(({height, signed}) => ({
  height,
  state: !signed || !props.validator ? 'unknown' : signed.has(props.validator) ? 'signed' : 'absent',
})));
</script>

<template>
  <div class="timeline" @mouseleave="cursor = -1" @focusout="cursor = -1">
    <RouterLink v-for="(bar,i) in bars" :key="bar.height" :class="bar.state"
      :to="'/' + chain + '/block/' + bar.height"
      :aria-label="'#' + bar.height + ' · ' + $t('uptime.' + bar.state)"
      :tabindex="i === bars.length - 1 ? 0 : -1"
      @focus="cursor = i" @mouseenter="cursor = i"
      @keydown.left.prevent="(($event.currentTarget as HTMLElement).previousElementSibling as HTMLElement | null)?.focus()"
      @keydown.right.prevent="(($event.currentTarget as HTMLElement).nextElementSibling as HTMLElement | null)?.focus()">
      <span v-if="cursor === i" aria-hidden="true">#{{ bar.height }} · {{ $t('uptime.' + bar.state) }}</span>
    </RouterLink>
  </div>
</template>

<style scoped>
.timeline { display:flex; height:36px; align-items:stretch; position:relative; }
.timeline a { flex:1; display:flex; align-items:center; justify-content:center; }
.timeline a::before { content:''; width:74%; height:20px; border-radius:3px; background:var(--slot); transition:height .14s,filter .14s; }
.timeline a:is(:hover,:focus-visible)::before { height:28px; filter:brightness(1.25); }
.timeline span { position:absolute; bottom:100%; z-index:3; border-radius:8px; padding:6px 10px; white-space:nowrap; font-size:12px; font-weight:600; color:var(--text-main); background:var(--raised); border:1px solid var(--stroke); box-shadow:0 4px 12px #0002; pointer-events:none; }
.timeline a:nth-child(-n+12) span { left:0; }
.timeline a:nth-last-child(-n+12) span { right:0; left:auto; }
</style>
