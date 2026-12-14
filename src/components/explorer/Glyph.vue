<script setup lang="ts">
// Essential controls also work when the remote icon service is unavailable.
const paths = {
  search: 'M20.5 20.5 16 16M18 10.7a7.3 7.3 0 1 1-14.6 0 7.3 7.3 0 0 1 14.6 0Z',
  wallet: 'M20 9V7H5a2 2 0 0 1 0-4h13v4M3 5v13a2 2 0 0 0 2 2h15v-4m1-5h-5a2.5 2.5 0 0 0 0 5h5zM16.5 13.5h.3',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2c-5.8 5-5.8 15 0 20 5.8-5 5.8-15 0-20Z',
  moon: 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  sun: 'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'M5 5l14 14M19 5 5 19',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  external: 'M6 18 18 6M6 6h12v12',
  cube: 'm12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  layers: 'm2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  clock: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM12 6v6l4 2',
  nodes: 'M5 20v-2a6 6 0 0 1 12 0v2M14.5 6.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM17 4a3 3 0 0 1 0 6m2 3a5 5 0 0 1 2.5 4.5V20',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM12 14v3',
  shield: 'M12 2c3 2 6 3.5 9 4 0 10-4 13-9 16-5-3-9-6-9-16 3-.5 6-2 9-4Zm-4 10 3 3 5-6',
  key: 'M11 12a5.8 5.8 0 1 1 3 2l-3 3H8v3H3v-4l8-8M17 7h.2',
  shieldOff: 'M3 3l18 18M6 5l-3 1c0 10 4 13 9 16 1.7-1 3.1-2 4.4-3.3M10 3.2 12 2c3 2 6 3.5 9 4 0 3.6-.5 6.3-1.6 8.5',
  copy: 'M9 9h11v12H9zM15 5V3H4v12h2',
  check: 'm4 12 5 5L20 6',
  refresh: 'M4 10a8.5 8.5 0 0 1 15-3l1 2m0-5v5h-5M20 14a8.5 8.5 0 0 1-15 3l-1-2m0 5v-5h5',
  chart: 'M3 19V9m6 10V4m6 15v-6m6 6V7',
  vote: 'm6 10 6-8 7 5-6 8zM5 11H4l-2 5v5h20v-5l-2-5h-1M2 16h20',
  activity: 'M2 12h5l3-9 4 18 3-9h5',
  plugin: 'M8 3H4a1 1 0 0 0-1 1v5c5-2 5 7 0 5v6a1 1 0 0 0 1 1h5c-2-5 7-5 5 0h5a1 1 0 0 0 1-1v-5c4 1 4-6 0-5V4a1 1 0 0 0-1-1h-5C15 0 7 0 8 3Z',
};
defineProps<{name: keyof typeof paths}>();
</script>
<template>
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>
