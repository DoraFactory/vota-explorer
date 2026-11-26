const fs = require('node:fs/promises');
const path = require('node:path');
const project = path.resolve(__dirname, '..');
const output = path.join(project, '.vercel/output');

async function main() {
  const config = require('../vercel.json');
  await fs.access(path.join(project, 'dist/index.html'));
  await fs.rm(output, { recursive: true, force: true });
  const fn = path.join(output, 'functions/api/pqc.func');
  await fs.mkdir(fn, { recursive: true });
  await fs.cp(path.join(project, 'dist'), path.join(output, 'static'), { recursive: true });
  await fs.copyFile(path.join(project, 'api/pqc.cjs'), path.join(fn, 'pqc.cjs'));
  await fs.writeFile(path.join(fn, '.vc-config.json'), JSON.stringify({
    runtime: 'nodejs24.x', handler: 'pqc.cjs', launcherType: 'Nodejs', maxDuration: 30,
  }));
  await fs.writeFile(path.join(output, 'config.json'), JSON.stringify({ version: 3, routes: config.routes }, null, 2));
}
main().catch(err => { console.error(err); process.exitCode = 1; });
