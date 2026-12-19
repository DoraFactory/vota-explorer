// Pure on-chain Post-Quantum transaction classifier for Dora Vota Explorer.
// Inspects raw Cosmos tx fields strictly without extra RPC requests.

export const NATIVE_MLDSA65_PUBKEY_TYPE = '/cosmos.crypto.mldsa65.PubKey';
export const EXTENSION_PQCAUTH_TYPE = '/doravota.pqcauth.v1.ExtensionPQCAuth';
export const MSG_REGISTER_KEY_TYPE = '/doravota.pqcauth.v1.MsgRegisterKey';
export const MSG_RECOVER_KEY_TYPE = '/doravota.pqcauth.v1.MsgRecoverKey';

export interface PqcAlgorithmSpec {
  id: 'ML-DSA-65' | 'SLH-DSA-SHA2-128s';
  standard: 'NIST FIPS 204' | 'NIST FIPS 205';
  pubkeyBytes: number;
  sigBytes: number;
}

const ML_DSA_65 = {
  id: 'ML-DSA-65',
  standard: 'NIST FIPS 204',
  pubkeyBytes: 1952,
  sigBytes: 3309,
} as const satisfies PqcAlgorithmSpec;

const SLH_DSA_SHA2_128S = {
  id: 'SLH-DSA-SHA2-128s',
  standard: 'NIST FIPS 205',
  pubkeyBytes: 32,
  sigBytes: 7856,
} as const satisfies PqcAlgorithmSpec;

export function parsePqcAlgorithm(value: unknown): PqcAlgorithmSpec | null {
  if (value === 'ALGORITHM_ML_DSA_65' || value === 1 || value === '1') return ML_DSA_65;
  if (value === 'ALGORITHM_SLH_DSA_SHA2_128S' || value === 2 || value === '2') return SLH_DSA_SHA2_128S;
  return null;
}

export function base64ByteLength(value: unknown): number | null {
  if (typeof value !== 'string' || !value.length) return null;
  const clean = value.trim();
  if (!clean.length || clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return null;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return (clean.length / 4) * 3 - padding;
}

function parsePositiveId(value: unknown): string | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^[1-9][0-9]*$/.test(value)) return value;
  return null;
}

