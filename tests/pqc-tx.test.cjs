const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { transformSync } = require('esbuild');

const mod = { exports: {} };
new Function(
  'module',
  'exports',
  transformSync(readFileSync('src/libs/pqcTx.ts', 'utf8'), { loader: 'ts', format: 'cjs' }).code
)(mod, mod.exports);

const { detectPqcTransaction } = mod.exports;

const b64OfBytes = (n) => Buffer.alloc(n, 7).toString('base64');

test('native ML-DSA-65 transaction is detected only when all signers use valid native ML-DSA-65 keys', () => {
  const nativeTx = {
    body: { messages: [{ '@type': '/cosmos.bank.v1beta1.MsgSend' }], extension_options: [] },
    auth_info: {
      signer_infos: [
        { public_key: { '@type': '/cosmos.crypto.mldsa65.PubKey', key: b64OfBytes(1952) }, sequence: '1' },
      ],
    },
    signatures: [b64OfBytes(3309)],
  };

  const info = detectPqcTransaction(nativeTx, { code: 0 });
  assert.deepEqual(info, {
    kind: 'native',
    theme: 'native',
    algorithm: 'ML-DSA-65',
    standard: 'NIST FIPS 204',
    pubkeyType: '/cosmos.crypto.mldsa65.PubKey',
    pubkeyBytes: 1952,
    sigBytes: 3309,
    signerCount: 1,
    confirmed: true,
  });

  // Failed native ML-DSA tx keeps algorithm identity but sets confirmed=false.
  assert.equal(detectPqcTransaction(nativeTx, { code: 11 }).confirmed, false);

  // Mixed secp256k1 + ML-DSA-65 multi-signer tx must NOT claim full native post-quantum.
  const mixed = {
    ...nativeTx,
    auth_info: {
      signer_infos: [
        ...nativeTx.auth_info.signer_infos,
        { public_key: { '@type': '/cosmos.crypto.secp256k1.PubKey', key: b64OfBytes(33) }, sequence: '0' },
      ],
    },
    signatures: [b64OfBytes(3309), b64OfBytes(64)],
  };
  assert.equal(detectPqcTransaction(mixed, { code: 0 }), null);

  // Wrong ML-DSA pubkey or signature length fails closed.
  assert.equal(detectPqcTransaction({
    ...nativeTx,
    auth_info: { signer_infos: [{ public_key: { '@type': '/cosmos.crypto.mldsa65.PubKey', key: b64OfBytes(33) } }] },
  }, { code: 0 }), null);
  assert.equal(detectPqcTransaction({ ...nativeTx, signatures: [b64OfBytes(64)] }, { code: 0 }), null);
});

test('PQCAuth hybrid ExtensionPQCAuth detects both ML-DSA-65 and SLH-DSA-SHA2-128s and ignores non-critical extensions', () => {
  const mkHybrid = (alg, sigSize, opts = {}) => ({
    body: {
      messages: [{ '@type': '/cosmos.bank.v1beta1.MsgSend' }],
      extension_options: opts.nonCritical ? [] : [{
        '@type': '/doravota.pqcauth.v1.ExtensionPQCAuth',
        format_version: 1,
        signatures: [{
          signer: 'dora1owner',
          // ProtoJSON may omit signer_index when 0
          ...(opts.omitIndex ? {} : { signer_index: 0 }),
          key_id: '2',
          algorithm: alg,
          policy_version: '3',
          signature: b64OfBytes(sigSize),
        }],
      }],
      non_critical_extension_options: opts.nonCritical ? [{
        '@type': '/doravota.pqcauth.v1.ExtensionPQCAuth',
        format_version: 1,
        signatures: [{ signer: 'dora1owner', signer_index: 0, key_id: '1', algorithm: alg, policy_version: '1', signature: b64OfBytes(sigSize) }],
      }] : [],
    },
    auth_info: {
      signer_infos: [{ public_key: { '@type': '/cosmos.crypto.secp256k1.PubKey', key: b64OfBytes(33) }, sequence: '5' }],
    },
    signatures: [b64OfBytes(64)],
  });

  const ml = detectPqcTransaction(mkHybrid('ALGORITHM_ML_DSA_65', 3309, { omitIndex: true }), { code: 0 });
  assert.deepEqual(ml, {
    kind: 'hybrid',
    theme: 'hybrid',
    algorithm: 'ML-DSA-65',
    algorithms: ['ML-DSA-65'],
    standard: 'NIST FIPS 204',
    keyId: '2',
    policyVersion: '3',
    sigBytes: 3309,
    signerCount: 1,
    confirmed: true,
  });

  const slh = detectPqcTransaction(mkHybrid('ALGORITHM_SLH_DSA_SHA2_128S', 7856), { code: 0 });
  assert.deepEqual(slh, {
    kind: 'hybrid',
    theme: 'hybrid',
    algorithm: 'SLH-DSA-SHA2-128s',
    algorithms: ['SLH-DSA-SHA2-128s'],
    standard: 'NIST FIPS 205',
    keyId: '2',
    policyVersion: '3',
    sigBytes: 7856,
    signerCount: 1,
    confirmed: true,
  });

  // Non-critical extension must never be trusted.
  assert.equal(detectPqcTransaction(mkHybrid('ALGORITHM_ML_DSA_65', 3309, { nonCritical: true }), { code: 0 }), null);

  // Mismatched signature size or partial multi-signer coverage fails closed.
  assert.equal(detectPqcTransaction(mkHybrid('ALGORITHM_SLH_DSA_SHA2_128S', 3309), { code: 0 }), null);
  const partialMulti = mkHybrid('ALGORITHM_ML_DSA_65', 3309);
  partialMulti.auth_info.signer_infos.push({ public_key: { '@type': '/cosmos.crypto.secp256k1.PubKey', key: b64OfBytes(33) } });
  assert.equal(detectPqcTransaction(partialMulti, { code: 0 }), null);
});

