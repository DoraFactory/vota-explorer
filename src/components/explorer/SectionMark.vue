<script setup lang="ts">
defineProps<{ section: string }>();
</script>
<template>
  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="vota-sun" x1="0" y1="0" x2=".7" y2="1">
        <stop stop-color="#ffdc97"/><stop offset="1" stop-color="#ff8b32"/>
      </linearGradient>
      <linearGradient id="vota-copper">
        <stop stop-color="#e75909"/><stop offset=".32" stop-color="#ff9a37"/>
        <stop offset="1" stop-color="#bb3907"/>
      </linearGradient>
    </defs>
    <g v-if="section === 'module.staking'" stroke="var(--bg)" stroke-width="1.6">
      <g v-for="y in [29,20,11]" :key="y" :transform="'translate(24 '+y+')'">
        <path d="M-19 0v7a19 8 0 0 0 38 0V0" fill="url(#vota-copper)"/>
        <ellipse rx="19" ry="8" fill="url(#vota-sun)"/>
      </g>
      <ellipse cx="24" cy="11" rx="11" ry="4" stroke="#dc651b" stroke-width="1.4"/>
    </g>
    <g v-else-if="section === 'module.blocks'" stroke="var(--bg)" stroke-width="1.6" stroke-linejoin="round">
      <path d="m24 2 20 11-20 11L4 13Z" fill="url(#vota-sun)"/>
      <path d="m4 13 20 11v22L4 35Z" fill="#ff8934"/>
      <path d="M24 24 44 13v22L24 46Z" fill="url(#vota-copper)"/>
      <path d="m14 7 20 11v9"/>
    </g>
    <g v-else-if="section === 'module.governance'">
      <path d="M3 32 9 21H39L45 32V42H3Z" fill="url(#vota-copper)"/>
      <path d="M3 32 9 21H39L45 32Z" fill="url(#vota-sun)"/>
      <path d="M11 27H37" stroke="var(--bg)" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M10 15 24 1 39 15 28 27H21Z" fill="url(#vota-sun)" stroke="var(--bg)" stroke-width="2"/>
      <path d="m18 15 4 4 8-8" stroke="#76310c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <g v-else-if="section === 'module.ibc'" stroke-width="5.5">
      <ellipse cx="24" cy="24" rx="12" ry="22" transform="rotate(-45 24 24)" stroke="url(#vota-copper)"/>
      <ellipse cx="24" cy="24" rx="12" ry="22" transform="rotate(45 24 24)" stroke="url(#vota-sun)"/>
    </g>
    <g v-else stroke-linejoin="round" stroke="var(--bg)" stroke-width="1.8">
      <path v-for="y in [32,24,16]" :key="y" :transform="'translate(24 '+y+')'"
        d="M-22 0 0-12 22 0 0 12Z" fill="url(#vota-sun)"/>
    </g>
  </svg>
</template>
