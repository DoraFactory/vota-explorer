const fs = require('node:fs/promises');
const path = require('node:path');
const project = path.resolve(__dirname, '..');
const output = path.join(project, '.vercel/output');

async function main() {
  const config = require('../vercel.json');
  await fs.access(path.join(project, 'dist/index.html'));
  await fs.rm(output, { recursive: true, force: true });
  await fs.cp(path.join(project, 'dist'), path.join(output, 'static'), { recursive: true });
  for (const [name, maxDuration] of [['pqc', 30], ['delegators', 120], ['wallet', 20], ['dora-price', 10], ['dora-week', 10], ['home-blocks', 5], ['ibc-relayers', 30]]) {
    const fn = path.join(output, 'functions/api', name + '.func');
    const handler = name + '.cjs';
    await fs.mkdir(fn, { recursive: true });
    await fs.copyFile(path.join(project, 'api', handler), path.join(fn, handler));
    await fs.writeFile(path.join(fn, '.vc-config.json'), JSON.stringify({
      runtime: 'nodejs24.x', handler, launcherType: 'Nodejs', maxDuration,
      ...(name === 'home-blocks' ? { regions: ['sin1'] } : {}),
    }));
  }
  await fs.writeFile(path.join(output, 'config.json'), JSON.stringify({ version: 3, routes: config.routes }, null, 2));
}
main().catch(err => { console.error(err); process.exitCode = 1; });
