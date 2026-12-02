const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { verify } = require('../scripts/verify-reviewed-source.cjs');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

test('reviewed source rejects missing pins, changed locks and dirty checkouts', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'explorer-source-test-'));
  const checkout = path.join(root, 'checkout');
  fs.mkdirSync(checkout);
  const git = args => execFileSync('git', args, { cwd: checkout, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git(['init']);
  fs.writeFileSync(path.join(checkout, 'package-lock.json'), '{}');
  git(['add', 'package-lock.json']);
  git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'Synthetic fixture']);
  const pin = { source_commit: git(['rev-parse', 'HEAD']), lock_sha256: sha('{}') };
  const file = path.join(root, 'manifest.json');
  const save = data => fs.writeFileSync(file, JSON.stringify(data));
  save(pin); assert.equal(verify(file, checkout), pin.source_commit);
  for (const change of [{ source_commit: 'main' }, { lock_sha256: undefined }, { local_changes: true }]) {
    save({ ...pin, ...change }); assert.throws(() => verify(file));
  }
  save({ ...pin, source_commit: '0'.repeat(40) }); assert.throws(() => verify(file, checkout), /commit mismatch/);
  save({ ...pin, lock_sha256: '0'.repeat(64) }); assert.throws(() => verify(file, checkout), /lock mismatch/);
  save(pin);
  fs.appendFileSync(path.join(checkout, 'package-lock.json'), '\n');
  assert.throws(() => verify(file, checkout), /tracked modifications/);
});

for (const [name, script, env, output] of [
  ['widget', 'prepare-dora-widget.cjs', 'VOTA_WIDGET_DIST', 'public/widget'],
  ['pqcauth', 'prepare-pqcauth.cjs', 'PQCAUTH_DIST', 'src/pqc/generated'],
]) {
  test(`${name} asset preparation preserves prior output on tampering, missing files and invalid paths`, () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), `explorer-${name}-test-`));
    const source = path.join(root, 'input');
    fs.mkdirSync(source); fs.mkdirSync(path.join(root, 'scripts'));
    fs.mkdirSync(path.join(root, output), { recursive: true });
    fs.copyFileSync(path.join(__dirname, '../scripts', script), path.join(root, 'scripts', script));
    const saved = path.join(root, output, 'asset.js');
    fs.writeFileSync(saved, 'previous');
    fs.writeFileSync(path.join(source, 'asset.js'), 'reviewed');
    const manifest = path.join(root, `${name}-manifest.json`);
    const write = files => fs.writeFileSync(manifest, JSON.stringify({ files }));
    const run = () => execFileSync(process.execPath, [path.join(root, 'scripts', script)], {
      cwd: root, env: { ...process.env, [env]: source }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    for (const files of [
      { 'asset.js': sha('different') },
      { 'asset.js': sha('reviewed'), 'missing.js': sha('missing') },
      { '../asset.js': sha('reviewed') },
    ]) {
      write(files); assert.throws(run); assert.equal(fs.readFileSync(saved, 'utf8'), 'previous');
    }
    write({ 'asset.js': sha('reviewed') }); run();
    assert.equal(fs.readFileSync(saved, 'utf8'), 'reviewed');
  });
}
