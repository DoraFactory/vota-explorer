// Update the reviewed SDK input when preparing an Explorer PR.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const manifestPath = path.join(root, 'pqcauth-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const revision = process.argv[2];
if (!/^[a-f0-9]{40}$/.test(revision || '')) throw Error('Pass the full reviewed pqcauth-client commit SHA');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vota-pqc-sdk-'));
const run = (cmd, args) => execFileSync(cmd, args, { cwd: tmp, stdio: 'inherit' });
try {
  run('git', ['init', '--quiet']);
  run('git', ['fetch', '--quiet', '--depth=1', manifest.source_repository, revision]);
  run('git', ['checkout', '--quiet', '--detach', revision]);
  run('npm', ['ci', '--ignore-scripts']);
  run('npm', ['run', 'build', '-w', '@dorafactory/pqcauth-portal']);
  const files = ['explorer.js', 'explorer.d.ts'].map(name =>
    [name, fs.readFileSync(path.join(tmp, 'apps/portal/dist', name))]);
  for (const [name, bytes] of files) {
    fs.writeFileSync(path.join(root, 'vendor/pqcauth', name), bytes);
    manifest.files[name] = createHash('sha256').update(bytes).digest('hex');
  }
  manifest.source_commit = revision;
  manifest.lock_sha256 = createHash('sha256').update(fs.readFileSync(path.join(tmp, 'package-lock.json'))).digest('hex');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
