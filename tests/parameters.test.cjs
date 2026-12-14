const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const mod = {exports:{}};
const code = buildSync({entryPoints:['src/libs/parameterDisplay.ts'],bundle:true,
  platform:'node',write:false}).outputFiles[0].text;
new Function('module','exports',code)(mod,mod.exports);
const { parameterText, percentText } = mod.exports;

test('parameter values preserve fees and deposits without dumping coin JSON', () => {
  const format = (key,value) => parameterText(key,value,'en');
  assert.equal(format('key_rotation_fee',{amount:'1000000',denom:'peaka'}),'1,000,000 peaka');
  assert.equal(format('min_deposit',[{amount:'100000000000000000000001',denom:'peaka'}]),'100,000.000000000000000001 DORA');
  assert.equal(format('min_deposit',[{amount:'1000000000000000001',denom:'uother'}]),'1,000,000,000,000,000,001 uother');
});

test('only ratio fields become percentages and durations retain exact units', () => {
  assert.equal(percentText('0.000500000000000000'),'0.05%');
  assert.equal(percentText('1.000000000000000000'),'100%');
  assert.equal(parameterText('quorum','0.334000000000000000','en'),'33.4%');
  assert.equal(parameterText('version','0.39.0','en'),'0.39.0');
  assert.equal(parameterText('voting_period','82800s','en'),'23 hours');
  assert.equal(parameterText('unbonding_time','1814400s','zh-CN'),'21天');
  assert.equal(parameterText('voting_period','3661s','en'),'3,661 seconds');
});
