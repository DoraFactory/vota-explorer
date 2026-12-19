<script setup lang="ts">
import { computed, ref } from 'vue';
import type { SigningSlot } from '@/libs/uptime';

const props = defineProps<{
  blocks: SigningSlot[];
  validator: string;
  chain: string;
  proposers?: Map<number, string>;
  hoveredHeight?: number;
}>();

const emit = defineEmits<{
  (e: 'hover', height: number): void;
}>();

const cursor = ref(-1);

const bars = computed(() =>
  props.blocks.map(({ height, signed }) => {
    const isProposer = !!(props.validator && props.proposers?.get(height) === props.validator);
    const state =
      !signed || !props.validator
        ? 'unknown'
        : isProposer && signed.has(props.validator)
          ? 'proposed'
          : signed.has(props.validator)
            ? 'signed'
            : 'absent';
    return { height, state };
  })
);

function onEnter(index: number, height: number) {
  cursor.value = index;
  emit('hover', height);
}

function onLeave() {
  cursor.value = -1;
  emit('hover', 0);
}
</script>

<template>
  <div class="timeline" @mouseleave="onLeave" @focusout="onLeave">
    <RouterLink
      v-for="(bar, i) in bars"
      :key="bar.height"
      :class="[bar.state, { synced: hoveredHeight === bar.height }]"
      :to="'/' + chain + '/block/' + bar.height"
      :aria-label="'#' + bar.height.toLocaleString() + ' · ' + $t('uptime.' + bar.state)"
      :tabindex="i === bars.length - 1 ? 0 : -1"
      @focus="onEnter(i, bar.height)"
      @mouseenter="onEnter(i, bar.height)"
      @keydown.left.prevent="(($event.currentTarget as HTMLElement).previousElementSibling as HTMLElement | null)?.focus()"
      @keydown.right.prevent="(($event.currentTarget as HTMLElement).nextElementSibling as HTMLElement | null)?.focus()"
    >
      <span v-if="cursor === i" class="tip" aria-hidden="true">
        <i :class="bar.state"></i>
        #{{ bar.height.toLocaleString() }} · {{ $t('uptime.' + bar.state) }}
      </span>
    </RouterLink>
  </div>
</template>

<style scoped>
.timeline {
  display: flex;
  height: 32px;
  padding: 4px 6px;
  align-items: stretch;
  position: relative;
  border-radius: 10px;
  background: var(--track);
  border: 1px solid var(--line);
}
.timeline a {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  transition: background-color 0.12s;
}
.timeline a.synced {
  background: rgba(255, 255, 255, 0.07);
}
.timeline a::before {
  content: '';
  width: 66%;
  height: 14px;
  border-radius: 3px;
  background: var(--slot);
  opacity: 0.78;
  transition: height 0.14s, opacity 0.14s, filter 0.14s, transform 0.14s;
}
.timeline a.proposed::before {
  height: 19px;
  opacity: 1;
  box-shadow: 0 0 8px rgba(255, 135, 57, 0.42);
}
.timeline a.absent::before {
  height: 19px;
  opacity: 1;
  box-shadow: 0 0 8px rgba(245, 116, 114, 0.42);
}
.timeline a.unknown::before {
  height: 8px;
  opacity: 0.55;
}
.timeline a.synced::before {
  opacity: 1;
  filter: brightness(1.18);
}
.timeline a:is(:hover, :focus-visible)::before {
  height: 22px;
  opacity: 1;
  filter: brightness(1.25);
}
.timeline .tip {
  position: absolute;
  bottom: calc(100% + 6px);
  z-index: 5;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border-radius: 9px;
  padding: 6px 10px;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-main);
  background: var(--raised);
  border: 1px solid var(--stroke);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  pointer-events: none;
}
.timeline .tip i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--slot);
  flex: none;
}
.timeline a:nth-child(-n + 12) .tip { left: 0; }
.timeline a:nth-last-child(-n + 12) .tip { right: 0; left: auto; }
</style>
