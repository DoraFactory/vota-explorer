const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const source = process.env.PQCAUTH_DIST;
if (!source) throw Error('Set PQCAUTH_DIST to the reviewed pqcauth-client apps/portal/dist directory');
const manifest = require('../pqcauth-manifest.json');
const output = path.join(__dirname, '../src/pqc/generated');
for (const [file, hash] of Object.entries(manifest.files)) {
  if (path.basename(file) !== file) throw Error('Invalid PQC asset name');
  const bytes = fs.readFileSync(path.join(source, file));
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== hash) throw Error(`PQC checksum mismatch: ${file}`);
}
fs.mkdirSync(output, {recursive: true});
for (const file of Object.keys(manifest.files)) fs.copyFileSync(path.join(source, file), path.join(output, file));
