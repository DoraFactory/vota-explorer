// Copy a reviewed source-built widget; never patch an unpinned CDN bundle.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const source = process.env.VOTA_WIDGET_DIST;
if (!source) throw new Error('Set VOTA_WIDGET_DIST to the reviewed widget dist directory');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../widget-manifest.json'), 'utf8'));
for (const [file, hash] of Object.entries(manifest.files)) {
  if (path.basename(file) !== file) throw new Error('Invalid widget filename');
  const bytes = fs.readFileSync(path.join(source, file));
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== hash) throw new Error(`Widget checksum mismatch: ${file}`);
}
const output = path.join(__dirname, '../public/widget');
fs.mkdirSync(output, { recursive: true });
for (const file of fs.readdirSync(output)) fs.rmSync(path.join(output, file), { recursive: true, force: true });
for (const file of Object.keys(manifest.files)) fs.copyFileSync(path.join(source, file), path.join(output, file));
