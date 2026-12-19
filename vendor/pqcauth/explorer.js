// ../../node_modules/@noble/hashes/utils.js
function isBytes(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
}
var atitle = (title) => title ? `"${title}" ` : "";
function anumber(n, title = "") {
  if (typeof n !== "number")
    throw new TypeError(atitle(title) + "expected number, got " + typeof n);
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
  return n;
}
function abool(value, title = "") {
  if (typeof value !== "boolean")
    throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
  return value;
}
function abytes(value, length, title = "") {
  if (isBytes(value) && (length === void 0 || value.length === length))
    return value;
  if (length !== void 0)
    anumber(length, "length");
  const bytes2 = isBytes(value);
  const ofLen = length !== void 0 ? ` of length ${length}` : "";
  const got = bytes2 ? `length=${value.length}` : `type=${typeof value}`;
  const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
  if (!bytes2)
    throw new TypeError(message);
  throw new RangeError(message);
}
function ahash(h) {
  if (typeof h !== "function" || typeof h.create !== "function")
    throw new TypeError("expected hash wrapped by utils.createHasher");
  anumber(h.outputLen);
  anumber(h.blockLen);
  if (h.outputLen < 1 || h.blockLen < 1)
    throw new Error("hash blockLen / outputLen must be >= 1");
}
var aobject = (value, label) => {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError((label === "object" ? "" : `"${label}" `) + "expected object, got type=" + typeof value);
};
var aopts = (value, label) => {
  aobject(value, label);
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null)
    throw new TypeError(`"${label}" expected plain object`);
  if (Object.hasOwn(value, "__proto__"))
    throw new TypeError(`"${label}.__proto__" is not allowed`);
};
function aexists(instance, checkFinished = true) {
  if (instance.destroyed)
    throw new Error("hash was destroyed");
  if (checkFinished && instance.finished)
    throw new Error("digest() was already called");
}
function aoutput(out, instance) {
  abytes(out, void 0, "output");
  const min = instance.outputLen;
  if (!(out.length >= min)) {
    throw new RangeError('"output" expected length >= ' + min);
  }
}
function u32(arr) {
  return new Uint32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
}
function clean(...arrays) {
  for (let i = 0; i < arrays.length; i++) {
    arrays[i].fill(0);
  }
}
function createView(arr) {
  return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
}
function rotr(word, shift) {
  return word << 32 - shift | word >>> shift;
}
function rotl(word, shift) {
  return word << shift | word >>> 32 - shift >>> 0;
}
var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
function byteSwap(word) {
  return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
}
function byteSwap32(arr) {
  for (let i = 0; i < arr.length; i++) {
    arr[i] = byteSwap(arr[i]);
  }
  return arr;
}
var swap32IfBE = isLE ? (u) => u : byteSwap32;
var hasHexBuiltin = /* @__PURE__ */ (() => (
  // @ts-ignore
  typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
))();
var hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
function bytesToHex(bytes2) {
  abytes(bytes2);
  if (hasHexBuiltin)
    return bytes2.toHex();
  let hex2 = "";
  for (let i = 0; i < bytes2.length; i++) {
    hex2 += hexes[bytes2[i]];
  }
  return hex2;
}
function asciiToBase16(ch) {
  return ch >= 48 && ch <= 57 ? ch - 48 : ch >= 65 && ch <= 70 ? ch - (65 - 10) : ch >= 97 && ch <= 102 ? ch - (97 - 10) : void 0;
}
function hexToBytes(hex2) {
  if (typeof hex2 !== "string")
    throw new TypeError("hex string expected, got " + typeof hex2);
  if (hasHexBuiltin) {
    try {
      return Uint8Array.fromHex(hex2);
    } catch (error) {
      if (error instanceof SyntaxError)
        throw new RangeError(error.message);
      throw error;
    }
  }
  const hl = hex2.length;
  const al = hl / 2;
  if (hl % 2)
    throw new RangeError("hex string expected, got unpadded hex of length " + hl);
  const array = new Uint8Array(al);
  for (let ai = 0, hi = 0; ai < al; ai++, hi += 2) {
    const n1 = asciiToBase16(hex2.charCodeAt(hi));
    const n2 = asciiToBase16(hex2.charCodeAt(hi + 1));
    if (n1 === void 0 || n2 === void 0) {
      const char = hex2[hi] + hex2[hi + 1];
      throw new RangeError('hex string expected, got non-hex character "' + char + '" at index ' + hi);
    }
    array[ai] = n1 * 16 + n2;
  }
  return array;
}
function concatBytes(...arrays) {
  let sum = 0;
  for (let i = 0; i < arrays.length; i++) {
    const a = arrays[i];
    abytes(a);
    sum += a.length;
  }
  const res = new Uint8Array(sum);
  for (let i = 0, pad = 0; i < arrays.length; i++) {
    const a = arrays[i];
    res.set(a, pad);
    pad += a.length;
  }
  return res;
}
function checkOpts(defaults, opts, title = "opts") {
  aopts(defaults, "defaults");
  if (opts !== void 0)
    aopts(opts, title);
  const merged = Object.assign(/* @__PURE__ */ Object.create(null), defaults, opts);
  return merged;
}
function createHasher(hashCons, info = {}) {
  if (typeof hashCons !== "function")
    throw new TypeError('"hashCons" expected function, got type=' + typeof hashCons);
  info = checkOpts({}, info, "info");
  const hashC = (msg, opts) => hashCons(opts).update(msg).digest();
  const tmp = hashCons(void 0);
  hashC.outputLen = tmp.outputLen;
  hashC.blockLen = tmp.blockLen;
  hashC.canXOF = tmp.canXOF;
  hashC.create = (opts) => hashCons(opts);
  Object.assign(hashC, info);
  return Object.freeze(hashC);
}
function randomBytes(bytesLength = 32) {
  anumber(bytesLength, "bytesLength");
  const cr = typeof globalThis === "object" ? globalThis.crypto : null;
  if (typeof cr?.getRandomValues !== "function")
    throw new Error("crypto.getRandomValues must be defined");
  if (bytesLength > 65536)
    throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
  return cr.getRandomValues(new Uint8Array(bytesLength));
}
var oidNist = (suffix) => ({
  // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
  // Larger suffix values would need base-128 OID encoding and a different length byte.
  oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
});

// ../../node_modules/@noble/curves/utils.js
function aarray(item, title, inner = () => {
}) {
  if (!Array.isArray(item))
    throw new TypeError(`"${title}" expected array, got type=${typeof item}`);
  for (let i = 0; i < item.length; i++)
    inner(item[i], `${title}[${i}]`);
  return item;
}
var abytes2 = (value, length, title) => abytes(value, length, title);
var anumber2 = anumber;
function astring(value, title = "") {
  if (typeof value !== "string") {
    const prefix = title && `"${title}" `;
    throw new TypeError(prefix + "expected string, got type=" + typeof value);
  }
  return value;
}
function aobject2(value, title = "object") {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(title === "object" ? "expected valid options object" : `"${title}" expected object, got type=${typeof value}`);
  return value;
}
function afunction(value, title) {
  if (typeof value !== "function")
    throw new TypeError(`"${title}" is invalid: expected function, got ${typeof value}`);
  return value;
}
var bytesToHex2 = bytesToHex;
var concatBytes2 = (...arrays) => concatBytes(...arrays);
var hexToBytes2 = (hex2) => hexToBytes(hex2);
var isBytes2 = isBytes;
var randomBytes2 = (bytesLength) => randomBytes(bytesLength);
var _0n = /* @__PURE__ */ BigInt(0);
var _1n = /* @__PURE__ */ BigInt(1);
var atitle2 = (title) => title ? `"${title}" ` : "";
function abool2(value, title = "") {
  if (typeof value !== "boolean")
    throw new TypeError(atitle2(title) + "expected boolean, got type=" + typeof value);
  return value;
}
function abignumber(n) {
  if (typeof n === "bigint") {
    if (!isPosBig(n))
      throw new RangeError("positive bigint expected, got " + n);
  } else
    anumber2(n);
  return n;
}
function asafenumber(value, title = "") {
  if (typeof value !== "number") {
    const prefix = title && `"${title}" `;
    throw new TypeError(prefix + "expected number, got type=" + typeof value);
  }
  if (!Number.isSafeInteger(value)) {
    const prefix = title && `"${title}" `;
    throw new RangeError(prefix + "expected safe integer, got " + value);
  }
}
function numberToHexUnpadded(num) {
  const hex2 = abignumber(num).toString(16);
  return hex2.length & 1 ? "0" + hex2 : hex2;
}
function hexToNumber(hex2) {
  if (typeof hex2 !== "string")
    throw new TypeError("hex string expected, got " + typeof hex2);
  return hex2 === "" ? _0n : BigInt("0x" + hex2);
}
function bytesToNumberBE(bytes2) {
  return hexToNumber(bytesToHex(bytes2));
}
function bytesToNumberLE(bytes2) {
  return hexToNumber(bytesToHex(copyBytes(abytes(bytes2)).reverse()));
}
function numberToBytesBE(n, len) {
  anumber(len);
  if (len === 0)
    throw new Error("zero output length is invalid");
  n = abignumber(n);
  const expectedLen = len * 2;
  const hex2 = n.toString(16);
  if (hex2.length > expectedLen)
    throw new RangeError("number is too large");
  return hexToBytes(hex2.padStart(expectedLen, "0"));
}
function numberToBytesLE(n, len) {
  return numberToBytesBE(n, len).reverse();
}
function copyBytes(bytes2) {
  return Uint8Array.from(abytes2(bytes2));
}
function isPosBig(n) {
  return typeof n === "bigint" && _0n <= n;
}
function inRange(n, min, max) {
  return isPosBig(n) && isPosBig(min) && isPosBig(max) && min <= n && n < max;
}
function aInRange(title, n, min, max) {
  if (!inRange(n, min, max))
    throw new RangeError("expected valid " + title + ": " + min + " <= n < " + max + ", got " + n);
}
function bitLen(n) {
  if (n < _0n)
    throw new Error("expected non-negative bigint, got " + n);
  return n === _0n ? 0 : n.toString(2).length;
}
var bitMask = (n) => {
  asafenumber(n, "n");
  return (_1n << BigInt(n)) - _1n;
};
function createHmacDrbg(hashLen, qByteLen, hmacFn) {
  anumber(hashLen, "hashLen");
  anumber(qByteLen, "qByteLen");
  if (typeof hmacFn !== "function")
    throw new TypeError("hmacFn must be a function");
  const u8n = (len) => new Uint8Array(len);
  const NULL = Uint8Array.of();
  const byte0 = Uint8Array.of(0);
  const byte1 = Uint8Array.of(1);
  const _maxDrbgIters = 1e3;
  let v = u8n(hashLen);
  let k = u8n(hashLen);
  let i = 0;
  const reset = () => {
    v.fill(1);
    k.fill(0);
    i = 0;
  };
  const h = (...msgs) => hmacFn(k, concatBytes2(v, ...msgs));
  const reseed = (seed = NULL) => {
    k = h(byte0, seed);
    v = h();
    if (seed.length === 0)
      return;
    k = h(byte1, seed);
    v = h();
  };
  const gen2 = () => {
    if (i++ >= _maxDrbgIters)
      throw new Error("drbg: tried max amount of iterations");
    let len = 0;
    const out = [];
    while (len < qByteLen) {
      v = h();
      const sl = v.slice();
      out.push(sl);
      len += v.length;
    }
    return concatBytes2(...out);
  };
  const genUntil = (seed, pred) => {
    reset();
    reseed(seed);
    let res = void 0;
    while ((res = pred(gen2())) === void 0)
      reseed();
    reset();
    return res;
  };
  return genUntil;
}
function validateObject(object, fields2 = {}, optFields = {}, title = "object") {
  aobject2(object, title);
  aobject2(fields2, "fields");
  aobject2(optFields, "optFields");
  function checkField(fieldName, expectedType, isOpt) {
    const label = title === "object" ? `param "${String(fieldName)}"` : `"${title}.${String(fieldName)}"`;
    const val = object[fieldName];
    if (!Object.hasOwn(object, fieldName) && (isOpt ? val !== void 0 : expectedType !== "function")) {
      throw new TypeError(`${label} is invalid: expected own property`);
    }
    if (isOpt && val === void 0)
      return;
    const current = typeof val;
    if (current !== expectedType || val === null)
      throw new TypeError(`${label} is invalid: expected ${expectedType}, got ${current}`);
  }
  const iter = (f, isOpt) => Object.entries(f).forEach(([k, v]) => checkField(k, v, isOpt));
  iter(fields2, false);
  iter(optFields, true);
}

// ../../node_modules/@noble/curves/abstract/modular.js
var _0n2 = /* @__PURE__ */ BigInt(0);
var _1n2 = /* @__PURE__ */ BigInt(1);
var _2n = /* @__PURE__ */ BigInt(2);
var _3n = /* @__PURE__ */ BigInt(3);
var _4n = /* @__PURE__ */ BigInt(4);
var _5n = /* @__PURE__ */ BigInt(5);
var _7n = /* @__PURE__ */ BigInt(7);
var _8n = /* @__PURE__ */ BigInt(8);
var _9n = /* @__PURE__ */ BigInt(9);
var _15n = /* @__PURE__ */ BigInt(15);
var _16n = /* @__PURE__ */ BigInt(16);
var POW_WINDOWED_MIN = /* @__PURE__ */ BigInt("0x10000000000000000");
function mod(a, b) {
  if (b <= _0n2)
    throw new Error("mod: expected positive modulus, got " + b);
  const result = a % b;
  return result >= _0n2 ? result : b + result;
}
function pow(num, power, modulo2) {
  if (modulo2 <= _1n2)
    throw new Error("pow: expected modulus > 1, got " + modulo2);
  if (typeof power !== "bigint")
    throw new TypeError("invalid exponent: expected bigint, got " + typeof power);
  if (power < _0n2)
    throw new Error("invalid exponent, negatives unsupported");
  if (power === _0n2)
    return _1n2;
  if (power === _1n2)
    return num;
  let d = num % modulo2;
  if (d < _0n2)
    d += modulo2;
  if (power < POW_WINDOWED_MIN) {
    let p2 = _1n2;
    while (power > _0n2) {
      if (power & _1n2)
        p2 = p2 * d % modulo2;
      d = d * d % modulo2;
      power >>= _1n2;
    }
    return p2;
  }
  const digits = [];
  while (power > _0n2) {
    digits.push(Number(power & _15n));
    power >>= _4n;
  }
  const table = new Array(16);
  table[0] = _1n2;
  table[1] = d;
  for (let i = 2; i < 16; i++)
    table[i] = table[i - 1] * d % modulo2;
  let p = table[digits[digits.length - 1]];
  for (let w = digits.length - 2; w >= 0; w--) {
    p = p * p % modulo2;
    p = p * p % modulo2;
    p = p * p % modulo2;
    p = p * p % modulo2;
    const digit = digits[w];
    if (digit !== 0)
      p = p * table[digit] % modulo2;
  }
  return p;
}
function pow2(x, power, modulo2) {
  if (modulo2 <= _1n2)
    throw new Error("pow2: expected modulus > 1, got " + modulo2);
  if (power < _0n2)
    throw new Error("pow2: expected non-negative exponent, got " + power);
  let res = x;
  while (power-- > _0n2) {
    res *= res;
    res %= modulo2;
  }
  return res;
}
function invert(number2, modulo2) {
  if (number2 === _0n2)
    throw new Error("invert: expected non-zero number");
  if (modulo2 <= _1n2)
    throw new Error("invert: expected modulus > 1, got " + modulo2);
  let a = mod(number2, modulo2);
  let b = modulo2;
  let x = _0n2, u = _1n2;
  while (a !== _0n2) {
    const q = b / a;
    const r = b - a * q;
    const m = x - u * q;
    b = a, a = r, x = u, u = m;
  }
  const gcd = b;
  if (gcd !== _1n2)
    throw new Error("invert: does not exist");
  return mod(x, modulo2);
}
function invertCt(a, prime) {
  if (prime <= _1n2)
    throw new Error("invertCt: expected prime modulus > 1, got " + prime);
  const an = mod(a, prime);
  if (an === _0n2)
    throw new Error("invertCt: expected non-zero number");
  const inverse = pow(an, prime - _2n, prime);
  if (mod(an * inverse, prime) !== _1n2)
    throw new Error("invertCt: does not exist");
  return inverse;
}
function assertIsSquare(Fp, root, n) {
  const F2 = Fp;
  if (!F2.eql(F2.sqr(root), n))
    throw new Error("Cannot find square root");
}
function aoddModulus(order, fnName) {
  if ((order & _1n2) === _0n2)
    throw new Error(fnName + ": expected odd modulus, got " + order);
}
function sqrt3mod4(Fp, n) {
  const F2 = Fp;
  const p1div4 = (F2.ORDER + _1n2) / _4n;
  const root = F2.pow(n, p1div4);
  assertIsSquare(F2, root, n);
  return root;
}
function sqrt5mod8(Fp, n) {
  const F2 = Fp;
  const p5div8 = (F2.ORDER - _5n) / _8n;
  const n2 = F2.mul(n, _2n);
  const v = F2.pow(n2, p5div8);
  const nv = F2.mul(n, v);
  const i = F2.mul(F2.mul(nv, _2n), v);
  const root = F2.mul(nv, F2.sub(i, F2.ONE));
  assertIsSquare(F2, root, n);
  return root;
}
function sqrt9mod16(P) {
  const Fp_ = Field(P);
  const tn = tonelliShanks(P);
  const c1 = tn(Fp_, Fp_.neg(Fp_.ONE));
  const c2 = tn(Fp_, c1);
  const c3 = tn(Fp_, Fp_.neg(c1));
  const c4 = (P + _7n) / _16n;
  return ((Fp, n) => {
    const F2 = Fp;
    let tv1 = F2.pow(n, c4);
    let tv2 = F2.mul(tv1, c1);
    const tv3 = F2.mul(tv1, c2);
    const tv4 = F2.mul(tv1, c3);
    const e1 = F2.eql(F2.sqr(tv2), n);
    const e2 = F2.eql(F2.sqr(tv3), n);
    tv1 = F2.cmov(tv1, tv2, e1);
    tv2 = F2.cmov(tv4, tv3, e2);
    const e3 = F2.eql(F2.sqr(tv2), n);
    const root = F2.cmov(tv1, tv2, e3);
    assertIsSquare(F2, root, n);
    return root;
  });
}
function tonelliShanks(P) {
  if (P < _3n)
    throw new Error("sqrt is not defined for small field");
  aoddModulus(P, "tonelliShanks");
  let Q3 = P - _1n2;
  let S2 = 0;
  while (Q3 % _2n === _0n2) {
    Q3 /= _2n;
    S2++;
  }
  let Z = _2n;
  const _Fp = Field(P);
  while (FpLegendre(_Fp, Z) === 1) {
    if (Z++ > 1e3)
      throw new Error("Cannot find square root: probably non-prime P");
  }
  if (S2 === 1)
    return sqrt3mod4;
  let cc = _Fp.pow(Z, Q3);
  const Q1div2 = (Q3 + _1n2) / _2n;
  return function tonelliSlow(Fp, n) {
    const F2 = Fp;
    if (F2.is0(n))
      return n;
    if (FpLegendre(F2, n) !== 1)
      throw new Error("Cannot find square root");
    let M = S2;
    let c = F2.mul(F2.ONE, cc);
    let t = F2.pow(n, Q3);
    let R = F2.pow(n, Q1div2);
    while (!F2.eql(t, F2.ONE)) {
      if (F2.is0(t))
        throw new Error("Cannot find square root: probably non-prime P");
      let i = 1;
      let t_tmp = F2.sqr(t);
      while (!F2.eql(t_tmp, F2.ONE)) {
        i++;
        t_tmp = F2.sqr(t_tmp);
        if (i === M)
          throw new Error("Cannot find square root");
      }
      const exponent = _1n2 << BigInt(M - i - 1);
      const b = F2.pow(c, exponent);
      M = i;
      c = F2.sqr(b);
      t = F2.mul(t, c);
      R = F2.mul(R, b);
    }
    return R;
  };
}
function FpSqrt(P) {
  aoddModulus(P, "Fp.sqrt");
  if (P % _4n === _3n)
    return sqrt3mod4;
  if (P % _8n === _5n)
    return sqrt5mod8;
  if (P % _16n === _9n)
    return sqrt9mod16(P);
  return tonelliShanks(P);
}
var FIELD_FIELDS = [
  "create",
  "isValid",
  "is0",
  "neg",
  "inv",
  "sqrt",
  "sqr",
  "eql",
  "add",
  "sub",
  "mul",
  "pow",
  "div",
  "addN",
  "subN",
  "mulN",
  "sqrN"
];
function validateField(field) {
  aobject2(field, "field");
  if (typeof field.ORDER !== "bigint")
    throw new TypeError('param "ORDER" is invalid: expected bigint, got ' + typeof field.ORDER);
  asafenumber(field.BYTES, "BYTES");
  asafenumber(field.BITS, "BITS");
  for (const name of FIELD_FIELDS)
    afunction(field[name], "field." + name);
  if (field.BYTES < 1 || field.BITS < 1)
    throw new Error("invalid field: expected BYTES/BITS > 0");
  if (field.ORDER <= _1n2)
    throw new Error("invalid field: expected ORDER > 1, got " + field.ORDER);
  return field;
}
function FpInvertBatch(Fp, nums, passZero = false) {
  validateField(Fp);
  aarray(nums, "nums");
  abool2(passZero, "passZero");
  const F2 = Fp;
  const inverted = new Array(nums.length).fill(passZero ? F2.ZERO : void 0);
  const multipliedAcc = nums.reduce((acc, num, i) => {
    if (F2.is0(num))
      return acc;
    inverted[i] = acc;
    return F2.mul(acc, num);
  }, F2.ONE);
  const invertedAcc = F2.inv(multipliedAcc);
  nums.reduceRight((acc, num, i) => {
    if (F2.is0(num))
      return acc;
    inverted[i] = F2.mul(acc, inverted[i]);
    return F2.mul(acc, num);
  }, invertedAcc);
  return inverted;
}
function FpLegendre(Fp, n) {
  validateField(Fp);
  const F2 = Fp;
  aoddModulus(F2.ORDER, "FpLegendre");
  const p1mod2 = (F2.ORDER - _1n2) / _2n;
  const powered = F2.pow(n, p1mod2);
  const yes = F2.eql(powered, F2.ONE);
  const zero = F2.eql(powered, F2.ZERO);
  const no = F2.eql(powered, F2.neg(F2.ONE));
  if (!yes && !zero && !no)
    throw new Error("invalid Legendre symbol result");
  return yes ? 1 : zero ? 0 : -1;
}
function nLength(n, nBitLength) {
  if (nBitLength !== void 0)
    anumber2(nBitLength);
  if (n <= _0n2)
    throw new Error("invalid n length: expected positive n, got " + n);
  if (nBitLength !== void 0 && nBitLength < 1)
    throw new Error("invalid n length: expected positive bit length, got " + nBitLength);
  const bits = bitLen(n);
  if (nBitLength !== void 0 && nBitLength < bits)
    throw new Error(`invalid n length: expected nBitLength (${nBitLength}) >= bitLen(n) (${bits})`);
  const _nBitLength = nBitLength !== void 0 ? nBitLength : bits;
  const nByteLength = Math.ceil(_nBitLength / 8);
  return { nBitLength: _nBitLength, nByteLength };
}
var FIELD_SQRT = /* @__PURE__ */ new WeakMap();
var _Field = class {
  ORDER;
  BITS;
  BYTES;
  isLE;
  ZERO = _0n2;
  ONE = _1n2;
  _lengths;
  _mod;
  constructor(ORDER, opts = {}) {
    if (ORDER <= _1n2)
      throw new Error("invalid field: expected ORDER > 1, got " + ORDER);
    let _nbitLength = void 0;
    this.isLE = false;
    if (opts != null && typeof opts === "object") {
      if (typeof opts.BITS === "number")
        _nbitLength = opts.BITS;
      if (typeof opts.sqrt === "function")
        Object.defineProperty(this, "sqrt", { value: opts.sqrt, enumerable: true });
      if (typeof opts.isLE === "boolean")
        this.isLE = opts.isLE;
      if (opts.allowedLengths)
        this._lengths = Object.freeze(opts.allowedLengths.slice());
      if (typeof opts.modFromBytes === "boolean")
        this._mod = opts.modFromBytes;
    }
    const { nBitLength, nByteLength } = nLength(ORDER, _nbitLength);
    if (nByteLength > 2048)
      throw new Error("invalid field: expected ORDER of <= 2048 bytes");
    this.ORDER = ORDER;
    this.BITS = nBitLength;
    this.BYTES = nByteLength;
    Object.freeze(this);
  }
  create(num) {
    return mod(num, this.ORDER);
  }
  isValid(num) {
    if (typeof num !== "bigint")
      throw new TypeError("invalid field element: expected bigint, got " + typeof num);
    return _0n2 <= num && num < this.ORDER;
  }
  is0(num) {
    return num === _0n2;
  }
  // is valid and invertible
  isValidNot0(num) {
    return !this.is0(num) && this.isValid(num);
  }
  isOdd(num) {
    return (num & _1n2) === _1n2;
  }
  neg(num) {
    return mod(-num, this.ORDER);
  }
  eql(lhs, rhs) {
    return lhs === rhs;
  }
  sqr(num) {
    return mod(num * num, this.ORDER);
  }
  add(lhs, rhs) {
    return mod(lhs + rhs, this.ORDER);
  }
  sub(lhs, rhs) {
    return mod(lhs - rhs, this.ORDER);
  }
  mul(lhs, rhs) {
    return mod(lhs * rhs, this.ORDER);
  }
  pow(num, power) {
    return pow(num, power, this.ORDER);
  }
  div(lhs, rhs) {
    return mod(lhs * invert(rhs, this.ORDER), this.ORDER);
  }
  // Same as above, but doesn't normalize
  sqrN(num) {
    return num * num;
  }
  addN(lhs, rhs) {
    return lhs + rhs;
  }
  subN(lhs, rhs) {
    return lhs - rhs;
  }
  mulN(lhs, rhs) {
    return lhs * rhs;
  }
  inv(num) {
    return invert(num, this.ORDER);
  }
  sqrt(num) {
    let sqrt = FIELD_SQRT.get(this);
    if (!sqrt)
      FIELD_SQRT.set(this, sqrt = FpSqrt(this.ORDER));
    return sqrt(this, num);
  }
  toBytes(num) {
    return this.isLE ? numberToBytesLE(num, this.BYTES) : numberToBytesBE(num, this.BYTES);
  }
  fromBytes(bytes2, skipValidation = false) {
    abytes2(bytes2);
    const { _lengths: allowedLengths, BYTES, isLE: isLE2, ORDER, _mod: modFromBytes } = this;
    if (allowedLengths) {
      if (bytes2.length < 1 || !allowedLengths.includes(bytes2.length) || bytes2.length > BYTES) {
        throw new Error("Field.fromBytes: expected " + allowedLengths + " bytes, got " + bytes2.length);
      }
      const padded = new Uint8Array(BYTES);
      padded.set(bytes2, isLE2 ? 0 : padded.length - bytes2.length);
      bytes2 = padded;
    }
    if (bytes2.length !== BYTES)
      throw new Error("Field.fromBytes: expected " + BYTES + " bytes, got " + bytes2.length);
    let scalar = isLE2 ? bytesToNumberLE(bytes2) : bytesToNumberBE(bytes2);
    if (modFromBytes)
      scalar = mod(scalar, ORDER);
    if (!skipValidation) {
      if (!this.isValid(scalar))
        throw new Error("invalid field element: outside of range 0..ORDER");
    }
    return scalar;
  }
  // TODO: we don't need it here, move out to separate fn
  invertBatch(lst) {
    return FpInvertBatch(this, lst, true);
  }
  // We can't move this out because Fp6, Fp12 implement it
  // and it's unclear what to return in there.
  cmov(a, b, condition) {
    abool2(condition, "condition");
    return condition ? b : a;
  }
};
function Field(ORDER, opts = {}) {
  Object.freeze(_Field.prototype);
  return new _Field(ORDER, opts);
}
function getFieldBytesLength(fieldOrder) {
  if (typeof fieldOrder !== "bigint")
    throw new Error("field order must be bigint");
  if (fieldOrder <= _1n2)
    throw new Error("field order must be greater than 1");
  const bitLength = bitLen(fieldOrder - _1n2);
  return Math.ceil(bitLength / 8);
}
function getMinHashLength(fieldOrder) {
  const length = getFieldBytesLength(fieldOrder);
  return length + Math.ceil(length / 2);
}
function mapHashToField(key, fieldOrder, isLE2 = false) {
  abytes2(key);
  const len = key.length;
  const fieldLen = getFieldBytesLength(fieldOrder);
  const minLen = Math.max(getMinHashLength(fieldOrder), 16);
  if (len < minLen || len > 1024)
    throw new Error("expected " + minLen + "-1024 bytes of input, got " + len);
  const num = isLE2 ? bytesToNumberLE(key) : bytesToNumberBE(key);
  const reduced = mod(num, fieldOrder - _1n2) + _1n2;
  return isLE2 ? numberToBytesLE(reduced, fieldLen) : numberToBytesBE(reduced, fieldLen);
}

// ../../node_modules/@noble/curves/abstract/fft.js
function checkU32(n, title = "n") {
  if (typeof n !== "number")
    throw new TypeError(`wrong u32 integer "${title}": expected number, got type=${typeof n}`);
  if (!Number.isSafeInteger(n) || n < 0 || n > 4294967295)
    throw new RangeError(`wrong u32 integer "${title}": expected 0..4294967295, got ${n}`);
  return n;
}
function isPowerOfTwo(x) {
  checkU32(x, "x");
  return (x & x - 1) === 0 && x !== 0;
}
function reverseBits(n, bits) {
  checkU32(n);
  if (typeof bits !== "number")
    throw new TypeError('"bits" expected number, got type=' + typeof bits);
  if (!Number.isSafeInteger(bits) || bits < 0 || bits > 32)
    throw new Error(`expected integer 0 <= bits <= 32, got ${bits}`);
  let reversed = 0;
  for (let i = 0; i < bits; i++, n >>>= 1)
    reversed = reversed << 1 | n & 1;
  return reversed >>> 0;
}
function log2(n) {
  checkU32(n);
  return 31 - Math.clz32(n);
}
function bitReversalInplace(values) {
  if (!values || typeof values !== "object" || typeof values.length !== "number")
    throw new TypeError('"values" expected array-like, got type=' + typeof values);
  const n = values.length;
  if (!isPowerOfTwo(n))
    throw new Error("expected positive power-of-two length, got " + n);
  const bits = log2(n);
  for (let i = 0; i < n; i++) {
    const j = reverseBits(i, bits);
    if (i < j) {
      const tmp = values[i];
      values[i] = values[j];
      values[j] = tmp;
    }
  }
  return values;
}
var FFTCore = (F2, coreOpts) => {
  validateObject(coreOpts, { N: "number", roots: "object", dit: "boolean" }, { invertButterflies: "boolean", skipStages: "number", brp: "boolean" }, "coreOpts");
  const { N: N3, roots, dit, invertButterflies = false, skipStages = 0, brp = true } = coreOpts;
  checkU32(N3, "coreOpts.N");
  const bits = log2(N3);
  if (!isPowerOfTwo(N3))
    throw new Error("FFT: Polynomial size should be power of two");
  checkU32(skipStages, "coreOpts.skipStages");
  const maxSkipStages = bits === 0 ? 0 : bits - 1;
  if (skipStages > maxSkipStages)
    throw new Error(`FFT: wrong skipStages: expected 0 <= skipStages <= ${maxSkipStages}`);
  if (roots.length !== N3)
    throw new Error(`FFT: wrong roots length: expected ${N3}, got ${roots.length}`);
  const isDit = dit !== invertButterflies;
  return (values) => {
    if (values.length !== N3)
      throw new Error("FFT: wrong Polynomial length");
    if (dit && brp)
      bitReversalInplace(values);
    for (let i = 0, g = 1; i < bits - skipStages; i++) {
      const s = dit ? i + 1 + skipStages : bits - i;
      const m = 1 << s;
      const m2 = m >> 1;
      const stride = N3 >> s;
      for (let k = 0; k < N3; k += m) {
        for (let j = 0, grp = g++; j < m2; j++) {
          const rootPos = invertButterflies ? dit ? N3 - grp : grp : j * stride;
          const i0 = k + j;
          const i1 = k + j + m2;
          const omega = roots[rootPos];
          const b = values[i1];
          const a = values[i0];
          if (isDit) {
            const t = F2.mul(b, omega);
            values[i0] = F2.add(a, t);
            values[i1] = F2.sub(a, t);
          } else if (invertButterflies) {
            values[i0] = F2.add(b, a);
            values[i1] = F2.mul(F2.sub(b, a), omega);
          } else {
            values[i0] = F2.add(a, b);
            values[i1] = F2.mul(F2.sub(a, b), omega);
          }
        }
      }
    }
    if (!dit && brp)
      bitReversalInplace(values);
    return values;
  };
};

// ../../node_modules/@noble/hashes/_u64.js
var U32_MASK64 = /* @__PURE__ */ (() => BigInt(2 ** 32 - 1))();
var _32n = /* @__PURE__ */ BigInt(32);
function fromBig(n, le = false) {
  if (le)
    return { h: Number(n & U32_MASK64), l: Number(n >> _32n & U32_MASK64) };
  return { h: Number(n >> _32n & U32_MASK64) | 0, l: Number(n & U32_MASK64) | 0 };
}
function split(lst, le = false) {
  const len = lst.length;
  let Ah = new Uint32Array(len);
  let Al = new Uint32Array(len);
  for (let i = 0; i < len; i++) {
    const { h, l } = fromBig(lst[i], le);
    [Ah[i], Al[i]] = [h, l];
  }
  return [Ah, Al];
}
var fromNumH = (n) => n / 2 ** 32 | 0;
var fromNumL = (n) => n >>> 0;
function setU64FromNum(view, byteOffset, n, isLE2) {
  const h = fromNumH(n);
  const l = fromNumL(n);
  view.setUint32(byteOffset, isLE2 ? l : h, isLE2);
  view.setUint32(byteOffset + 4, isLE2 ? h : l, isLE2);
}

