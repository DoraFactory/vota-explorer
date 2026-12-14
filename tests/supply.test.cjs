const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const mod = {exports:{}};
const code = buildSync({entryPoints:['src/libs/supply.ts'],bundle:true,
  platform:'node',write:false}).outputFiles[0].text;
new Function('module','exports',code)(mod,mod.exports);
const { supplyAmount, bondedShare } = mod.exports;

test('native supply scales 18 places and IBC vouchers retain the full integer', () => {
  assert.equal(supplyAmount('1638231714706834416686932605',true),'1,638,231,714.71');
  assert.equal(supplyAmount('1',true),'0.000000000000000001');
  assert.equal(supplyAmount('1',false),'1');
  assert.equal(supplyAmount('1000000000000000001',false),'1,000,000,000,000,000,001');
});
test('bonded percent rounds at basis points and rejects missing or inconsistent data', () => {
  assert.equal(bondedShare('20000','3613'),18.07);
  assert.equal(bondedShare('100','0'),0);
  assert.equal(bondedShare('100','100'),100);
  for (const [a,b] of [['0','0'],['100','101'],['-1','1'],['50',undefined]]) {
    assert.equal(bondedShare(a,b),undefined);
  }
});
