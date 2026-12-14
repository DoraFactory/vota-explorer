// import 'ping-widget';
import App from '@/App.vue';
import i18n from '@/plugins/i18n';
import '@/style.css';
import '@/explorer.css';
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import LazyLoad from 'lazy-load-vue3';

import router from './router';
import { installPqc } from './pqc';
import { useBaseStore } from './stores/useBaseStore';

// Create vue app
const app = createApp(App);
// Use plugins
app.use(i18n);
app.use(createPinia());
app.use(router);
app.use(LazyLoad, { component: true });
// Mount vue app
installPqc();
app.mount('#app');

// fetch latest block every 6s
const blockStore = useBaseStore();
let polling = false;
setInterval(async () => {
  if (polling) return;
  polling = true;
  try {
    await blockStore.fetchLatest();
  } catch {
    // Keep the last good block, then retry on the next tick.
  } finally {
    polling = false;
  }
}, 6000);
