const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { transformSync } = require('esbuild');
const { parse } = require('vue/compiler-sfc');

function walletMenu() {
  const component = readFileSync('src/layouts/components/NavBarWallet.vue', 'utf8');
  const source = parse(component).descriptor.scriptSetup.content;
  const code = transformSync(source + '\nexport { openAction };', { loader: 'ts', format: 'cjs' }).code;
  const wallet = { currentAddress: 'owner' };
  const chain = { endpoint: { address: 'rest' } };
  const dialog = { open(type) { this.type = type; } };
  const stores = {
    useWalletStore: () => wallet, useBlockchain: () => chain,
    useTxDialog: () => dialog, useBaseStore: () => ({}),
  };
  const frames = [];
  const toggles = [];
  let active;
  const document = {
    querySelector(selector) {
      if (selector !== 'ping-tx-dialog input#' + active) return null;
      return { click: () => toggles.push(active) };
    },
  };
  const mod = { exports: {} };
  const libs = { '@/stores': stores, vue: { ref: require('vue').ref, onMounted() {}, onUnmounted() {} } };
  new Function('module', 'require', 'document', 'requestAnimationFrame', code)(
    mod, name => libs[name], document, callback => frames.push(callback)
  );
  return { open: mod.exports.openAction, wallet, chain, toggles, render() {
    active = dialog.type;
    frames.splice(0).forEach(callback => callback());
  } };
}

test('wallet menu opens the selected form once after the widget updates its operation', () => {
  const menu = walletMenu();
  for (const action of ['delegate', 'send', 'delegate']) {
    menu.open(action);
    menu.render();
  }
  assert.deepEqual(menu.toggles, ['delegate', 'send', 'delegate']);
});

test('a late wallet menu action cannot open for another account, network or operation', () => {
  const menu = walletMenu();
  menu.open('send');
  menu.wallet.currentAddress = 'another';
  menu.render();
  menu.open('delegate');
  menu.chain.endpoint.address = 'another-rest';
  menu.render();
  menu.open('send');
  menu.open('delegate');
  menu.render();
  assert.deepEqual(menu.toggles, ['delegate']);
});
