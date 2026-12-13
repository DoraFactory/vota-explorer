// Fail closed before building a companion repository or installing its packages.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

function verify(manifestPath, checkout) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!/^[0-9a-f]{40}$/.test(manifest.source_commit || '')) throw Error('A full reviewed source commit is required');
  if (!/^[0-9a-f]{64}$/.test(manifest.lock_sha256 || '')) throw Error('A reviewed package-lock SHA-256 is required');
  if (manifest.local_changes) throw Error('Local changes must be committed and repinned before CI');
  if (checkout) {
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: checkout, encoding: 'utf8' }).trim();
    if (head !== manifest.source_commit) throw Error('Reviewed source commit mismatch');
    const changed = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: checkout, encoding: 'utf8' });
    if (changed.trim()) throw Error('Reviewed source checkout has tracked modifications');
    const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(checkout, 'package-lock.json'))).digest('hex');
    if (hash !== manifest.lock_sha256) throw Error('Reviewed dependency lock mismatch');
  }
  return manifest.source_commit;
}
module.exports = { verify };
if (require.main === module) console.log(verify(process.argv[2], process.argv[3]));
