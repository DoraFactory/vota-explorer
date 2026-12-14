const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { transformSync } = require('esbuild');
const vue = require('vue');

function feed(stores, metadata) {
  const source = readFileSync('src/components/explorer/useBlockFeed.ts', 'utf8');
  const mod = { exports: {} };
  const libs = { vue, '@/stores': stores, '@/libs/blockFeed': { recentMetadata: metadata, initialBlocks: async () => undefined } };
  const code = transformSync(source, { loader: 'ts', format: 'cjs' }).code;
  new Function('module', 'exports', 'require', code)(mod, mod.exports, (id) => libs[id]);
  return mod.exports.useBlockFeed;
}

test('leaving the overview cancels its RPC without breaking Vue disposal or later effects', async () => {
  const chain = vue.reactive({
    endpoint: { address: 'rest' },
    current: { endpoints: { rpc: [{ address: 'https://rpc.example' }] } },
  });
  const base = vue.reactive({ currentChainId: '', recents: [] });
  const signals = [];
  const useFeed = feed({ useBlockchain: () => chain, useBaseStore: () => base }, (_, signal) => {
    signals.push(signal);
    return new Promise((resolve) => signal.addEventListener('abort', () => resolve([])));
  });
  for (let i = 0; i < 2; i++) {
    let cleaned = false;
    const renderer = vue.createRenderer({
      insert() {},
      remove() {},
      createElement: () => ({}),
      parentNode: () => null,
      nextSibling: () => null,
    });
    const app = renderer.createApp({
      setup() {
        useFeed();
        vue.watchEffect((onCleanup) =>
          onCleanup(() => {
            cleaned = true;
          })
        );
        return () => vue.h('div');
      },
    });
    app.mount({});
    await vue.nextTick();
    if (i === 1) {
      chain.endpoint.address += '2';
      await vue.nextTick();
      await vue.nextTick();
      assert.equal(signals.at(-2).aborted, true);
    }
    assert.equal(signals.at(-1).aborted, false);
    app.unmount();
    assert.equal(signals.at(-1).aborted, true);
    assert.equal(cleaned, true);
  }
});