function parseSignerIndex(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value)) {
    const n = Number(value);
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

export interface NativePqcTxInfo {
  kind: 'native';
  theme: 'native';
  algorithm: 'ML-DSA-65';
  standard: 'NIST FIPS 204';
  pubkeyType: typeof NATIVE_MLDSA65_PUBKEY_TYPE;
  pubkeyBytes: number;
  sigBytes: number | null;
  signerCount: number;
  confirmed: boolean;
}

export interface HybridPqcTxInfo {
  kind: 'hybrid';
  theme: 'hybrid';
  algorithm: string;
  algorithms: Array<PqcAlgorithmSpec['id']>;
  standard: string;
  keyId: string;
  policyVersion: string;
  sigBytes: number;
  signerCount: number;
  confirmed: boolean;
}

export interface KeyProofPqcTxInfo {
  kind: 'key-proof';
  theme: 'hybrid';
  proofType: 'register' | 'recover';
  signingAlgorithm: PqcAlgorithmSpec['id'];
  recoveryAlgorithm: PqcAlgorithmSpec['id'] | null;
  algorithm: string;
  standard: string;
  signingKeyId: string | null;
  recoveryKeyId: string | null;
  confirmed: boolean;
}

export type PqcTxInfo = NativePqcTxInfo | HybridPqcTxInfo | KeyProofPqcTxInfo;

function findEventAttr(txResponse: any, eventType: string, key: string): string | null {
  const events = Array.isArray(txResponse?.events) ? txResponse.events : [];
  for (const ev of events) {
    if (ev?.type !== eventType || !Array.isArray(ev.attributes)) continue;
    for (const attr of ev.attributes) {
      if (attr?.key === key && typeof attr.value === 'string' && attr.value) return attr.value;
    }
  }
  return null;
}

function detectNativeMldsa(tx: any, confirmed: boolean): NativePqcTxInfo | null {
  const signers = tx?.auth_info?.signer_infos;
  if (!Array.isArray(signers) || signers.length === 0) return null;

  for (const info of signers) {
    const pub = info?.public_key;
    if (pub?.['@type'] !== NATIVE_MLDSA65_PUBKEY_TYPE) return null;
    if (pub.key !== undefined) {
      if (base64ByteLength(pub.key) !== ML_DSA_65.pubkeyBytes) return null;
    }
  }

  let sigBytes: number | null = null;
  if (Array.isArray(tx?.signatures) && tx.signatures.length > 0) {
    if (tx.signatures.length !== signers.length) return null;
    for (const sig of tx.signatures) {
      const len = base64ByteLength(sig);
      if (len !== ML_DSA_65.sigBytes) return null;
    }
    sigBytes = ML_DSA_65.sigBytes;
  }

  return {
    kind: 'native',
    theme: 'native',
    algorithm: ML_DSA_65.id,
    standard: ML_DSA_65.standard,
    pubkeyType: NATIVE_MLDSA65_PUBKEY_TYPE,
    pubkeyBytes: ML_DSA_65.pubkeyBytes,
    sigBytes,
    signerCount: signers.length,
    confirmed,
  };
}

function detectHybridPqcAuth(tx: any, confirmed: boolean): HybridPqcTxInfo | null {
  const extensions = tx?.body?.extension_options;
  if (!Array.isArray(extensions) || extensions.length === 0) return null;

  const pqcExts = extensions.filter((ext) => ext?.['@type'] === EXTENSION_PQCAUTH_TYPE);
  if (pqcExts.length !== 1) return null;

  const sigs = pqcExts[0]?.signatures;
  if (!Array.isArray(sigs) || sigs.length === 0) return null;

  const parsed: Array<{
    signerIndex: number;
    spec: PqcAlgorithmSpec;
    keyId: string;
    policyVersion: string;
    sigBytes: number;
  }> = [];
  const seenIndices = new Set<number>();

  for (const entry of sigs) {
    const spec = parsePqcAlgorithm(entry?.algorithm);
    const keyId = parsePositiveId(entry?.key_id);
    const policyVersion = parsePositiveId(entry?.policy_version);
    const signerIndex = parseSignerIndex(entry?.signer_index);
    const sigLen = base64ByteLength(entry?.signature);
    if (!spec || !keyId || !policyVersion || signerIndex === null || sigLen !== spec.sigBytes) return null;
    if (seenIndices.has(signerIndex)) return null;
    seenIndices.add(signerIndex);
    parsed.push({ signerIndex, spec, keyId, policyVersion, sigBytes: sigLen });
  }

  const signerInfos = tx?.auth_info?.signer_infos;
  if (Array.isArray(signerInfos) && signerInfos.length > 0) {
    if (parsed.length !== signerInfos.length) return null;
    for (let i = 0; i < signerInfos.length; i++) {
      if (!seenIndices.has(i)) return null;
    }
  }

  const algorithms = [...new Set(parsed.map((p) => p.spec.id))];
  const standards = [...new Set(parsed.map((p) => p.spec.standard))];
  const primary = parsed.find((p) => p.signerIndex === 0) || parsed[0];

  return {
    kind: 'hybrid',
    theme: 'hybrid',
    algorithm: algorithms.join(' + '),
    algorithms,
    standard: standards.join(' / '),
    keyId: primary.keyId,
    policyVersion: primary.policyVersion,
    sigBytes: primary.sigBytes,
    signerCount: parsed.length,
    confirmed,
  };
}

function detectPqcAuthKeyProof(tx: any, txResponse: any, confirmed: boolean): KeyProofPqcTxInfo | null {
  const messages = tx?.body?.messages;
  if (!Array.isArray(messages) || messages.length !== 1) return null;

  const msg = messages[0];
  if (msg?.['@type'] === MSG_REGISTER_KEY_TYPE) {
    const signSpec = parsePqcAlgorithm(msg.signing_algorithm);
    const recSpec = parsePqcAlgorithm(msg.recovery_algorithm);
    if (!signSpec || !recSpec) return null;
    if (base64ByteLength(msg.signing_public_key) !== signSpec.pubkeyBytes) return null;
    if (base64ByteLength(msg.signing_key_proof) !== signSpec.sigBytes) return null;
    if (base64ByteLength(msg.recovery_public_key) !== recSpec.pubkeyBytes) return null;
    if (base64ByteLength(msg.recovery_key_proof) !== recSpec.sigBytes) return null;

    const signingKeyId = parsePositiveId(msg.expected_signing_key_id)
      ?? parsePositiveId(findEventAttr(txResponse, 'pqc_register_key', 'signing_key_id'));
    const recoveryKeyId = parsePositiveId(findEventAttr(txResponse, 'pqc_register_key', 'recovery_key_id'));
    const algs = [...new Set([signSpec.id, recSpec.id])];
    const standards = [...new Set([signSpec.standard, recSpec.standard])];

    return {
      kind: 'key-proof',
      theme: 'hybrid',
      proofType: 'register',
      signingAlgorithm: signSpec.id,
      recoveryAlgorithm: recSpec.id,
      algorithm: algs.join(' / '),
      standard: standards.join(' / '),
      signingKeyId,
      recoveryKeyId,
      confirmed,
    };
  }

  if (msg?.['@type'] === MSG_RECOVER_KEY_TYPE) {
    const newSpec = parsePqcAlgorithm(msg.new_signing_algorithm);
    if (!newSpec) return null;
    if (base64ByteLength(msg.new_signing_public_key) !== newSpec.pubkeyBytes) return null;
    if (base64ByteLength(msg.new_signing_key_proof) !== newSpec.sigBytes) return null;
    const recSigLen = base64ByteLength(msg.recovery_signature);
    const recSpec = recSigLen === ML_DSA_65.sigBytes
      ? ML_DSA_65
      : recSigLen === SLH_DSA_SHA2_128S.sigBytes
        ? SLH_DSA_SHA2_128S
        : null;
    if (!recSpec) return null;

    const signingKeyId = parsePositiveId(msg.expected_new_signing_key_id)
      ?? parsePositiveId(findEventAttr(txResponse, 'pqc_recover_key', 'new_signing_key_id'));
    const recoveryKeyId = parsePositiveId(msg.recovery_key_id);
    const algs = [...new Set([newSpec.id, recSpec.id])];
    const standards = [...new Set([newSpec.standard, recSpec.standard])];

    return {
      kind: 'key-proof',
      theme: 'hybrid',
      proofType: 'recover',
      signingAlgorithm: newSpec.id,
      recoveryAlgorithm: recSpec.id,
      algorithm: algs.join(' / '),
      standard: standards.join(' / '),
      signingKeyId,
      recoveryKeyId,
      confirmed,
    };
  }

  return null;
}

export function detectPqcTransaction(tx: any, txResponse?: any): PqcTxInfo | null {
  if (!tx || typeof tx !== 'object') return null;
  const confirmed = txResponse?.code === 0;
  return (
    detectNativeMldsa(tx, confirmed) ||
    detectHybridPqcAuth(tx, confirmed) ||
    detectPqcAuthKeyProof(tx, txResponse, confirmed)
  );
}
