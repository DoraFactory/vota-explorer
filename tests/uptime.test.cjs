const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { transformSync } = require('esbuild');
const mod = {exports:{}};
new Function('module','exports',transformSync(readFileSync('src/libs/uptime.ts','utf8'),
  {loader:'ts',format:'cjs'}).code)(mod,mod.exports);
const { signingWindow, commitSigners } = mod.exports;

test('only votes for the committed block mark the validator as signed', () => {
  const vote = (block_id_flag,validator_address) => ({block_id_flag,validator_address});
  const commit = {height:'82',signatures:[vote('BLOCK_ID_FLAG_COMMIT','A'),vote('BLOCK_ID_FLAG_NIL','B'),
    vote('BLOCK_ID_FLAG_ABSENT',''),vote(2,'C')]};
  assert.deepEqual([...commitSigners(commit,82)],['A','C']);
  assert.equal(commitSigners(commit,81),undefined);
  assert.equal(commitSigners({height:'82',signatures:[]},82),undefined);
  assert.equal(commitSigners({height:'82',signatures:[vote('unknown','A')]},82),undefined);
});

test('out-of-order responses, holes and duplicate heights retain their timeline positions', () => {
  const commits = new Map([[99,new Set(['A'])],[97,new Set(['C'])]]);
  const rows = signingWindow(99,commits);
  assert.equal(rows.length,50);
  assert.equal(rows[0].height,50);
  assert.equal(rows[48].signed,undefined);
  commits.set(98,new Set(['D']));
  commits.set(99,new Set(['B']));
  assert.deepEqual(signingWindow(100,commits).slice(-4).map(s=>s.signed?.values().next().value),['C','D','B',undefined]);
  assert.deepEqual(signingWindow(2,commits).map(s=>s.height),[1,2]);
});
