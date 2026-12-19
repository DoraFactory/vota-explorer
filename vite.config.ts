import { socialMeta } from './scripts/social-meta';
import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import vueJsx from '@vitejs/plugin-vue-jsx';
import Layouts from 'vite-plugin-vue-layouts';
import DefineOptions from 'unplugin-vue-define-options/vite';
import AutoImport from 'unplugin-auto-import/vite';
import Pages from 'vite-plugin-pages';

import VueI18nPlugin from '@intlify/unplugin-vue-i18n/vite';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: '127.0.0.1', port: 5173, strictPort: true,
    proxy: { '/pqc-rpc': { target: 'https://vota-testnet-rpc.dorafactory.org', changeOrigin: true, rewrite: path => path.replace(/^\/pqc-rpc/, '') }, '/pqc-rest': { target: 'https://vota-testnet-rest.dorafactory.org', changeOrigin: true, rewrite: path => path.replace(/^\/pqc-rest/, '') } },
  },
  plugins: [
    {
      name: 'dora-market-data',
      transformIndexHtml() {
        const network = mode === 'production' ? 'vota' : 'vota-testnet';
        const widget = Object.keys(require('./widget-manifest.json').files)
          .find(name => /^main-[a-f0-9]+\.js$/.test(name));
        const tags: import('vite').HtmlTagDescriptor[] = ['rest', 'rpc'].map(service => ({
          tag: 'link',
          attrs: { rel: 'preconnect', href: `https://${network}-${service}.dorafactory.org`, crossorigin: 'anonymous' },
        }));
        tags.push(...socialMeta(mode === 'production'));
        if (widget) tags.push({ tag: 'link', attrs: { rel: 'modulepreload', href: '/widget/' + widget } });
        if (mode === 'dev') tags.push({
          tag: 'script',
          children: `if (/^\\/(doravotatestnet\\/?)?$/.test(location.pathname)) {
            window.__homeBlocks = fetch('/api/home-blocks', {signal: AbortSignal.timeout(2200)})
              .then(r => r.ok ? r.json() : null).catch(() => null);
            setTimeout(() => delete window.__homeBlocks, 3000);
          }`,
        });
        return tags;
      },
      configureServer(server) {
        if (mode === 'dev') server.middlewares.use('/api/home-blocks', require('./api/home-blocks.cjs'));
        server.middlewares.use('/api/wallet', require('./api/wallet.cjs'));
        server.middlewares.use('/api/dora-price', require('./api/dora-price.cjs'));
        server.middlewares.use('/api/dora-week', require('./api/dora-week.cjs'));
        server.middlewares.use('/api/ibc-relayers', require('./api/ibc-relayers.cjs'));
      },
      configurePreviewServer(server) {
        if (mode === 'dev') server.middlewares.use('/api/home-blocks', require('./api/home-blocks.cjs'));
        server.middlewares.use('/api/wallet', require('./api/wallet.cjs'));
        server.middlewares.use('/api/dora-price', require('./api/dora-price.cjs'));
        server.middlewares.use('/api/dora-week', require('./api/dora-week.cjs'));
        server.middlewares.use('/api/ibc-relayers', require('./api/ibc-relayers.cjs'));
      },
    },
    {
      name: 'local-pqc-testnet-boundary',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url?.startsWith('/pqc-rpc')) {
            if (req.url !== '/pqc-rpc/status' || req.method !== 'GET' || (req.headers.origin && req.headers.origin !== 'http://127.0.0.1:5173')) { res.statusCode=403; res.end('Local RPC endpoint refused'); return; }
            return next();
          }
          if (!req.url?.startsWith('/pqc-rest')) return next();
          const path = req.url.slice('/pqc-rest'.length).split('?')[0];
          const origin = req.headers.origin;
          const widgetRead = /^\/cosmos\/(auth\/v1beta1\/accounts\/dora1[0-9a-z]+|bank\/v1beta1\/balances\/dora1[0-9a-z]+|staking\/v1beta1\/(params|validators))$/.test(path);
          // The SDK checks one key at the same height to confirm a missing policy.
          const keyPresenceRead = /^\/pqc-rest\/doravota\/pqcauth\/v1\/accounts\/dora1[0-9a-z]+\/keys\?pagination\.limit=1$/.test(req.url);
          const isRead = req.method === 'GET' && (widgetRead || keyPresenceRead || /^\/(cosmos\/(base\/tendermint\/v1beta1\/(node_info|blocks\/latest)|auth\/v1beta1\/account_info\/dora1[0-9a-z]+|tx\/v1beta1\/txs\/[0-9a-fA-F]{64})|doravota\/pqcauth\/v1\/(params|accounts\/dora1[0-9a-z]+(?:\/keys\/[0-9]+)?))$/.test(path));
          const isWrite = req.method === 'POST' && /^\/cosmos\/tx\/v1beta1\/(simulate|txs)$/.test(path) && origin === 'http://127.0.0.1:5173';
          if ((origin && origin !== 'http://127.0.0.1:5173') || (!isRead && !isWrite)) {
            res.statusCode = 403; res.end('Local testnet endpoint refused'); return;
          }
          next();
        });
      },
    },
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) =>
            [
              'ping-connect-wallet',
              'ping-token-convert',
              'ping-tx-dialog',
            ].includes(tag),
        },
      },
    }),
    vueJsx(),
    Pages({
      // Keep frequent list-to-detail navigation available even if a deployment
      // replaces the lazy chunks while an Explorer tab is open.
      importMode: file => {
        const list = /\/modules\/\[chain\]\/(?:block\/|staking\/|gov\/|supply\/)?index\.vue$/;
        const detail = /\/modules\/\[chain\]\/(?:block\/\[height\]|tx\/\[hash\])\.vue$/;
        return list.test(file) || detail.test(file) ? 'sync' : 'async';
      },
      dirs: ['./src/modules', './src/pages'],
      exclude: ['**/*.ts'], // only load .vue as modules
    }),
    Layouts({
      layoutsDirs: './src/layouts/',
    }),
    AutoImport({
      imports: [
        'vue',
        'vue-router',
        '@vueuse/core',
        '@vueuse/math',
        'vue-i18n',
        'pinia',
      ],
      vueTemplate: true,
    }),
    VueI18nPlugin({
      runtimeOnly: true,
      compositionOnly: true,
      include: [
        fileURLToPath(
          new URL('./src/plugins/i18n/locales/**', import.meta.url)
        ),
      ],
    }),
    DefineOptions(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  optimizeDeps: {
    entries: ['./src/**/*.vue'],
  },
}));
