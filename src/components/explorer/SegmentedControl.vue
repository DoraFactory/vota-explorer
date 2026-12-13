<script setup lang="ts">
import { onMounted, onUnmounted, onUpdated, ref } from 'vue';

const group = ref<HTMLElement>();
let observer: ResizeObserver | undefined;

// The active segment can move when the locale, font or available width changes.
function position() {
  const root = group.value;
  const active = root?.querySelector<HTMLElement>(':scope > .tab-active');
  if (!root || !active) return;
  const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = active;
  root.style.setProperty('--segment-x', offsetLeft + 'px');
  root.style.setProperty('--segment-y', offsetTop + 'px');
  root.style.setProperty('--segment-width', offsetWidth + 'px');
  root.style.setProperty('--segment-height', offsetHeight + 'px');
}
onMounted(() => {
  if (!group.value) return;
  observer = new ResizeObserver(position);
  observer.observe(group.value);
  for (const child of Array.from(group.value.children)) observer.observe(child);
  position();
});
onUpdated(position);
onUnmounted(() => observer?.disconnect());
</script>

<template>
  <div ref="group" class="tabs v-segments" role="group"><slot /></div>
</template>

<style scoped>
.v-segments {
  display:flex;
  position:relative;
  isolation:isolate;
  width:fit-content;
  max-width:100%;
  flex-wrap:wrap;
  align-items:stretch;
  gap:5px;
  padding:4px;
  border:1px solid var(--stroke);
  border-radius:16px;
  background:var(--track);
  box-shadow:inset 0 1px 3px #0000000a;
}
.v-segments:has(> .tab-active)::before {
  content:'';
  position:absolute;
  z-index:-1;
  top:0;
  left:0;
  transform:translate(var(--segment-x),var(--segment-y));
  width:var(--segment-width);
  height:var(--segment-height);
  border-radius:11px;
  background:var(--selected);
  box-shadow:inset 0 1px 0 var(--highlight),0 1px 2px #0002,0 3px 8px #0001;
  transition:transform .28s var(--ease),width .28s var(--ease),height .2s;
}
.v-segments :deep(.tab) {
  flex:1 0 auto;
  height:auto;
  min-height:36px;
  max-width:100%;
  padding:6px clamp(14px,1.45vw,24px);
  border-radius:11px;
  font-size:14px;
  font-weight:620;
  line-height:1.35;
  white-space:normal;
  overflow-wrap:anywhere;
}
.v-segments :deep(.tab.tab-active) {
  background:transparent;
  color:var(--accent);
}
.v-segments :deep(.tab:focus-visible) { outline-offset:0; }
@media (max-width:760px) {
  .v-segments { gap:4px; }
  .v-segments:has(> :nth-child(3)) { width:100%; }
  .v-segments:has(> :nth-child(3)) :deep(.tab) { flex:1 1 auto; padding-inline:9px; }
  .v-segments :deep(.tab) { min-height:38px; padding-inline:12px; font-size:13px; }
}
@media (max-width:374px) {
  .v-segments:has(> :nth-child(3)) :deep(.tab) { padding-inline:5px; font-size:12px; }
}
@media (prefers-reduced-motion:reduce) {
  .v-segments::before { transition:none; }
}
</style>
