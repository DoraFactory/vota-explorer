const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ts = require('typescript');

function loadSource(file) {
  const source = readFileSync(join(__dirname, '../src', file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const api = {};
  new Function('exports', 'require', outputText)(api, require);
  return api;
}

const { voteShares } = loadSource('components/explorer/voteShares.ts');
const { consensusPubkeyToHexAddress } = loadSource('libs/address.ts');

test('proposals show each share of the recorded votes including abstentions', () => {
  const tally = { yes: '120000000000000000000', no: '40000000000000000000',
    abstain: '30000000000000000000', no_with_veto: '10000000000000000000' };
  assert.deepEqual(voteShares(tally), [60, 20, 5, 15]);
});

test('missing, negative and empty tallies cannot produce percentages', () => {
  const empty = { yes: '0', no: '0', abstain: '0', no_with_veto: '0' };
  assert.equal(voteShares(), null);
  assert.equal(voteShares(empty), null);
  assert.equal(voteShares({ ...empty, yes: '20', no: '-1' }), null);
  assert.equal(voteShares({ ...empty, yes: '20', no: undefined }), null);
});

test('ML-DSA-65 and Ed25519 proposers match the block consensus address', () => {
  for (const [algorithm, size] of [['mldsa65', 1952], ['ed25519', 32]]) {
    const key = Buffer.alloc(size, 37);
    const expected = createHash('sha256').update(key).digest('hex').slice(0, 40).toUpperCase();
    assert.equal(consensusPubkeyToHexAddress({
      '@type': '/cosmos.crypto.' + algorithm + '.PubKey', key: key.toString('base64'),
    }), expected);
  }
  assert.equal(consensusPubkeyToHexAddress({ '@type': 'unknown', key: 'YWJj' }), '');
});

const { durationLabel } = loadSource('components/explorer/duration.ts');

test('network periods use localized whole units and keep the exact time', () => {
  assert.equal(durationLabel('1814400s', 'cn'), '21天');
  assert.equal(durationLabel('86400s', 'en'), '1 day');
  assert.equal(durationLabel('90000s', 'en'), '25 hours');
  assert.equal(durationLabel('40s', 'cn'), '40秒');
  assert.equal(durationLabel('0s', 'en'), '0 seconds');
  assert.equal(durationLabel('1.125s', 'en'), '1.125s');
  assert.equal(durationLabel(undefined, 'cn'), '—');
});

const { consensusKeyAlgorithm } = loadSource('libs/address.ts');

test('staking badges use the exact consensus key type for each validator', () => {
  for (const [type, name] of [
    ['/cosmos.crypto.ed25519.PubKey', 'Ed25519'],
    ['/cosmos.crypto.mldsa65.PubKey', 'ML-DSA-65'],
    ['/cosmos.crypto.secp256k1.PubKey', 'secp256k1'],
  ]) {
    assert.equal(consensusKeyAlgorithm({ '@type': type }), name);
  }
});

test('missing, unknown or unrelated key types never imply a consensus algorithm', () => {
  for (const key of [null, undefined, {}, { key: Buffer.alloc(32).toString('base64') },
    { '@type': '/other.crypto.ed25519.PubKey' }, { '@type': '/cosmos.crypto.mldsa65.PrivKey' },
    { algorithm: 'ML-DSA-65' }]) {
    assert.equal(consensusKeyAlgorithm(key), null);
  }
});
