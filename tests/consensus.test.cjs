const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { transformSync } = require('esbuild');
const mod = {exports:{}};
new Function('module','exports',transformSync(readFileSync('src/libs/consensus.ts','utf8'),
  {loader:'ts',format:'cjs'}).code)(mod,mod.exports);
const {readConsensus} = mod.exports;
const empty = 'BA{2:__} 0/300 = 0.00';
const votes = [
  { round: 0, prevotes_bit_array: 'BA{2:x_} 91/300 = 0.30', precommits_bit_array: empty },
  { round: 1, prevotes_bit_array: empty, precommits_bit_array: empty },
];
test('future rounds cannot replace current power with zero or a rounded ratio', () => {
  const info = readConsensus({'height/round/step':'9007199254740993/0/4', height_vote_set:votes});
  assert.equal(info.height, '9007199254740993');
  assert.equal(info.votes[0].count, 1);
  assert.equal(info.votes[0].percent.toFixed(2), '30.33');
  assert.equal(info.votes[1].percent, 0);
  assert.equal(info.rows.length, 0);
});
test('vote flags follow consensus order and do not conflate precommit and prevote', () => {
  const state = {height:'42',round:0,step:5,votes,validators:{
    validators:[{address:'aa',voting_power:'91'},{address:'bb',voting_power:'209'}],proposer:{address:'bb'}}};
  const info = readConsensus(state);
  assert.equal(info.proposer, 'BB');
  assert.deepEqual(info.rows.map(r => r.received), [[true,false],[false,false]]);
  assert.equal(readConsensus({...state,round:1}).votes[0].count, 0);
  assert.throws(() => readConsensus({...state,round:2}));
  assert.throws(() => readConsensus({...state,validators:{validators:[]}}));
  assert.throws(() => readConsensus({...state,votes:[{...votes[0],prevotes_bit_array:'BA{2:xx} 305/300 = 1.02'}]}));
});