test('PQCAuth MsgRegisterKey and MsgRecoverKey detect key proofs without over-claiming failed txs', () => {
  const regTx = {
    body: {
      messages: [{
        '@type': '/doravota.pqcauth.v1.MsgRegisterKey',
        owner: 'dora1owner',
        expected_signing_key_id: '1',
        signing_algorithm: 'ALGORITHM_SLH_DSA_SHA2_128S',
        signing_public_key: b64OfBytes(32),
        signing_key_proof: b64OfBytes(7856),
        recovery_algorithm: 'ALGORITHM_ML_DSA_65',
        recovery_public_key: b64OfBytes(1952),
        recovery_key_proof: b64OfBytes(3309),
      }],
      extension_options: [],
    },
    auth_info: {
      signer_infos: [{ public_key: { '@type': '/cosmos.crypto.secp256k1.PubKey', key: b64OfBytes(33) } }],
    },
    signatures: [b64OfBytes(64)],
  };

  const reg = detectPqcTransaction(regTx, {
    code: 0,
    events: [{ type: 'pqc_register_key', attributes: [{ key: 'recovery_key_id', value: '2' }] }],
  });
  assert.deepEqual(reg, {
    kind: 'key-proof',
    theme: 'hybrid',
    proofType: 'register',
    signingAlgorithm: 'SLH-DSA-SHA2-128s',
    recoveryAlgorithm: 'ML-DSA-65',
    algorithm: 'SLH-DSA-SHA2-128s / ML-DSA-65',
    standard: 'NIST FIPS 205 / NIST FIPS 204',
    signingKeyId: '1',
    recoveryKeyId: '2',
    confirmed: true,
  });

  const recTx = {
    body: {
      messages: [{
        '@type': '/doravota.pqcauth.v1.MsgRecoverKey',
        owner: 'dora1owner',
        recovery_key_id: '2',
        recovery_signature: b64OfBytes(3309),
        expected_new_signing_key_id: '3',
        new_signing_algorithm: 'ALGORITHM_ML_DSA_65',
        new_signing_public_key: b64OfBytes(1952),
        new_signing_key_proof: b64OfBytes(3309),
      }],
      extension_options: [],
    },
    auth_info: {
      signer_infos: [{ public_key: { '@type': '/cosmos.crypto.secp256k1.PubKey', key: b64OfBytes(33) } }],
    },
    signatures: [b64OfBytes(64)],
  };

  const rec = detectPqcTransaction(recTx, { code: 5 });
  assert.equal(rec.kind, 'key-proof');
  assert.equal(rec.proofType, 'recover');
  assert.equal(rec.signingKeyId, '3');
  assert.equal(rec.recoveryKeyId, '2');
  assert.equal(rec.confirmed, false);
});

test('ordinary secp256k1 transactions return null', () => {
  const classic = {
    body: { messages: [{ '@type': '/cosmos.bank.v1beta1.MsgSend' }], extension_options: [] },
    auth_info: {
      signer_infos: [{ public_key: { '@type': '/cosmos.crypto.secp256k1.PubKey', key: b64OfBytes(33) } }],
    },
    signatures: [b64OfBytes(64)],
  };
  assert.equal(detectPqcTransaction(classic, { code: 0 }), null);
  assert.equal(detectPqcTransaction(null), null);
});
