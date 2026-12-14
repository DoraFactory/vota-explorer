const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../scripts/social-meta.ts'), 'utf8');
const api = {};
new Function('exports', ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(api);

for (const [network, origin] of [
  ['Mainnet', 'https://vota-explorer.dorafactory.org'],
  ['Testnet', 'https://vota-testnet-explorer.dorafactory.org'],
]) {
  test(network + ' serves a matching Open Graph and X image', () => {
    const meta = Object.fromEntries(api.socialMeta(network === 'Mainnet').map(({attrs}) =>
      [attrs.property || attrs.name, attrs.content]));
    assert.equal(meta['og:url'], origin + '/');
    assert.equal(meta['twitter:card'], 'summary_large_image');
    assert.ok(meta['og:title'].includes(network));
    for (const key of ['title', 'description', 'image', 'image:alt']) {
      assert.ok(meta['og:' + key]);
      assert.equal(meta['og:' + key], meta['twitter:' + key]);
    }
    const image = new URL(meta['og:image']);
    assert.equal(image.origin, origin);
    assert.ok(image.pathname.includes(network.toLowerCase()));
    const png = fs.readFileSync(path.join(__dirname, '../public', image.pathname));
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), Number(meta['og:image:width']));
    assert.equal(png.readUInt32BE(20), Number(meta['og:image:height']));
  });
}