// ../../node_modules/@noble/hashes/sha3.js
var _0n3 = BigInt(0);
var _1n3 = BigInt(1);
var _2n2 = BigInt(2);
var _7n2 = BigInt(7);
var _256n = BigInt(256);
var _0x71n = BigInt(113);
var SHA3_PI = [];
var SHA3_ROTL = [];
var _SHA3_IOTA = [];
for (let round = 0, R = _1n3, x = 1, y = 0; round < 24; round++) {
  [x, y] = [y, (2 * x + 3 * y) % 5];
  SHA3_PI.push(2 * (5 * y + x));
  SHA3_ROTL.push((round + 1) * (round + 2) / 2 % 64);
  let t = _0n3;
  for (let j = 0; j < 7; j++) {
    R = (R << _1n3 ^ (R >> _7n2) * _0x71n) % _256n;
    if (R & _2n2)
      t ^= _1n3 << (_1n3 << BigInt(j)) - _1n3;
  }
  _SHA3_IOTA.push(t);
}
var IOTAS = split(_SHA3_IOTA, true);
var SHA3_IOTA_H = IOTAS[0];
var SHA3_IOTA_L = IOTAS[1];
var rotlSH = (h, l, s) => h << s | l >>> 32 - s;
var rotlSL = (h, l, s) => l << s | h >>> 32 - s;
var rotlBH = (h, l, s) => l << s - 32 | h >>> 64 - s;
var rotlBL = (h, l, s) => h << s - 32 | l >>> 64 - s;
var rotlH = (h, l, s) => s > 32 ? rotlBH(h, l, s) : rotlSH(h, l, s);
var rotlL = (h, l, s) => s > 32 ? rotlBL(h, l, s) : rotlSL(h, l, s);
var B = new Uint32Array(5 * 2);
function keccakP(s, rounds = 24) {
  if (!(s instanceof Uint32Array))
    throw new TypeError('"s" expected Uint32Array(50), got type=' + typeof s);
  if (s.length !== 50)
    throw new RangeError('"s" expected Uint32Array(50), got length=' + s.length);
  anumber(rounds, "rounds");
  if (rounds < 1 || rounds > 24)
    throw new Error('"rounds" expected integer 1..24');
  for (let round = 24 - rounds; round < 24; round++) {
    for (let x = 0; x < 10; x++)
      B[x] = s[x] ^ s[x + 10] ^ s[x + 20] ^ s[x + 30] ^ s[x + 40];
    for (let x = 0; x < 10; x += 2) {
      const idx1 = (x + 8) % 10;
      const idx0 = (x + 2) % 10;
      const B0 = B[idx0];
      const B1 = B[idx0 + 1];
      const Th = rotlH(B0, B1, 1) ^ B[idx1];
      const Tl = rotlL(B0, B1, 1) ^ B[idx1 + 1];
      for (let y = 0; y < 50; y += 10) {
        s[x + y] ^= Th;
        s[x + y + 1] ^= Tl;
      }
    }
    let curH = s[2];
    let curL = s[3];
    for (let t = 0; t < 24; t++) {
      const shift = SHA3_ROTL[t];
      const Th = rotlH(curH, curL, shift);
      const Tl = rotlL(curH, curL, shift);
      const PI = SHA3_PI[t];
      curH = s[PI];
      curL = s[PI + 1];
      s[PI] = Th;
      s[PI + 1] = Tl;
    }
    for (let y = 0; y < 50; y += 10) {
      const b0 = s[y], b1 = s[y + 1], b2 = s[y + 2], b3 = s[y + 3];
      s[y] ^= ~s[y + 2] & s[y + 4];
      s[y + 1] ^= ~s[y + 3] & s[y + 5];
      s[y + 2] ^= ~s[y + 4] & s[y + 6];
      s[y + 3] ^= ~s[y + 5] & s[y + 7];
      s[y + 4] ^= ~s[y + 6] & s[y + 8];
      s[y + 5] ^= ~s[y + 7] & s[y + 9];
      s[y + 6] ^= ~s[y + 8] & b0;
      s[y + 7] ^= ~s[y + 9] & b1;
      s[y + 8] ^= ~b0 & b2;
      s[y + 9] ^= ~b1 & b3;
    }
    s[0] ^= SHA3_IOTA_H[round];
    s[1] ^= SHA3_IOTA_L[round];
  }
  clean(B);
}
var Keccak = class _Keccak {
  state;
  pos = 0;
  posOut = 0;
  finished = false;
  state32;
  destroyed = false;
  blockLen;
  suffix;
  outputLen;
  canXOF;
  enableXOF = false;
  rounds;
  // NOTE: we accept arguments in bytes instead of bits here.
  constructor(blockLen, suffix, outputLen, enableXOF = false, rounds = 24) {
    anumber(blockLen, "blockLen");
    anumber(suffix, "suffix");
    anumber(rounds, "rounds");
    abool(enableXOF, "enableXOF");
    this.blockLen = blockLen;
    this.suffix = suffix;
    this.outputLen = outputLen;
    this.enableXOF = enableXOF;
    this.canXOF = enableXOF;
    this.rounds = rounds;
    anumber(outputLen, "outputLen");
    if (!(0 < blockLen && blockLen < 200))
      throw new Error('"blockLen" must be 1..199');
    this.state = new Uint8Array(200);
    this.state32 = u32(this.state);
  }
  clone() {
    return this._cloneInto();
  }
  keccak() {
    swap32IfBE(this.state32);
    keccakP(this.state32, this.rounds);
    swap32IfBE(this.state32);
    this.posOut = 0;
    this.pos = 0;
  }
  update(data) {
    aexists(this);
    abytes(data);
    const { blockLen, state, state32 } = this;
    const len = data.length;
    const canUseU32 = blockLen % 4 === 0 && data.byteOffset % 4 === 0;
    const blockLen32 = blockLen / 4;
    const data32 = canUseU32 && len >= blockLen ? u32(data) : void 0;
    for (let pos = 0; pos < len; ) {
      if (data32 !== void 0 && this.pos === 0 && pos % 4 === 0 && len - pos >= blockLen) {
        for (let i = 0, o = pos / 4; i < blockLen32; i++)
          state32[i] ^= data32[o + i];
        pos += blockLen;
        this.pos = blockLen;
        this.keccak();
        continue;
      }
      const take = Math.min(blockLen - this.pos, len - pos);
      for (let i = 0; i < take; i++)
        state[this.pos++] ^= data[pos++];
      if (this.pos === blockLen)
        this.keccak();
    }
    return this;
  }
  finish() {
    if (this.finished)
      return;
    this.finished = true;
    const { state, suffix, pos, blockLen } = this;
    state[pos] ^= suffix;
    if ((suffix & 128) !== 0 && pos === blockLen - 1)
      this.keccak();
    state[blockLen - 1] ^= 128;
    this.keccak();
  }
  writeInto(out) {
    aexists(this, false);
    abytes(out);
    this.finish();
    const bufferOut = this.state;
    const { blockLen } = this;
    for (let pos = 0, len = out.length; pos < len; ) {
      if (this.posOut >= blockLen)
        this.keccak();
      const take = Math.min(blockLen - this.posOut, len - pos);
      out.set(bufferOut.subarray(this.posOut, this.posOut + take), pos);
      this.posOut += take;
      pos += take;
    }
    return out;
  }
  xofInto(out) {
    if (!this.enableXOF)
      throw new Error("XOF is not enabled");
    return this.writeInto(out);
  }
  xof(bytes2) {
    anumber(bytes2);
    return this.xofInto(new Uint8Array(bytes2));
  }
  digestInto(out) {
    aoutput(out, this);
    if (this.finished)
      throw new Error("digest() was already called");
    this.writeInto(out.length === this.outputLen ? out : out.subarray(0, this.outputLen));
    this.destroy();
  }
  digest() {
    const out = new Uint8Array(this.outputLen);
    this.digestInto(out);
    return out;
  }
  destroy() {
    this.destroyed = true;
    clean(this.state);
  }
  _cloneInto(to) {
    const { blockLen, suffix, outputLen, rounds, enableXOF } = this;
    to ||= new _Keccak(blockLen, suffix, outputLen, enableXOF, rounds);
    to.blockLen = blockLen;
    to.state32.set(this.state32);
    to.pos = this.pos;
    to.posOut = this.posOut;
    to.finished = this.finished;
    to.rounds = rounds;
    to.suffix = suffix;
    to.outputLen = outputLen;
    to.enableXOF = enableXOF;
    to.canXOF = this.canXOF;
    to.destroyed = this.destroyed;
    return to;
  }
};
var genShake = (suffix, blockLen, outputLen, info = {}) => createHasher((opts = {}) => {
  opts = checkOpts({}, opts);
  return new Keccak(blockLen, suffix, opts.dkLen === void 0 ? outputLen : opts.dkLen, true);
}, info);
var shake128 = /* @__PURE__ */ genShake(31, 168, 16, /* @__PURE__ */ oidNist(11));
var shake256 = /* @__PURE__ */ genShake(31, 136, 32, /* @__PURE__ */ oidNist(12));

// ../../node_modules/@noble/post-quantum/utils.js
var abytesDoc = abytes;
var randomBytes3 = randomBytes;
function aarray2(item, title, inner = () => {
}) {
  if (!Array.isArray(item))
    throw new TypeError(`"${title}" expected array, got type=${typeof item}`);
  for (let i = 0; i < item.length; i++)
    inner(item[i], `${title}[${i}]`);
  return item;
}
function aobject3(value, title = "object") {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(title === "object" ? "expected valid options object" : `"${title}" expected object, got type=${typeof value}`);
  return value;
}
function equalBytes(a, b) {
  a = abytes(a);
  b = abytes(b);
  if (a.length !== b.length)
    return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++)
    diff |= a[i] ^ b[i];
  return diff === 0;
}
function copyBytes2(bytes2) {
  return new Uint8Array(abytes(bytes2));
}
function validateOpts(opts) {
  if (isBytes(opts))
    throw new TypeError('"opts" expected object, got Uint8Array');
  aobject3(opts, "opts");
  const proto = Object.getPrototypeOf(opts);
  if (proto !== null && proto !== Object.prototype)
    throw new TypeError('"opts" expected a plain object');
}
var VER_OPT_KEYS = /* @__PURE__ */ Object.freeze([
  "context"
]);
var SIG_OPT_KEYS = /* @__PURE__ */ Object.freeze([
  "context",
  "extraEntropy"
]);
function checkOptKeys(opts, allowed) {
  validateOpts(opts);
  const normalized = Object.assign(/* @__PURE__ */ Object.create(null), opts);
  for (const [k, v] of Object.entries(normalized)) {
    if (v === void 0)
      continue;
    if (!allowed.includes(k))
      throw new TypeError('unexpected option "' + String(k) + '"; expected one of: ' + allowed.join(", "));
  }
  return Object.freeze(normalized);
}
function validateVerOpts(opts, allowed = VER_OPT_KEYS) {
  const normalized = checkOptKeys(opts, allowed);
  if (normalized.context !== void 0)
    abytes(normalized.context, void 0, "opts.context");
  return normalized;
}
function validateSigOpts(opts, allowed = SIG_OPT_KEYS) {
  const normalized = checkOptKeys(opts, allowed);
  if (normalized.context !== void 0)
    abytes(normalized.context, void 0, "opts.context");
  if (normalized.extraEntropy !== false && normalized.extraEntropy !== void 0)
    abytes(normalized.extraEntropy, void 0, "opts.extraEntropy");
  return normalized;
}
function splitCoder(label, ...lengths) {
  const getLength = (c) => typeof c === "number" ? c : c.bytesLen;
  const bytesLen = lengths.reduce((sum, a) => sum + getLength(a), 0);
  return {
    bytesLen,
    encode: (bufs) => {
      const res = new Uint8Array(bytesLen);
      for (let i = 0, pos = 0; i < lengths.length; i++) {
        const c = lengths[i];
        const l = getLength(c);
        const b = typeof c === "number" ? bufs[i] : c.encode(bufs[i]);
        abytes(b, l, label);
        res.set(b, pos);
        if (typeof c !== "number")
          b.fill(0);
        pos += l;
      }
      return res;
    },
    decode: (buf) => {
      abytes(buf, bytesLen, label);
      const res = [];
      for (const c of lengths) {
        const l = getLength(c);
        const b = buf.subarray(0, l);
        res.push(typeof c === "number" ? b : c.decode(b));
        buf = buf.subarray(l);
      }
      return res;
    }
  };
}
function vecCoder(c, vecLen) {
  const coder = c;
  const bytesLen = vecLen * coder.bytesLen;
  return {
    bytesLen,
    encode: (u) => {
      const uArr = aarray2(u, "u");
      if (uArr.length !== vecLen)
        throw new RangeError(`vecCoder.encode: wrong length=${uArr.length}. Expected: ${vecLen}`);
      const res = new Uint8Array(bytesLen);
      for (let i = 0, pos = 0; i < uArr.length; i++) {
        const b = coder.encode(uArr[i]);
        res.set(b, pos);
        b.fill(0);
        pos += b.length;
      }
      return res;
    },
    decode: (a) => {
      abytes(a, bytesLen);
      const r = [];
      for (let i = 0; i < a.length; i += coder.bytesLen)
        r.push(coder.decode(a.subarray(i, i + coder.bytesLen)));
      return r;
    }
  };
}
function cleanBytes(...list) {
  for (const t of list) {
    if (Array.isArray(t))
      for (const b of t)
        b.fill(0);
    else
      t.fill(0);
  }
}
function getMask(bits) {
  anumber(bits, "bits");
  if (bits > 32)
    throw new RangeError('"bits" expected <= 32, got ' + bits);
  return bits === 32 ? 4294967295 : ~(-1 << bits) >>> 0;
}
var EMPTY = /* @__PURE__ */ Uint8Array.of();
function getMessage(msg, ctx = EMPTY) {
  abytes(msg, void 0, "msg");
  abytes(ctx, void 0, "ctx");
  if (ctx.length > 255)
    throw new RangeError("context should be 255 bytes or less");
  return concatBytes(new Uint8Array([0, ctx.length]), ctx, msg);
}
var oidNistP = /* @__PURE__ */ Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2]);
var XOF_OID_OUTPUT_LEN = /* @__PURE__ */ (() => ({
  "060960864801650304020b": 32,
  // id-shake128, SHAKE128(M, 256)
  "060960864801650304020c": 64
  // id-shake256, SHAKE256(M, 512)
}))();
function checkHash(hash, requiredStrength = 0) {
  if (typeof hash !== "function" || typeof hash.create !== "function")
    throw new TypeError('"hash" expected hash function, got type=' + typeof hash);
  ahash(hash);
  anumber(requiredStrength, "requiredStrength");
  const oid = hash.oid;
  abytes(oid, void 0, "hash.oid");
  if (!equalBytes(oid.subarray(0, 10), oidNistP))
    throw new Error('"hash.oid" is invalid: expected NIST hash');
  const xofLen = XOF_OID_OUTPUT_LEN[bytesToHex(oid)];
  if (xofLen !== void 0 && hash.outputLen !== xofLen) {
    throw new Error("Pre-hash XOF output length must be " + xofLen + " bytes for this OID, got: " + hash.outputLen);
  }
  const collisionResistance = hash.outputLen * 8 / 2;
  if (requiredStrength > collisionResistance) {
    throw new Error("Pre-hash security strength too low: " + collisionResistance + ", required: " + requiredStrength);
  }
}
function getMessagePrehash(hash, msg, ctx = EMPTY) {
  checkHash(hash);
  abytes(msg, void 0, "msg");
  abytes(ctx, void 0, "ctx");
  if (ctx.length > 255)
    throw new RangeError("context should be 255 bytes or less");
  const hashed = hash(msg);
  return concatBytes(new Uint8Array([1, ctx.length]), ctx, hash.oid, hashed);
}

// ../../node_modules/@noble/post-quantum/_crystals.js
var genCrystals = (opts) => {
  const { newPoly: newPoly2, N: N3, Q: Q3, F: F2, ROOT_OF_UNITY: ROOT_OF_UNITY2, brvBits, isKyber } = opts;
  const mod3 = (a, modulo2 = Q3) => {
    const result = a % modulo2 | 0;
    return (result >= 0 ? result | 0 : modulo2 + result | 0) | 0;
  };
  const smod2 = (a, modulo2 = Q3) => {
    const r = mod3(a, modulo2) | 0;
    return (r > modulo2 >> 1 ? r - modulo2 | 0 : r) | 0;
  };
  function getZettas() {
    const out = newPoly2(N3);
    for (let i = 0; i < N3; i++) {
      const b = reverseBits(i, brvBits);
      const p = BigInt(ROOT_OF_UNITY2) ** BigInt(b) % BigInt(Q3);
      out[i] = Number(p) | 0;
    }
    return out;
  }
  const nttZetas = getZettas();
  const inv = (_a) => {
    throw new Error("not implemented");
  };
  const field = isKyber ? {
    add: (a, b) => {
      const r = a + b | 0;
      return r >= Q3 ? r - Q3 | 0 : r;
    },
    sub: (a, b) => {
      const r = a - b | 0;
      return r < 0 ? r + Q3 | 0 : r;
    },
    mul: (a, b) => mod3((a | 0) * (b | 0)) | 0,
    inv
  } : {
    add: (a, b) => mod3((a | 0) + (b | 0)) | 0,
    sub: (a, b) => mod3((a | 0) - (b | 0)) | 0,
    mul: (a, b) => mod3((a | 0) * (b | 0)) | 0,
    inv
  };
  const nttOpts = {
    N: N3,
    roots: nttZetas,
    invertButterflies: true,
    skipStages: isKyber ? 1 : 0,
    brp: false
  };
  const dif = FFTCore(field, { dit: false, ...nttOpts });
  const dit = FFTCore(field, { dit: true, ...nttOpts });
  const NTT2 = {
    encode: (r) => {
      return dif(r);
    },
    decode: (r) => {
      dit(r);
      for (let i = 0; i < r.length; i++)
        r[i] = mod3(F2 * r[i]);
      return r;
    }
  };
  const bitsCoder2 = (d, c) => {
    for (let i = 0, bufLen = 0; i < N3; i++) {
      bufLen += d;
      if (bufLen > 32)
        getMask(bufLen);
      bufLen %= 8;
    }
    const mask = getMask(d);
    const bytesLen = d * (N3 / 8);
    return {
      bytesLen,
      encode: (poly_) => {
        const poly = poly_;
        const r = new Uint8Array(bytesLen);
        for (let i = 0, buf = 0, bufLen = 0, pos = 0; i < poly.length; i++) {
          buf |= (c.encode(poly[i]) & mask) << bufLen;
          bufLen += d;
          for (; bufLen >= 8; bufLen -= 8, buf >>= 8)
            r[pos++] = buf & 255;
        }
        return r;
      },
      decode: (bytes2) => {
        const r = newPoly2(N3);
        for (let i = 0, buf = 0, bufLen = 0, pos = 0; i < bytes2.length; i++) {
          buf |= bytes2[i] << bufLen;
          bufLen += 8;
          for (; bufLen >= d; bufLen -= d, buf >>= d)
            r[pos++] = c.decode(buf & mask);
        }
        return r;
      }
    };
  };
  return {
    mod: mod3,
    smod: smod2,
    nttZetas,
    NTT: {
      encode: (r) => NTT2.encode(r),
      decode: (r) => NTT2.decode(r)
    },
    bitsCoder: bitsCoder2
  };
};
var createXofShake = (shake) => (seed, blockLen) => {
  if (!blockLen)
    blockLen = shake.blockLen;
  const _seed = new Uint8Array(seed.length + 2);
  _seed.set(seed);
  const seedLen = seed.length;
  const buf = new Uint8Array(blockLen);
  let h = shake.create({});
  let calls = 0;
  let xofs = 0;
  return {
    stats: () => ({ calls, xofs }),
    get: (x, y) => {
      _seed[seedLen + 0] = x;
      _seed[seedLen + 1] = y;
      h.destroy();
      h = shake.create({}).update(_seed);
      calls++;
      return () => {
        xofs++;
        return h.xofInto(buf);
      };
    },
    clean: () => {
      h.destroy();
      cleanBytes(buf, _seed);
    }
  };
};
var XOF128 = /* @__PURE__ */ createXofShake(shake128);
var XOF256 = /* @__PURE__ */ createXofShake(shake256);

// ../../packages/core/src/expanded-ml.js
var N = 256;
var Q = 8380417;
var { NTT, mod: mod2, smod, bitsCoder } = genCrystals({
  N,
  Q,
  F: 8347681,
  ROOT_OF_UNITY: 1753,
  brvBits: 8,
  isKyber: false,
  newPoly: (n) => new Int32Array(n)
});
var eta = bitsCoder(4, { encode: (x) => 4 - x, decode: (x) => 4 - x });
var lowBits = bitsCoder(13, { encode: (x) => 4096 - x, decode: (x) => 4096 - x });

// ../../packages/core/src/bytes.js
function bytesEqual(a, b) {
  if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b) || Object.prototype.toString.call(a) !== "[object Uint8Array]" || Object.prototype.toString.call(b) !== "[object Uint8Array]" || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
var b64 = (bytes2) => btoa(String.fromCharCode(...bytes2));
var unb64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
var hex = (bytes2) => Array.from(bytes2, (n) => n.toString(16).padStart(2, "0")).join("");
var sha256 = async (bytes2) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes2)));
var storageKey = (chain, owner, kind = "signing") => `pqcauth-test-v2:${chain}:${owner}:${kind}`;

// ../../node_modules/@noble/post-quantum/ml-dsa.js
var INTERNAL_SIG_OPT_KEYS = /* @__PURE__ */ Object.freeze([
  "extraEntropy",
  "externalMu"
]);
var INTERNAL_VER_OPT_KEYS = /* @__PURE__ */ Object.freeze(["externalMu"]);
function validateInternalOpts(opts, allowed) {
  const normalized = checkOptKeys(opts, allowed);
  if (normalized.externalMu !== void 0)
    abool2(normalized.externalMu, "opts.externalMu");
  return normalized;
}
var N2 = 256;
var Q2 = 8380417;
var ROOT_OF_UNITY = 1753;
var F = 8347681;
var D = 13;
var GAMMA2_1 = Math.floor((Q2 - 1) / 88) | 0;
var GAMMA2_2 = Math.floor((Q2 - 1) / 32) | 0;
var PARAMS = /* @__PURE__ */ (() => Object.freeze({
  2: Object.freeze({
    K: 4,
    L: 4,
    D,
    GAMMA1: 2 ** 17,
    GAMMA2: GAMMA2_1,
    TAU: 39,
    ETA: 2,
    OMEGA: 80
  }),
  3: Object.freeze({
    K: 6,
    L: 5,
    D,
    GAMMA1: 2 ** 19,
    GAMMA2: GAMMA2_2,
    TAU: 49,
    ETA: 4,
    OMEGA: 55
  }),
  5: Object.freeze({
    K: 8,
    L: 7,
    D,
    GAMMA1: 2 ** 19,
    GAMMA2: GAMMA2_2,
    TAU: 60,
    ETA: 2,
    OMEGA: 75
  })
}))();
var newPoly = (n) => new Int32Array(n);
var crystals = /* @__PURE__ */ genCrystals({
  N: N2,
  Q: Q2,
  F,
  ROOT_OF_UNITY,
  newPoly,
  isKyber: false,
  brvBits: 8
});
var id = (n) => n;
var polyCoder = (d, compress = id, verify = id) => crystals.bitsCoder(d, {
  encode: (i) => compress(verify(i)),
  decode: (i) => verify(compress(i))
});
var polyAdd = (a_, b_) => {
  const a = a_;
  const b = b_;
  for (let i = 0; i < a.length; i++)
    a[i] = crystals.mod(a[i] + b[i]);
  return a;
};
var polySub = (a_, b_) => {
  const a = a_;
  const b = b_;
  for (let i = 0; i < a.length; i++)
    a[i] = crystals.mod(a[i] - b[i]);
  return a;
};
var polyShiftl = (p_) => {
  const p = p_;
  for (let i = 0; i < N2; i++)
    p[i] <<= D;
  return p;
};
var polyChknorm = (p_, B3) => {
  const p = p_;
  for (let i = 0; i < N2; i++)
    if (Math.abs(crystals.smod(p[i])) >= B3)
      return true;
  return false;
};
var MultiplyNTTs = (a_, b_) => {
  const a = a_;
  const b = b_;
  const c = newPoly(N2);
  for (let i = 0; i < a.length; i++)
    c[i] = crystals.mod(a[i] * b[i]);
  return c;
};
function RejNTTPoly(xof_) {
  const xof = xof_;
  const r = newPoly(N2);
  for (let j = 0; j < N2; ) {
    const b = xof();
    if (b.length % 3)
      throw new Error("RejNTTPoly: unaligned block");
    for (let i = 0; j < N2 && i <= b.length - 3; i += 3) {
      const t = (b[i + 0] | b[i + 1] << 8 | b[i + 2] << 16) & 8388607;
      if (t < Q2)
        r[j++] = t;
    }
  }
  return r;
}
function getDilithium(opts_) {
  const opts = opts_;
  const { K, L, GAMMA1, GAMMA2, TAU, ETA, OMEGA } = opts;
  const { CRH_BYTES, TR_BYTES, C_TILDE_BYTES, XOF128: XOF1282, XOF256: XOF2562, securityLevel } = opts;
  if (![2, 4].includes(ETA))
    throw new Error("Wrong ETA");
  if (![1 << 17, 1 << 19].includes(GAMMA1))
    throw new Error("Wrong GAMMA1");
  if (![GAMMA2_1, GAMMA2_2].includes(GAMMA2))
    throw new Error("Wrong GAMMA2");
  const BETA = TAU * ETA;
  const decompose = (r) => {
    const rPlus = crystals.mod(r);
    const r0 = crystals.smod(rPlus, 2 * GAMMA2) | 0;
    if (rPlus - r0 === Q2 - 1)
      return { r1: 0 | 0, r0: r0 - 1 | 0 };
    const r1 = Math.floor((rPlus - r0) / (2 * GAMMA2)) | 0;
    return { r1, r0 };
  };
  const HighBits = (r) => decompose(r).r1;
  const LowBits = (r) => decompose(r).r0;
  const MakeHint = (z, r) => {
    const res0 = z <= GAMMA2 || z > Q2 - GAMMA2 || z === Q2 - GAMMA2 && r === 0 ? 0 : 1;
    return res0;
  };
  const HINT_M = Math.floor((Q2 - 1) / (2 * GAMMA2));
  const UseHint = (h, r) => {
    const { r1, r0 } = decompose(r);
    if (h === 1)
      return r0 > 0 ? crystals.mod(r1 + 1, HINT_M) | 0 : crystals.mod(r1 - 1, HINT_M) | 0;
    return r1 | 0;
  };
  const Power2Round = (r) => {
    const rPlus = crystals.mod(r);
    const r0 = crystals.smod(rPlus, 2 ** D) | 0;
    return { r1: Math.floor((rPlus - r0) / 2 ** D) | 0, r0 };
  };
  const hintCoder = {
    bytesLen: OMEGA + K,
    encode: (h_) => {
      const h = h_;
      if (h === false)
        throw new Error("hint.encode: hint is false");
      const res = new Uint8Array(OMEGA + K);
      for (let i = 0, k = 0; i < K; i++) {
        for (let j = 0; j < N2; j++)
          if (h[i][j] !== 0)
            res[k++] = j;
        res[OMEGA + i] = k;
      }
      return res;
    },
    decode: (buf) => {
      const h = [];
      let k = 0;
      for (let i = 0; i < K; i++) {
        const hi = newPoly(N2);
        if (buf[OMEGA + i] < k || buf[OMEGA + i] > OMEGA)
          return false;
        for (let j = k; j < buf[OMEGA + i]; j++) {
          if (j > k && buf[j] <= buf[j - 1])
            return false;
          hi[buf[j]] = 1;
        }
        k = buf[OMEGA + i];
        h.push(hi);
      }
      for (let j = k; j < OMEGA; j++)
        if (buf[j] !== 0)
          return false;
      return h;
    }
  };
  const ETACoder = polyCoder(ETA === 2 ? 3 : 4, (i) => ETA - i, (i) => {
    if (!(-ETA <= i && i <= ETA))
      throw new Error(`malformed key s1/s3 ${i} outside of ETA range [${-ETA}, ${ETA}]`);
    return i;
  });
  const T0Coder = polyCoder(13, (i) => (1 << D - 1) - i);
  const T1Coder = polyCoder(10);
  const ZCoder = polyCoder(GAMMA1 === 1 << 17 ? 18 : 20, (i) => crystals.smod(GAMMA1 - i));
  const W1Coder = polyCoder(GAMMA2 === GAMMA2_1 ? 6 : 4);
  const W1Vec = vecCoder(W1Coder, K);
  const publicCoder = splitCoder("publicKey", 32, vecCoder(T1Coder, K));
  const secretCoder = splitCoder("secretKey", 32, 32, TR_BYTES, vecCoder(ETACoder, L), vecCoder(ETACoder, K), vecCoder(T0Coder, K));
  const sigCoder = splitCoder("signature", C_TILDE_BYTES, vecCoder(ZCoder, L), hintCoder);
  const CoefFromHalfByte = ETA === 2 ? (n) => n < 15 ? 2 - n % 5 : false : (n) => n < 9 ? 4 - n : false;
  function RejBoundedPoly(xof_) {
    const xof = xof_;
    const r = newPoly(N2);
    for (let j = 0; j < N2; ) {
      const b = xof();
      for (let i = 0; j < N2 && i < b.length; i += 1) {
        const d1 = CoefFromHalfByte(b[i] & 15);
        const d2 = CoefFromHalfByte(b[i] >> 4 & 15);
        if (d1 !== false)
          r[j++] = d1;
        if (j < N2 && d2 !== false)
          r[j++] = d2;
      }
    }
    return r;
  }
  const SampleInBall = (seed) => {
    const pre = newPoly(N2);
    const s = shake256.create({}).update(seed);
    const buf = new Uint8Array(shake256.blockLen);
    s.xofInto(buf);
    const masks = buf.slice(0, 8);
    for (let i = N2 - TAU, pos = 8, maskPos = 0, maskBit = 0; i < N2; i++) {
      let b = i + 1;
      for (; b > i; ) {
        b = buf[pos++];
        if (pos < shake256.blockLen)
          continue;
        s.xofInto(buf);
        pos = 0;
      }
      pre[i] = pre[b];
      pre[b] = 1 - ((masks[maskPos] >> maskBit++ & 1) << 1);
      if (maskBit >= 8) {
        maskPos++;
        maskBit = 0;
      }
    }
    return pre;
  };
  const polyPowerRound = (p_) => {
    const p = p_;
    const res0 = newPoly(N2);
    const res1 = newPoly(N2);
    for (let i = 0; i < p.length; i++) {
      const { r0, r1 } = Power2Round(p[i]);
      res0[i] = r0;
      res1[i] = r1;
    }
    return { r0: res0, r1: res1 };
  };
  const polyUseHint = (u_, h_) => {
    const u = u_;
    const h = h_;
    for (let i = 0; i < N2; i++)
      u[i] = UseHint(h[i], u[i]);
    return u;
  };
  const polyMakeHint = (a_, b_) => {
    const a = a_;
    const b = b_;
    const v = newPoly(N2);
    let cnt = 0;
    for (let i = 0; i < N2; i++) {
      const h = MakeHint(a[i], b[i]);
      v[i] = h;
      cnt += h;
    }
    return { v, cnt };
  };
  const signRandBytes = 32;
  const seedCoder = splitCoder("seed", 32, 64, 32);
  const internal = Object.freeze({
    info: Object.freeze({ type: "internal-ml-dsa" }),
    lengths: Object.freeze({
      secretKey: secretCoder.bytesLen,
      publicKey: publicCoder.bytesLen,
      seed: 32,
      signature: sigCoder.bytesLen,
      signRand: signRandBytes
    }),
    keygen: (seed) => {
      const seedDst = new Uint8Array(32 + 2);
      const randSeed = seed === void 0;
      if (randSeed)
        seed = randomBytes3(32);
      abytesDoc(seed, 32, "seed");
      seedDst.set(seed);
      if (randSeed)
        cleanBytes(seed);
      seedDst[32] = K;
      seedDst[33] = L;
      const [rho, rhoPrime, K_] = seedCoder.decode(shake256(seedDst, { dkLen: seedCoder.bytesLen }));
      const xofPrime = XOF2562(rhoPrime);
      const s1 = [];
      for (let i = 0; i < L; i++)
        s1.push(RejBoundedPoly(xofPrime.get(i & 255, i >> 8 & 255)));
      const s2 = [];
      for (let i = L; i < L + K; i++)
        s2.push(RejBoundedPoly(xofPrime.get(i & 255, i >> 8 & 255)));
      const s1Hat = s1.map((i) => crystals.NTT.encode(i.slice()));
      const t0 = [];
      const t1 = [];
      const xof = XOF1282(rho);
      const t = newPoly(N2);
      for (let i = 0; i < K; i++) {
        cleanBytes(t);
        for (let j = 0; j < L; j++) {
          const aij = RejNTTPoly(xof.get(j, i));
          polyAdd(t, MultiplyNTTs(aij, s1Hat[j]));
        }
        crystals.NTT.decode(t);
        const { r0, r1 } = polyPowerRound(polyAdd(t, s2[i]));
        t0.push(r0);
        t1.push(r1);
      }
      const publicKey = publicCoder.encode([rho, t1]);
      const tr = shake256(publicKey, { dkLen: TR_BYTES });
      const secretKey = secretCoder.encode([rho, K_, tr, s1, s2, t0]);
      xof.clean();
      xofPrime.clean();
      cleanBytes(rho, rhoPrime, K_, s1, s2, s1Hat, t, t0, t1, tr, seedDst);
      return {
        publicKey,
        secretKey
      };
    },
    getPublicKey: (secretKey) => {
      const [rho, _K, _tr, s1, s2, _t0] = secretCoder.decode(secretKey);
      const xof = XOF1282(rho);
      const s1Hat = s1.map((p) => crystals.NTT.encode(p.slice()));
      const t1 = [];
      const tmp = newPoly(N2);
      for (let i = 0; i < K; i++) {
        tmp.fill(0);
        for (let j = 0; j < L; j++) {
          const aij = RejNTTPoly(xof.get(j, i));
          polyAdd(tmp, MultiplyNTTs(aij, s1Hat[j]));
        }
        crystals.NTT.decode(tmp);
        polyAdd(tmp, s2[i]);
        const { r1 } = polyPowerRound(tmp);
        t1.push(r1);
      }
      xof.clean();
      cleanBytes(tmp, s1Hat, _t0, s1, s2);
      return publicCoder.encode([rho, t1]);
    },
    // NOTE: random is optional.
    sign: (msg, secretKey, opts2 = {}) => {
      opts2 = validateSigOpts(opts2, INTERNAL_SIG_OPT_KEYS);
      opts2 = validateInternalOpts(opts2, INTERNAL_SIG_OPT_KEYS);
      const { extraEntropy: random, externalMu = false } = opts2;
      if (externalMu)
        abytesDoc(msg, CRH_BYTES, "mu");
      const ownRnd = random === false || random === void 0;
      const rnd = random === false ? new Uint8Array(32) : random === void 0 ? randomBytes3(signRandBytes) : random;
      abytesDoc(rnd, 32, "extraEntropy");
      const decoded = (() => {
        try {
          return secretCoder.decode(secretKey);
        } catch (error) {
          if (ownRnd)
            cleanBytes(rnd);
          throw error;
        }
      })();
      const [rho, _K, tr, s1, s2, t0] = decoded;
      const A = [];
      const xof = XOF1282(rho);
      for (let i = 0; i < K; i++) {
        const pv = [];
        for (let j = 0; j < L; j++)
          pv.push(RejNTTPoly(xof.get(j, i)));
        A.push(pv);
      }
      xof.clean();
      for (let i = 0; i < L; i++)
        crystals.NTT.encode(s1[i]);
      for (let i = 0; i < K; i++) {
        crystals.NTT.encode(s2[i]);
        crystals.NTT.encode(t0[i]);
      }
      const mu = externalMu ? msg : (
        // 6: µ ← H(tr||M, 512)
        //    ▷ Compute message representative µ
        shake256.create({ dkLen: CRH_BYTES }).update(tr).update(msg).digest()
      );
      const rhoprime = shake256.create({ dkLen: CRH_BYTES }).update(_K).update(rnd).update(mu).digest();
      if (ownRnd)
        cleanBytes(rnd);
      abytesDoc(rhoprime, CRH_BYTES);
      const x256 = XOF2562(rhoprime, ZCoder.bytesLen);
      main_loop: for (let kappa = 0; ; ) {
        const y = [];
        for (let i = 0; i < L; i++, kappa++)
          y.push(ZCoder.decode(x256.get(kappa & 255, kappa >> 8)()));
        const z = y.map((i) => crystals.NTT.encode(i.slice()));
        const w = [];
        for (let i = 0; i < K; i++) {
          const wi = newPoly(N2);
          for (let j = 0; j < L; j++)
            polyAdd(wi, MultiplyNTTs(A[i][j], z[j]));
          crystals.NTT.decode(wi);
          w.push(wi);
        }
        const w1 = w.map((j) => j.map(HighBits));
        const cTilde = shake256.create({ dkLen: C_TILDE_BYTES }).update(mu).update(W1Vec.encode(w1)).digest();
        const cHat = crystals.NTT.encode(SampleInBall(cTilde));
        const cs1 = s1.map((i) => MultiplyNTTs(i, cHat));
        for (let i = 0; i < L; i++) {
          polyAdd(crystals.NTT.decode(cs1[i]), y[i]);
          if (polyChknorm(cs1[i], GAMMA1 - BETA)) {
            cleanBytes(cTilde, cs1, cHat, w1, w, z, y);
            continue main_loop;
          }
        }
        let cnt = 0;
        const h = [];
        for (let i = 0; i < K; i++) {
          const cs2 = crystals.NTT.decode(MultiplyNTTs(s2[i], cHat));
          const r0 = polySub(w[i], cs2).map(LowBits);
          if (polyChknorm(r0, GAMMA2 - BETA)) {
            cleanBytes(cTilde, cs1, cHat, w1, w, z, y, h, cs2, r0);
            continue main_loop;
          }
          const ct0 = crystals.NTT.decode(MultiplyNTTs(t0[i], cHat));
          if (polyChknorm(ct0, GAMMA2)) {
            cleanBytes(cTilde, cs1, cHat, w1, w, z, y, h, cs2, r0, ct0);
            continue main_loop;
          }
          polyAdd(r0, ct0);
          const hint = polyMakeHint(r0, w1[i]);
          h.push(hint.v);
          cnt += hint.cnt;
        }
        if (cnt > OMEGA) {
          cleanBytes(cTilde, cs1, cHat, w1, w, z, y, h);
          continue;
        }
        x256.clean();
        const res = sigCoder.encode([cTilde, cs1, h]);
        cleanBytes(cTilde, cs1, h, cHat, w1, w, z, y, rhoprime, s1, s2, t0, ...A);
        if (!externalMu)
          cleanBytes(mu);
        return res;
      }
      throw new Error("Unreachable code path reached, report this error");
    },
    verify: (sig, msg, publicKey, opts2 = {}) => {
      opts2 = validateInternalOpts(opts2, INTERNAL_VER_OPT_KEYS);
      const { externalMu = false } = opts2;
      if (externalMu)
        abytesDoc(msg, CRH_BYTES, "mu");
      const [rho, t1] = publicCoder.decode(publicKey);
      const tr = shake256(publicKey, { dkLen: TR_BYTES });
      if (sig.length !== sigCoder.bytesLen)
        return false;
      const [cTilde, z, h] = sigCoder.decode(sig);
      if (h === false)
        return false;
      for (let i = 0; i < L; i++)
        if (polyChknorm(z[i], GAMMA1 - BETA))
          return false;
      const mu = externalMu ? msg : (
        // 7: µ ← H(tr||M, 512)
        shake256.create({ dkLen: CRH_BYTES }).update(tr).update(msg).digest()
      );
      const c = crystals.NTT.encode(SampleInBall(cTilde));
      const zNtt = z.map((i) => i.slice());
      for (let i = 0; i < L; i++)
        crystals.NTT.encode(zNtt[i]);
      const wTick1 = [];
      const xof = XOF1282(rho);
      for (let i = 0; i < K; i++) {
        const ct12d = MultiplyNTTs(crystals.NTT.encode(polyShiftl(t1[i])), c);
        const Az = newPoly(N2);
        for (let j = 0; j < L; j++) {
          const aij = RejNTTPoly(xof.get(j, i));
          polyAdd(Az, MultiplyNTTs(aij, zNtt[j]));
        }
        const wApprox = crystals.NTT.decode(polySub(Az, ct12d));
        wTick1.push(polyUseHint(wApprox, h[i]));
      }
      xof.clean();
      const c2 = shake256.create({ dkLen: C_TILDE_BYTES }).update(mu).update(W1Vec.encode(wTick1)).digest();
      for (const t of h) {
        const sum = t.reduce((acc, i) => acc + i, 0);
        if (!(sum <= OMEGA))
          return false;
      }
      for (const t of z)
        if (polyChknorm(t, GAMMA1 - BETA))
          return false;
      return equalBytes(cTilde, c2);
    }
  });
  return Object.freeze({
    info: Object.freeze({ type: "ml-dsa" }),
    internal,
    securityLevel,
    keygen: internal.keygen,
    lengths: internal.lengths,
    getPublicKey: internal.getPublicKey,
    sign: (msg, secretKey, opts2 = {}) => {
      opts2 = validateSigOpts(opts2);
      const M = getMessage(msg, opts2.context);
      const res = internal.sign(M, secretKey, {
        extraEntropy: opts2.extraEntropy,
        externalMu: false
      });
      cleanBytes(M);
      return res;
    },
    verify: (sig, msg, publicKey, opts2 = {}) => {
      opts2 = validateVerOpts(opts2);
      abytesDoc(sig, void 0, "signature");
      return internal.verify(sig, getMessage(msg, opts2.context), publicKey, { externalMu: false });
    },
    prehash: (hash) => {
      checkHash(hash, securityLevel);
      const rawHash = hash;
      return Object.freeze({
        info: Object.freeze({ type: "hashml-dsa" }),
        securityLevel,
        lengths: internal.lengths,
        keygen: internal.keygen,
        getPublicKey: internal.getPublicKey,
        sign: (msg, secretKey, opts2 = {}) => {
          opts2 = validateSigOpts(opts2);
          const M = getMessagePrehash(rawHash, msg, opts2.context);
          const res = internal.sign(M, secretKey, {
            extraEntropy: opts2.extraEntropy,
            externalMu: false
          });
          cleanBytes(M);
          return res;
        },
        verify: (sig, msg, publicKey, opts2 = {}) => {
          opts2 = validateVerOpts(opts2);
          abytesDoc(sig, void 0, "signature");
          return internal.verify(sig, getMessagePrehash(rawHash, msg, opts2.context), publicKey, {
            externalMu: false
          });
        }
      });
    }
  });
}
var ml_dsa65 = /* @__PURE__ */ (() => getDilithium({
  ...PARAMS[3],
  CRH_BYTES: 64,
  TR_BYTES: 64,
  C_TILDE_BYTES: 48,
  XOF128,
  XOF256,
  securityLevel: 192
}))();

// ../../node_modules/@noble/hashes/hmac.js
var _HMAC = class {
  oHash;
  iHash;
  blockLen;
  outputLen;
  canXOF = false;
  finished = false;
  destroyed = false;
  constructor(hash, key) {
    ahash(hash);
    abytes(key, void 0, "key");
    this.iHash = hash.create();
    if (typeof this.iHash.update !== "function")
      throw new Error("expected Hash instance");
    this.blockLen = this.iHash.blockLen;
    this.outputLen = this.iHash.outputLen;
    const blockLen = this.blockLen;
    const pad = new Uint8Array(blockLen);
    pad.set(key.length > blockLen ? hash.create().update(key).digest() : key);
    for (let i = 0; i < pad.length; i++)
      pad[i] ^= 54;
    this.iHash.update(pad);
    this.oHash = hash.create();
    for (let i = 0; i < pad.length; i++)
      pad[i] ^= 54 ^ 92;
    this.oHash.update(pad);
    clean(pad);
  }
  update(buf) {
    aexists(this);
    this.iHash.update(buf);
    return this;
  }
  digestInto(out) {
    aexists(this);
    aoutput(out, this);
    this.finished = true;
    const buf = out.subarray(0, this.outputLen);
    this.iHash.digestInto(buf);
    this.oHash.update(buf);
    this.oHash.digestInto(buf);
    this.destroy();
  }
  digest() {
    const out = new Uint8Array(this.oHash.outputLen);
    this.digestInto(out);
    return out;
  }
  _cloneInto(to) {
    to ||= Object.create(Object.getPrototypeOf(this), {});
    const { oHash, iHash, finished, destroyed, blockLen, outputLen, canXOF } = this;
    to = to;
    to.finished = finished;
    to.destroyed = destroyed;
    to.blockLen = blockLen;
    to.outputLen = outputLen;
    to.canXOF = canXOF;
    to.oHash = oHash._cloneInto(to.oHash);
    to.iHash = iHash._cloneInto(to.iHash);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
  destroy() {
    this.destroyed = true;
    this.oHash.destroy();
    this.iHash.destroy();
  }
};
var hmac = /* @__PURE__ */ (() => {
  const hmac_ = ((hash, key, message) => new _HMAC(hash, key).update(message).digest());
  hmac_.create = (hash, key) => new _HMAC(hash, key);
  return hmac_;
})();

// ../../node_modules/@noble/hashes/_md.js
function Chi(a, b, c) {
  return a & b ^ ~a & c;
}
function Maj(a, b, c) {
  return a & b ^ a & c ^ b & c;
}
var HashMD = class {
  blockLen;
  outputLen;
  canXOF = false;
  padOffset;
  isLE;
  // For partial updates less than block size
  buffer;
  view;
  finished = false;
  length = 0;
  pos = 0;
  destroyed = false;
  constructor(blockLen, outputLen, padOffset, isLE2) {
    this.blockLen = blockLen;
    this.outputLen = outputLen;
    this.padOffset = padOffset;
    this.isLE = isLE2;
    this.buffer = new Uint8Array(blockLen);
    this.view = createView(this.buffer);
  }
  update(data) {
    aexists(this);
    abytes(data);
    const { view, buffer, blockLen } = this;
    const len = data.length;
    let processed = false;
    for (let pos = 0; pos < len; ) {
      const take = Math.min(blockLen - this.pos, len - pos);
      if (take === blockLen) {
        const dataView = createView(data);
        for (; blockLen <= len - pos; pos += blockLen)
          this.process(dataView, pos);
        processed = true;
        continue;
      }
      buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
      this.pos += take;
      pos += take;
      if (this.pos === blockLen) {
        this.process(view, 0);
        this.pos = 0;
        processed = true;
      }
    }
    this.length += data.length;
    if (processed)
      this.roundClean();
    return this;
  }
  digestInto(out) {
    aexists(this);
    aoutput(out, this);
    this.finished = true;
    const { buffer, view, blockLen, isLE: isLE2 } = this;
    let { pos } = this;
    buffer[pos++] = 128;
    buffer.fill(0, pos);
    if (this.padOffset > blockLen - pos) {
      this.process(view, 0);
      buffer.fill(0);
    }
    setU64FromNum(view, blockLen - 8, this.length * 8, isLE2);
    this.process(view, 0);
    this.roundClean();
    const oview = out === buffer ? view : createView(out);
    const len = this.outputLen;
    const outLen = len / 4;
    const state = this.get();
    if (len % 4 || outLen > state.length)
      throw new Error("invalid outputLen");
    for (let i = 0; i < outLen; i++)
      oview.setUint32(4 * i, state[i], isLE2);
  }
  digest() {
    const { buffer, outputLen } = this;
    this.digestInto(buffer);
    const res = buffer.slice(0, outputLen);
    this.destroy();
    return res;
  }
  _cloneIntoMeta(to) {
    const { buffer, length, finished, destroyed, pos } = this;
    to.destroyed = destroyed;
    to.finished = finished;
    to.length = length;
    to.pos = pos;
    if (pos)
      to.buffer.set(buffer);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
};
var SHA256_IV = /* @__PURE__ */ Uint32Array.from([
  1779033703,
  3144134277,
  1013904242,
  2773480762,
  1359893119,
  2600822924,
  528734635,
  1541459225
]);

// ../../node_modules/@noble/hashes/sha2.js
var SHA256_K = /* @__PURE__ */ Uint32Array.from([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
var SHA256_W = /* @__PURE__ */ new Uint32Array(64);
var SHA2_32B = class extends HashMD {
  // We cannot use array here since array allows indexing by variable
  // which means optimizer/compiler cannot use registers.
  // Numeric initializers matter: starting the fields as `undefined` changes
  // V8's field representation and makes sha256 3x slower (measured).
  A = 0;
  B = 0;
  C = 0;
  D = 0;
  E = 0;
  F = 0;
  G = 0;
  H = 0;
  constructor(outputLen, IV) {
    super(64, outputLen, 8, false);
    this.A = IV[0] | 0;
    this.B = IV[1] | 0;
    this.C = IV[2] | 0;
    this.D = IV[3] | 0;
    this.E = IV[4] | 0;
    this.F = IV[5] | 0;
    this.G = IV[6] | 0;
    this.H = IV[7] | 0;
  }
  get() {
    const { A, B: B3, C, D: D3, E, F: F2, G: G2, H } = this;
    return [A, B3, C, D3, E, F2, G2, H];
  }
  // prettier-ignore
  set(A, B3, C, D3, E, F2, G2, H) {
    this.A = A | 0;
    this.B = B3 | 0;
    this.C = C | 0;
    this.D = D3 | 0;
    this.E = E | 0;
    this.F = F2 | 0;
    this.G = G2 | 0;
    this.H = H | 0;
  }
  _cloneInto(to) {
    (to ||= new this.constructor()).set(...this.get());
    return this._cloneIntoMeta(to);
  }
  process(view, offset) {
    for (let i = 0; i < 16; i++, offset += 4)
      SHA256_W[i] = view.getUint32(offset, false);
    for (let i = 16; i < 64; i++) {
      const W15 = SHA256_W[i - 15];
      const W2 = SHA256_W[i - 2];
      const s0 = rotr(W15, 7) ^ rotr(W15, 18) ^ W15 >>> 3;
      const s1 = rotr(W2, 17) ^ rotr(W2, 19) ^ W2 >>> 10;
      SHA256_W[i] = s1 + SHA256_W[i - 7] + s0 + SHA256_W[i - 16] | 0;
    }
    let { A, B: B3, C, D: D3, E, F: F2, G: G2, H } = this;
    for (let i = 0; i < 64; i++) {
      const sigma1 = rotr(E, 6) ^ rotr(E, 11) ^ rotr(E, 25);
      const T1 = H + sigma1 + Chi(E, F2, G2) + SHA256_K[i] + SHA256_W[i] | 0;
      const sigma0 = rotr(A, 2) ^ rotr(A, 13) ^ rotr(A, 22);
      const T2 = sigma0 + Maj(A, B3, C) | 0;
      H = G2;
      G2 = F2;
      F2 = E;
      E = D3 + T1 | 0;
      D3 = C;
      C = B3;
      B3 = A;
      A = T1 + T2 | 0;
    }
    A = A + this.A | 0;
    B3 = B3 + this.B | 0;
    C = C + this.C | 0;
    D3 = D3 + this.D | 0;
    E = E + this.E | 0;
    F2 = F2 + this.F | 0;
    G2 = G2 + this.G | 0;
    H = H + this.H | 0;
    this.set(A, B3, C, D3, E, F2, G2, H);
  }
  roundClean() {
    clean(SHA256_W);
  }
  destroy() {
    this.destroyed = true;
    this.set(0, 0, 0, 0, 0, 0, 0, 0);
    clean(this.buffer);
  }
};
var _SHA256 = class extends SHA2_32B {
  constructor() {
    super(32, SHA256_IV);
  }
};
var sha2562 = /* @__PURE__ */ createHasher(
  () => new _SHA256(),
  /* @__PURE__ */ oidNist(1)
);

// ../../node_modules/@noble/post-quantum/slh-dsa.js
var INTERNAL_SIG_OPT_KEYS2 = /* @__PURE__ */ Object.freeze(["extraEntropy"]);
var INTERNAL_VER_OPT_KEYS2 = /* @__PURE__ */ Object.freeze([]);
var PARAMS2 = /* @__PURE__ */ (() => Object.freeze({
  "128f": Object.freeze({ W: 16, N: 16, H: 66, D: 22, K: 33, A: 6, securityLevel: 128 }),
  "128s": Object.freeze({ W: 16, N: 16, H: 63, D: 7, K: 14, A: 12, securityLevel: 128 }),
  "192f": Object.freeze({ W: 16, N: 24, H: 66, D: 22, K: 33, A: 8, securityLevel: 192 }),
  "192s": Object.freeze({ W: 16, N: 24, H: 63, D: 7, K: 17, A: 14, securityLevel: 192 }),
  "256f": Object.freeze({ W: 16, N: 32, H: 68, D: 17, K: 35, A: 9, securityLevel: 256 }),
  "256s": Object.freeze({ W: 16, N: 32, H: 64, D: 8, K: 22, A: 14, securityLevel: 256 })
}))();
var AddressType = {
  WOTS: 0,
  WOTSPK: 1,
  HASHTREE: 2,
  FORSTREE: 3,
  FORSPK: 4,
  WOTSPRF: 5,
  FORSPRF: 6
};
var base2b = (outLen, b) => {
  const mask = getMask(b);
  return (bytes2) => {
    const baseB = new Uint32Array(outLen);
    for (let out = 0, pos = 0, bits = 0, total = 0; out < outLen; out++) {
      while (bits < b) {
        total = total << 8 | bytes2[pos++];
        bits += 8;
      }
      bits -= b;
      baseB[out] = total >>> bits & mask;
    }
    return baseB;
  };
};
var _1n4 = /* @__PURE__ */ BigInt(1);
var _8n2 = /* @__PURE__ */ BigInt(8);
var _0xffn = /* @__PURE__ */ BigInt(255);
function getMaskBig(bits) {
  return (_1n4 << BigInt(bits)) - _1n4;
}
function gen(opts, hashOpts_) {
  const hashOpts = hashOpts_;
  const { N: N3, W, H, D: D3, K, A, securityLevel } = opts;
  const getContext = hashOpts.getContext(opts);
  if (W !== 16)
    throw new Error("Unsupported Winternitz parameter");
  const WOTS_LOGW = 4;
  const WOTS_LEN1 = Math.floor(8 * N3 / WOTS_LOGW);
  const WOTS_LEN2 = N3 <= 8 ? 2 : N3 <= 136 ? 3 : 4;
  const TREE_HEIGHT = Math.floor(H / D3);
  const WOTS_LEN = WOTS_LEN1 + WOTS_LEN2;
  let ADDR_BYTES = 22;
  let OFFSET_LAYER = 0;
  let OFFSET_TREE = 1;
  let OFFSET_TYPE = 9;
  let OFFSET_KP_ADDR2 = 12;
  let OFFSET_KP_ADDR1 = 13;
  let OFFSET_CHAIN_ADDR = 17;
  let OFFSET_TREE_INDEX = 18;
  let OFFSET_HASH_ADDR = 21;
  if (!hashOpts.isCompressed) {
    ADDR_BYTES = 32;
    OFFSET_LAYER += 3;
    OFFSET_TREE += 7;
    OFFSET_TYPE += 10;
    OFFSET_KP_ADDR2 += 10;
    OFFSET_KP_ADDR1 += 10;
    OFFSET_CHAIN_ADDR += 10;
    OFFSET_TREE_INDEX += 10;
    OFFSET_HASH_ADDR += 10;
  }
  const setAddr = (opts2, addr = new Uint8Array(ADDR_BYTES)) => {
    const type = Object.hasOwn(opts2, "type") ? opts2.type : void 0;
    const height = Object.hasOwn(opts2, "height") ? opts2.height : void 0;
    const tree = Object.hasOwn(opts2, "tree") ? opts2.tree : void 0;
    const layer = Object.hasOwn(opts2, "layer") ? opts2.layer : void 0;
    const index = Object.hasOwn(opts2, "index") ? opts2.index : void 0;
    const chain = Object.hasOwn(opts2, "chain") ? opts2.chain : void 0;
    const hash = Object.hasOwn(opts2, "hash") ? opts2.hash : void 0;
    const keypair = Object.hasOwn(opts2, "keypair") ? opts2.keypair : void 0;
    const subtreeAddr = Object.hasOwn(opts2, "subtreeAddr") ? opts2.subtreeAddr : void 0;
    const keypairAddr = Object.hasOwn(opts2, "keypairAddr") ? opts2.keypairAddr : void 0;
    if (height !== void 0)
      addr[OFFSET_CHAIN_ADDR] = height;
    if (layer !== void 0)
      addr[OFFSET_LAYER] = layer;
    if (type !== void 0)
      addr[OFFSET_TYPE] = type;
    if (chain !== void 0)
      addr[OFFSET_CHAIN_ADDR] = chain;
    if (hash !== void 0)
      addr[OFFSET_HASH_ADDR] = hash;
    if (index !== void 0) {
      addr[OFFSET_TREE_INDEX + 0] = index >>> 24;
      addr[OFFSET_TREE_INDEX + 1] = index >>> 16;
      addr[OFFSET_TREE_INDEX + 2] = index >>> 8;
      addr[OFFSET_TREE_INDEX + 3] = index;
    }
    if (subtreeAddr)
      addr.set(subtreeAddr.subarray(0, OFFSET_TREE + 8));
    if (tree !== void 0) {
      let t = tree;
      for (let i = 7; i >= 0; i--, t >>= _8n2)
        addr[OFFSET_TREE + i] = Number(t & _0xffn);
    }
    if (keypair !== void 0) {
      addr[OFFSET_KP_ADDR1] = keypair;
      if (TREE_HEIGHT > 8)
        addr[OFFSET_KP_ADDR2] = keypair >>> 8;
    }
    if (keypairAddr) {
      addr.set(keypairAddr.subarray(0, OFFSET_TREE + 8));
      addr[OFFSET_KP_ADDR1] = keypairAddr[OFFSET_KP_ADDR1];
      if (TREE_HEIGHT > 8)
        addr[OFFSET_KP_ADDR2] = keypairAddr[OFFSET_KP_ADDR2];
    }
    return addr;
  };
  const chainCoder = base2b(WOTS_LEN2, WOTS_LOGW);
  const chainLengths = (msg) => {
    const W1 = base2b(WOTS_LEN1, WOTS_LOGW)(msg);
    let csum = 0;
    for (let i = 0; i < W1.length; i++)
      csum += W - 1 - W1[i];
    csum <<= (8 - WOTS_LEN2 * WOTS_LOGW % 8) % 8;
    const W2 = chainCoder(numberToBytesBE(csum, Math.ceil(WOTS_LEN2 * WOTS_LOGW / 8)));
    const lengths = new Uint32Array(WOTS_LEN);
    lengths.set(W1);
    lengths.set(W2, W1.length);
    return lengths;
  };
  const messageToIndices = base2b(K, A);
  const TREE_BITS = TREE_HEIGHT * (D3 - 1);
  const LEAF_BITS = TREE_HEIGHT;
  const hashMsgCoder = splitCoder("hashedMessage", Math.ceil(A * K / 8), Math.ceil(TREE_BITS / 8), Math.ceil(TREE_HEIGHT / 8));
  const hashMessage = (R, pkSeed, msg, context) => {
    const rawContext = context;
    const digest = rawContext.Hmsg(R, pkSeed, msg, hashMsgCoder.bytesLen);
    const [md, tmpIdxTree, tmpIdxLeaf] = hashMsgCoder.decode(digest);
    const tree = bytesToNumberBE(tmpIdxTree) & getMaskBig(TREE_BITS);
    const leafIdx = Number(bytesToNumberBE(tmpIdxLeaf)) & getMask(LEAF_BITS);
    return { tree, leafIdx, md };
  };
  const treehash = (height, fn) => function treehash_i(context, leafIdx, idxOffset, treeAddr, info) {
    const rawContext = context;
    const leafFn = fn;
    const maxIdx = (1 << height) - 1;
    const stack = new Uint8Array(height * N3);
    const authPath = new Uint8Array(height * N3);
    const current = new Uint8Array(2 * N3);
    const cur0 = current.subarray(0, N3);
    const cur1 = current.subarray(N3);
    for (let idx = 0; ; idx++) {
      const addrOffset = idx + idxOffset;
      cur1.set(leafFn(leafIdx, addrOffset, rawContext, info));
      let h = 0;
      for (let i = idx, o = idxOffset, l = leafIdx; ; h++, i >>>= 1, l >>>= 1, o >>>= 1) {
        if (h === height)
          return { root: cur1, authPath };
        if ((i ^ l) === 1)
          authPath.subarray(h * N3).set(cur1);
        if ((i & 1) === 0 && idx < maxIdx)
          break;
        setAddr({ height: h + 1, index: (i >> 1) + (o >> 1) }, treeAddr);
        cur0.set(stack.subarray(h * N3).subarray(0, N3));
        cur1.set(rawContext.thashN(2, current, treeAddr));
      }
      stack.subarray(h * N3).set(cur1);
    }
    throw new Error("Unreachable code path reached, report this error");
  };
  const wotsTreehash = treehash(TREE_HEIGHT, (leafIdx, addrOffset, context, info) => {
    const rawContext = context;
    const wotsPk = new Uint8Array(WOTS_LEN * N3);
    const wotsKmask = addrOffset === leafIdx ? 0 : ~0 >>> 0;
    setAddr({ keypair: addrOffset }, info.leafAddr);
    setAddr({ keypair: addrOffset }, info.pkAddr);
    for (let i = 0; i < WOTS_LEN; i++) {
      const wotsK = info.wotsSteps[i] | wotsKmask;
      const pk = wotsPk.subarray(i * N3, (i + 1) * N3);
      setAddr({ chain: i, hash: 0, type: AddressType.WOTSPRF }, info.leafAddr);
      pk.set(rawContext.PRFaddr(info.leafAddr));
      setAddr({ type: AddressType.WOTS }, info.leafAddr);
      for (let k = 0; ; k++) {
        if (k === wotsK)
          info.wotsSig.subarray(i * N3).set(pk);
        if (k === W - 1)
          break;
        setAddr({ hash: k }, info.leafAddr);
        pk.set(rawContext.thash1(pk, info.leafAddr));
      }
    }
    return rawContext.thashN(WOTS_LEN, wotsPk, info.pkAddr);
  });
  const forsTreehash = treehash(A, (_, addrOffset, context, forsLeafAddr) => {
    const rawContext = context;
    setAddr({ type: AddressType.FORSPRF, index: addrOffset }, forsLeafAddr);
    const prf = rawContext.PRFaddr(forsLeafAddr);
    setAddr({ type: AddressType.FORSTREE }, forsLeafAddr);
    return rawContext.thash1(prf, forsLeafAddr);
  });
  const merkleSign = (context, wotsAddr, treeAddr, leafIdx, prevRoot = new Uint8Array(N3)) => {
    setAddr({ type: AddressType.HASHTREE }, treeAddr);
    const info = {
      wotsSig: new Uint8Array(wotsCoder.bytesLen),
      wotsSteps: chainLengths(prevRoot),
      leafAddr: setAddr({ subtreeAddr: wotsAddr }),
      pkAddr: setAddr({ type: AddressType.WOTSPK, subtreeAddr: wotsAddr })
    };
    const { root, authPath } = wotsTreehash(context, leafIdx, 0, treeAddr, info);
    return {
      root,
      sigWots: info.wotsSig.subarray(0, WOTS_LEN * N3),
      sigAuth: authPath
    };
  };
  const computeRoot = (leaf, leafIdx, idxOffset, authPath, treeHeight, context, addr) => {
    const rawContext = context;
    const buffer = new Uint8Array(2 * N3);
    const b0 = buffer.subarray(0, N3);
    const b1 = buffer.subarray(N3, 2 * N3);
    if ((leafIdx & 1) !== 0) {
      b1.set(leaf.subarray(0, N3));
      b0.set(authPath.subarray(0, N3));
    } else {
      b0.set(leaf.subarray(0, N3));
      b1.set(authPath.subarray(0, N3));
    }
    leafIdx >>>= 1;
    idxOffset >>>= 1;
    for (let i = 0; i < treeHeight - 1; i++, leafIdx >>= 1, idxOffset >>= 1) {
      setAddr({ height: i + 1, index: leafIdx + idxOffset }, addr);
      const a = authPath.subarray((i + 1) * N3, (i + 2) * N3);
      if ((leafIdx & 1) !== 0) {
        b1.set(rawContext.thashN(2, buffer, addr));
        b0.set(a);
      } else {
        buffer.set(rawContext.thashN(2, buffer, addr));
        b1.set(a);
      }
    }
    setAddr({ height: treeHeight, index: leafIdx + idxOffset }, addr);
    return rawContext.thashN(2, buffer, addr);
  };
  const seedCoder = splitCoder("seed", N3, N3, N3);
  const publicCoder = splitCoder("publicKey", N3, N3);
  const secretCoder = splitCoder("secretKey", N3, N3, publicCoder.bytesLen);
  const forsCoder = vecCoder(splitCoder("fors", N3, N3 * A), K);
  const wotsCoder = vecCoder(splitCoder("wots", WOTS_LEN * N3, TREE_HEIGHT * N3), D3);
  const sigCoder = splitCoder("signature", N3, forsCoder, wotsCoder);
  const internal = Object.freeze({
    info: Object.freeze({ type: "internal-slh-dsa" }),
    lengths: Object.freeze({
      publicKey: publicCoder.bytesLen,
      secretKey: secretCoder.bytesLen,
      signature: sigCoder.bytesLen,
      seed: seedCoder.bytesLen,
      signRand: N3
    }),
    keygen(seed) {
      if (seed !== void 0)
        abytesDoc(seed, seedCoder.bytesLen, "seed");
      seed = seed === void 0 ? randomBytes3(seedCoder.bytesLen) : copyBytes2(seed);
      const [secretSeed, secretPRF, publicSeed] = seedCoder.decode(seed);
      const context = getContext(publicSeed, secretSeed);
      const topTreeAddr = setAddr({ layer: D3 - 1 });
      const wotsAddr = setAddr({ layer: D3 - 1 });
      const { root } = merkleSign(context, wotsAddr, topTreeAddr, ~0 >>> 0);
      const publicKey = publicCoder.encode([publicSeed, root]);
      const secretKey = secretCoder.encode([secretSeed, secretPRF, publicKey]);
      context.clean();
      cleanBytes(secretSeed, secretPRF, root, wotsAddr, topTreeAddr);
      return {
        publicKey,
        secretKey
      };
    },
    getPublicKey: (secretKey) => {
      const [_skSeed, _skPRF, pk] = secretCoder.decode(secretKey);
      return Uint8Array.from(pk);
    },
    sign: (msg, sk, opts2 = {}) => {
      opts2 = validateSigOpts(opts2, INTERNAL_SIG_OPT_KEYS2);
      let { extraEntropy: random } = opts2;
      const [skSeed, skPRF, pk] = secretCoder.decode(sk);
      const [pkSeed, _] = publicCoder.decode(pk);
      if (random === false)
        random = copyBytes2(pkSeed);
      else if (random === void 0)
        random = randomBytes3(N3);
      else
        random = copyBytes2(random);
      abytesDoc(random, N3);
      const context = getContext(pkSeed, skSeed);
      const R = context.PRFmsg(skPRF, random, msg);
      let { tree, leafIdx, md } = hashMessage(R, pk, msg, context);
      const wotsAddr = setAddr({
        type: AddressType.WOTS,
        tree,
        keypair: leafIdx
      });
      const roots = [];
      const forsLeaf = setAddr({ keypairAddr: wotsAddr });
      const forsTreeAddr = setAddr({ keypairAddr: wotsAddr });
      const indices = messageToIndices(md);
      const fors = [];
      for (let i = 0; i < indices.length; i++) {
        const idxOffset = i << A;
        setAddr({
          type: AddressType.FORSPRF,
          height: 0,
          index: indices[i] + idxOffset
        }, forsTreeAddr);
        const prf = copyBytes2(context.PRFaddr(forsTreeAddr));
        setAddr({ type: AddressType.FORSTREE }, forsTreeAddr);
        const { root: root2, authPath } = forsTreehash(context, indices[i], idxOffset, forsTreeAddr, forsLeaf);
        roots.push(root2);
        fors.push([prf, authPath]);
      }
      const forsPkAddr = setAddr({
        type: AddressType.FORSPK,
        keypairAddr: wotsAddr
      });
      const root = copyBytes2(context.thashN(K, concatBytes(...roots), forsPkAddr));
      const treeAddr = setAddr({ type: AddressType.HASHTREE });
      const wots = [];
      for (let i = 0; i < D3; i++, tree >>= BigInt(TREE_HEIGHT)) {
        setAddr({ tree, layer: i }, treeAddr);
        setAddr({ subtreeAddr: treeAddr, keypair: leafIdx }, wotsAddr);
        const { sigWots, sigAuth, root: r } = merkleSign(context, wotsAddr, treeAddr, leafIdx, root);
        root.set(r);
        cleanBytes(r);
        wots.push([sigWots, sigAuth]);
        leafIdx = Number(tree & getMaskBig(TREE_HEIGHT));
      }
      context.clean();
      const SIG = sigCoder.encode([R, fors, wots]);
      cleanBytes(R, random, treeAddr, wotsAddr, forsLeaf, forsTreeAddr, indices, roots);
      return SIG;
    },
    verify: (sig, msg, publicKey, opts2 = {}) => {
      validateVerOpts(opts2, INTERNAL_VER_OPT_KEYS2);
      const [pkSeed, pubRoot] = publicCoder.decode(publicKey);
      const pk = publicKey;
      abytesDoc(sig, void 0, "signature");
      if (sig.length !== sigCoder.bytesLen)
        return false;
      const [random, forsVec, wotsVec] = sigCoder.decode(sig);
      const context = getContext(pkSeed);
      let { tree, leafIdx, md } = hashMessage(random, pk, msg, context);
      const wotsAddr = setAddr({
        type: AddressType.WOTS,
        tree,
        keypair: leafIdx
      });
      const roots = [];
      const forsTreeAddr = setAddr({
        type: AddressType.FORSTREE,
        keypairAddr: wotsAddr
      });
      const indices = messageToIndices(md);
      for (let i = 0; i < forsVec.length; i++) {
        const [prf, authPath] = forsVec[i];
        const idxOffset = i << A;
        setAddr({ height: 0, index: indices[i] + idxOffset }, forsTreeAddr);
        const leaf = context.thash1(prf, forsTreeAddr);
        roots.push(copyBytes2(computeRoot(leaf, indices[i], idxOffset, authPath, A, context, forsTreeAddr)));
      }
      const forsPkAddr = setAddr({
        type: AddressType.FORSPK,
        keypairAddr: wotsAddr
      });
      let root = copyBytes2(context.thashN(K, concatBytes(...roots), forsPkAddr));
      const treeAddr = setAddr({ type: AddressType.HASHTREE });
      const wotsPkAddr = setAddr({ type: AddressType.WOTSPK });
      const wotsPk = new Uint8Array(WOTS_LEN * N3);
      for (let i = 0; i < wotsVec.length; i++, tree >>= BigInt(TREE_HEIGHT)) {
        const [wots, sigAuth] = wotsVec[i];
        setAddr({ tree, layer: i }, treeAddr);
        setAddr({ subtreeAddr: treeAddr, keypair: leafIdx }, wotsAddr);
        setAddr({ keypairAddr: wotsAddr }, wotsPkAddr);
        const lengths = chainLengths(root);
        for (let i2 = 0; i2 < WOTS_LEN; i2++) {
          setAddr({ chain: i2 }, wotsAddr);
          const steps = W - 1 - lengths[i2];
          const start = lengths[i2];
          const out = wotsPk.subarray(i2 * N3);
          out.set(wots.subarray(i2 * N3, (i2 + 1) * N3));
          for (let j = start; j < start + steps && j < W; j++) {
            setAddr({ hash: j }, wotsAddr);
            out.set(context.thash1(out, wotsAddr));
          }
        }
        const leaf = context.thashN(WOTS_LEN, wotsPk, wotsPkAddr);
        root = copyBytes2(computeRoot(leaf, leafIdx, 0, sigAuth, TREE_HEIGHT, context, treeAddr));
        leafIdx = Number(tree & getMaskBig(TREE_HEIGHT));
      }
      return equalBytes(root, pubRoot);
    }
  });
  return Object.freeze({
    info: Object.freeze({ type: "slh-dsa" }),
    internal,
    securityLevel,
    lengths: internal.lengths,
    keygen: internal.keygen,
    getPublicKey: internal.getPublicKey,
    sign: (msg, secretKey, opts2 = {}) => {
      opts2 = validateSigOpts(opts2);
      const M = getMessage(msg, opts2.context);
      const res = internal.sign(M, secretKey, { extraEntropy: opts2.extraEntropy });
      cleanBytes(M);
      return res;
    },
    verify: (sig, msg, publicKey, opts2 = {}) => {
      opts2 = validateVerOpts(opts2);
      return internal.verify(sig, getMessage(msg, opts2.context), publicKey);
    },
    prehash: (hash) => {
      checkHash(hash, securityLevel);
      const rawHash = hash;
      return Object.freeze({
        info: Object.freeze({ type: "hashslh-dsa" }),
        lengths: internal.lengths,
        keygen: internal.keygen,
        getPublicKey: internal.getPublicKey,
        sign: (msg, secretKey, opts2 = {}) => {
          opts2 = validateSigOpts(opts2);
          const M = getMessagePrehash(rawHash, msg, opts2.context);
          const res = internal.sign(M, secretKey, { extraEntropy: opts2.extraEntropy });
          cleanBytes(M);
          return res;
        },
        verify: (sig, msg, publicKey, opts2 = {}) => {
          opts2 = validateVerOpts(opts2);
          return internal.verify(sig, getMessagePrehash(rawHash, msg, opts2.context), publicKey);
        }
      });
    }
  });
}
var genSha = (h0, h1) => (opts) => (pub_seed, sk_seed) => {
  const { N: N3 } = opts;
  const stats = { prf: 0, thash: 0, hmsg: 0, gen_message_random: 0, mgf1: 0 };
  const counterB = new Uint8Array(4);
  const counterV = createView(counterB);
  const h0ps = h0.create().update(pub_seed).update(new Uint8Array(h0.blockLen - N3));
  const h1ps = h1.create().update(pub_seed).update(new Uint8Array(h1.blockLen - N3));
  const h0tmp = h0ps.clone();
  const h1tmp = h1ps.clone();
  const h0out = new Uint8Array(h0.outputLen);
  const h1out = new Uint8Array(h1.outputLen);
  const prfOut = new Uint8Array(h0.outputLen);
  const h0outN = h0out.subarray(0, N3);
  const h1outN = h1out.subarray(0, N3);
  const prfOutN = prfOut.subarray(0, N3);
  function mgf1(seed, length, hash) {
    stats.mgf1++;
    const out = new Uint8Array(Math.ceil(length / hash.outputLen) * hash.outputLen);
    if (length > 2 ** 32)
      throw new Error("mask too long");
    for (let counter = 0, o = out; o.length; counter++) {
      counterV.setUint32(0, counter, false);
      hash.create().update(seed).update(counterB).digestInto(o);
      o = o.subarray(hash.outputLen);
    }
    cleanBytes(out.subarray(length));
    return out.subarray(0, length);
  }
  const thash = (h, hTmp, out, outN) => (blocks, input, addr) => {
    stats.thash++;
    const len = blocks * N3;
    h._cloneInto(hTmp).update(addr).update(input.length === len ? input : input.subarray(0, len)).digestInto(out);
    return outN;
  };
  return {
    PRFaddr: (addr) => {
      if (!sk_seed)
        throw new Error("No sk seed");
      stats.prf++;
      h0ps._cloneInto(h0tmp).update(addr).update(sk_seed).digestInto(prfOut);
      return prfOutN;
    },
    PRFmsg: (skPRF, random, msg) => {
      stats.gen_message_random++;
      return hmac.create(h1, skPRF).update(random).update(msg).digest().subarray(0, N3);
    },
    Hmsg: (R, pk, m, outLen) => {
      stats.hmsg++;
      const seed = concatBytes(R.subarray(0, N3), pk.subarray(0, N3), h1.create().update(R.subarray(0, N3)).update(pk).update(m).digest());
      return mgf1(seed, outLen, h1);
    },
    thash1: thash(h0ps, h0tmp, h0out, h0outN).bind(null, 1),
    thashN: thash(h1ps, h1tmp, h1out, h1outN),
    clean: () => {
      h0ps.destroy();
      h1ps.destroy();
      h0tmp.destroy();
      h1tmp.destroy();
      cleanBytes(h0out, h1out, prfOut);
    }
  };
};
var SHA256_SIMPLE = /* @__PURE__ */ (() => ({
  isCompressed: true,
  getContext: genSha(sha2562, sha2562)
}))();
var slh_dsa_sha2_128s = /* @__PURE__ */ (() => gen(PARAMS2["128s"], SHA256_SIMPLE))();

// ../../packages/core/src/algorithms.js
var ALGORITHM_ML_DSA_65 = 1;
var ALGORITHM_SLH_DSA_SHA2_128S = 2;
function descriptor(id2, name, implementation2) {
  const { seed, publicKey, secretKey, signature } = implementation2.lengths;
  return Object.freeze({
    id: id2,
    name,
    seedBytes: seed,
    publicKeyBytes: publicKey,
    secretKeyBytes: secretKey,
    signatureBytes: signature
  });
}
var ml = descriptor(ALGORITHM_ML_DSA_65, "ML-DSA-65", ml_dsa65);
var slh = descriptor(ALGORITHM_SLH_DSA_SHA2_128S, "SLH-DSA-SHA2-128s", slh_dsa_sha2_128s);
function algorithmInfo(algorithm) {
  switch (algorithm) {
    case ALGORITHM_ML_DSA_65:
    case "ALGORITHM_ML_DSA_65":
    case "ML-DSA-65":
      return ml;
    case ALGORITHM_SLH_DSA_SHA2_128S:
    case "ALGORITHM_SLH_DSA_SHA2_128S":
    case "SLH-DSA-SHA2-128s":
      return slh;
    default:
      throw new Error("Unsupported PQCAuth algorithm");
  }
}
function bytes(value, label, size) {
  if (!ArrayBuffer.isView(value) || Object.prototype.toString.call(value) !== "[object Uint8Array]") {
    throw new TypeError(`${label} must be a Uint8Array`);
  }
  if (size !== void 0 && value.length !== size) throw new RangeError(`${label} must be ${size} bytes`);
  return value;
}
function implementation(info) {
  return info === ml ? ml_dsa65 : slh_dsa_sha2_128s;
}
var encoder = new TextEncoder();
function domainSeparated(context, message) {
  const c = typeof context === "string" ? encoder.encode(context) : bytes(context, "context");
  if (c.length > 255) throw new RangeError("context too large");
  bytes(message, "message");
  const out = new Uint8Array(2 + c.length + message.length);
  out[1] = c.length;
  out.set(c, 2);
  out.set(message, 2 + c.length);
  return out;
}
function verifyProtocol(algorithm, publicKey, context, doc, signature) {
  const info = algorithmInfo(algorithm);
  bytes(publicKey, "publicKey", info.publicKeyBytes);
  bytes(signature, "signature", info.signatureBytes);
  return implementation(info).verify(signature, domainSeparated(context, doc), publicKey);
}

// ../../packages/core/src/protocol.js
var KEY_ROLE_SIGNING = 1;
var KEY_ROLE_RECOVERY = 2;
var FORMAT_VERSION_V1 = 1;
var TX_CONTEXT = "doravota/pqcauth/tx/v1";
var REGISTER_CONTEXT = "doravota/pqcauth/register/v1";
var ROTATE_CONTEXT = "doravota/pqcauth/rotate/v1";
var ROTATE_RECOVERY_CONTEXT = "doravota/pqcauth/rotate-recovery/v1";
var RECOVERY_KEY_PROOF_CONTEXT = "doravota/pqcauth/recover-key-proof/v1";
var EXTENSION_TYPE_URL = "/doravota.pqcauth.v1.ExtensionPQCAuth";
var te = new TextEncoder();
function accountNumberOf(info) {
  if (!info || typeof info !== "object" || Array.isArray(info)) throw Error("Missing account info");
  const { account_number = "0" } = info;
  return uint64(account_number, "account_number").toString();
}
function uint64(value, name = "uint64") {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${name} must be a safe unsigned integer`);
  } else if (typeof value === "string") {
    if (value.length > 20 || !/^(0|[1-9][0-9]*)$/.test(value)) throw new Error(`${name} must be a canonical unsigned decimal string`);
  } else if (typeof value !== "bigint") {
    throw new Error(`${name} must be a bigint, decimal string, or safe integer`);
  }
  const n = BigInt(value);
  if (n < 0n || n > 0xffffffffffffffffn) throw new Error(`${name} is outside uint64 range`);
  return n;
}
function uint32(value) {
  const n = uint64(value, "uint32");
  if (n > 0xffffffffn) throw new Error("Value is outside uint32 range");
  return n;
}
function uvarint(value) {
  let n = uint64(value);
  const out = [];
  do {
    let b = Number(n & 0x7fn);
    n >>= 7n;
    if (n) b |= 128;
    out.push(b);
  } while (n);
  return Uint8Array.from(out);
}
function concat(...parts) {
  const len = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
var tag = (no, wt) => uvarint(BigInt(no) << 3n | BigInt(wt));
var vi = (no, v) => uint64(v) === 0n ? new Uint8Array() : concat(tag(no, 0), uvarint(v));
function ld(no, data) {
  const b = typeof data === "string" ? te.encode(data) : data;
  return b.length === 0 ? new Uint8Array() : concat(tag(no, 2), uvarint(b.length), b);
}
function wireAlgorithm(value = ALGORITHM_ML_DSA_65) {
  return algorithmInfo(value);
}
function positiveUint64(value) {
  const n = uint64(value);
  if (n === 0n) throw new RangeError("Expected positive uint64");
  return n;
}
function requiredText(value, label) {
  if (typeof value !== "string" || !value.length) throw new Error(`${label} must be a nonempty string`);
  return value;
}
function nonemptyBytes(value, label) {
  bytes(value, label);
  if (!value.length) throw new Error(`${label} must not be empty`);
  return value;
}
function proofContext(role, purpose) {
  switch (purpose) {
    case "register-signing":
      if (role === KEY_ROLE_SIGNING) return REGISTER_CONTEXT;
      break;
    case "register-recovery":
      if (role === KEY_ROLE_RECOVERY) return REGISTER_CONTEXT;
      break;
    case "rotate-signing":
      if (role === KEY_ROLE_SIGNING) return ROTATE_CONTEXT;
      break;
    case "rotate-recovery":
      if (role === KEY_ROLE_RECOVERY) return ROTATE_RECOVERY_CONTEXT;
      break;
    case "recover-signing":
      if (role === KEY_ROLE_SIGNING) return RECOVERY_KEY_PROOF_CONTEXT;
      break;
  }
  throw new Error("Invalid key proof role or purpose");
}
function keyProofDocV1(d) {
  const id2 = positiveUint64(d.proposedKeyId);
  const info = wireAlgorithm(d.algorithm);
  proofContext(d.role, d.purpose);
  return concat(
    vi(1, FORMAT_VERSION_V1),
    ld(2, nonemptyBytes(d.networkId, "networkId")),
    ld(3, requiredText(d.chainId, "chainId")),
    ld(4, requiredText(d.owner, "owner")),
    vi(5, id2),
    vi(6, info.id),
    ld(7, bytes(d.publicKey, "publicKey", info.publicKeyBytes)),
    vi(8, d.role),
    ld(9, d.purpose),
    vi(10, d.currentPolicyVersion ?? 0)
  );
}
function pqcSignDocV1(d) {
  return concat(
    vi(1, FORMAT_VERSION_V1),
    ld(2, nonemptyBytes(d.networkId, "networkId")),
    ld(3, requiredText(d.chainId, "chainId")),
    vi(4, d.accountNumber),
    vi(5, d.sequence),
    vi(6, uint32(d.signerIndex ?? 0)),
    ld(7, requiredText(d.signer, "signer")),
    vi(8, positiveUint64(d.keyId)),
    vi(9, wireAlgorithm(d.algorithm).id),
    vi(10, d.policyVersion),
    ld(11, bytes(d.bodyWithoutPqcAuth, "bodyWithoutPqcAuth")),
    ld(12, bytes(d.authInfo, "authInfo"))
  );
}
var coin = (denom, amount) => concat(ld(1, denom), ld(2, String(amount)));
var any = (typeUrl, value) => concat(ld(1, typeUrl), ld(2, value));
function msgSend(from, to, denom, amount) {
  return any("/cosmos.bank.v1beta1.MsgSend", concat(ld(1, from), ld(2, to), ld(3, coin(denom, amount))));
}
function msgDelegate(owner, validator, denom, amount) {
  return any("/cosmos.staking.v1beta1.MsgDelegate", concat(ld(1, owner), ld(2, validator), ld(3, coin(denom, amount))));
}
function msgSetProtection(owner, enabled) {
  if (typeof enabled !== "boolean") throw new Error("enabled must be a boolean");
  return any("/doravota.pqcauth.v1.MsgSetProtection", concat(ld(1, owner), vi(2, enabled ? 1 : 0)));
}
function rotation(type, owner, newKeyId, publicKey, proof, algorithm) {
  const info = wireAlgorithm(algorithm);
  return any(type, concat(
    ld(1, requiredText(owner, "owner")),
    vi(2, positiveUint64(newKeyId)),
    vi(3, info.id),
    ld(4, bytes(publicKey, "newPublicKey", info.publicKeyBytes)),
    ld(5, bytes(proof, "newKeyProof", info.signatureBytes))
  ));
}
function msgRotateKey(owner, newKeyId, newPublicKey, proof, algorithm) {
  return rotation("/doravota.pqcauth.v1.MsgRotateKey", owner, newKeyId, newPublicKey, proof, algorithm);
}
function msgRegisterKey(m) {
  const id2 = positiveUint64(m.expectedSigningKeyId);
  const signing = wireAlgorithm(m.signingAlgorithm), recovery = wireAlgorithm(m.recoveryAlgorithm);
  bytes(m.signingPublicKey, "signingPublicKey", signing.publicKeyBytes);
  bytes(m.recoveryPublicKey, "recoveryPublicKey", recovery.publicKeyBytes);
  if (signing === recovery && bytesEqual(m.signingPublicKey, m.recoveryPublicKey)) throw new Error("Signing and recovery keys must differ");
  return any("/doravota.pqcauth.v1.MsgRegisterKey", concat(
    ld(1, requiredText(m.owner, "owner")),
    vi(2, id2),
    vi(3, signing.id),
    ld(4, m.signingPublicKey),
    ld(5, bytes(m.signingKeyProof, "signingKeyProof", signing.signatureBytes)),
    vi(6, 1),
    vi(7, recovery.id),
    ld(8, m.recoveryPublicKey),
    ld(9, bytes(m.recoveryKeyProof, "recoveryKeyProof", recovery.signatureBytes))
  ));
}
function msgCancelRecovery(owner, pendingSigningKeyId, pendingPolicyVersion) {
  return any("/doravota.pqcauth.v1.MsgCancelRecovery", concat(
    ld(1, requiredText(owner, "owner")),
    vi(2, positiveUint64(pendingSigningKeyId)),
    vi(3, positiveUint64(pendingPolicyVersion))
  ));
}
function txBody(messages, memo = "", extensionOptions = [], timeoutHeight = 0) {
  return concat(...messages.map((m) => ld(1, m)), ld(2, memo), vi(3, timeoutHeight), ...extensionOptions.map((e) => ld(1023, e)));
}
function authInfo({ pubkey, sequence, denom, feeAmount, gasLimit }) {
  const pk = any("/cosmos.crypto.secp256k1.PubKey", ld(1, pubkey));
  const modeInfo = ld(1, vi(1, 1));
  const signerInfo = concat(ld(1, pk), ld(2, modeInfo), vi(3, sequence));
  const fee = concat(ld(1, coin(denom, feeAmount)), vi(2, gasLimit));
  return concat(ld(1, signerInfo), ld(2, fee));
}
function pqcExtension(signers) {
  const entries = Array.isArray(signers) ? signers : [signers];
  if (!entries.length || entries.length > 8) throw new RangeError("Expected 1 to 8 PQC signers");
  let previous = -1n;
  const encoded = entries.map((s) => {
    const index = uint32(s.signerIndex ?? 0);
    if (index <= previous) throw new Error("PQC signer indices must be strictly increasing");
    previous = index;
    const info = wireAlgorithm(s.algorithm);
    const entry = concat(
      ld(1, requiredText(s.signer, "signer")),
      vi(2, index),
      vi(3, positiveUint64(s.keyId)),
      vi(4, info.id),
      vi(5, positiveUint64(s.policyVersion)),
      ld(6, bytes(s.signature, "signature", info.signatureBytes))
    );
    return ld(2, entry);
  });
  const extension = concat(vi(1, FORMAT_VERSION_V1), ...encoded);
  if (extension.length > 65536) throw new RangeError("PQC extension exceeds 64 KiB");
  return any(EXTENSION_TYPE_URL, extension);
}
var txRaw = (body, auth, sig) => concat(ld(1, body), ld(2, auth), ld(3, sig));
var directSignDoc = (body, auth, chainId, accountNumber) => concat(ld(1, body), ld(2, auth), ld(3, chainId), vi(4, accountNumber));
function encodeExplorerMessage({ typeUrl, value: v }) {
  let data;
  switch (typeUrl) {
    case "/cosmos.bank.v1beta1.MsgSend":
      data = concat(ld(1, v.fromAddress), ld(2, v.toAddress), ...v.amount.map((c) => ld(3, coin(c.denom, c.amount))));
      break;
    case "/cosmos.staking.v1beta1.MsgDelegate":
    case "/cosmos.staking.v1beta1.MsgUndelegate":
      data = concat(ld(1, v.delegatorAddress), ld(2, v.validatorAddress), ld(3, coin(v.amount.denom, v.amount.amount)));
      break;
    case "/cosmos.staking.v1beta1.MsgBeginRedelegate":
      data = concat(ld(1, v.delegatorAddress), ld(2, v.validatorSrcAddress), ld(3, v.validatorDstAddress), ld(4, coin(v.amount.denom, v.amount.amount)));
      break;
    case "/cosmos.distribution.v1beta1.MsgWithdrawDelegatorReward":
      data = concat(ld(1, v.delegatorAddress), ld(2, v.validatorAddress));
      break;
    case "/cosmos.distribution.v1beta1.MsgWithdrawValidatorCommission":
      data = ld(1, v.validatorAddress);
      break;
    case "/cosmos.gov.v1.MsgVote":
      data = concat(vi(1, v.proposalId), ld(2, v.voter), vi(3, v.option), ld(4, v.metadata));
      break;
    case "/cosmos.gov.v1.MsgDeposit":
      data = concat(vi(1, v.proposalId), ld(2, v.depositor), ...v.amount.map((c) => ld(3, coin(c.denom, c.amount))));
      break;
    case "/ibc.applications.transfer.v1.MsgTransfer": {
      const h = concat(vi(1, v.timeoutHeight.revisionNumber), vi(2, v.timeoutHeight.revisionHeight));
      data = concat(ld(1, v.sourcePort), ld(2, v.sourceChannel), ld(3, coin(v.token.denom, v.token.amount)), ld(4, v.sender), ld(5, v.receiver), h.length ? ld(6, h) : Uint8Array.of(50, 0), vi(7, v.timeoutTimestamp), ld(8, v.memo));
      break;
    }
    default:
      throw Error("Unsupported Explorer message");
  }
  return any(typeUrl, data);
}

// ../../node_modules/@noble/hashes/legacy.js
var Rho160 = /* @__PURE__ */ Uint8Array.from([
  7,
  4,
  13,
  1,
  10,
  6,
  15,
  3,
  12,
  0,
  9,
  5,
  2,
  14,
  11,
  8
]);
var Id160 = /* @__PURE__ */ (() => Uint8Array.from(new Array(16).fill(0).map((_, i) => i)))();
var Pi160 = /* @__PURE__ */ (() => Id160.map((i) => (9 * i + 5) % 16))();
var idxLR = /* @__PURE__ */ (() => {
  const L = [Id160];
  const R = [Pi160];
  const res = [L, R];
  for (let i = 0; i < 4; i++)
    for (let j of res)
      j.push(j[i].map((k) => Rho160[k]));
  return res;
})();
var idxL = /* @__PURE__ */ (() => idxLR[0])();
var idxR = /* @__PURE__ */ (() => idxLR[1])();
var shifts160 = /* @__PURE__ */ [
  [11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8],
  [12, 13, 11, 15, 6, 9, 9, 7, 12, 15, 11, 13, 7, 8, 7, 7],
  [13, 15, 14, 11, 7, 7, 6, 8, 13, 14, 13, 12, 5, 5, 6, 9],
  [14, 11, 12, 14, 8, 6, 5, 5, 15, 12, 15, 14, 9, 9, 8, 6],
  [15, 12, 13, 13, 9, 5, 8, 6, 14, 11, 12, 11, 8, 6, 5, 5]
].map((i) => Uint8Array.from(i));
var shiftsL160 = /* @__PURE__ */ idxL.map((idx, i) => idx.map((j) => shifts160[i][j]));
var shiftsR160 = /* @__PURE__ */ idxR.map((idx, i) => idx.map((j) => shifts160[i][j]));
var Kl160 = /* @__PURE__ */ Uint32Array.from([
  0,
  1518500249,
  1859775393,
  2400959708,
  2840853838
]);
var Kr160 = /* @__PURE__ */ Uint32Array.from([
  1352829926,
  1548603684,
  1836072691,
  2053994217,
  0
]);
function ripemd_f(group, x, y, z) {
  if (group === 0)
    return x ^ y ^ z;
  if (group === 1)
    return x & y | ~x & z;
  if (group === 2)
    return (x | ~y) ^ z;
  if (group === 3)
    return x & z | y & ~z;
  return x ^ (y | ~z);
}
var BUF_160 = /* @__PURE__ */ new Uint32Array(16);
var _RIPEMD160 = class extends HashMD {
  h0 = 1732584193 | 0;
  h1 = 4023233417 | 0;
  h2 = 2562383102 | 0;
  h3 = 271733878 | 0;
  h4 = 3285377520 | 0;
  constructor() {
    super(64, 20, 8, true);
  }
  get() {
    const { h0, h1, h2, h3, h4 } = this;
    return [h0, h1, h2, h3, h4];
  }
  set(h0, h1, h2, h3, h4) {
    this.h0 = h0 | 0;
    this.h1 = h1 | 0;
    this.h2 = h2 | 0;
    this.h3 = h3 | 0;
    this.h4 = h4 | 0;
  }
  _cloneInto(to) {
    (to ||= new this.constructor()).set(...this.get());
    return this._cloneIntoMeta(to);
  }
  process(view, offset) {
    for (let i = 0; i < 16; i++, offset += 4)
      BUF_160[i] = view.getUint32(offset, true);
    let al = this.h0 | 0, ar = al, bl = this.h1 | 0, br = bl, cl = this.h2 | 0, cr = cl, dl = this.h3 | 0, dr = dl, el = this.h4 | 0, er = el;
    for (let group = 0; group < 5; group++) {
      const rGroup = 4 - group;
      const hbl = Kl160[group], hbr = Kr160[group];
      const rl = idxL[group], rr = idxR[group];
      const sl = shiftsL160[group], sr = shiftsR160[group];
      for (let i = 0; i < 16; i++) {
        const tl = rotl(al + ripemd_f(group, bl, cl, dl) + BUF_160[rl[i]] + hbl, sl[i]) + el | 0;
        al = el, el = dl, dl = rotl(cl, 10) | 0, cl = bl, bl = tl;
      }
      for (let i = 0; i < 16; i++) {
        const tr = rotl(ar + ripemd_f(rGroup, br, cr, dr) + BUF_160[rr[i]] + hbr, sr[i]) + er | 0;
        ar = er, er = dr, dr = rotl(cr, 10) | 0, cr = br, br = tr;
      }
    }
    this.set(this.h1 + cl + dr | 0, this.h2 + dl + er | 0, this.h3 + el + ar | 0, this.h4 + al + br | 0, this.h0 + bl + cr | 0);
  }
  roundClean() {
    clean(BUF_160);
  }
  destroy() {
    this.destroyed = true;
    clean(this.buffer);
    this.set(0, 0, 0, 0, 0);
  }
};
var ripemd160 = /* @__PURE__ */ createHasher(() => new _RIPEMD160());

// ../../node_modules/@noble/curves/abstract/curve.js
var _0n4 = /* @__PURE__ */ BigInt(0);
var _1n5 = /* @__PURE__ */ BigInt(1);
var _4n2 = /* @__PURE__ */ BigInt(4);
var BLIND_BYTES = 16;
var BLIND_BITS = 128;
var FW_WINDOW = 5;
var TABLE_BYTES_MAX = /* @__PURE__ */ (() => 2 ** 31)();
function validatePointCons(Point) {
  const pc = Point;
  if (typeof pc !== "function")
    throw new TypeError('"Point" expected constructor, got type=' + typeof Point);
  afunction(pc.fromAffine, "Point.fromAffine");
  afunction(pc.fromBytes, "Point.fromBytes");
  afunction(pc.fromHex, "Point.fromHex");
  aobject2(pc.BASE, "Point.BASE");
  aobject2(pc.ZERO, "Point.ZERO");
  validateField(pc.Fp);
  validateField(pc.Fn);
}
function normalizeZ(c, points) {
  validatePointCons(c);
  validateMSMPoints(points, c);
  const invertedZs = FpInvertBatch(c.Fp, points.map((p) => p.Z));
  return points.map((p, i) => c.fromAffine(p.toAffine(invertedZs[i])));
}
function validateW(W, bits, min = 1) {
  if (!Number.isSafeInteger(W) || W < min || W > bits)
    throw new Error("invalid window size, expected [" + min + ".." + bits + "], got W=" + W);
}
function validateTableBytes(numPoints, fpBytes) {
  const bytes2 = numPoints * (4 * fpBytes + 128);
  if (bytes2 > TABLE_BYTES_MAX)
    throw new Error("invalid window size: table would need ~" + Math.ceil(bytes2 / 2 ** 20) + " MiB, max " + TABLE_BYTES_MAX / 2 ** 20 + " MiB");
}
function probeRandomBytes(randomBytes4, length) {
  if (randomBytes4 === void 0)
    return void 0;
  afunction(randomBytes4, "randomBytes");
  try {
    const probe = randomBytes4(length);
    if (!isBytes2(probe) || probe.length !== length)
      return void 0;
  } catch {
    return void 0;
  }
  return randomBytes4;
}
function validateMSMPoints(points, c) {
  aarray(points, "points");
  points.forEach((p, i) => {
    if (!(p instanceof c))
      throw new Error("invalid point at index " + i);
  });
}
function validateMSMScalars(scalars, field, maxScalar) {
  if (!Array.isArray(scalars))
    throw new Error("array of scalars expected");
  scalars.forEach((s, i) => {
    const ok = maxScalar === void 0 ? field.isValid(s) : isPosBig(s) && s < maxScalar;
    if (!ok)
      throw new Error("invalid scalar at index " + i);
  });
}
var pointWindowSizes = /* @__PURE__ */ new WeakMap();
function getWindowSize(P) {
  return pointWindowSizes.get(P) || 1;
}
function oddMultiples(p, size) {
  const dbl = p.double();
  const t = [p];
  for (let j = 1; j < size; j++)
    t.push(t[j - 1].add(dbl));
  return t;
}
function wnafDigits(n, W) {
  const size = 2 ** W;
  const half = size / 2;
  const mask = BigInt(size - 1);
  const d = [];
  while (n > _0n4) {
    let w = 0;
    if (n & _1n5) {
      w = Number(n & mask);
      if (w >= half)
        w -= size;
      n -= BigInt(w);
    }
    d.push(w);
    n >>= _1n5;
  }
  return d;
}
function signedWindowDigits(n, W, windows) {
  const size = 2 ** W;
  const half = size / 2;
  const mask = BigInt(size - 1);
  const shiftBy = BigInt(W);
  const d = [];
  for (let w = 0; w < windows; w++) {
    let v = Number(n & mask);
    n >>= shiftBy;
    if (v > half) {
      v -= size;
      n += _1n5;
    }
    d.push(v);
  }
  if (n !== _0n4)
    throw new Error("invalid wnaf");
  return d;
}
function wnafWalk(zero, tables, digits) {
  let max = 0;
  for (const d of digits)
    max = Math.max(max, d.length);
  let acc = zero;
  for (let bit = max - 1; bit >= 0; bit--) {
    if (bit !== max - 1)
      acc = acc.double();
    for (let i = 0; i < digits.length; i++) {
      const w = digits[i][bit];
      if (w) {
        const item = tables[i][Math.abs(w) - 1 >> 1];
        acc = acc.add(w < 0 ? item.negate() : item);
      }
    }
  }
  return acc;
}
var ScalarMultiplier = class {
  Point;
  BASE;
  ZERO;
  randomBytes;
  wnafPrecomputes = /* @__PURE__ */ new WeakMap();
  baseCanBeBlinded;
  bits;
  // Parametrized with a given Point class (not individual point)
  constructor(Point, randomBytes4) {
    validatePointCons(Point);
    this.randomBytes = probeRandomBytes(randomBytes4, BLIND_BYTES);
    this.Point = Point;
    this.BASE = Point.BASE;
    this.ZERO = Point.ZERO;
    this.bits = Point.Fn.BITS;
  }
  /**
   * Creates a signed fixed-window wNAF precomputation table: for every window w, the
   * multiples `[1..2^(W−1)]⋅2^(w⋅W)⋅P`, flattened. All doublings are baked into the table,
   * so cached multiplication is additions-only. `windows = ceil(bits/W) + 1`: the extra
   * window absorbs the final carry of signed-digit recoding.
   * For a 256-bit curve and W=6, the table is 44⋅32 = 1408 points.
   * @param point - Point instance
   * @param W - window size
   * @param bits - scalar bitlength the table must cover
   */
  buildWnafTable(point, W, bits) {
    const windows = Math.ceil(bits / W) + 1;
    const half = 2 ** (W - 1);
    const comp = [];
    let base = point;
    for (let w = 0; w < windows; w++) {
      let acc = base;
      for (let i = 0; i < half; i++) {
        comp.push(acc);
        acc = acc.add(base);
      }
      base = comp[comp.length - 1].double();
    }
    return { W, bits, windows, comp };
  }
  /**
   * Implements ec multiplication using precomputed signed fixed-window wNAF tables.
   * Constant-time: fixed window count with one table addition per window — zero digits feed
   * the fake accumulator — and no doublings; the lookup scans the whole window slice.
   * Scalar bounds are validated by the public entry points ({@link ScalarMultiplier.mulCT},
   * {@link ScalarMultiplier.mulCTBlinded}, {@link ScalarMultiplier.mulUnsafe});
   * signedWindowDigits throws if `n` exceeds the table.
   * @returns real and fake (for const-time) points
   */
  wnafCachedCT(precomputes, n) {
    const { W, windows, comp } = precomputes;
    const half = 2 ** (W - 1);
    const digits = signedWindowDigits(n, W, windows);
    let p = this.ZERO;
    let f = this.BASE;
    for (let w = 0; w < windows; w++) {
      const digit = digits[w];
      const start = w * half;
      const idx = Math.abs(digit) - 1;
      let sel = comp[start];
      for (let i = 1; i < half; i++)
        sel = i === idx ? comp[start + i] : sel;
      const neg = sel.negate();
      if (digit === 0)
        f = f.add(comp[start]);
      else
        p = p.add(digit < 0 ? neg : sel);
    }
    return { p, f };
  }
  // Cache key is point identity plus (W, bits); at most two entries exist per point (public-width
  // `Fn.BITS` and blinded `Fn.BITS + BLIND_BITS`). Callers must not reuse the same point with
  // incompatible `transform(...)` layouts and expect a separate cache entry.
  getWnafPrecomputes(W, point, bits, transform) {
    let entries = this.wnafPrecomputes.get(point);
    let comp = entries?.find((entry) => entry.W === W && entry.bits === bits);
    if (!comp) {
      comp = this.buildWnafTable(point, W, bits);
      if (typeof transform === "function")
        comp = { ...comp, comp: transform(comp.comp) };
      if (!entries) {
        entries = [];
        this.wnafPrecomputes.set(point, entries);
      }
      entries.push(comp);
    }
    return comp;
  }
  assertPoint(point) {
    if (!(point instanceof this.Point))
      throw new TypeError('"point" expected Point instance, got type=' + typeof point);
  }
  // Shared prologue of the constant-time entry points. Rejects scalar 0: in key/signature-style
  // callers a zero scalar means broken upstream plumbing, and concrete Points already reject it.
  // Uses inRange instead of Fn.isValidNot0: validateField() only certifies the arithmetic subset.
  validateMulInput(point, scalar) {
    this.assertPoint(point);
    if (!inRange(scalar, _1n5, this.Point.Fn.ORDER))
      throw new Error("invalid scalar");
  }
  // Constant-time dispatch shared by mulCT / mulCTBlinded. Un-precomputed points (W===1, e.g.
  // ECDH peer keys) skip building a throwaway cached table in favor of a small fixed-window
  // multiply. `n` must be < 2^bits.
  runCT(point, n, bits, transform) {
    const W = getWindowSize(point);
    if (W === 1)
      return this.fixedWindowCT(point, n, bits);
    return this.wnafCachedCT(this.getWnafPrecomputes(W, point, bits, transform), n);
  }
  mulCT(point, scalar, transform) {
    this.validateMulInput(point, scalar);
    return this.runCT(point, scalar, this.bits, transform);
  }
  mulCTBlinded(point, scalar, transform) {
    this.validateMulInput(point, scalar);
    if (this.randomBytes === void 0)
      throw new Error("randomBytes is required for scalar blinding");
    const bits = this.Point.Fn.BITS + BLIND_BITS;
    const blind = this.randomBytes(BLIND_BYTES);
    if (!isBytes2(blind) || blind.length !== BLIND_BYTES)
      throw new Error("randomBytes returned invalid byte array");
    blind[0] = blind[0] & 63 | 128;
    const n = scalar + bytesToNumberBE(blind) * this.Point.Fn.ORDER;
    return this.runCT(point, n, bits, transform);
  }
  /**
   * Constant-time multiplication `n*point` for an un-precomputed point, via a small fixed window.
   * A cached wNAF table only pays off when reused; a flat 2^FW_WINDOW table (`size-1` adds) is
   * far cheaper to build for a single use. The point-operation sequence is independent of `n`:
   * build the table, then per window exactly FW_WINDOW doublings, a data-oblivious scan over
   * every table entry, and one addition (adds the identity when the window digit is 0 — never
   * skipped).
   *
   * `n` must be `< 2^bits`. Assumes complete addition (adding the identity costs the same as any
   * add), which holds for the Weierstrass/Edwards point types used here. The table is left in
   * projective form (no normalizeZ): normalizing this small a table costs more than the
   * mixed-add savings it would buy for a single multiply.
   * @returns real point `p`; `f` duplicates it only to match {@link wnafCachedCT}'s return shape
   * (this path needs no fake accumulator — its op-count is already scalar-independent).
   */
  fixedWindowCT(point, n, bits) {
    const W = FW_WINDOW;
    const size = 1 << W;
    const mask = bitMask(W);
    const table = new Array(size);
    table[0] = this.ZERO;
    for (let i = 1; i < size; i++)
      table[i] = table[i - 1].add(point);
    const windows = Math.ceil(bits / W);
    let acc = this.ZERO;
    for (let window = windows - 1; window >= 0; window--) {
      if (window !== windows - 1)
        for (let d = 0; d < W; d++)
          acc = acc.double();
      const digit = Number(n >> BigInt(window * W) & mask);
      let sel = table[0];
      for (let i = 1; i < size; i++)
        sel = i === digit ? table[i] : sel;
      acc = acc.add(sel);
    }
    return { p: acc, f: acc };
  }
  shouldBlind(point, cofactor) {
    if (this.randomBytes === void 0)
      return false;
    if (cofactor === _1n5)
      return true;
    if (point !== this.BASE)
      return false;
    if (this.baseCanBeBlinded === void 0)
      this.baseCanBeBlinded = this.mulUnsafe(this.BASE, this.Point.Fn.ORDER).is0();
    return this.baseCanBeBlinded;
  }
  mulSecret(point, scalar, cofactor, transform) {
    return this.shouldBlind(point, cofactor) ? this.mulCTBlinded(point, scalar, transform) : this.mulCT(point, scalar, transform);
  }
  mulUnsafe(point, scalar, transform) {
    this.assertPoint(point);
    if (!isPosBig(scalar))
      throw new Error("invalid scalar");
    const W = getWindowSize(point);
    if (W === 1 || scalar >= this.Point.Fn.ORDER)
      return mulAddUnsafe(this.Point, [point], [scalar], true);
    const precomputes = this.getWnafPrecomputes(W, point, this.bits, transform);
    return this.wnafCachedCT(precomputes, scalar).p;
  }
  // Remembers the window size used for precomputed wNAF multiplication of the given point
  // and drops any previously built tables. Usually only the base point is precomputed.
  // W=1 resets the point to the un-precomputed (table-less) paths.
  // W is additionally capped so tables stay under ~2 GiB ({@link TABLE_BYTES_MAX}).
  setWindowSize(point, W) {
    this.assertPoint(point);
    validateW(W, this.bits);
    const windows = Math.ceil((this.bits + BLIND_BITS) / W) + 1;
    validateTableBytes(windows * 2 ** (W - 1), this.Point.Fp.BYTES);
    pointWindowSizes.set(point, W);
    this.wnafPrecomputes.delete(point);
  }
  // True when a window size is set: tables themselves are built lazily on first multiply.
  hasWindowSize(point) {
    return getWindowSize(point) !== 1;
  }
};
function mulAddUnsafe(c, points, scalars, allowOversized = false) {
  validatePointCons(c);
  validateMSMPoints(points, c);
  abool2(allowOversized, "allowOversized");
  validateMSMScalars(scalars, c.Fn, allowOversized ? c.Fn.ORDER ** _4n2 : void 0);
  if (points.length !== scalars.length)
    throw new Error("arrays of points and scalars must have equal length");
  const tables = points.map((p) => oddMultiples(p, 4));
  const digits = scalars.map((n) => wnafDigits(n, 4));
  return wnafWalk(c.ZERO, tables, digits);
}
function createField(order, field, isLE2) {
  if (field) {
    if (field.ORDER !== order)
      throw new Error("Field.ORDER must match order: Fp == p, Fn == n");
    validateField(field);
    return field;
  } else {
    return Field(order, { isLE: isLE2 });
  }
}
function createCurveFields(type, CURVE, curveOpts = {}, FpFnLE) {
  if (type !== "weierstrass" && type !== "edwards")
    throw new Error('expected curve type "weierstrass" or "edwards"');
  if (FpFnLE === void 0)
    FpFnLE = type === "edwards";
  if (!CURVE || typeof CURVE !== "object")
    throw new Error(`expected valid ${type} CURVE object`);
  validateObject(curveOpts);
  for (const p of ["p", "n", "h"]) {
    const val = CURVE[p];
    if (!(isPosBig(val) && val !== _0n4))
      throw new Error(`CURVE.${p} must be positive bigint`);
  }
  const Fp = createField(CURVE.p, curveOpts.Fp, FpFnLE);
  const Fn = createField(CURVE.n, curveOpts.Fn, FpFnLE);
  const _b = type === "weierstrass" ? "b" : "d";
  const params = ["Gx", "Gy", "a", _b];
  for (const p of params) {
    if (!Fp.isValid(CURVE[p]))
      throw new Error(`CURVE.${p} must be valid field element of CURVE.Fp`);
  }
  CURVE = Object.freeze(Object.assign({}, CURVE));
  return { CURVE, Fp, Fn };
}
function createKeygen(randomSecretKey, getPublicKey) {
  return function keygen(seed) {
    const secretKey = randomSecretKey(seed);
    return { secretKey, publicKey: getPublicKey(secretKey) };
  };
}

// ../../node_modules/@noble/curves/abstract/der.js
var _0n5 = /* @__PURE__ */ BigInt(0);
var DERErr = class extends Error {
  constructor(m = "") {
    super(m);
  }
};
var _DER = {
  // asn.1 DER encoding utils
  Err: DERErr,
  // Basic building block is TLV (Tag-Length-Value)
  _tlv: {
    encode: (tag2, data) => {
      const { Err: E } = _DER;
      asafenumber(tag2, "tag");
      if (tag2 < 0 || tag2 > 255)
        throw new E("tlv.encode: wrong tag");
      astring(data, "data");
      if (data.length & 1)
        throw new E("tlv.encode: unpadded data");
      const dataLen = data.length / 2;
      const len = numberToHexUnpadded(dataLen);
      if (len.length / 2 & 128)
        throw new E("tlv.encode: long form length too big");
      const lenLen = dataLen > 127 ? numberToHexUnpadded(len.length / 2 | 128) : "";
      const t = numberToHexUnpadded(tag2);
      return t + lenLen + len + data;
    },
    // v - value, l - left bytes (unparsed)
    decode(tag2, data) {
      const { Err: E } = _DER;
      data = abytes2(data, void 0, "DER data");
      let pos = 0;
      if (tag2 < 0 || tag2 > 255)
        throw new E("tlv.decode: wrong tag");
      if (data.length < 2 || data[pos++] !== tag2)
        throw new E("tlv.decode: wrong tlv");
      const first = data[pos++];
      const isLong2 = !!(first & 128);
      let length = 0;
      if (!isLong2)
        length = first;
      else {
        const lenLen = first & 127;
        if (!lenLen)
          throw new E("tlv.decode(long): indefinite length not supported");
        if (lenLen > 4)
          throw new E("tlv.decode(long): byte length is too big");
        const lengthBytes = data.subarray(pos, pos + lenLen);
        if (lengthBytes.length !== lenLen)
          throw new E("tlv.decode: length bytes not complete");
        if (lengthBytes[0] === 0)
          throw new E("tlv.decode(long): zero leftmost byte");
        for (const b of lengthBytes)
          length = length << 8 | b;
        pos += lenLen;
        if (length < 128)
          throw new E("tlv.decode(long): not minimal encoding");
      }
      const v = data.subarray(pos, pos + length);
      if (v.length !== length)
        throw new E("tlv.decode: wrong value length");
      return { v, l: data.subarray(pos + length) };
    }
  },
  // https://crypto.stackexchange.com/a/57734 Leftmost bit of first byte is 'negative' flag,
  // since we always use positive integers here. It must always be empty:
  // - add zero byte if exists
  // - if next byte doesn't have a flag, leading zero is not allowed (minimal encoding)
  _int: {
    encode(num) {
      const { Err: E } = _DER;
      abignumber(num);
      if (num < _0n5)
        throw new E("integer: negative integers are not allowed");
      let hex2 = numberToHexUnpadded(num);
      if (Number.parseInt(hex2[0], 16) & 8)
        hex2 = "00" + hex2;
      if (hex2.length & 1)
        throw new E("unexpected DER parsing assertion: unpadded hex");
      return hex2;
    },
    decode(data) {
      const { Err: E } = _DER;
      if (data.length < 1)
        throw new E("invalid signature integer: empty");
      if (data[0] & 128)
        throw new E("invalid signature integer: negative");
      if (data.length > 1 && data[0] === 0 && !(data[1] & 128))
        throw new E("invalid signature integer: unnecessary leading zero");
      return bytesToNumberBE(data);
    }
  },
  toSig(bytes2, maxScalarBytes) {
    const { Err: E, _int: int, _tlv: tlv } = _DER;
    if (maxScalarBytes !== void 0) {
      asafenumber(maxScalarBytes, "maxScalarBytes");
      if (maxScalarBytes < 1)
        throw new E("invalid signature: maxScalarBytes must be positive");
    }
    const data = abytes2(bytes2, void 0, "signature");
    const { v: seqBytes, l: seqLeftBytes } = tlv.decode(48, data);
    if (seqLeftBytes.length)
      throw new E("invalid signature: left bytes after parsing");
    const { v: rBytes, l: rLeftBytes } = tlv.decode(2, seqBytes);
    const { v: sBytes, l: sLeftBytes } = tlv.decode(2, rLeftBytes);
    if (sLeftBytes.length)
      throw new E("invalid signature: left bytes after parsing");
    if (maxScalarBytes !== void 0 && (rBytes.length > maxScalarBytes || sBytes.length > maxScalarBytes))
      throw new E("invalid signature: integer too large");
    return { r: int.decode(rBytes), s: int.decode(sBytes) };
  },
  hexFromSig(sig) {
    const { _tlv: tlv, _int: int } = _DER;
    validateObject(sig, { r: "bigint", s: "bigint" }, {}, "sig");
    const rs = tlv.encode(2, int.encode(sig.r));
    const ss = tlv.encode(2, int.encode(sig.s));
    const seq = rs + ss;
    return tlv.encode(48, seq);
  }
};
var DER = /* @__PURE__ */ (() => {
  Object.freeze(_DER._tlv);
  Object.freeze(_DER._int);
  return Object.freeze(_DER);
})();

// ../../node_modules/@noble/curves/abstract/weierstrass.js
var divNearest = (num, den) => (num + (num >= 0 ? den : -den) / _2n3) / den;
function _splitEndoScalar(k, basis, n) {
  aInRange("scalar", k, _0n6, n);
  const [[a1, b1], [a2, b2]] = basis;
  const c1 = divNearest(b2 * k, n);
  const c2 = divNearest(-b1 * k, n);
  let k1 = k - c1 * a1 - c2 * a2;
  let k2 = -c1 * b1 - c2 * b2;
  const k1neg = k1 < _0n6;
  const k2neg = k2 < _0n6;
  if (k1neg)
    k1 = -k1;
  if (k2neg)
    k2 = -k2;
  const MAX_NUM = bitMask(Math.ceil(bitLen(n) / 2)) + _1n6;
  if (k1 < _0n6 || k1 >= MAX_NUM || k2 < _0n6 || k2 >= MAX_NUM) {
    throw new Error("splitScalar (endomorphism): failed for k");
  }
  return { k1neg, k1, k2neg, k2 };
}
function validateSigFormat(format) {
  if (!["compact", "recovered", "der"].includes(format))
    throw new Error('Signature format must be "compact", "recovered", or "der"');
  return format;
}
function validateSigOpts2(opts, def) {
  validateObject(opts);
  const optsn = {};
  for (let optName of Object.keys(def)) {
    optsn[optName] = opts[optName] === void 0 ? def[optName] : opts[optName];
  }
  abool2(optsn.lowS, "lowS");
  abool2(optsn.prehash, "prehash");
  if (optsn.format !== void 0)
    validateSigFormat(optsn.format);
  return optsn;
}
var _0n6 = /* @__PURE__ */ BigInt(0);
var _1n6 = /* @__PURE__ */ BigInt(1);
var _2n3 = /* @__PURE__ */ BigInt(2);
var _3n2 = /* @__PURE__ */ BigInt(3);
var _4n3 = /* @__PURE__ */ BigInt(4);
function weierstrass(params, extraOpts = {}) {
  const validated = createCurveFields("weierstrass", params, extraOpts);
  const Fp = validated.Fp;
  const Fn = validated.Fn;
  let CURVE = validated.CURVE;
  const { h: cofactor, n: CURVE_ORDER } = CURVE;
  validateObject(extraOpts, {}, {
    allowInfinityPoint: "boolean",
    clearCofactor: "function",
    isTorsionFree: "function",
    fromBytes: "function",
    toBytes: "function",
    endo: "object",
    randomBytes: "function"
  });
  const { endo: endoOpts, allowInfinityPoint, clearCofactor, isTorsionFree, fromBytes: fromBytes2, toBytes: toBytes2 } = extraOpts;
  const randomBytes4 = extraOpts.randomBytes === void 0 ? randomBytes2 : extraOpts.randomBytes;
  if (endoOpts) {
    if (!Fp.is0(CURVE.a) || typeof endoOpts.beta !== "bigint" || !Array.isArray(endoOpts.basises)) {
      throw new Error('invalid endo: expected "beta": bigint and "basises": array');
    }
  }
  const endo = endoOpts ? {
    beta: endoOpts.beta,
    basises: endoOpts.basises.map((basis) => [...basis])
  } : void 0;
  const lengths = getWLengths(Fp, Fn);
  function assertCompressionIsSupported() {
    if (!Fp.isOdd)
      throw new Error("compression is not supported: Field does not have .isOdd()");
  }
  function pointToBytes(_c, point, isCompressed) {
    if (point.is0()) {
      if (!allowInfinityPoint)
        throw new Error("bad point: ZERO");
      return Uint8Array.of(0);
    }
    const { x, y } = point.toAffine();
    const bx = Fp.toBytes(x);
    abool2(isCompressed, "isCompressed");
    if (isCompressed) {
      assertCompressionIsSupported();
      const hasEvenY = !Fp.isOdd(y);
      return concatBytes2(pprefix(hasEvenY), bx);
    } else {
      return concatBytes2(Uint8Array.of(4), bx, Fp.toBytes(y));
    }
  }
  function pointFromBytes(bytes2) {
    abytes2(bytes2, void 0, "Point");
    const { publicKey: comp, publicKeyUncompressed: uncomp } = lengths;
    const length = bytes2.length;
    const head = bytes2[0];
    const tail = bytes2.subarray(1);
    if (allowInfinityPoint && length === 1 && head === 0)
      return { x: Fp.ZERO, y: Fp.ZERO };
    if (length === comp && (head === 2 || head === 3)) {
      const x = Fp.fromBytes(tail);
      if (!Fp.isValid(x))
        throw new Error("bad point: is not on curve, wrong x");
      const y2 = weierstrassEquation(x);
      let y;
      try {
        y = Fp.sqrt(y2);
      } catch (sqrtError) {
        const err = sqrtError instanceof Error ? ": " + sqrtError.message : "";
        throw new Error("bad point: is not on curve, sqrt error" + err);
      }
      assertCompressionIsSupported();
      const evenY = Fp.isOdd(y);
      const evenH = (head & 1) === 1;
      if (evenH !== evenY)
        y = Fp.neg(y);
      return { x, y };
    } else if (length === uncomp && head === 4) {
      const L = Fp.BYTES;
      const x = Fp.fromBytes(tail.subarray(0, L));
      const y = Fp.fromBytes(tail.subarray(L, L * 2));
      if (!isValidXY(x, y))
        throw new Error("bad point: is not on curve");
      return { x, y };
    } else {
      throw new Error(`bad point: got length ${length}, expected compressed=${comp} or uncompressed=${uncomp}`);
    }
  }
  const encodePoint = toBytes2 === void 0 ? pointToBytes : toBytes2;
  const decodePoint = fromBytes2 === void 0 ? pointFromBytes : fromBytes2;
  const b3 = Fp.mul(CURVE.b, _3n2);
  const mulA = Fp.is0(CURVE.a) ? (_) => Fp.ZERO : (x) => Fp.mul(CURVE.a, x);
  function weierstrassEquation(x) {
    const x2 = Fp.sqr(x);
    const x3 = Fp.mul(x2, x);
    return Fp.add(Fp.add(x3, Fp.mul(x, CURVE.a)), CURVE.b);
  }
  function isValidXY(x, y) {
    const left = Fp.sqr(y);
    const right = weierstrassEquation(x);
    return Fp.eql(left, right);
  }
  if (!isValidXY(CURVE.Gx, CURVE.Gy))
    throw new Error("bad curve params: generator point");
  const _4a3 = Fp.mul(Fp.pow(CURVE.a, _3n2), _4n3);
  const _27b2 = Fp.mul(Fp.sqr(CURVE.b), BigInt(27));
  if (Fp.is0(Fp.add(_4a3, _27b2)))
    throw new Error("bad curve params: a or b");
  function acoord(title, n, banZero = false) {
    if (!Fp.isValid(n) || banZero && Fp.is0(n))
      throw new Error(`bad point coordinate ${title}`);
    return typeof n === "object" && n !== null ? Fp.create(n) : n;
  }
  function aprjpoint(other) {
    if (!(other instanceof Point))
      throw new Error("Weierstrass Point expected");
  }
  function splitEndoScalarN(k) {
    if (!endo || !endo.basises)
      throw new Error("no endo");
    return _splitEndoScalar(k, endo.basises, Fn.ORDER);
  }
  function pushWnafPair(points, scalars, p, k) {
    if (!Fn.isValid(k))
      throw new RangeError("invalid scalar: out of range");
    if (endo) {
      const { k1neg, k1, k2neg, k2 } = splitEndoScalarN(k);
      const psi = new Point(Fp.mul(p.X, endo.beta), p.Y, p.Z);
      points.push(k1neg ? p.negate() : p, k2neg ? psi.negate() : psi);
      scalars.push(k1, k2);
    } else {
      points.push(p);
      scalars.push(k);
    }
  }
  const validityCache = /* @__PURE__ */ new WeakSet();
  class Point {
    static BASE = new Point(CURVE.Gx, CURVE.Gy, Fp.ONE);
    static ZERO = new Point(Fp.ZERO, Fp.ONE, Fp.ZERO);
    static Fp = Fp;
    static Fn = Fn;
    X;
    Y;
    Z;
    /** Does NOT validate if the point is valid. Use `.assertValidity()`. */
    constructor(X, Y, Z) {
      this.X = acoord("x", X);
      this.Y = acoord("y", Y, true);
      this.Z = acoord("z", Z);
      Object.freeze(this);
    }
    static CURVE() {
      return CURVE;
    }
    /** Does NOT validate if the point is valid. Use `.assertValidity()`. */
    static fromAffine(p) {
      const { x, y } = p || {};
      if (!p || !Fp.isValid(x) || !Fp.isValid(y))
        throw new Error("invalid affine point");
      if (p instanceof Point)
        throw new Error("projective point not allowed");
      if (Fp.is0(x) && Fp.is0(y))
        return Point.ZERO;
      return new Point(x, y, Fp.ONE);
    }
    static fromBytes(bytes2) {
      const P = Point.fromAffine(decodePoint(abytes2(bytes2, void 0, "point")));
      P.assertValidity();
      return P;
    }
    static fromHex(hex2) {
      return Point.fromBytes(hexToBytes2(hex2));
    }
    get x() {
      return this.toAffine().x;
    }
    get y() {
      return this.toAffine().y;
    }
    /**
     * @param isLazy - true will defer table computation until the first multiplication
     */
    precompute(windowSize = 6, isLazy = true) {
      wnaf.setWindowSize(this, windowSize);
      if (!isLazy)
        this.multiply(_3n2);
      return this;
    }
    // TODO: return `this`
    /** A point on curve is valid if it conforms to equation. */
    assertValidity() {
      const p = this;
      if (p.is0()) {
        if (allowInfinityPoint && Fp.is0(p.X) && Fp.eql(p.Y, Fp.ONE) && Fp.is0(p.Z))
          return;
        throw new Error("bad point: ZERO");
      }
      if (validityCache.has(p))
        return;
      const { x, y } = p.toAffine();
      if (!Fp.isValid(x) || !Fp.isValid(y))
        throw new Error("bad point: x or y not field elements");
      if (!isValidXY(x, y))
        throw new Error("bad point: equation left != right");
      if (!p.isTorsionFree())
        throw new Error("bad point: not in prime-order subgroup");
      validityCache.add(p);
    }
    hasEvenY() {
      const { y } = this.toAffine();
      if (!Fp.isOdd)
        throw new Error("Field doesn't support isOdd");
      return !Fp.isOdd(y);
    }
    /** Compare one point to another. */
    equals(other) {
      aprjpoint(other);
      const { X: X1, Y: Y1, Z: Z1 } = this;
      const { X: X2, Y: Y2, Z: Z2 } = other;
      const U1 = Fp.eql(Fp.mul(X1, Z2), Fp.mul(X2, Z1));
      const U2 = Fp.eql(Fp.mul(Y1, Z2), Fp.mul(Y2, Z1));
      return U1 && U2;
    }
    /** Flips point to one corresponding to (x, -y) in Affine coordinates. */
    negate() {
      return new Point(this.X, Fp.neg(this.Y), this.Z);
    }
    // Renes-Costello-Batina exception-free doubling formula.
    // There is 30% faster Jacobian formula, but it is not complete.
    // https://eprint.iacr.org/2015/1060, algorithm 3
    // Cost: 8M + 3S + 3*a + 2*b3 + 15add.
    double() {
      const { X: X1, Y: Y1, Z: Z1 } = this;
      let X3 = Fp.ZERO, Y3 = Fp.ZERO, Z3 = Fp.ZERO;
      let t0 = Fp.mul(X1, X1);
      let t1 = Fp.mul(Y1, Y1);
      let t2 = Fp.mul(Z1, Z1);
      let t3 = Fp.mul(X1, Y1);
      t3 = Fp.add(t3, t3);
      Z3 = Fp.mul(X1, Z1);
      Z3 = Fp.add(Z3, Z3);
      X3 = mulA(Z3);
      Y3 = Fp.mul(b3, t2);
      Y3 = Fp.add(X3, Y3);
      X3 = Fp.sub(t1, Y3);
      Y3 = Fp.add(t1, Y3);
      Y3 = Fp.mul(X3, Y3);
      X3 = Fp.mul(t3, X3);
      Z3 = Fp.mul(b3, Z3);
      t2 = mulA(t2);
      t3 = Fp.sub(t0, t2);
      t3 = mulA(t3);
      t3 = Fp.add(t3, Z3);
      Z3 = Fp.add(t0, t0);
      t0 = Fp.add(Z3, t0);
      t0 = Fp.add(t0, t2);
      t0 = Fp.mul(t0, t3);
      Y3 = Fp.add(Y3, t0);
      t2 = Fp.mul(Y1, Z1);
      t2 = Fp.add(t2, t2);
      t0 = Fp.mul(t2, t3);
      X3 = Fp.sub(X3, t0);
      Z3 = Fp.mul(t2, t1);
      Z3 = Fp.add(Z3, Z3);
      Z3 = Fp.add(Z3, Z3);
      return new Point(X3, Y3, Z3);
    }
    // Renes-Costello-Batina exception-free addition formula.
    // There is 30% faster Jacobian formula, but it is not complete.
    // https://eprint.iacr.org/2015/1060, algorithm 1
    // Cost: 12M + 0S + 3*a + 3*b3 + 23add.
    add(other) {
      aprjpoint(other);
      const { X: X1, Y: Y1, Z: Z1 } = this;
      const { X: X2, Y: Y2, Z: Z2 } = other;
      let X3 = Fp.ZERO, Y3 = Fp.ZERO, Z3 = Fp.ZERO;
      let t0 = Fp.mul(X1, X2);
      let t1 = Fp.mul(Y1, Y2);
      let t2 = Fp.mul(Z1, Z2);
      let t3 = Fp.add(X1, Y1);
      let t4 = Fp.add(X2, Y2);
      t3 = Fp.mul(t3, t4);
      t4 = Fp.add(t0, t1);
      t3 = Fp.sub(t3, t4);
      t4 = Fp.add(X1, Z1);
      let t5 = Fp.add(X2, Z2);
      t4 = Fp.mul(t4, t5);
      t5 = Fp.add(t0, t2);
      t4 = Fp.sub(t4, t5);
      t5 = Fp.add(Y1, Z1);
      X3 = Fp.add(Y2, Z2);
      t5 = Fp.mul(t5, X3);
      X3 = Fp.add(t1, t2);
      t5 = Fp.sub(t5, X3);
      Z3 = mulA(t4);
      X3 = Fp.mul(b3, t2);
      Z3 = Fp.add(X3, Z3);
      X3 = Fp.sub(t1, Z3);
      Z3 = Fp.add(t1, Z3);
      Y3 = Fp.mul(X3, Z3);
      t1 = Fp.add(t0, t0);
      t1 = Fp.add(t1, t0);
      t2 = mulA(t2);
      t4 = Fp.mul(b3, t4);
      t1 = Fp.add(t1, t2);
      t2 = Fp.sub(t0, t2);
      t2 = mulA(t2);
      t4 = Fp.add(t4, t2);
      t0 = Fp.mul(t1, t4);
      Y3 = Fp.add(Y3, t0);
      t0 = Fp.mul(t5, t4);
      X3 = Fp.mul(t3, X3);
      X3 = Fp.sub(X3, t0);
      t0 = Fp.mul(t3, t1);
      Z3 = Fp.mul(t5, Z3);
      Z3 = Fp.add(Z3, t0);
      return new Point(X3, Y3, Z3);
    }
    subtract(other) {
      aprjpoint(other);
      return this.add(other.negate());
    }
    is0() {
      return this.equals(Point.ZERO);
    }
    /**
     * Constant time multiplication.
     * Uses precomputed tables (signed fixed-window wNAF) when available.
     * Uses scalar blinding and avoids endomorphism splitting in the secret-scalar path.
     * @param scalar - by which the point would be multiplied
     * @returns New point
     */
    multiply(scalar) {
      if (!Fn.isValidNot0(scalar))
        throw new RangeError("invalid scalar: out of range");
      const { p, f } = wnaf.mulSecret(this, scalar, cofactor, normalize);
      return normalize([p, f])[0];
    }
    /**
     * Non-constant-time multiplication. Uses width-4 wNAF with GLV endomorphism splitting
     * when available (two half-width scalars sharing one halved doubling chain).
     * It's faster, but should only be used when you don't care about
     * an exposed secret key e.g. sig verification, which works over *public* keys.
     */
    multiplyUnsafe(scalar) {
      const p = this;
      const sc = scalar;
      if (!Fn.isValid(sc))
        throw new RangeError("invalid scalar: out of range");
      if (sc === _0n6 || p.is0())
        return Point.ZERO;
      if (sc === _1n6)
        return p;
      if (wnaf.hasWindowSize(this))
        return wnaf.mulUnsafe(p, sc, normalize);
      const points = [];
      const scalars = [];
      pushWnafPair(points, scalars, p, sc);
      return mulAddUnsafe(Point, points, scalars);
    }
    /**
     * Non-constant-time double-scalar multiplication `a⋅this + b⋅other` (Strauss–Shamir).
     * Both walks share one doubling chain via {@link mulAddUnsafe}, and GLV endomorphism
     * (when available) halves the chain again by splitting each scalar into two half-width
     * parts. Used by ECDSA verification and public-key recovery for `R = u1⋅G + u2⋅P`.
     * Only for public scalars.
     */
    mulAddUnsafe(a, other, b) {
      aprjpoint(other);
      const points = [];
      const scalars = [];
      pushWnafPair(points, scalars, this, a);
      pushWnafPair(points, scalars, other, b);
      return mulAddUnsafe(Point, points, scalars);
    }
    /**
     * Converts Projective point to affine (x, y) coordinates.
     * (X, Y, Z) ∋ (x=X/Z, y=Y/Z).
     * @param invertedZ - Z^-1 (inverted zero) - optional, precomputation is useful for invertBatch
     */
    toAffine(invertedZ) {
      const p = this;
      let iz = invertedZ;
      if (iz != null && !Fp.isValid(iz))
        throw new RangeError('"invertedZ" expected valid field element');
      const { X, Y, Z } = p;
      if (Fp.eql(Z, Fp.ONE))
        return { x: X, y: Y };
      const is0 = p.is0();
      if (iz == null)
        iz = is0 ? Fp.ONE : Fp.inv(Z);
      const x = Fp.mul(X, iz);
      const y = Fp.mul(Y, iz);
      const zz = Fp.mul(Z, iz);
      if (is0)
        return { x: Fp.ZERO, y: Fp.ZERO };
      if (!Fp.eql(zz, Fp.ONE))
        throw new Error("invZ was invalid");
      return { x, y };
    }
    /**
     * Checks whether Point is free of torsion elements (is in prime subgroup).
     * Always torsion-free for cofactor=1 curves.
     */
    isTorsionFree() {
      if (cofactor === _1n6)
        return true;
      if (isTorsionFree)
        return isTorsionFree(Point, this);
      return wnaf.mulUnsafe(this, CURVE_ORDER).is0();
    }
    clearCofactor() {
      if (cofactor === _1n6)
        return this;
      if (clearCofactor)
        return clearCofactor(Point, this);
      return this.multiplyUnsafe(cofactor);
    }
    isSmallOrder() {
      if (cofactor === _1n6)
        return this.is0();
      return this.clearCofactor().is0();
    }
    toBytes(isCompressed = true) {
      abool2(isCompressed, "isCompressed");
      this.assertValidity();
      return encodePoint(Point, this, isCompressed);
    }
    toHex(isCompressed = true) {
      return bytesToHex2(this.toBytes(isCompressed));
    }
    toString() {
      return `<Point ${this.is0() ? "ZERO" : this.toHex()}>`;
    }
  }
  const normalize = (points) => normalizeZ(Point, points);
  const wnaf = new ScalarMultiplier(Point, randomBytes4);
  if (wnaf.bits >= 6)
    Point.BASE.precompute(6);
  Object.freeze(Point.prototype);
  Object.freeze(Point);
  return Point;
}
function pprefix(hasEvenY) {
  return Uint8Array.of(hasEvenY ? 2 : 3);
}
function getWLengths(Fp, Fn) {
  return {
    secretKey: Fn.BYTES,
    publicKey: 1 + Fp.BYTES,
    publicKeyUncompressed: 1 + 2 * Fp.BYTES,
    publicKeyHasPrefix: true,
    // Raw compact `(r || s)` signature width; DER and recovered signatures use
    // different lengths outside this helper.
    signature: 2 * Fn.BYTES
  };
}
function ecdh(Point, ecdhOpts = {}) {
  validatePointCons(Point);
  const { Fn } = Point;
  const randomBytes_ = ecdhOpts.randomBytes === void 0 ? randomBytes2 : ecdhOpts.randomBytes;
  const lengths = Object.assign(getWLengths(Point.Fp, Fn), {
    seed: Math.max(getMinHashLength(Fn.ORDER), 16)
  });
  function isValidSecretKey(secretKey) {
    try {
      const num = Fn.fromBytes(secretKey);
      return Fn.isValidNot0(num);
    } catch (error) {
      return false;
    }
  }
  function isValidPublicKey(publicKey, isCompressed) {
    const { publicKey: comp, publicKeyUncompressed } = lengths;
    try {
      const l = publicKey.length;
      if (isCompressed === true && l !== comp)
        return false;
      if (isCompressed === false && l !== publicKeyUncompressed)
        return false;
      return !Point.fromBytes(publicKey).is0();
    } catch (error) {
      return false;
    }
  }
  function randomSecretKey(seed) {
    seed = seed === void 0 ? randomBytes_(lengths.seed) : seed;
    return mapHashToField(abytes2(seed, lengths.seed, "seed"), Fn.ORDER);
  }
  function getPublicKey(secretKey, isCompressed = true) {
    return Point.BASE.multiply(Fn.fromBytes(secretKey)).toBytes(isCompressed);
  }
  function isProbPub(item) {
    const { secretKey, publicKey, publicKeyUncompressed } = lengths;
    const allowedLengths = Fn._lengths;
    if (!isBytes2(item))
      return void 0;
    const l = abytes2(item, void 0, "key").length;
    const isPub = l === publicKey || l === publicKeyUncompressed;
    const isSec = l === secretKey || !!allowedLengths?.includes(l);
    if (isPub && isSec)
      return void 0;
    return isPub;
  }
  function getSharedSecret(secretKeyA, publicKeyB, isCompressed = true) {
    if (isProbPub(secretKeyA) === true)
      throw new Error("first arg must be private key");
    if (isProbPub(publicKeyB) === false)
      throw new Error("second arg must be public key");
    const s = Fn.fromBytes(secretKeyA);
    const b = Point.fromBytes(publicKeyB);
    if (b.is0())
      throw new Error("invalid public key: point at infinity");
    return b.multiply(s).toBytes(isCompressed);
  }
  const utils = {
    isValidSecretKey,
    isValidPublicKey,
    randomSecretKey
  };
  const keygen = createKeygen(randomSecretKey, getPublicKey);
  Object.freeze(utils);
  Object.freeze(lengths);
  return Object.freeze({ getPublicKey, getSharedSecret, keygen, Point, utils, lengths });
}
function ecdsa(Point, hash, ecdsaOpts = {}) {
  validatePointCons(Point);
  const hash_ = hash;
  ahash(hash_);
  validateObject(ecdsaOpts, {}, {
    hmac: "function",
    lowS: "boolean",
    randomBytes: "function",
    bits2int: "function",
    bits2int_modN: "function"
  });
  const opts = Object.assign({}, ecdsaOpts);
  const randomBytes4 = opts.randomBytes === void 0 ? randomBytes2 : opts.randomBytes;
  const hmac2 = opts.hmac === void 0 ? (key, msg) => hmac(hash_, key, msg) : opts.hmac;
  const { Fp, Fn } = Point;
  const { ORDER: CURVE_ORDER, BITS: fnBits } = Fn;
  const blindLength = getMinHashLength(CURVE_ORDER);
  const csprng = probeRandomBytes(randomBytes4, blindLength);
  const { keygen, getPublicKey, getSharedSecret, utils, lengths } = ecdh(Point, opts);
  const defaultSigOpts = {
    prehash: true,
    lowS: typeof opts.lowS === "boolean" ? opts.lowS : true,
    format: "compact",
    extraEntropy: false
  };
  const hasLargeRecoveryLifts = CURVE_ORDER * _2n3 + _1n6 < Fp.ORDER;
  function isBiggerThanHalfOrder(number2) {
    const HALF = CURVE_ORDER >> _1n6;
    return number2 > HALF;
  }
  function validateRS(title, num) {
    if (!Fn.isValidNot0(num))
      throw new Error(`invalid signature ${title}: out of range 1..Point.Fn.ORDER`);
    return num;
  }
  function assertFieldSignIsSupported() {
    if (!Fp.isOdd)
      throw new Error("Field doesn't support isOdd");
  }
  function getRecoveryBit(x, y, r) {
    assertFieldSignIsSupported();
    return (x === r ? 0 : 2) | Number(Fp.isOdd(y));
  }
  function assertRecoverableCurve() {
    if (hasLargeRecoveryLifts)
      throw new Error('"recovered" sig type is not supported for cofactor >2 curves');
  }
  function validateSigLength(bytes2, format) {
    validateSigFormat(format);
    const size = lengths.signature;
    const sizer = format === "compact" ? size : format === "recovered" ? size + 1 : void 0;
    return abytes2(bytes2, sizer);
  }
  class Signature {
    r;
    s;
    recovery;
    constructor(r, s, recovery) {
      this.r = validateRS("r", r);
      this.s = validateRS("s", s);
      if (recovery != null) {
        assertRecoverableCurve();
        if (![0, 1, 2, 3].includes(recovery))
          throw new Error("invalid recovery id");
        this.recovery = recovery;
      }
      Object.freeze(this);
    }
    static fromBytes(bytes2, format = defaultSigOpts.format) {
      validateSigLength(bytes2, format);
      let recid;
      if (format === "der") {
        if (bytes2.length > 2 * Fn.BYTES + 16)
          throw new DER.Err("invalid signature: DER signature too long");
        const { r: r2, s: s2 } = DER.toSig(abytes2(bytes2), Fn.BYTES + 1);
        return new Signature(r2, s2);
      }
      if (format === "recovered") {
        recid = bytes2[0];
        format = "compact";
        bytes2 = bytes2.subarray(1);
      }
      const L = lengths.signature / 2;
      const r = bytes2.subarray(0, L);
      const s = bytes2.subarray(L, L * 2);
      return new Signature(Fn.fromBytes(r), Fn.fromBytes(s), recid);
    }
    static fromHex(hex2, format) {
      return this.fromBytes(hexToBytes2(hex2), format);
    }
    assertRecovery() {
      const { recovery } = this;
      if (recovery == null)
        throw new Error("invalid recovery id: must be present");
      return recovery;
    }
    addRecoveryBit(recovery) {
      return new Signature(this.r, this.s, recovery);
    }
    // Unlike the top-level helper below, this method expects a digest that has
    // already been hashed to the curve's message representative.
    recoverPublicKey(messageHash) {
      const { r, s } = this;
      const recovery = this.assertRecovery();
      const radj = recovery === 2 || recovery === 3 ? r + CURVE_ORDER : r;
      if (!Fp.isValid(radj))
        throw new Error("invalid recovery id: sig.r+curve.n != R.x");
      const x = Fp.toBytes(radj);
      const R = Point.fromBytes(concatBytes2(pprefix((recovery & 1) === 0), x));
      const ir = Fn.inv(radj);
      const h = bits2int_modN(abytes2(messageHash, void 0, "msgHash"));
      const u1 = Fn.create(-h * ir);
      const u2 = Fn.create(s * ir);
      const Q3 = Point.BASE.mulAddUnsafe(u1, R, u2);
      if (Q3.is0())
        throw new Error("invalid recovery: point at infinify");
      Q3.assertValidity();
      return Q3;
    }
    // Signatures should be low-s, to prevent malleability.
    hasHighS() {
      return isBiggerThanHalfOrder(this.s);
    }
    toBytes(format = defaultSigOpts.format) {
      validateSigFormat(format);
      if (format === "der")
        return hexToBytes2(DER.hexFromSig(this));
      const { r, s } = this;
      const rb = Fn.toBytes(r);
      const sb = Fn.toBytes(s);
      if (format === "recovered") {
        assertRecoverableCurve();
        return concatBytes2(Uint8Array.of(this.assertRecovery()), rb, sb);
      }
      return concatBytes2(rb, sb);
    }
    toHex(format) {
      return bytesToHex2(this.toBytes(format));
    }
  }
  Object.freeze(Signature.prototype);
  Object.freeze(Signature);
  const bits2int = opts.bits2int === void 0 ? function bits2int_def(bytes2) {
    if (bytes2.length > 8192)
      throw new Error("input is too large");
    const num = bytesToNumberBE(bytes2);
    const delta = bytes2.length * 8 - fnBits;
    return delta > 0 ? num >> BigInt(delta) : num;
  } : opts.bits2int;
  const bits2int_modN = opts.bits2int_modN === void 0 ? function bits2int_modN_def(bytes2) {
    return Fn.create(bits2int(bytes2));
  } : opts.bits2int_modN;
  const ORDER_MASK = bitMask(fnBits);
  function int2octets(num) {
    aInRange("num < 2^" + fnBits, num, _0n6, ORDER_MASK);
    return Fn.toBytes(num);
  }
  function validateMsgAndHash(message, prehash) {
    abytes2(message, void 0, "message");
    return prehash ? abytes2(hash_(message), void 0, "prehashed message") : message;
  }
  function prepSig(message, secretKey, opts2) {
    const { lowS, prehash, extraEntropy } = validateSigOpts2(opts2, defaultSigOpts);
    message = validateMsgAndHash(message, prehash);
    const h1int = bits2int_modN(message);
    const d = Fn.fromBytes(secretKey);
    if (!Fn.isValidNot0(d))
      throw new Error("invalid private key");
    const seedArgs = [int2octets(d), int2octets(h1int)];
    if (extraEntropy != null && extraEntropy !== false) {
      const e = extraEntropy === true ? randomBytes4(lengths.secretKey) : extraEntropy;
      seedArgs.push(abytes2(e, void 0, "extraEntropy"));
    }
    const seed = concatBytes2(...seedArgs);
    const m = h1int;
    function k2sig(kBytes) {
      const k = bits2int(kBytes);
      if (!Fn.isValidNot0(k))
        return;
      const q = Point.BASE.multiply(k).toAffine();
      const r = Fn.create(q.x);
      if (r === _0n6)
        return;
      let s;
      if (csprng !== void 0) {
        const b = bytesToNumberBE(mapHashToField(csprng(blindLength), CURVE_ORDER));
        const ibk = Fn.inv(Fn.mul(b, k));
        const bm = Fn.mul(b, m);
        const bd = Fn.mul(b, d);
        s = Fn.create(ibk * Fn.create(bm + bd * r));
      } else {
        const ik = invertCt(k, CURVE_ORDER);
        s = Fn.create(ik * Fn.create(m + r * d));
      }
      if (s === _0n6)
        return;
      let recovery = getRecoveryBit(q.x, q.y, r);
      let normS = s;
      if (lowS && isBiggerThanHalfOrder(s)) {
        normS = Fn.neg(s);
        recovery ^= 1;
      }
      return new Signature(r, normS, hasLargeRecoveryLifts ? void 0 : recovery);
    }
    return { seed, k2sig };
  }
  function sign(message, secretKey, opts2 = {}) {
    const { seed, k2sig } = prepSig(message, secretKey, opts2);
    const drbg = createHmacDrbg(hash_.outputLen, Fn.BYTES, hmac2);
    const sig = drbg(seed, k2sig);
    return sig.toBytes(opts2.format);
  }
  function verify(signature, message, publicKey, opts2 = {}) {
    const { lowS, prehash, format } = validateSigOpts2(opts2, defaultSigOpts);
    publicKey = abytes2(publicKey, void 0, "publicKey");
    message = validateMsgAndHash(message, prehash);
    if (!isBytes2(signature)) {
      const end = signature instanceof Signature ? ", use sig.toBytes()" : "";
      throw new Error("verify expects Uint8Array signature" + end);
    }
    validateSigLength(signature, format);
    try {
      const sig = Signature.fromBytes(signature, format);
      const P = Point.fromBytes(publicKey);
      if (P.is0())
        return false;
      if (lowS && sig.hasHighS())
        return false;
      const { r, s } = sig;
      const h = bits2int_modN(message);
      const is = Fn.inv(s);
      const u1 = Fn.create(h * is);
      const u2 = Fn.create(r * is);
      const R = Point.BASE.mulAddUnsafe(u1, P, u2);
      if (R.is0())
        return false;
      const q = R.toAffine();
      const v = Fn.create(q.x);
      if (v !== r)
        return false;
      if (format === "recovered" && sig.recovery !== getRecoveryBit(q.x, q.y, r))
        return false;
      return true;
    } catch (e) {
      return false;
    }
  }
  function recoverPublicKey(signature, message, opts2 = {}) {
    const { prehash } = validateSigOpts2(opts2, defaultSigOpts);
    message = validateMsgAndHash(message, prehash);
    return Signature.fromBytes(signature, "recovered").recoverPublicKey(message).toBytes();
  }
  return Object.freeze({
    keygen,
    getPublicKey,
    getSharedSecret,
    utils,
    lengths,
    Point,
    sign,
    verify,
    recoverPublicKey,
    Signature,
    hash: hash_
  });
}

// ../../node_modules/@noble/curves/secp256k1.js
var secp256k1_CURVE = {
  p: BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f"),
  n: BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141"),
  h: BigInt(1),
  a: BigInt(0),
  b: BigInt(7),
  Gx: BigInt("0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"),
  Gy: BigInt("0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8")
};
var secp256k1_ENDO = {
  beta: BigInt("0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501ee"),
  basises: [
    [BigInt("0x3086d221a7d46bcde86c90e49284eb15"), -BigInt("0xe4437ed6010e88286f547fa90abfe4c3")],
    [BigInt("0x114ca50f7a8e2f3f657c1108d9d44cfd8"), BigInt("0x3086d221a7d46bcde86c90e49284eb15")]
  ]
};
var _2n4 = /* @__PURE__ */ BigInt(2);
function sqrtMod(y) {
  const P = secp256k1_CURVE.p;
  const _3n3 = BigInt(3), _6n = BigInt(6), _11n = BigInt(11), _22n = BigInt(22);
  const _23n = BigInt(23), _44n = BigInt(44), _88n = BigInt(88);
  const b2 = y * y * y % P;
  const b3 = b2 * b2 * y % P;
  const b6 = pow2(b3, _3n3, P) * b3 % P;
  const b9 = pow2(b6, _3n3, P) * b3 % P;
  const b11 = pow2(b9, _2n4, P) * b2 % P;
  const b22 = pow2(b11, _11n, P) * b11 % P;
  const b44 = pow2(b22, _22n, P) * b22 % P;
  const b88 = pow2(b44, _44n, P) * b44 % P;
  const b176 = pow2(b88, _88n, P) * b88 % P;
  const b220 = pow2(b176, _44n, P) * b44 % P;
  const b223 = pow2(b220, _3n3, P) * b3 % P;
  const t1 = pow2(b223, _23n, P) * b22 % P;
  const t2 = pow2(t1, _6n, P) * b2 % P;
  const root = pow2(t2, _2n4, P);
  if (!Fpk1.eql(Fpk1.sqr(root), y))
    throw new Error("Cannot find square root");
  return root;
}
var Fpk1 = /* @__PURE__ */ Field(secp256k1_CURVE.p, { sqrt: sqrtMod });
var Pointk1 = /* @__PURE__ */ weierstrass(secp256k1_CURVE, {
  Fp: Fpk1,
  endo: secp256k1_ENDO
});
var secp256k1 = /* @__PURE__ */ ecdsa(Pointk1, sha2562);

// ../../packages/sdk/src/wallet.js
function decodeAddress(address2, prefix = "dora") {
  if (!["dora", "doravaloper"].includes(prefix)) throw new Error("Invalid address prefix");
  const alphabet = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
  if (typeof address2 !== "string" || !new RegExp("^" + prefix + "1[0-9a-z]{38}$").test(address2)) throw new Error("Invalid DORA address");
  const values = [...address2.slice(prefix.length + 1)].map((c) => alphabet.indexOf(c));
  if (values.some((v) => v < 0)) throw new Error("Invalid address characters");
  const hrp = [...prefix].map((c) => c.charCodeAt(0));
  let chk = 1;
  for (const v of [...hrp.map((x) => x >> 5), 0, ...hrp.map((x) => x & 31), ...values]) {
    const top = chk >>> 25;
    chk = (chk & 33554431) << 5 ^ v;
    for (let i = 0; i < 5; i++) if (top >>> i & 1) chk ^= [996825010, 642813549, 513874426, 1027748829, 705979059][i];
  }
  if (chk !== 1) throw new Error("Invalid address checksum");
  let acc = 0, bits = 0;
  const bytes2 = [];
  for (const v of values.slice(0, -6)) {
    acc = (acc << 5 | v) & 65535;
    bits += 5;
    while (bits >= 8) {
      bits -= 8;
      bytes2.push(acc >> bits & 255);
    }
  }
  if (bits >= 5 || acc << 8 - bits & 255 || bytes2.length !== 20) throw new Error("Invalid address length");
  return Uint8Array.from(bytes2);
}
function assertWalletBinding(address2, publicKey) {
  if (!(publicKey instanceof Uint8Array) || publicKey.length !== 33 || ![2, 3].includes(publicKey[0])) {
    throw new Error("Invalid Keplr public key format");
  }
  secp256k1.Point.fromBytes(publicKey);
  if (!bytesEqual(decodeAddress(address2), ripemd160(sha2562(publicKey)))) {
    throw new Error("Keplr address and public key mismatch");
  }
}

// ../../packages/sdk/src/explorer-messages.js
var B2 = "/cosmos.bank.v1beta1.";
var S = "/cosmos.staking.v1beta1.";
var D2 = "/cosmos.distribution.v1beta1.";
var G = "/cosmos.gov.v1.";
var EXPLORER_TYPES = Object.freeze([B2 + "MsgSend", S + "MsgDelegate", S + "MsgUndelegate", S + "MsgBeginRedelegate", D2 + "MsgWithdrawDelegatorReward", D2 + "MsgWithdrawValidatorCommission", G + "MsgVote", G + "MsgDeposit", "/ibc.applications.transfer.v1.MsgTransfer"]);
function fields(v, required, optional = []) {
  if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).some((k) => ![...required, ...optional].includes(k)) || required.some((k) => !Object.hasOwn(v, k))) throw Error("Invalid transaction message fields");
}
function transactionText(v, max = 256) {
  if (typeof v !== "string" || new TextEncoder().encode(v).length > max || /[\p{Cc}\p{Cs}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(v))
    throw Error("Invalid transaction text");
  return v;
}
function address(v, operator = false) {
  decodeAddress(v, operator ? "doravaloper" : "dora");
  return v;
}
function signer(v, owner) {
  if (address(v) !== owner) throw Error("Transaction signer mismatch");
  return v;
}
function number(v, positive = false) {
  const n = uint64(v);
  if (positive && n === 0n) throw Error("Expected positive identifier");
  return n.toString();
}
function coin2(v) {
  fields(v, ["denom", "amount"]);
  if (typeof v.denom !== "string" || !/^[a-zA-Z][a-zA-Z0-9/:._-]{2,127}$/.test(v.denom) || typeof v.amount !== "string" || !/^[1-9][0-9]{0,77}$/.test(v.amount) || BigInt(v.amount) >= 1n << 256n) throw Error("Invalid token amount or denomination");
  return { denom: v.denom, amount: v.amount };
}
function coins(v) {
  if (!Array.isArray(v) || v.length < 1 || v.length > 16) throw Error("Invalid token list");
  const c = v.map(coin2);
  if (c.some((x, i) => i && c[i - 1].denom >= x.denom)) throw Error("Token denominations must be unique and sorted");
  return c;
}
function normalizeMessages(messages, owner) {
  address(owner);
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 64) throw Error("Expected 1 to 64 transaction messages");
  const out = messages.map((m) => {
    fields(m, ["typeUrl", "value"]);
    const t = m.typeUrl, v = m.value;
    let value;
    switch (t) {
      case B2 + "MsgSend":
        fields(v, ["fromAddress", "toAddress", "amount"]);
        value = { fromAddress: signer(v.fromAddress, owner), toAddress: address(v.toAddress), amount: coins(v.amount) };
        break;
      case S + "MsgDelegate":
      case S + "MsgUndelegate":
        fields(v, ["delegatorAddress", "validatorAddress", "amount"]);
        value = { delegatorAddress: signer(v.delegatorAddress, owner), validatorAddress: address(v.validatorAddress, true), amount: coin2(v.amount) };
        if (value.amount.denom !== "peaka") throw Error("Staking requires native DORA");
        break;
      case S + "MsgBeginRedelegate":
        fields(v, ["delegatorAddress", "validatorSrcAddress", "validatorDstAddress", "amount"]);
        value = { delegatorAddress: signer(v.delegatorAddress, owner), validatorSrcAddress: address(v.validatorSrcAddress, true), validatorDstAddress: address(v.validatorDstAddress, true), amount: coin2(v.amount) };
        if (value.amount.denom !== "peaka" || value.validatorSrcAddress === value.validatorDstAddress) throw Error("Invalid redelegation");
        break;
      case D2 + "MsgWithdrawDelegatorReward":
        fields(v, ["delegatorAddress", "validatorAddress"]);
        value = { delegatorAddress: signer(v.delegatorAddress, owner), validatorAddress: address(v.validatorAddress, true) };
        break;
      case D2 + "MsgWithdrawValidatorCommission":
        fields(v, ["validatorAddress"]);
        value = { validatorAddress: address(v.validatorAddress, true) };
        if (!bytesEqual(decodeAddress(owner), decodeAddress(value.validatorAddress, "doravaloper"))) throw Error("Validator commission signer mismatch");
        break;
      case G + "MsgVote":
        fields(v, ["proposalId", "voter", "option"], ["metadata"]);
        if (!Number.isInteger(v.option) || v.option < 1 || v.option > 4) throw Error("Invalid vote option");
        value = { proposalId: number(v.proposalId, true), voter: signer(v.voter, owner), option: v.option, metadata: transactionText(v.metadata ?? "") };
        break;
      case G + "MsgDeposit":
        fields(v, ["proposalId", "depositor", "amount"]);
        value = { proposalId: number(v.proposalId, true), depositor: signer(v.depositor, owner), amount: coins(v.amount) };
        break;
      case "/ibc.applications.transfer.v1.MsgTransfer": {
        fields(v, ["sourcePort", "sourceChannel", "token", "sender", "receiver"], ["timeoutHeight", "timeoutTimestamp", "memo"]);
        if (v.sourcePort !== "transfer" || typeof v.sourceChannel !== "string" || !/^channel-(0|[1-9][0-9]{0,19})$/.test(v.sourceChannel)) throw Error("Invalid IBC source channel");
        const h = v.timeoutHeight ?? { revisionNumber: "0", revisionHeight: "0" };
        fields(h, ["revisionNumber", "revisionHeight"]);
        value = { sourcePort: v.sourcePort, sourceChannel: v.sourceChannel, token: coin2(v.token), sender: signer(v.sender, owner), receiver: transactionText(v.receiver), timeoutHeight: { revisionNumber: number(h.revisionNumber), revisionHeight: number(h.revisionHeight) }, timeoutTimestamp: number(v.timeoutTimestamp ?? "0"), memo: transactionText(v.memo ?? "") };
        if (!value.receiver || value.receiver.trim() !== value.receiver || !BigInt(value.timeoutTimestamp) && !BigInt(value.timeoutHeight.revisionHeight)) throw Error("IBC receiver or timeout is missing");
        if (new RegExp("\\p{Default_Ignorable_Code_Point}", "u").test(value.receiver)) throw Error("Invalid transaction text");
        break;
      }
      default:
        throw Error("This operation is not supported for protected accounts yet. No transaction was signed.");
    }
    return { typeUrl: t, value };
  });
  if (new TextEncoder().encode(JSON.stringify(out)).length > 24e3) throw Error("Transaction review is too large");
  return out;
}
function validateMessages(messages, owner) {
  const normalized = normalizeMessages(messages, owner);
  if (JSON.stringify(normalized) !== JSON.stringify(messages)) throw Error("Noncanonical transaction messages");
  return normalized;
}
function encodeMessages(messages, owner) {
  return validateMessages(messages, owner).map(encodeExplorerMessage);
}

// ../../node_modules/long/index.js
var wasm = null;
try {
  wasm = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([
    0,
    97,
    115,
    109,
    1,
    0,
    0,
    0,
    1,
    13,
    2,
    96,
    0,
    1,
    127,
    96,
    4,
    127,
    127,
    127,
    127,
    1,
    127,
    3,
    7,
    6,
    0,
    1,
    1,
    1,
    1,
    1,
    6,
    6,
    1,
    127,
    1,
    65,
    0,
    11,
    7,
    50,
    6,
    3,
    109,
    117,
    108,
    0,
    1,
    5,
    100,
    105,
    118,
    95,
    115,
    0,
    2,
    5,
    100,
    105,
    118,
    95,
    117,
    0,
    3,
    5,
    114,
    101,
    109,
    95,
    115,
    0,
    4,
    5,
    114,
    101,
    109,
    95,
    117,
    0,
    5,
    8,
    103,
    101,
    116,
    95,
    104,
    105,
    103,
    104,
    0,
    0,
    10,
    191,
    1,
    6,
    4,
    0,
    35,
    0,
    11,
    36,
    1,
    1,
    126,
    32,
    0,
    173,
    32,
    1,
    173,
    66,
    32,
    134,
    132,
    32,
    2,
    173,
    32,
    3,
    173,
    66,
    32,
    134,
    132,
    126,
    34,
    4,
    66,
    32,
    135,
    167,
    36,
    0,
    32,
    4,
    167,
    11,
    36,
    1,
    1,
    126,
    32,
    0,
    173,
    32,
    1,
    173,
    66,
    32,
    134,
    132,
    32,
    2,
    173,
    32,
    3,
    173,
    66,
    32,
    134,
    132,
    127,
    34,
    4,
    66,
    32,
    135,
    167,
    36,
    0,
    32,
    4,
    167,
    11,
    36,
    1,
    1,
    126,
    32,
    0,
    173,
    32,
    1,
    173,
    66,
    32,
    134,
    132,
    32,
    2,
    173,
    32,
    3,
    173,
    66,
    32,
    134,
    132,
    128,
    34,
    4,
    66,
    32,
    135,
    167,
    36,
    0,
    32,
    4,
    167,
    11,
    36,
    1,
    1,
    126,
    32,
    0,
    173,
    32,
    1,
    173,
    66,
    32,
    134,
    132,
    32,
    2,
    173,
    32,
    3,
    173,
    66,
    32,
    134,
    132,
    129,
    34,
    4,
    66,
    32,
    135,
    167,
    36,
    0,
    32,
    4,
    167,
    11,
    36,
    1,
    1,
    126,
    32,
    0,
    173,
    32,
    1,
    173,
    66,
    32,
    134,
    132,
    32,
    2,
    173,
    32,
    3,
    173,
    66,
    32,
    134,
    132,
    130,
    34,
    4,
    66,
    32,
    135,
    167,
    36,
    0,
    32,
    4,
    167,
    11
  ])), {}).exports;
} catch (e) {
}
function Long(low, high, unsigned) {
  this.low = low | 0;
  this.high = high | 0;
  this.unsigned = !!unsigned;
}
Long.prototype.__isLong__;
Object.defineProperty(Long.prototype, "__isLong__", { value: true });
function isLong(obj) {
  return (obj && obj["__isLong__"]) === true;
}
function ctz32(value) {
  var c = Math.clz32(value & -value);
  return value ? 31 - c : c;
}
Long.isLong = isLong;
var INT_CACHE = {};
var UINT_CACHE = {};
function fromInt(value, unsigned) {
  var obj, cachedObj, cache;
  if (unsigned) {
    value >>>= 0;
    if (cache = 0 <= value && value < 256) {
      cachedObj = UINT_CACHE[value];
      if (cachedObj)
        return cachedObj;
    }
    obj = fromBits(value, 0, true);
    if (cache)
      UINT_CACHE[value] = obj;
    return obj;
  } else {
    value |= 0;
    if (cache = -128 <= value && value < 128) {
      cachedObj = INT_CACHE[value];
      if (cachedObj)
        return cachedObj;
    }
    obj = fromBits(value, value < 0 ? -1 : 0, false);
    if (cache)
      INT_CACHE[value] = obj;
    return obj;
  }
}
Long.fromInt = fromInt;
function fromNumber(value, unsigned) {
  if (isNaN(value))
    return unsigned ? UZERO : ZERO;
  if (unsigned) {
    if (value < 0)
      return UZERO;
    if (value >= TWO_PWR_64_DBL)
      return MAX_UNSIGNED_VALUE;
  } else {
    if (value <= -TWO_PWR_63_DBL)
      return MIN_VALUE;
    if (value + 1 >= TWO_PWR_63_DBL)
      return MAX_VALUE;
  }
  if (value < 0)
    return fromNumber(-value, unsigned).neg();
  return fromBits(value % TWO_PWR_32_DBL | 0, value / TWO_PWR_32_DBL | 0, unsigned);
}
Long.fromNumber = fromNumber;
function fromBits(lowBits2, highBits, unsigned) {
  return new Long(lowBits2, highBits, unsigned);
}
Long.fromBits = fromBits;
var pow_dbl = Math.pow;
function fromString(str, unsigned, radix) {
  if (str.length === 0)
    throw Error("empty string");
  if (typeof unsigned === "number") {
    radix = unsigned;
    unsigned = false;
  } else {
    unsigned = !!unsigned;
  }
  if (str === "NaN" || str === "Infinity" || str === "+Infinity" || str === "-Infinity")
    return unsigned ? UZERO : ZERO;
  radix = radix || 10;
  if (radix < 2 || 36 < radix)
    throw RangeError("radix");
  var p;
  if ((p = str.indexOf("-")) > 0)
    throw Error("interior hyphen");
  else if (p === 0) {
    return fromString(str.substring(1), unsigned, radix).neg();
  }
  var radixToPower = fromNumber(pow_dbl(radix, 8));
  var result = ZERO;
  for (var i = 0; i < str.length; i += 8) {
    var size = Math.min(8, str.length - i), value = parseInt(str.substring(i, i + size), radix);
    if (size < 8) {
      var power = fromNumber(pow_dbl(radix, size));
      result = result.mul(power).add(fromNumber(value));
    } else {
      result = result.mul(radixToPower);
      result = result.add(fromNumber(value));
    }
  }
  result.unsigned = unsigned;
  return result;
}
Long.fromString = fromString;
function fromValue(val, unsigned) {
  if (typeof val === "number")
    return fromNumber(val, unsigned);
  if (typeof val === "string")
    return fromString(val, unsigned);
  return fromBits(val.low, val.high, typeof unsigned === "boolean" ? unsigned : val.unsigned);
}
Long.fromValue = fromValue;
var TWO_PWR_16_DBL = 1 << 16;
var TWO_PWR_24_DBL = 1 << 24;
var TWO_PWR_32_DBL = TWO_PWR_16_DBL * TWO_PWR_16_DBL;
var TWO_PWR_64_DBL = TWO_PWR_32_DBL * TWO_PWR_32_DBL;
var TWO_PWR_63_DBL = TWO_PWR_64_DBL / 2;
var TWO_PWR_24 = fromInt(TWO_PWR_24_DBL);
var ZERO = fromInt(0);
Long.ZERO = ZERO;
var UZERO = fromInt(0, true);
Long.UZERO = UZERO;
var ONE = fromInt(1);
Long.ONE = ONE;
var UONE = fromInt(1, true);
Long.UONE = UONE;
var NEG_ONE = fromInt(-1);
Long.NEG_ONE = NEG_ONE;
var MAX_VALUE = fromBits(4294967295 | 0, 2147483647 | 0, false);
Long.MAX_VALUE = MAX_VALUE;
var MAX_UNSIGNED_VALUE = fromBits(4294967295 | 0, 4294967295 | 0, true);
Long.MAX_UNSIGNED_VALUE = MAX_UNSIGNED_VALUE;
var MIN_VALUE = fromBits(0, 2147483648 | 0, false);
Long.MIN_VALUE = MIN_VALUE;
var LongPrototype = Long.prototype;
LongPrototype.toInt = function toInt() {
  return this.unsigned ? this.low >>> 0 : this.low;
};
LongPrototype.toNumber = function toNumber() {
  if (this.unsigned)
    return (this.high >>> 0) * TWO_PWR_32_DBL + (this.low >>> 0);
  return this.high * TWO_PWR_32_DBL + (this.low >>> 0);
};
LongPrototype.toString = function toString(radix) {
  radix = radix || 10;
  if (radix < 2 || 36 < radix)
    throw RangeError("radix");
  if (this.isZero())
    return "0";
  if (this.isNegative()) {
    if (this.eq(MIN_VALUE)) {
      var radixLong = fromNumber(radix), div = this.div(radixLong), rem1 = div.mul(radixLong).sub(this);
      return div.toString(radix) + rem1.toInt().toString(radix);
    } else
      return "-" + this.neg().toString(radix);
  }
  var radixToPower = fromNumber(pow_dbl(radix, 6), this.unsigned), rem = this;
  var result = "";
  while (true) {
    var remDiv = rem.div(radixToPower), intval = rem.sub(remDiv.mul(radixToPower)).toInt() >>> 0, digits = intval.toString(radix);
    rem = remDiv;
    if (rem.isZero())
      return digits + result;
    else {
      while (digits.length < 6)
        digits = "0" + digits;
      result = "" + digits + result;
    }
  }
};
LongPrototype.getHighBits = function getHighBits() {
  return this.high;
};
LongPrototype.getHighBitsUnsigned = function getHighBitsUnsigned() {
  return this.high >>> 0;
};
LongPrototype.getLowBits = function getLowBits() {
  return this.low;
};
LongPrototype.getLowBitsUnsigned = function getLowBitsUnsigned() {
  return this.low >>> 0;
};
LongPrototype.getNumBitsAbs = function getNumBitsAbs() {
  if (this.isNegative())
    return this.eq(MIN_VALUE) ? 64 : this.neg().getNumBitsAbs();
  var val = this.high != 0 ? this.high : this.low;
  for (var bit = 31; bit > 0; bit--)
    if ((val & 1 << bit) != 0)
      break;
  return this.high != 0 ? bit + 33 : bit + 1;
};
LongPrototype.isZero = function isZero() {
  return this.high === 0 && this.low === 0;
};
LongPrototype.eqz = LongPrototype.isZero;
LongPrototype.isNegative = function isNegative() {
  return !this.unsigned && this.high < 0;
};
LongPrototype.isPositive = function isPositive() {
  return this.unsigned || this.high >= 0;
};
LongPrototype.isOdd = function isOdd() {
  return (this.low & 1) === 1;
};
LongPrototype.isEven = function isEven() {
  return (this.low & 1) === 0;
};
LongPrototype.equals = function equals(other) {
  if (!isLong(other))
    other = fromValue(other);
  if (this.unsigned !== other.unsigned && this.high >>> 31 === 1 && other.high >>> 31 === 1)
    return false;
  return this.high === other.high && this.low === other.low;
};
LongPrototype.eq = LongPrototype.equals;
LongPrototype.notEquals = function notEquals(other) {
  return !this.eq(
    /* validates */
    other
  );
};
LongPrototype.neq = LongPrototype.notEquals;
LongPrototype.ne = LongPrototype.notEquals;
LongPrototype.lessThan = function lessThan(other) {
  return this.comp(
    /* validates */
    other
  ) < 0;
};
LongPrototype.lt = LongPrototype.lessThan;
LongPrototype.lessThanOrEqual = function lessThanOrEqual(other) {
  return this.comp(
    /* validates */
    other
  ) <= 0;
};
LongPrototype.lte = LongPrototype.lessThanOrEqual;
LongPrototype.le = LongPrototype.lessThanOrEqual;
LongPrototype.greaterThan = function greaterThan(other) {
  return this.comp(
    /* validates */
    other
  ) > 0;
};
LongPrototype.gt = LongPrototype.greaterThan;
LongPrototype.greaterThanOrEqual = function greaterThanOrEqual(other) {
  return this.comp(
    /* validates */
    other
  ) >= 0;
};
LongPrototype.gte = LongPrototype.greaterThanOrEqual;
LongPrototype.ge = LongPrototype.greaterThanOrEqual;
LongPrototype.compare = function compare(other) {
  if (!isLong(other))
    other = fromValue(other);
  if (this.eq(other))
    return 0;
  var thisNeg = this.isNegative(), otherNeg = other.isNegative();
  if (thisNeg && !otherNeg)
    return -1;
  if (!thisNeg && otherNeg)
    return 1;
  if (!this.unsigned)
    return this.sub(other).isNegative() ? -1 : 1;
  return other.high >>> 0 > this.high >>> 0 || other.high === this.high && other.low >>> 0 > this.low >>> 0 ? -1 : 1;
};
LongPrototype.comp = LongPrototype.compare;
LongPrototype.negate = function negate() {
  if (!this.unsigned && this.eq(MIN_VALUE))
    return MIN_VALUE;
  return this.not().add(ONE);
};
LongPrototype.neg = LongPrototype.negate;
LongPrototype.add = function add(addend) {
  if (!isLong(addend))
    addend = fromValue(addend);
  var a48 = this.high >>> 16;
  var a32 = this.high & 65535;
  var a16 = this.low >>> 16;
  var a00 = this.low & 65535;
  var b48 = addend.high >>> 16;
  var b32 = addend.high & 65535;
  var b16 = addend.low >>> 16;
  var b00 = addend.low & 65535;
  var c48 = 0, c32 = 0, c16 = 0, c00 = 0;
  c00 += a00 + b00;
  c16 += c00 >>> 16;
  c00 &= 65535;
  c16 += a16 + b16;
  c32 += c16 >>> 16;
  c16 &= 65535;
  c32 += a32 + b32;
  c48 += c32 >>> 16;
  c32 &= 65535;
  c48 += a48 + b48;
  c48 &= 65535;
  return fromBits(c16 << 16 | c00, c48 << 16 | c32, this.unsigned);
};
LongPrototype.subtract = function subtract(subtrahend) {
  if (!isLong(subtrahend))
    subtrahend = fromValue(subtrahend);
  return this.add(subtrahend.neg());
};
LongPrototype.sub = LongPrototype.subtract;
LongPrototype.multiply = function multiply(multiplier) {
  if (this.isZero())
    return this;
  if (!isLong(multiplier))
    multiplier = fromValue(multiplier);
  if (wasm) {
    var low = wasm["mul"](
      this.low,
      this.high,
      multiplier.low,
      multiplier.high
    );
    return fromBits(low, wasm["get_high"](), this.unsigned);
  }
  if (multiplier.isZero())
    return this.unsigned ? UZERO : ZERO;
  if (this.eq(MIN_VALUE))
    return multiplier.isOdd() ? MIN_VALUE : ZERO;
  if (multiplier.eq(MIN_VALUE))
    return this.isOdd() ? MIN_VALUE : ZERO;
  if (this.isNegative()) {
    if (multiplier.isNegative())
      return this.neg().mul(multiplier.neg());
    else
      return this.neg().mul(multiplier).neg();
  } else if (multiplier.isNegative())
    return this.mul(multiplier.neg()).neg();
  if (this.lt(TWO_PWR_24) && multiplier.lt(TWO_PWR_24))
    return fromNumber(this.toNumber() * multiplier.toNumber(), this.unsigned);
  var a48 = this.high >>> 16;
  var a32 = this.high & 65535;
  var a16 = this.low >>> 16;
  var a00 = this.low & 65535;
  var b48 = multiplier.high >>> 16;
  var b32 = multiplier.high & 65535;
  var b16 = multiplier.low >>> 16;
  var b00 = multiplier.low & 65535;
  var c48 = 0, c32 = 0, c16 = 0, c00 = 0;
  c00 += a00 * b00;
  c16 += c00 >>> 16;
  c00 &= 65535;
  c16 += a16 * b00;
  c32 += c16 >>> 16;
  c16 &= 65535;
  c16 += a00 * b16;
  c32 += c16 >>> 16;
  c16 &= 65535;
  c32 += a32 * b00;
  c48 += c32 >>> 16;
  c32 &= 65535;
  c32 += a16 * b16;
  c48 += c32 >>> 16;
  c32 &= 65535;
  c32 += a00 * b32;
  c48 += c32 >>> 16;
  c32 &= 65535;
  c48 += a48 * b00 + a32 * b16 + a16 * b32 + a00 * b48;
  c48 &= 65535;
  return fromBits(c16 << 16 | c00, c48 << 16 | c32, this.unsigned);
};
LongPrototype.mul = LongPrototype.multiply;
LongPrototype.divide = function divide(divisor) {
  if (!isLong(divisor))
    divisor = fromValue(divisor);
  if (divisor.isZero())
    throw Error("division by zero");
  if (wasm) {
    if (!this.unsigned && this.high === -2147483648 && divisor.low === -1 && divisor.high === -1) {
      return this;
    }
    var low = (this.unsigned ? wasm["div_u"] : wasm["div_s"])(
      this.low,
      this.high,
      divisor.low,
      divisor.high
    );
    return fromBits(low, wasm["get_high"](), this.unsigned);
  }
  if (this.isZero())
    return this.unsigned ? UZERO : ZERO;
  var approx, rem, res;
  if (!this.unsigned) {
    if (this.eq(MIN_VALUE)) {
      if (divisor.eq(ONE) || divisor.eq(NEG_ONE))
        return MIN_VALUE;
      else if (divisor.eq(MIN_VALUE))
        return ONE;
      else {
        var halfThis = this.shr(1);
        approx = halfThis.div(divisor).shl(1);
        if (approx.eq(ZERO)) {
          return divisor.isNegative() ? ONE : NEG_ONE;
        } else {
          rem = this.sub(divisor.mul(approx));
          res = approx.add(rem.div(divisor));
          return res;
        }
      }
    } else if (divisor.eq(MIN_VALUE))
      return this.unsigned ? UZERO : ZERO;
    if (this.isNegative()) {
      if (divisor.isNegative())
        return this.neg().div(divisor.neg());
      return this.neg().div(divisor).neg();
    } else if (divisor.isNegative())
      return this.div(divisor.neg()).neg();
    res = ZERO;
  } else {
    if (!divisor.unsigned)
      divisor = divisor.toUnsigned();
    if (divisor.gt(this))
      return UZERO;
    if (divisor.gt(this.shru(1)))
      return UONE;
    res = UZERO;
  }
  rem = this;
  while (rem.gte(divisor)) {
    approx = Math.max(1, Math.floor(rem.toNumber() / divisor.toNumber()));
    var log22 = Math.ceil(Math.log(approx) / Math.LN2), delta = log22 <= 48 ? 1 : pow_dbl(2, log22 - 48), approxRes = fromNumber(approx), approxRem = approxRes.mul(divisor);
    while (approxRem.isNegative() || approxRem.gt(rem)) {
      approx -= delta;
      approxRes = fromNumber(approx, this.unsigned);
      approxRem = approxRes.mul(divisor);
    }
    if (approxRes.isZero())
      approxRes = ONE;
    res = res.add(approxRes);
    rem = rem.sub(approxRem);
  }
  return res;
};
LongPrototype.div = LongPrototype.divide;
LongPrototype.modulo = function modulo(divisor) {
  if (!isLong(divisor))
    divisor = fromValue(divisor);
  if (wasm) {
    var low = (this.unsigned ? wasm["rem_u"] : wasm["rem_s"])(
      this.low,
      this.high,
      divisor.low,
      divisor.high
    );
    return fromBits(low, wasm["get_high"](), this.unsigned);
  }
  return this.sub(this.div(divisor).mul(divisor));
};
LongPrototype.mod = LongPrototype.modulo;
LongPrototype.rem = LongPrototype.modulo;
LongPrototype.not = function not() {
  return fromBits(~this.low, ~this.high, this.unsigned);
};
LongPrototype.countLeadingZeros = function countLeadingZeros() {
  return this.high ? Math.clz32(this.high) : Math.clz32(this.low) + 32;
};
LongPrototype.clz = LongPrototype.countLeadingZeros;
LongPrototype.countTrailingZeros = function countTrailingZeros() {
  return this.low ? ctz32(this.low) : ctz32(this.high) + 32;
};
LongPrototype.ctz = LongPrototype.countTrailingZeros;
LongPrototype.and = function and(other) {
  if (!isLong(other))
    other = fromValue(other);
  return fromBits(this.low & other.low, this.high & other.high, this.unsigned);
};
LongPrototype.or = function or(other) {
  if (!isLong(other))
    other = fromValue(other);
  return fromBits(this.low | other.low, this.high | other.high, this.unsigned);
};
LongPrototype.xor = function xor(other) {
  if (!isLong(other))
    other = fromValue(other);
  return fromBits(this.low ^ other.low, this.high ^ other.high, this.unsigned);
};
LongPrototype.shiftLeft = function shiftLeft(numBits) {
  if (isLong(numBits))
    numBits = numBits.toInt();
  if ((numBits &= 63) === 0)
    return this;
  else if (numBits < 32)
    return fromBits(this.low << numBits, this.high << numBits | this.low >>> 32 - numBits, this.unsigned);
  else
    return fromBits(0, this.low << numBits - 32, this.unsigned);
};
LongPrototype.shl = LongPrototype.shiftLeft;
LongPrototype.shiftRight = function shiftRight(numBits) {
  if (isLong(numBits))
    numBits = numBits.toInt();
  if ((numBits &= 63) === 0)
    return this;
  else if (numBits < 32)
    return fromBits(this.low >>> numBits | this.high << 32 - numBits, this.high >> numBits, this.unsigned);
  else
    return fromBits(this.high >> numBits - 32, this.high >= 0 ? 0 : -1, this.unsigned);
};
LongPrototype.shr = LongPrototype.shiftRight;
LongPrototype.shiftRightUnsigned = function shiftRightUnsigned(numBits) {
  if (isLong(numBits)) numBits = numBits.toInt();
  if ((numBits &= 63) === 0) return this;
  if (numBits < 32) return fromBits(this.low >>> numBits | this.high << 32 - numBits, this.high >>> numBits, this.unsigned);
  if (numBits === 32) return fromBits(this.high, 0, this.unsigned);
  return fromBits(this.high >>> numBits - 32, 0, this.unsigned);
};
LongPrototype.shru = LongPrototype.shiftRightUnsigned;
LongPrototype.shr_u = LongPrototype.shiftRightUnsigned;
LongPrototype.rotateLeft = function rotateLeft(numBits) {
  var b;
  if (isLong(numBits)) numBits = numBits.toInt();
  if ((numBits &= 63) === 0) return this;
  if (numBits === 32) return fromBits(this.high, this.low, this.unsigned);
  if (numBits < 32) {
    b = 32 - numBits;
    return fromBits(this.low << numBits | this.high >>> b, this.high << numBits | this.low >>> b, this.unsigned);
  }
  numBits -= 32;
  b = 32 - numBits;
  return fromBits(this.high << numBits | this.low >>> b, this.low << numBits | this.high >>> b, this.unsigned);
};
LongPrototype.rotl = LongPrototype.rotateLeft;
LongPrototype.rotateRight = function rotateRight(numBits) {
  var b;
  if (isLong(numBits)) numBits = numBits.toInt();
  if ((numBits &= 63) === 0) return this;
  if (numBits === 32) return fromBits(this.high, this.low, this.unsigned);
  if (numBits < 32) {
    b = 32 - numBits;
    return fromBits(this.high << b | this.low >>> numBits, this.low << b | this.high >>> numBits, this.unsigned);
  }
  numBits -= 32;
  b = 32 - numBits;
  return fromBits(this.low << b | this.high >>> numBits, this.high << b | this.low >>> numBits, this.unsigned);
};
LongPrototype.rotr = LongPrototype.rotateRight;
LongPrototype.toSigned = function toSigned() {
  if (!this.unsigned)
    return this;
  return fromBits(this.low, this.high, false);
};
LongPrototype.toUnsigned = function toUnsigned() {
  if (this.unsigned)
    return this;
  return fromBits(this.low, this.high, true);
};
LongPrototype.toBytes = function toBytes(le) {
  return le ? this.toBytesLE() : this.toBytesBE();
};
LongPrototype.toBytesLE = function toBytesLE() {
  var hi = this.high, lo = this.low;
  return [
    lo & 255,
    lo >>> 8 & 255,
    lo >>> 16 & 255,
    lo >>> 24,
    hi & 255,
    hi >>> 8 & 255,
    hi >>> 16 & 255,
    hi >>> 24
  ];
};
LongPrototype.toBytesBE = function toBytesBE() {
  var hi = this.high, lo = this.low;
  return [
    hi >>> 24,
    hi >>> 16 & 255,
    hi >>> 8 & 255,
    hi & 255,
    lo >>> 24,
    lo >>> 16 & 255,
    lo >>> 8 & 255,
    lo & 255
  ];
};
Long.fromBytes = function fromBytes(bytes2, unsigned, le) {
  return le ? Long.fromBytesLE(bytes2, unsigned) : Long.fromBytesBE(bytes2, unsigned);
};
Long.fromBytesLE = function fromBytesLE(bytes2, unsigned) {
  return new Long(
    bytes2[0] | bytes2[1] << 8 | bytes2[2] << 16 | bytes2[3] << 24,
    bytes2[4] | bytes2[5] << 8 | bytes2[6] << 16 | bytes2[7] << 24,
    unsigned
  );
};
Long.fromBytesBE = function fromBytesBE(bytes2, unsigned) {
  return new Long(
    bytes2[4] << 24 | bytes2[5] << 16 | bytes2[6] << 8 | bytes2[7],
    bytes2[0] << 24 | bytes2[1] << 16 | bytes2[2] << 8 | bytes2[3],
    unsigned
  );
};
var long_default = Long;

// ../../packages/sdk/src/index.js
function signDocAccountNumber(value) {
  if (value && typeof value === "object" && value.__isLong__ === true) {
    if (typeof value.unsigned !== "boolean" || !Number.isInteger(value.low) || value.low < -2147483648 || value.low > 2147483647 || !Number.isInteger(value.high) || value.high < -2147483648 || value.high > 2147483647) {
      throw new Error("Invalid protobuf account number");
    }
    return (BigInt(value.high >>> 0) << 32n | BigInt(value.low >>> 0)).toString();
  }
  return uint64(value, "account number").toString();
}
function assertSigned(expected, response, publicKey) {
  const got = response?.signed;
  let sameAccount = false;
  try {
    sameAccount = !!got && signDocAccountNumber(got.accountNumber) === signDocAccountNumber(expected.accountNumber);
  } catch {
  }
  if (!got || got.chainId !== expected.chainId || !sameAccount || !bytesEqual(got.bodyBytes, expected.bodyBytes) || !bytesEqual(got.authInfoBytes, expected.authInfoBytes)) {
    throw new Error("Keplr changed the transaction, fees, or account details; broadcast stopped. Rebuild the transaction");
  }
  if (response.signature?.pub_key?.type !== "tendermint/PubKeySecp256k1" || !bytesEqual(unb64(response.signature.pub_key.value), publicKey) || unb64(response.signature.signature).length !== 64) {
    throw new Error("Keplr returned a mismatched signing public key or signature format");
  }
}
function txResult(response, included = false) {
  if (!response || !Number.isSafeInteger(response.code) || response.code < 0 || response.code > 4294967295 || typeof response.txhash !== "string" || !/^[0-9a-f]{64}$/i.test(response.txhash)) throw new Error("The node did not return a valid transaction result");
  if (included) {
    const height = uint64(response.height, "inclusion height");
    if (height === 0n || height > 0x7fffffffffffffffn) throw new Error("The transaction has no valid inclusion height yet");
  }
  if (!included && response.code === 0) return { txhash: response.txhash, state: "pending" };
  return { ...response, state: included ? response.code === 0 ? "confirmed" : "failed" : "rejected" };
}
function formatDora(value) {
  const n = BigInt(value), fraction = (n % 10n ** 18n).toString().padStart(18, "0").replace(/0+$/, "");
  return `${n / 10n ** 18n}${fraction ? "." + fraction : ""}`;
}
function transactionTimeout(height, blocks = 120n) {
  const current = uint64(height, "block height"), lifetime = uint64(blocks, "validity blocks");
  if (current === 0n || lifetime === 0n) throw new Error("Transaction validity requires positive heights");
  const timeout = current + lifetime;
  if (timeout > 0x7fffffffffffffffn) throw new Error("Timeout height exceeds the supported block range");
  return timeout.toString();
}
function assessExpiredTransaction(pending, { height, accountNumber, sequence }) {
  if (pending.timeoutHeight == null || pending.accountNumber == null || pending.sequence == null) return "legacy";
  const timeout = uint64(pending.timeoutHeight, "timeout height");
  if (timeout === 0n) return "legacy";
  const observed = uint64(height, "state height");
  if (observed === 0n || observed > 0x7fffffffffffffffn) throw new Error("Invalid committed state height");
  if (observed <= timeout) return "waiting";
  if (uint64(accountNumber, "account number") !== uint64(pending.accountNumber, "stored account number")) {
    throw new Error("Account number changed; pending transaction requires manual review");
  }
  const current = uint64(sequence, "sequence"), original = uint64(pending.sequence, "stored sequence");
  if (current < original) throw new Error("Account sequence moved backwards; pending transaction retained");
  return current === original ? "expired-unused" : "review";
}
async function submitOnce({
  hash,
  raw,
  meta,
  persist,
  broadcast,
  query,
  guard,
  onUpdate = () => {
  },
  wait = () => new Promise((resolve) => setTimeout(resolve, 1500)),
  attempts = 20
}) {
  const pending = { ...meta, txhash: hash, state: "pending" };
  guard();
  persist(pending);
  guard();
  let check;
  try {
    check = txResult(await broadcast(raw));
  } catch (error) {
    onUpdate({ ...pending, note: `Broadcast outcome unknown: ${error.message}` });
  }
  guard();
  if (check) {
    if (check.txhash.toUpperCase() !== hash.toUpperCase()) throw new Error("The node returned a different transaction hash; pending record retained");
    if (check.state === "rejected") {
      persist(null);
      return { ...meta, ...check };
    }
  }
  for (let i = 0; i < attempts; i++) {
    await wait();
    guard();
    let result;
    try {
      result = await query(hash);
    } catch (error) {
      onUpdate({ ...pending, note: error.message });
    }
    guard();
    if (result) {
      const final = txResult(result, true);
      if (final.txhash.toUpperCase() !== hash.toUpperCase()) throw new Error("Queried transaction hash does not match");
      persist(null);
      return { ...meta, ...final };
    }
  }
  return pending;
}

// ../../packages/sdk/src/public-testnet-site.js
var STORE_SIGNER_ID = "khkkagghdjgmoaipkdppppikhfpldipc";
var explorerOrigin = "https://vota-testnet-explorer.dorafactory.org";
var SIGNER_EXPLORER_URL = explorerOrigin + "/doravotatestnet/pqcauth";
var SIGNER_ORIGINS = Object.freeze([explorerOrigin]);

// ../../packages/sdk/src/signer-config.js
var SIGNER_CHANNEL = "dorafactory-pqc-signer-v1";
var SIGNER_IDLE_MS = 5 * 60 * 1e3;
var SIGNER_SETUP_MAX_MS = 30 * 60 * 1e3;
var SIGNER_NETWORK = Object.freeze({
  chainId: "vota-testnet",
  networkId: "0XSwgkx4YtjVQ27PGAvvRNVehBUCpPYruAazPamiX0M=",
  rest: "https://vota-testnet-rest.dorafactory.org",
  rpc: "https://vota-testnet-rpc.dorafactory.org",
  gasPrice: "10000000000",
  maxGas: "2000000",
  // Reference implementation for diagnostics. Compatibility is checked against chain state.
  commit: "2b2cc79a339f82d0351fed125bcdbdbc65f75f9e",
  origin: SIGNER_ORIGINS[0]
});
var ACTIONS = ["register", "rotate", "cancelRecovery", "transfer", "send", "delegate", "explorer", "disable", "enable"];
var MEMOS = Object.freeze({ cancelRecovery: "Cancel pending PQC signing key recovery", rotate: "Rotate PQC signing key", register: "Enable PQC protection; no transfer; network fee only", transfer: "PQC + Keplr self-transfer test: 0.001 DORA", disable: "Turn off PQC protection; no transfer; network fee only", enable: "Re-enable PQC protection; no transfer; network fee only" });

// ../../packages/sdk/src/signer-id.js
var UNPACKED_SIGNER_ID = "nfnodjgmomnidinilhldbdfpkiobcoid";
var SIGNER_EXTENSION_ID = STORE_SIGNER_ID ?? UNPACKED_SIGNER_ID;

// ../../packages/sdk/src/signer-protocol.js
var movementFields = (kind) => kind === "send" ? ["recipient", "amount", "memo"] : kind === "delegate" ? ["validator", "amount", "memo"] : kind === "explorer" ? ["messages", "memo"] : [];
var canonical = (value) => JSON.stringify(value);
function exact(value, keys) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some((k) => !keys.includes(k)) || keys.some((k) => !Object.hasOwn(value, k))) throw Error("Invalid request fields");
}
function publicBytes(value, size) {
  if (typeof value !== "string" || value.length > size * 2) throw Error("Invalid public bytes");
  const bytes2 = unb64(value);
  if (bytes2.length !== size || b64(bytes2) !== value) throw Error("Invalid public bytes");
  return bytes2;
}
function walletRequest(r) {
  exact(r, ["owner", "walletPublicKey"]);
  assertWalletBinding(r.owner, publicBytes(r.walletPublicKey, 33));
  return r;
}
function intentRequest(r) {
  exact(r, ["owner", "walletPublicKey", "kind", ...movementFields(r?.kind)]);
  walletRequest({ owner: r.owner, walletPublicKey: r.walletPublicKey });
  if (["send", "delegate"].includes(r.kind)) {
    if (r.kind === "send") decodeAddress(r.recipient);
    else decodeAddress(r.validator, "doravaloper");
    if (typeof r.amount !== "string" || !/^[1-9][0-9]{0,77}$/.test(r.amount) || BigInt(r.amount) >= 1n << 256n) throw Error("Invalid transfer amount");
  }
  if (r.kind === "explorer") validateMessages(r.messages, r.owner);
  if (["send", "delegate", "explorer"].includes(r.kind)) transactionText(r.memo);
  if (!ACTIONS.includes(r.kind)) throw Error("Unsupported transaction intent");
  return r;
}
function roleKey(d, role) {
  const legacy = d.v === 1 || d.v === 3 && d.kind === void 0;
  const field = role + "Algorithm";
  const id2 = legacy && !Object.hasOwn(d, field) ? 1 : d[field];
  if (id2 !== 1 && id2 !== 2) throw Error("Unsupported PQC algorithm. Update PQC Signer and Explorer.");
  return algorithmInfo(id2);
}
function keyBytes(d, role) {
  return publicBytes(d[role + "PublicKey"], roleKey(d, role).publicKeyBytes);
}
function proofBytes(d, role, value) {
  return publicBytes(value, roleKey(d, role).signatureBytes);
}
function validatePlan(d) {
  if (d?.v !== 1 && d?.v !== 2) throw Error("Unsupported signing plan version. Update PQC Signer and Explorer.");
  const algorithms = d.v === 2 ? ["signingAlgorithm", "recoveryAlgorithm", ...d.kind === "rotate" ? ["newSigningAlgorithm"] : []] : [];
  const cancellation = d.kind === "cancelRecovery" ? ["pendingKeyId", "pendingPolicyVersion", "effectiveHeight"] : [];
  exact(d, [...algorithms, ...cancellation, "v", "kind", "owner", "walletPublicKey", "chainId", "networkId", "accountNumber", "sequence", "keyId", "policyVersion", "timeoutHeight", "gasLimit", "feeAmount", "memo", "signingPublicKey", "recoveryPublicKey", ...d?.kind === "rotate" ? ["newKeyId", "newSigningPublicKey"] : [], ...movementFields(d?.kind).filter((k) => k !== "memo")]);
  intentRequest({ kind: d.kind, owner: d.owner, walletPublicKey: d.walletPublicKey, ...Object.fromEntries(movementFields(d.kind).map((k) => [k, d[k]])) });
  if (d.chainId !== SIGNER_NETWORK.chainId || d.networkId !== SIGNER_NETWORK.networkId || !["send", "delegate", "explorer"].includes(d.kind) && d.memo !== MEMOS[d.kind]) throw Error("Plan network or memo mismatch");
  for (const field of ["accountNumber", "sequence", "keyId", "policyVersion", "timeoutHeight", "gasLimit", "feeAmount", ...cancellation]) {
    if (typeof d[field] !== "string" || d[field].length > 30 || !/^(0|[1-9][0-9]*)$/.test(d[field])) throw Error("Invalid numeric field");
    if (field !== "feeAmount") uint64(d[field], field);
  }
  if (d.feeAmount.length > 30 || BigInt(d.gasLimit) < 1n || BigInt(d.gasLimit) > BigInt(SIGNER_NETWORK.maxGas) || BigInt(d.feeAmount) !== BigInt(d.gasLimit) * BigInt(SIGNER_NETWORK.gasPrice) || BigInt(d.timeoutHeight) < 1n || BigInt(d.timeoutHeight) > 0x7fffffffffffffffn) throw Error("Fee or validity exceeds limits");
  keyBytes(d, "signing");
  keyBytes(d, "recovery");
  if (d.signingPublicKey === d.recoveryPublicKey) throw Error("Signing and recovery keys must differ");
  if (d.kind === "rotate") {
    keyBytes(d, "newSigning");
    if (typeof d.newKeyId !== "string" || uint64(d.newKeyId) <= uint64(d.keyId) || [d.signingPublicKey, d.recoveryPublicKey].includes(d.newSigningPublicKey)) throw Error("Invalid replacement signing key");
  }
  if (d.kind === "register" && (d.keyId !== "1" || d.policyVersion !== "0")) throw Error("Invalid registration key version");
  if (d.kind === "cancelRecovery" && (BigInt(d.pendingKeyId) <= BigInt(d.keyId) || BigInt(d.pendingPolicyVersion) !== BigInt(d.policyVersion) + 1n || BigInt(d.timeoutHeight) >= BigInt(d.effectiveHeight)))
    throw Error("Invalid pending recovery target");
  return d;
}
function unsignedParts(d, proofs = {}) {
  validatePlan(d);
  const messages = d.kind === "explorer" ? encodeMessages(d.messages, d.owner) : null;
  const message = messages ? messages[0] : d.kind === "register" ? msgRegisterKey({
    owner: d.owner,
    expectedSigningKeyId: 1,
    signingAlgorithm: roleKey(d, "signing").id,
    recoveryAlgorithm: roleKey(d, "recovery").id,
    signingPublicKey: keyBytes(d, "signing"),
    recoveryPublicKey: keyBytes(d, "recovery"),
    signingKeyProof: proofs.signing === void 0 ? new Uint8Array(roleKey(d, "signing").signatureBytes) : proofBytes(d, "signing", proofs.signing),
    recoveryKeyProof: proofs.recovery === void 0 ? new Uint8Array(roleKey(d, "recovery").signatureBytes) : proofBytes(d, "recovery", proofs.recovery)
  }) : d.kind === "rotate" ? msgRotateKey(d.owner, d.newKeyId, keyBytes(d, "newSigning"), proofBytes(d, "newSigning", proofs.replacement), roleKey(d, "newSigning").id) : d.kind === "cancelRecovery" ? msgCancelRecovery(d.owner, d.pendingKeyId, d.pendingPolicyVersion) : d.kind === "delegate" ? msgDelegate(d.owner, d.validator, "peaka", d.amount) : d.kind === "send" ? msgSend(d.owner, d.recipient, "peaka", d.amount) : d.kind === "transfer" ? msgSend(d.owner, d.owner, "peaka", "1000000000000000") : msgSetProtection(d.owner, d.kind === "enable");
  const auth = authInfo({ pubkey: publicBytes(d.walletPublicKey, 33), sequence: d.sequence, denom: "peaka", feeAmount: d.feeAmount, gasLimit: d.gasLimit });
  return { message, messages: messages || [message], auth, body: txBody(messages || [message], d.memo, [], d.timeoutHeight) };
}
var maxPartBytes = 3e4;
var maxPartBase64 = 4 * Math.ceil(maxPartBytes / 3);
function buildSignedParts(d, proofs) {
  const u = unsignedParts(d, proofs);
  const body = d.kind === "register" ? u.body : txBody(u.messages, d.memo, [pqcExtension({ signer: d.owner, keyId: d.keyId, policyVersion: d.policyVersion, algorithm: roleKey(d, "signing").id, signature: proofBytes(d, "signing", proofs.transaction) })], d.timeoutHeight);
  if (body.length > maxPartBytes || u.auth.length > maxPartBytes) throw Error("Invalid transaction byte envelope");
  return { ...u, body };
}
function rotationDoc(d) {
  return keyProofDocV1({
    networkId: unb64(SIGNER_NETWORK.networkId),
    chainId: SIGNER_NETWORK.chainId,
    owner: d.owner,
    proposedKeyId: d.newKeyId,
    algorithm: roleKey(d, "newSigning").id,
    publicKey: keyBytes(d, "newSigning"),
    role: 1,
    purpose: "rotate-signing",
    currentPolicyVersion: d.policyVersion
  });
}
function registerDoc(d, role) {
  if (role !== "signing" && role !== "recovery") throw Error("Invalid registration key role");
  return keyProofDocV1({
    networkId: unb64(SIGNER_NETWORK.networkId),
    chainId: SIGNER_NETWORK.chainId,
    owner: d.owner,
    proposedKeyId: role === "signing" ? 1 : 2,
    algorithm: roleKey(d, role).id,
    publicKey: keyBytes(d, role),
    role: role === "signing" ? 1 : 2,
    purpose: "register-" + role,
    currentPolicyVersion: 0
  });
}
function txDoc(d, proofs) {
  const u = unsignedParts(d, proofs);
  return pqcSignDocV1({
    networkId: unb64(SIGNER_NETWORK.networkId),
    chainId: SIGNER_NETWORK.chainId,
    accountNumber: d.accountNumber,
    sequence: d.sequence,
    signer: d.owner,
    keyId: d.keyId,
    algorithm: roleKey(d, "signing").id,
    policyVersion: d.policyVersion,
    bodyWithoutPqcAuth: u.body,
    authInfo: u.auth
  });
}
function verifySignerResult(request, account, result, algorithm) {
  intentRequest(request);
  if (account.owner !== request.owner) throw Error("Signer account mismatch");
  exact(result, ["plan", "proofs", "bodyBytes", "authInfoBytes"]);
  const d = validatePlan(result.plan);
  if (d.kind === "rotate" && account.replacementPublicKey && account.replacementPublicKey !== d.signingPublicKey && account.replacementPublicKey !== d.newSigningPublicKey)
    throw Error("Replacement signing key changed. Prepare the rotation again.");
  if (account.replacementPublicKey && account.replacementPublicKey === d.signingPublicKey) {
    account = { ...account, signingPublicKey: account.replacementPublicKey, signingAlgorithm: account.replacementAlgorithm };
  }
  if (["owner", "walletPublicKey", "kind", ...movementFields(request.kind)].some((k) => k === "messages" ? canonical(request[k]) !== canonical(d[k]) : request[k] !== d[k]) || account.signingPublicKey !== d.signingPublicKey || account.recoveryPublicKey !== d.recoveryPublicKey) throw Error("Signer result differs from approved account or intent");
  exact(result.proofs, d.kind === "register" ? ["signing", "recovery"] : d.kind === "rotate" ? ["replacement", "transaction"] : ["transaction"]);
  for (const role of ["signing", "recovery"]) {
    const id2 = account[role + "Algorithm"] === void 0 ? 1 : account[role + "Algorithm"];
    if (id2 !== roleKey(d, role).id) throw Error("Signer account algorithm differs from plan");
  }
  if (d.kind === "rotate" && account.replacementPublicKey === d.newSigningPublicKey && (account.replacementAlgorithm === void 0 ? 1 : account.replacementAlgorithm) !== roleKey(d, "newSigning").id)
    throw Error("Replacement signing algorithm changed");
  function verify(role, value, context, doc) {
    const sig = proofBytes(d, role, value), key = keyBytes(d, role);
    if (d.v === 1 && algorithm) return algorithm.verify(sig, domainSeparated(context, doc), key);
    return verifyProtocol(roleKey(d, role).id, key, context, doc, sig);
  }
  if (d.kind === "rotate" && !verify("newSigning", result.proofs.replacement, ROTATE_CONTEXT, rotationDoc(d))) throw Error("Invalid replacement key proof");
  if (d.kind === "register") {
    for (const role of ["signing", "recovery"])
      if (!verify(role, result.proofs[role], REGISTER_CONTEXT, registerDoc(d, role))) throw Error("Invalid registration proof");
  } else if (!verify("signing", result.proofs.transaction, TX_CONTEXT, txDoc(d, result.proofs))) throw Error("Invalid PQC transaction signature");
  for (const field of ["bodyBytes", "authInfoBytes"]) if (typeof result[field] !== "string" || result[field].length > maxPartBase64) throw Error("Invalid transaction byte envelope");
  const built = buildSignedParts(d, result.proofs);
  if (!bytesEqual(unb64(result.bodyBytes), built.body) || !bytesEqual(unb64(result.authInfoBytes), built.auth)) throw Error("Signer returned modified transaction bytes");
  return built;
}

// ../../packages/sdk/src/signer-client.js
var PqcSignerClient = class {
  constructor(runtime = globalThis.chrome?.runtime) {
    this.runtime = runtime;
  }
  request(method, args = {}) {
    if (method === "connect" || method === "getAccount") walletRequest(args);
    else if (method === "sign") intentRequest(args);
    else if (method === "ping") exact(args, []);
    else throw Error("Unsupported signer method");
    if (method === "connect") return this.connectWithTicket(args);
    return this.send(method, args);
  }
  async connectWithTicket(wallet) {
    let ticket;
    try {
      ticket = await this.send("startConnect", wallet);
    } catch (error) {
      if (error.message === "Unsupported signer method") return this.send("connect", wallet);
      throw error;
    }
    if (typeof ticket?.requestId !== "string") throw Error("Invalid connection response");
    const deadline = Date.now() + SIGNER_SETUP_MAX_MS + 5e3;
    while (Date.now() < deadline) {
      const result = await this.send("connectionStatus", { requestId: ticket.requestId });
      if (result?.account) return result.account;
      if (result?.pending !== true) throw Error("Invalid connection response");
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    throw Error("Connection interrupted. Reconnect in Explorer.");
  }
  send(method, args) {
    return new Promise((resolve, reject) => {
      if (!this.runtime?.sendMessage) return reject(Error("Install PQC Signer in Chrome, then reload this page."));
      const needsApproval = method === "connect" || method === "sign";
      const deadline = method === "connect" ? SIGNER_SETUP_MAX_MS : SIGNER_IDLE_MS;
      const timer = setTimeout(
        () => reject(Error(needsApproval ? "Signer request expired. Close its window and try again." : "PQC Signer did not respond. Check the extension in Chrome, then try again.")),
        needsApproval ? deadline + 5e3 : 8e3
      );
      this.runtime.sendMessage(SIGNER_EXTENSION_ID, { channel: SIGNER_CHANNEL, method, args }, (response) => {
        clearTimeout(timer);
        const runtimeError = this.runtime.lastError;
        if (runtimeError) {
          if (/port closed|channel closed|asynchronous response.*closed/i.test(runtimeError.message))
            return reject(Error("Signer request interrupted. Reopen the request in Explorer."));
          return reject(Error("PQC Signer is unavailable. Check that it is installed and enabled."));
        }
        if (response?.ok !== true) return reject(Error(response?.error || "Signer closed or unavailable."));
        resolve(response.result);
      });
    });
  }
  connect(wallet) {
    return this.request("connect", wallet);
  }
  getAccount(wallet) {
    return this.request("getAccount", wallet);
  }
  sign(intent) {
    return this.request("sign", intent);
  }
};

// ../../packages/sdk/src/signer-chain.js
function checkedRoleKey(key, owner, id2, role) {
  if (!key || key.owner !== owner || key.role !== role || key.status !== "KEY_STATUS_LIVE" || uint64(id2) === 0n || uint64(key.key_id) !== uint64(id2))
    throw Error("Registered keys unavailable");
  const algorithm = chainAlgorithm(key.algorithm);
  publicBytes(key.public_key, algorithm.publicKeyBytes);
  return { algorithm: algorithm.id, publicKey: key.public_key };
}
function chainAlgorithm(name) {
  if (name !== "ALGORITHM_ML_DSA_65" && name !== "ALGORITHM_SLH_DSA_SHA2_128S")
    throw Error("Unsupported on-chain PQC algorithm. Update PQC Signer and Explorer.");
  return algorithmInfo(name);
}
function slhEnabled(params) {
  const floor = uint64(params?.params?.slh_verification_gas_floor ?? "0");
  return floor >= 1800n && floor <= 10000000n;
}
function checkBlockTime(time) {
  if (!Number.isFinite(time) || Math.abs(Date.now() - time) > 12e4)
    throw Error("Block time is outside the allowed range. Check your system clock and whether the testnet node is up to date.");
}
var SignerChain = class {
  constructor(fetcher = globalThis.fetch.bind(globalThis), base = SIGNER_NETWORK.rest, rpc = SIGNER_NETWORK.rpc) {
    this.fetcher = fetcher;
    this.base = base;
    this.rpc = rpc;
  }
  async query(path, body, optional = false, height) {
    const r = await this.fetcher(this.base + path, { method: body ? "POST" : "GET", headers: body ? { "Content-Type": "application/json" } : height ? { "X-Cosmos-Block-Height": height } : {}, body: body ? JSON.stringify(body) : void 0, signal: AbortSignal.timeout(2e4), cache: "no-store", redirect: "error" });
    let d;
    try {
      d = await r.json();
    } catch {
      throw Error(`Testnet returned an unreadable response (${r.status})`);
    }
    const absent = optional && r.status === 500 && d?.code === 2 && d.message === "codespace pqcauth code 5: PQC account policy not found";
    if (!r.ok && r.status === 404 && d?.code === 5 && path.startsWith("/cosmos/auth/v1beta1/account_info/")) throw Error("This account has no on-chain record yet. Receive test DORA, then retry.");
    if (!r.ok && !absent) throw Object.assign(Error(`Testnet query failed (${r.status})`), { status: r.status });
    if (!absent && (!d || typeof d !== "object" || Array.isArray(d))) throw Error(`Testnet returned an unreadable response (${r.status})`);
    if (height) {
      const returned = r.headers.get("x-cosmos-block-height");
      if (absent && returned === null) {
        const list = await this.query(path + "/keys?pagination.limit=1", void 0, false, height);
        if (Array.isArray(list.keys) && list.keys.length === 0 && list.pagination && (list.pagination.next_key === null || list.pagination.next_key === "")) return null;
        throw Error("Unable to confirm an unregistered account at the requested block.");
      }
      if (returned !== height) throw Error("Node did not return the requested state height");
    }
    return absent ? null : d;
  }
  policy(owner) {
    return this.query(`/doravota/pqcauth/v1/accounts/${owner}`, void 0, true);
  }
  async policyAtHeight(owner, height) {
    const path = `/doravota/pqcauth/v1/accounts/${owner}`;
    const list = await this.query(path + "/keys?pagination.limit=1", void 0, false, height);
    if (!Array.isArray(list.keys) || list.keys.length > 1 || !list.pagination || !(list.pagination.next_key === null || typeof list.pagination.next_key === "string"))
      throw Error("Invalid PQC key list at the requested block.");
    if (list.keys.length === 0) {
      if (list.pagination.next_key !== null && list.pagination.next_key !== "")
        throw Error("Incomplete PQC key list at the requested block.");
      return null;
    }
    if (list.keys[0]?.owner !== owner) throw Error("Invalid PQC key list at the requested block.");
    const result = await this.query(path, void 0, false, height);
    const policy = result?.policy;
    if (policy?.owner !== owner || typeof policy.self_enforced !== "boolean") throw Error("Incomplete PQC account state");
    if (result.active_signing_key)
      checkedRoleKey(result.active_signing_key, owner, policy.current_signing_key_id, "KEY_ROLE_SIGNING");
    else if (uint64(policy.pending_effective_height ?? "0") <= uint64(height))
      throw Error("Incomplete PQC account state");
    return result;
  }
  async recoveryKeyRecordAtHeight(owner, id2, height) {
    const keyId = uint64(id2);
    if (keyId === 0n) throw Error("Registered recovery key unavailable");
    const result = await this.query(`/doravota/pqcauth/v1/accounts/${owner}/keys/${keyId}`, void 0, false, height);
    return checkedRoleKey(result?.key, owner, keyId, "KEY_ROLE_RECOVERY");
  }
  async recoveryKeyAtHeight(owner, id2, height) {
    const key = await this.recoveryKeyRecordAtHeight(owner, id2, height);
    if (key.algorithm !== 1) throw Error("This recovery key requires SLH-DSA support. Update PQC Signer.");
    return key.publicKey;
  }
  async status() {
    const r = await this.fetcher(this.rpc + "/status", { signal: AbortSignal.timeout(1e4), cache: "no-store", redirect: "error" });
    if (!r.ok) throw Error(`Testnet RPC status failed (${r.status})`);
    const d = (await r.json()).result;
    if (!d || d.node_info?.network !== SIGNER_NETWORK.chainId || d.sync_info?.catching_up !== false) throw Error("Testnet RPC identity or sync state mismatch");
    return { height: d.sync_info.latest_block_height, chain_id: d.node_info.network, time: d.sync_info.latest_block_time };
  }
  async snapshot(owner) {
    const nodeIdentity = this.query("/cosmos/base/tendermint/v1beta1/node_info").then((node) => {
      if (node.default_node_info?.network !== SIGNER_NETWORK.chainId || node.application_version?.app_name !== "dorad")
        throw Error("Testnet identity, version or freshness mismatch");
    });
    const pinnedState = this.status().then(async (h) => {
      const time2 = Date.parse(h?.time);
      if (h?.chain_id !== SIGNER_NETWORK.chainId)
        throw Error("Testnet identity, version or freshness mismatch");
      checkBlockTime(time2);
      const height2 = uint64(h.height), pinned = height2.toString();
      if (height2 === 0n || height2 > 0x7fffffffffffffffn) throw Error("Invalid chain account or block height");
      const [params2, policy2, account2] = await Promise.all([
        this.query("/doravota/pqcauth/v1/params", void 0, false, pinned),
        this.policyAtHeight(owner, pinned),
        this.query(`/cosmos/auth/v1beta1/account_info/${owner}`, void 0, false, pinned)
      ]);
      const recoveryKey2 = policy2?.active_signing_key && slhEnabled(params2) ? await this.recoveryKeyRecordAtHeight(owner, policy2.policy.recovery_key_id, pinned) : null;
      return { height: height2, time: time2, params: params2, policy: policy2, account: account2, recoveryKey: recoveryKey2 };
    });
    const [, { height, time, params, policy, account, recoveryKey }] = await Promise.all([nodeIdentity, pinnedState]);
    checkBlockTime(time);
    if (params.params?.network_id !== SIGNER_NETWORK.networkId || !emergencyModes.includes(params.effective_emergency_mode)) throw Error("Testnet identity, version, freshness or emergency state mismatch");
    if (!["ENFORCEMENT_MODE_OPTIONAL", "ENFORCEMENT_MODE_REQUIRED_FOR_REGISTERED", "ENFORCEMENT_MODE_REQUIRED"].includes(params.effective_enforcement_mode)) throw Error("PQC enforcement is disabled or unknown");
    if (account?.info?.address !== owner) throw Error("Invalid chain account or block height");
    return { height: height.toString(), params, slhEnabled: slhEnabled(params), policy, info: account.info, ...recoveryKey ? { recoveryKey } : {} };
  }
};
function cancellationTarget(s) {
  const p = s.policy?.policy, active = s.policy?.active_signing_key;
  if (!active || p?.pending_change_kind !== "POLICY_CHANGE_KIND_RECOVER_SIGNING")
    throw Error("No pending signing key recovery to cancel.");
  const id2 = uint64(p.pending_signing_key_id), version = uint64(p.pending_policy_version);
  const effective = uint64(p.pending_effective_height);
  if (id2 <= uint64(active.key_id) || version !== uint64(p.policy_version) + 1n || effective !== uint64(active.inactive_from_height) || effective <= uint64(s.height) + 1n)
    throw Error("Recovery changed or the cancellation window has closed.");
  return { pendingKeyId: String(id2), pendingPolicyVersion: String(version), effectiveHeight: String(effective) };
}
var emergencyModes = ["EMERGENCY_MODE_NORMAL", "EMERGENCY_MODE_PAUSE_NEW_KEYS", "EMERGENCY_MODE_PAUSE_PQC_TRANSACTIONS"];
function assertOperationAllowed(state, kind) {
  const mode = state.params?.effective_emergency_mode;
  if (!emergencyModes.includes(mode)) throw Error("Unknown emergency mode. Refresh the account.");
  if (kind === "cancelRecovery") return;
  if (mode === "EMERGENCY_MODE_PAUSE_PQC_TRANSACTIONS") throw Error("PQC transactions are paused. You can still cancel a pending recovery.");
  if (mode === "EMERGENCY_MODE_PAUSE_NEW_KEYS" && ["register", "rotate"].includes(kind))
    throw Error("New PQC keys are paused. Try again after the pause ends.");
}
function assertPlanState(d, s) {
  assertOperationAllowed(s, d.kind);
  if (accountNumberOf(s.info) !== d.accountNumber || uint64(s.info.sequence ?? "0").toString() !== d.sequence) throw Error("Account sequence changed; rebuild transaction");
  if (s.info.pub_key && (s.info.pub_key["@type"] !== "/cosmos.crypto.secp256k1.PubKey" || s.info.pub_key.key !== d.walletPublicKey)) throw Error("Classical public key mismatch");
  const height = uint64(s.height), expiry = uint64(d.timeoutHeight);
  if (expiry <= height || expiry > height + 120n) throw Error("Transaction expired or validity is too long");
  if (d.v === 2 && [d.signingAlgorithm, d.recoveryAlgorithm, d.newSigningAlgorithm].includes(2) && !slhEnabled(s.params))
    throw Error("SLH-DSA-SHA2-128s is not enabled at this block.");
  if (d.kind === "register") {
    if (s.policy === null) return;
    if (!s.policy?.policy) throw Error("Incomplete PQC account state");
    throw Error("Account is already registered");
  }
  const p = s.policy;
  if (!p?.active_signing_key || p.active_signing_key.public_key !== d.signingPublicKey || uint64(p.active_signing_key.key_id).toString() !== d.keyId || uint64(p.policy.policy_version).toString() !== d.policyVersion) throw Error("PQC policy or signing key changed");
  if (d.kind !== "cancelRecovery" && uint64(p.policy.pending_effective_height ?? "0") !== 0n) throw Error("PQC policy or signing key changed");
  if (chainAlgorithm(p.active_signing_key.algorithm).id !== (d.v === 1 ? 1 : d.signingAlgorithm)) throw Error("PQC signing algorithm changed");
  if ((s.recoveryKey || slhEnabled(s.params)) && (s.recoveryKey?.publicKey !== d.recoveryPublicKey || s.recoveryKey?.algorithm !== (d.v === 1 ? 1 : d.recoveryAlgorithm)))
    throw Error("PQC recovery key or algorithm changed");
  if (d.kind === "cancelRecovery") {
    const target = cancellationTarget(s);
    if (target.pendingKeyId !== d.pendingKeyId || target.pendingPolicyVersion !== d.pendingPolicyVersion || target.effectiveHeight !== d.effectiveHeight || expiry >= uint64(target.effectiveHeight))
      throw Error("Pending recovery changed. Review the current request again.");
    return;
  }
  if (d.kind === "rotate") {
    const next = uint64(p.next_key_id, "next_key_id");
    if (next <= uint64(p.active_signing_key.key_id) || next <= uint64(p.policy.recovery_key_id) || next.toString() !== d.newKeyId)
      throw Error("Replacement key ID changed. Prepare the rotation again.");
    return;
  }
  if (["send", "delegate", "explorer"].includes(d.kind) ? !requiresPqc(s) : d.kind === "enable" ? p.policy.self_enforced !== false : p.policy.self_enforced !== true) throw Error("Protection state does not permit this operation");
  if (d.kind === "disable" && s.params.effective_enforcement_mode !== "ENFORCEMENT_MODE_OPTIONAL") throw Error("Network does not allow disabling protection");
}
function requiresPqc(s) {
  const mode = s.params?.effective_enforcement_mode;
  if (!["ENFORCEMENT_MODE_OPTIONAL", "ENFORCEMENT_MODE_REQUIRED_FOR_REGISTERED", "ENFORCEMENT_MODE_REQUIRED"].includes(mode)) throw Error("Unknown or disabled enforcement mode");
  if (s.policy !== null && typeof s.policy?.policy?.self_enforced !== "boolean") throw Error("Incomplete PQC account state");
  if (s.policy && uint64(s.policy.policy.pending_effective_height ?? "0") !== 0n) throw Error("Protection is changing. Refresh after activation.");
  if (s.policy && !s.policy.active_signing_key) throw Error("Incomplete PQC account state");
  const required = !!s.policy?.policy.self_enforced || mode === "ENFORCEMENT_MODE_REQUIRED" || mode === "ENFORCEMENT_MODE_REQUIRED_FOR_REGISTERED" && !!s.policy;
  if (required) assertOperationAllowed(s, "send");
  return required;
}

// ../../packages/sdk/src/explorer.js
function sameHash(a, b) {
  return typeof a === "string" && typeof b === "string" && /^[0-9a-f]{64}$/i.test(a) && a.toUpperCase() === b.toUpperCase();
}
function canonicalJson(value) {
  if (typeof value === "bigint") return JSON.stringify(value.toString());
  if (value instanceof Uint8Array) return JSON.stringify(b64(value));
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v === void 0 ? null : v)).join(",") + "]";
  if (value && typeof value === "object") {
    const keys = Object.keys(value).filter((k) => value[k] !== void 0).sort();
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
  }
  return JSON.stringify(value);
}
var SHA256_K2 = new Uint32Array([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
function sha256HexSync(bytes2) {
  const bitLen2 = bytes2.length * 8;
  const padded = new Uint8Array(bytes2.length + 9 + 63 & ~63);
  padded.set(bytes2);
  padded[bytes2.length] = 128;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen2 / 4294967296), false);
  view.setUint32(padded.length - 4, bitLen2 >>> 0, false);
  const h = new Uint32Array([1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225]);
  const w = new Uint32Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = (w[i - 15] >>> 7 | w[i - 15] << 25) ^ (w[i - 15] >>> 18 | w[i - 15] << 14) ^ w[i - 15] >>> 3;
      const s1 = (w[i - 2] >>> 17 | w[i - 2] << 15) ^ (w[i - 2] >>> 19 | w[i - 2] << 13) ^ w[i - 2] >>> 10;
      w[i] = w[i - 16] + s0 + w[i - 7] + s1 >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7);
      const ch = e & f ^ ~e & g;
      const t1 = hh + S1 + ch + SHA256_K2[i] + w[i] >>> 0;
      const S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10);
      const maj = a & b ^ a & c ^ b & c;
      const t2 = S0 + maj >>> 0;
      hh = g;
      g = f;
      f = e;
      e = d + t1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = t1 + t2 >>> 0;
    }
    h[0] = h[0] + a >>> 0;
    h[1] = h[1] + b >>> 0;
    h[2] = h[2] + c >>> 0;
    h[3] = h[3] + d >>> 0;
    h[4] = h[4] + e >>> 0;
    h[5] = h[5] + f >>> 0;
    h[6] = h[6] + g >>> 0;
    h[7] = h[7] + hh >>> 0;
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("").toUpperCase();
}
function requestDigest(transaction) {
  const canonical2 = canonicalJson({ messages: transaction?.messages ?? [], memo: transaction?.memo ?? "" });
  return sha256HexSync(new TextEncoder().encode(canonical2));
}
function supportsCurrentSigner(capabilities) {
  return capabilities?.version === 1 && capabilities.cancelRecoveryDuringPause === true && capabilities.exportRequiresPassword === true && Array.isArray(capabilities.actions) && capabilities.actions.includes("cancelRecovery") && Array.isArray(capabilities.algorithms) && [1, 2].every((id2) => capabilities.algorithms.includes(id2)) && Array.isArray(capabilities.backupVersions) && Array.isArray(capabilities.encryptedBackupVersions) && [7, 9].every((v) => capabilities.backupVersions.includes(v) && capabilities.encryptedBackupVersions.includes(v));
}
function assertSignerCapabilities(capabilities, state, kind) {
  if ((kind === "register" || kind === "rotate" || kind === "connect" && !state?.policy?.active_signing_key) && !supportsCurrentSigner(capabilities)) {
    const error = Error("Update PQC Signer and reload this page before creating, registering or rotating keys. The installed version lacks the required backup protections.");
    error.code = "SIGNER_UPDATE_REQUIRED";
    throw error;
  }
  if ((state?.policy?.active_signing_key?.algorithm === "ALGORITHM_SLH_DSA_SHA2_128S" || state?.recoveryKey?.algorithm === 2) && !(Array.isArray(capabilities?.algorithms) && capabilities.algorithms.includes(2))) {
    const error = Error("This account uses SLH-DSA-SHA2-128s. Update PQC Signer before approving a transaction.");
    error.code = "SIGNER_UPDATE_REQUIRED";
    throw error;
  }
  if (kind === "cancelRecovery" && state?.params?.effective_emergency_mode !== "EMERGENCY_MODE_NORMAL" && capabilities?.cancelRecoveryDuringPause !== true) {
    const error = Error("Update PQC Signer to cancel recovery while the network is paused.");
    error.code = "SIGNER_UPDATE_REQUIRED";
    throw error;
  }
  if (["delegate", "explorer", "rotate", "cancelRecovery"].includes(kind) && (capabilities?.version !== 1 || !Array.isArray(capabilities.actions) || !capabilities.actions.includes(kind))) {
    const e = Error("Reload Dora PQC Signer in Chrome Extensions, then refresh Explorer. The running signer does not support this transaction type yet.");
    e.code = "SIGNER_UPDATE_REQUIRED";
    throw e;
  }
}
function transferIntent(transaction, identity) {
  if (transaction.chainId !== SIGNER_NETWORK.chainId || transaction.signerAddress !== identity.owner) throw Error("Transaction account or network mismatch");
  if (transaction.fee?.granter || transaction.fee?.payer) throw Error("PQC fee grants and fee payers are not supported yet");
  const messages = normalizeMessages(transaction.messages, identity.owner), [m] = messages, v = m.value;
  if (messages.length === 1 && m.typeUrl === "/cosmos.staking.v1beta1.MsgDelegate") return intentRequest({ ...identity, kind: "delegate", validator: v.validatorAddress, amount: v.amount.amount, memo: transaction.memo || "" });
  if (messages.length === 1 && m.typeUrl === "/cosmos.bank.v1beta1.MsgSend" && v.amount.length === 1 && v.amount[0].denom === "peaka") return intentRequest({ ...identity, kind: "send", recipient: v.toAddress, amount: v.amount[0].amount, memo: transaction.memo || "" });
  return intentRequest({ ...identity, kind: "explorer", messages, memo: transaction.memo || "" });
}
function routeTransaction(transaction, state) {
  if (transaction.messages.some((m) => m.typeUrl.startsWith("/doravota.pqcauth."))) throw Error("Manage protection from the PQCAuth tab");
  if (!requiresPqc(state)) return "classic";
  if (!state.policy) throw Error("This network requires PQC protection. Register in the PQCAuth tab first.");
  return "hybrid";
}
var ExplorerCoordinator = class {
  constructor({ chain = new SignerChain(), signer: signer2 = new PqcSignerClient(), keplr = () => globalThis.keplr, storage = globalThis.localStorage, locks = globalThis.navigator?.locks, capture, progress = () => {
  }, receipt = () => {
  } }) {
    Object.assign(this, { chain, signer: signer2, keplr, storage, locks, capture, progress, receipt });
  }
  async checkSigner() {
    return supportsCurrentSigner(await this.signer.request("ping"));
  }
  pendingKey(owner) {
    return storageKey(SIGNER_NETWORK.chainId, owner, "pending");
  }
  pending(owner) {
    return JSON.parse(this.storage.getItem(this.pendingKey(owner)) || "null");
  }
  persist(owner, result) {
    result ? this.storage.setItem(this.pendingKey(owner), JSON.stringify(result)) : this.storage.removeItem(this.pendingKey(owner));
  }
  historyKey(owner) {
    return storageKey(SIGNER_NETWORK.chainId, owner, "unresolved");
  }
  unresolved(owner) {
    const records = JSON.parse(this.storage.getItem(this.historyKey(owner)) || "[]");
    if (!Array.isArray(records) || records.some((r) => r?.owner !== owner || r.chainId !== SIGNER_NETWORK.chainId || r.networkId !== SIGNER_NETWORK.networkId || r.state !== "pending" || typeof r.txhash !== "string" || !/^[0-9a-f]{64}$/i.test(r.txhash)))
      throw Error("Invalid unresolved transaction record");
    return records;
  }
  // Query only. A matching included receipt closes this archive entry, never
  // the live transaction, even if a different tab submits during the query.
  async settleArchived(owner, hash, assertActive = () => {
  }) {
    const accountGuard = this.capture(owner);
    const guard = () => {
      accountGuard();
      assertActive();
    };
    guard();
    if (!this.locks) throw Error("Use a browser with account-lock support");
    if (!this.unresolved(owner).some((r) => sameHash(r.txhash, hash))) return null;
    let response;
    try {
      response = await this.chain.query("/cosmos/tx/v1beta1/txs/" + hash.toUpperCase());
    } catch (e) {
      guard();
      if (e?.status === 404) return null;
      throw e;
    }
    guard();
    if (!response?.tx_response) return null;
    const result = txResult(response.tx_response, true);
    if (!sameHash(result.txhash, hash)) throw Error("Receipt hash mismatch");
    return this.locks.request("pqcauth:" + SIGNER_NETWORK.chainId + ":" + owner, {}, () => {
      guard();
      const records = this.unresolved(owner);
      if (!records.some((r) => sameHash(r.txhash, hash))) return null;
      const rest = records.filter((r) => !sameHash(r.txhash, hash));
      if (rest.length) this.storage.setItem(this.historyKey(owner), JSON.stringify(rest));
      else this.storage.removeItem(this.historyKey(owner));
      return result;
    });
  }
  // Only a fresh cancellation can replace an expired journal entry whose
  // sequence was consumed. This does not imply the old transaction succeeded.
  canCancelPastPending(owner, state) {
    const r = this.pending(owner);
    if (!r) return true;
    if (r.owner !== owner || r.chainId !== SIGNER_NETWORK.chainId || r.networkId !== SIGNER_NETWORK.networkId || r.state !== "pending" || !/^[0-9a-f]{64}$/i.test(r.txhash) || state.policy?.policy?.owner !== owner || state.info.address !== owner) return false;
    cancellationTarget(state);
    return assessExpiredTransaction(r, { height: state.height, accountNumber: accountNumberOf(state.info), sequence: state.info.sequence ?? "0" }) === "review";
  }
  // Informational only. Without a receipt the first usable snapshot is AFTER
  // timeout, and the next block must still precede activation.
  cancellationWindow(owner, state) {
    const r = this.pending(owner);
    if (!r?.timeoutHeight || r.owner !== owner || r.chainId !== SIGNER_NETWORK.chainId || r.networkId !== SIGNER_NETWORK.networkId || state.policy?.policy?.owner !== owner || state.info?.address !== owner) return null;
    const timeout = uint64(r.timeoutHeight);
    if (!timeout || timeout < uint64(state.height)) return null;
    const reviewHeight = timeout + 1n;
    const lastInclusionHeight = BigInt(cancellationTarget(state).effectiveHeight) - 1n;
    return { reviewHeight: String(reviewHeight), lastInclusionHeight: String(lastInclusionHeight), overlap: reviewHeight < lastInclusionHeight };
  }
  async finishReceipt(owner, hash, result, guard) {
    if (!this.locks) throw Error("Use a browser with account-lock support");
    return this.locks.request("pqcauth:" + SIGNER_NETWORK.chainId + ":" + owner, {}, () => {
      guard();
      const current = this.pending(owner);
      if (!sameHash(current?.txhash, hash)) return current;
      this.persist(owner, null);
      this.receipt(result);
      return result;
    });
  }
  async reconcile(owner, state, guard = () => {
  }) {
    const r = this.pending(owner);
    if (!r) return null;
    if (r.owner !== owner || r.chainId !== SIGNER_NETWORK.chainId || r.networkId !== SIGNER_NETWORK.networkId || !/^[0-9a-f]{64}$/i.test(r.txhash)) throw Error("Invalid pending transaction record");
    let found;
    try {
      found = (await this.chain.query("/cosmos/tx/v1beta1/txs/" + r.txhash.toUpperCase())).tx_response;
    } catch {
    }
    guard();
    if (found) {
      const final = txResult(found, true);
      if (!sameHash(final.txhash, r.txhash)) throw Error("Receipt hash mismatch");
      return this.finishReceipt(owner, r.txhash, final, guard);
    }
    const expired = assessExpiredTransaction(r, { height: state.height, accountNumber: accountNumberOf(state.info), sequence: state.info.sequence ?? "0" });
    if (expired === "expired-unused") {
      return this.finishReceipt(owner, r.txhash, { ...r, state: "expired-unused" }, guard);
    }
    if (sameHash(this.pending(owner)?.txhash, r.txhash)) this.receipt(r);
    return this.pending(owner);
  }
  async includedReceipt(hash) {
    const result = txResult((await this.chain.query("/cosmos/tx/v1beta1/txs/" + hash.toUpperCase())).tx_response, true);
    if (!sameHash(result.txhash, hash)) throw Error("Receipt hash mismatch");
    return result;
  }
  async settle(owner, hash) {
    const guard = this.capture(owner), pending = this.pending(owner);
    if (!pending || !sameHash(pending.txhash, hash)) return null;
    const result = await this.includedReceipt(hash);
    return this.finishReceipt(owner, hash, result, guard);
  }
  // Already inside the account lock. Never report a previous receipt through
  // the new request's hash, progress or completion callbacks.
  async stopForPrevious(owner, prior, guard, currentRequestDigest) {
    if (prior.owner !== owner || prior.chainId !== SIGNER_NETWORK.chainId || prior.networkId !== SIGNER_NETWORK.networkId || typeof prior.txhash !== "string" || !/^[0-9a-f]{64}$/i.test(prior.txhash)) throw Error("Invalid pending transaction record");
    let receipt;
    try {
      receipt = await this.includedReceipt(prior.txhash);
    } catch {
    }
    guard();
    if (receipt && sameHash(this.pending(owner)?.txhash, prior.txhash)) this.persist(owner, null);
    const state = receipt?.state ?? "pending";
    if (state === "confirmed" && prior.kind === "classic" && prior.broadcastAccepted === true && typeof prior.requestDigest === "string" && typeof currentRequestDigest === "string" && prior.requestDigest !== currentRequestDigest) {
      return;
    }
    const message = state === "pending" ? "is still pending" : "was " + state;
    throw Object.assign(
      Error("Previous transaction " + message + ". This transaction was not sent. Review the previous hash before continuing: " + prior.txhash),
      { code: "PREVIOUS_TRANSACTION", previousState: state, previousTxhash: prior.txhash }
    );
  }
  async feeMode(owner) {
    const guard = this.capture(owner), state = await this.chain.snapshot(owner);
    guard();
    return requiresPqc(state) ? "signer" : "manual";
  }
  async refresh(owner) {
    const guard = this.capture(owner), state = await this.chain.snapshot(owner);
    guard();
    await this.reconcile(owner, state, guard);
    guard();
    return state;
  }
  async identity(owner, guard) {
    const k = await this.keplr()?.getKey(SIGNER_NETWORK.chainId);
    guard();
    if (!k || k.bech32Address !== owner || k.algo !== "secp256k1" || k.isNanoLedger) throw Error("Select the connected software Keplr account before continuing");
    assertWalletBinding(owner, k.pubKey);
    return { owner, walletPublicKey: b64(k.pubKey) };
  }
  async connect(owner, onStage = () => {
  }) {
    const guard = this.capture(owner);
    this.progress("connect");
    onStage("keplr");
    const identity = await this.identity(owner, guard);
    onStage("detect");
    const capabilities = await this.signer.request("ping");
    guard();
    const state = await this.chain.snapshot(owner);
    guard();
    assertSignerCapabilities(capabilities, state, "connect");
    onStage("signer");
    const account = await this.signer.connect(identity);
    guard();
    return account;
  }
  async withAccount(owner, work, assertActive = () => {
  }, cancel = false, currentRequestDigest) {
    if (!this.locks) throw Error("Use a browser with account-lock support");
    const accountGuard = this.capture(owner);
    const guard = () => {
      accountGuard();
      assertActive();
    };
    guard();
    return this.locks.request("pqcauth:" + SIGNER_NETWORK.chainId + ":" + owner, { ifAvailable: true }, async (lock) => {
      if (!lock) throw Error("Another tab is preparing a transaction for this account");
      guard();
      const prior = !cancel && this.pending(owner);
      if (prior) await this.stopForPrevious(owner, prior, guard, currentRequestDigest);
      return work(guard);
    });
  }
  async manage(kind, owner, assertActive = () => {
  }) {
    if (!["register", "enable", "disable", "rotate", "cancelRecovery"].includes(kind)) throw Error("Unsupported management operation");
    return this.withAccount(owner, async (guard) => {
      const state = await this.chain.snapshot(owner);
      guard();
      assertOperationAllowed(state, kind);
      if (kind === "cancelRecovery") {
        cancellationTarget(state);
        if (!this.canCancelPastPending(owner, state)) throw Error("A transaction is pending. Check its result before sending again.");
      }
      const intent = { ...await this.identity(owner, guard), kind };
      return this.hybrid(intent, guard, void 0, state);
    }, assertActive, kind === "cancelRecovery");
  }
  async execute({ transaction: input, wallet, manualFeesEdited = false, assertActive = () => {
  }, onBroadcast = () => {
  } }, classic) {
    assertActive();
    if (input.chainId !== SIGNER_NETWORK.chainId) return classic();
    const transaction = structuredClone(input), owner = transaction.signerAddress;
    const digest = requestDigest(transaction);
    return this.withAccount(owner, async (guard) => {
      this.progress("checking");
      const state = await this.chain.snapshot(owner);
      guard();
      if (routeTransaction(transaction, state) === "hybrid") {
        if (manualFeesEdited) throw Error("Protection is active. Reopen the form to review the signer fee.");
        if (wallet !== "Keplr") throw Error("Protected accounts currently require Keplr and PQC Signer");
        const key = await this.identity(owner, guard), intent = transferIntent(transaction, key);
        const r = await this.hybrid(intent, guard, onBroadcast, state);
        return { tx_response: r };
      }
      let attempted = false, deadline;
      const checkpoint = async (stage, details) => {
        guard();
        this.progress(stage === "broadcast" ? "submitting" : "classic");
        const latest = await this.chain.snapshot(owner);
        guard();
        if (routeTransaction(transaction, latest) !== "classic" || String(latest.info.sequence ?? "0") !== String(transaction.signerData.sequence) || accountNumberOf(latest.info) !== String(transaction.signerData.accountNumber)) throw Error("Account state changed. Prepare the transaction again.");
        if (stage === "sign") {
          deadline = transactionTimeout(latest.height);
          return deadline;
        }
        if (stage === "broadcast") {
          if (!deadline || details?.timeoutHeight !== deadline || details.sequence !== String(transaction.signerData.sequence) || !/^[0-9a-f]{64}$/i.test(details.hash) || BigInt(latest.height) >= BigInt(deadline))
            throw Error("Signed transaction validity changed. Prepare the transaction again.");
          if (attempted) throw Error("Repeated broadcast refused");
          onBroadcast(details.hash);
          guard();
          this.persist(owner, { owner, chainId: SIGNER_NETWORK.chainId, networkId: SIGNER_NETWORK.networkId, kind: "classic", accountNumber: accountNumberOf(latest.info), sequence: details.sequence, timeoutHeight: deadline, txhash: details.hash, state: "pending", requestDigest: digest });
          attempted = true;
          guard();
        }
      };
      try {
        const response = await classic(checkpoint);
        guard();
        const r = txResult(response.tx_response);
        const current = this.pending(owner);
        if (!sameHash(r.txhash, current?.txhash)) throw Error("Broadcast hash mismatch");
        if (r.state === "rejected") this.persist(owner, null);
        else this.persist(owner, { ...current, broadcastAccepted: true });
        this.receipt(r);
        this.progress(r.state);
        return { ...response, tx_response: r };
      } catch (e) {
        if (e.code === "BROADCAST_NOT_ATTEMPTED") {
          if (attempted) this.persist(owner, null);
          throw e;
        }
        if (e.txResponse && attempted) {
          const r = txResult(e.txResponse);
          if (r.state === "rejected" && sameHash(r.txhash, this.pending(owner)?.txhash)) {
            this.persist(owner, null);
            this.receipt(r);
          }
        }
        if (attempted && this.pending(owner)) {
          const pending = this.pending(owner);
          this.receipt(pending);
          this.progress("pending");
          return { tx_response: pending, broadcastUnknown: true };
        }
        throw e;
      }
    }, assertActive, false, digest);
  }
  async hybrid(intent, guard, onBroadcast = () => {
  }, state) {
    const previous = this.pending(intent.owner);
    this.progress("checkingSigner");
    const capabilities = await this.signer.request("ping");
    guard();
    assertSignerCapabilities(capabilities, state, intent.kind);
    let account;
    try {
      account = await this.signer.getAccount({ owner: intent.owner, walletPublicKey: intent.walletPublicKey });
    } catch (e) {
      if (!e.message.includes("Connect and approve this account")) throw e;
      guard();
      this.progress("connect");
      account = await this.signer.connect({ owner: intent.owner, walletPublicKey: intent.walletPublicKey });
    }
    guard();
    this.progress("pqc");
    const result = await this.signer.sign(intent);
    guard();
    const built = verifySignerResult(intent, account, result), d = result.plan;
    this.progress("verifying");
    assertPlanState(d, await this.chain.snapshot(intent.owner));
    guard();
    const expected = { bodyBytes: new Uint8Array(built.body), authInfoBytes: new Uint8Array(built.auth), chainId: SIGNER_NETWORK.chainId, accountNumber: long_default.fromString(d.accountNumber, true) };
    this.progress("keplr");
    const signed = await this.keplr().signDirect(SIGNER_NETWORK.chainId, intent.owner, { ...expected, bodyBytes: new Uint8Array(built.body), authInfoBytes: new Uint8Array(built.auth), accountNumber: long_default.fromString(d.accountNumber, true) }, { preferNoSetFee: true, preferNoSetMemo: true });
    guard();
    assertSigned(expected, signed, unb64(intent.walletPublicKey));
    const sig = unb64(signed.signature.signature);
    if (!secp256k1.verify(sig, directSignDoc(built.body, built.auth, SIGNER_NETWORK.chainId, d.accountNumber), unb64(intent.walletPublicKey))) throw Error("Invalid Keplr signature");
    const current = await this.identity(intent.owner, guard);
    if (current.walletPublicKey !== intent.walletPublicKey) throw Error("Keplr account changed");
    this.progress("verifying");
    const latest = await this.chain.snapshot(intent.owner);
    guard();
    assertPlanState(d, latest);
    const raw = txRaw(built.body, built.auth, sig), hash = (await sha256(raw)).toUpperCase();
    guard();
    this.progress("submitting");
    const meta = { owner: intent.owner, chainId: SIGNER_NETWORK.chainId, networkId: SIGNER_NETWORK.networkId, kind: intent.kind, accountNumber: d.accountNumber, sequence: d.sequence, timeoutHeight: d.timeoutHeight };
    if (previous) {
      if (intent.kind !== "cancelRecovery" || !sameHash(this.pending(intent.owner)?.txhash, previous.txhash) || !this.canCancelPastPending(intent.owner, latest)) throw Error("Pending transaction changed. Refresh and retry.");
      const history = this.unresolved(intent.owner);
      if (!history.some((r2) => sameHash(r2.txhash, previous.txhash)))
        this.storage.setItem(this.historyKey(intent.owner), JSON.stringify([...history, previous]));
    }
    onBroadcast(hash);
    guard();
    const r = await submitOnce({ hash, raw, meta, guard, persist: (value) => this.persist(intent.owner, value), broadcast: async (bytes2) => (await this.chain.query("/cosmos/tx/v1beta1/txs", { tx_bytes: b64(bytes2), mode: "BROADCAST_MODE_SYNC" })).tx_response, query: async (h) => (await this.chain.query("/cosmos/tx/v1beta1/txs/" + h)).tx_response });
    this.receipt(r);
    this.progress(r.state);
    return r;
  }
};
export {
  ExplorerCoordinator,
  SIGNER_NETWORK,
  SIGNER_ORIGINS,
  SignerChain,
  assertSignerCapabilities,
  formatDora,
  requiresPqc,
  routeTransaction,
  supportsCurrentSigner,
  transferIntent
};
/*! Bundled license information:

@noble/curves/utils.js:
@noble/curves/abstract/modular.js:
@noble/curves/abstract/curve.js:
@noble/curves/abstract/der.js:
@noble/curves/abstract/weierstrass.js:
@noble/curves/secp256k1.js:
  (*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) *)

@noble/post-quantum/utils.js:
@noble/post-quantum/_crystals.js:
@noble/post-quantum/ml-dsa.js:
@noble/post-quantum/slh-dsa.js:
  (*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) *)

long/index.js:
  (**
   * @license
   * Copyright 2009 The Closure Library Authors
   * Copyright 2020 Daniel Wirtz / The long.js Authors.
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *     http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *
   * SPDX-License-Identifier: Apache-2.0
   *)
*/
