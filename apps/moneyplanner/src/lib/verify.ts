// Checks a Pro purchase on the phone, without a server: Google Play's signed purchase data (RSA, the app's licensing
// public key from Play Console) and Apple's signed StoreKit 2 transaction (a JWS whose certificate chain must end in
// Apple Root CA - G3). Only a purchase the store signed for this app and the Pro product unlocks Pro, so a copied or
// edited "Pro" setting does not. A patched app can still skip this; stopping that needs a server.
// Crypto: @noble/curves and @noble/hashes (audited, MIT, pure JavaScript); RSA is a BigInt modular power.
import { p256, p384 } from '@noble/curves/nist.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha384 } from '@noble/hashes/sha2.js';

import { isProProduct, isProSubscription } from './purchases';

export const APP_ID = 'com.shefoo.moneyplanner';

/** SHA-256 of Apple Root CA - G3 (https://www.apple.com/certificateauthority/). */
export const APPLE_ROOT_G3_SHA256 = '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179';

/**
 * What the phone keeps as proof of Pro: the store's own signed purchase. Google signs no end date for a subscription,
 * so `checkedAt` records when the store last confirmed it (an offline phone keeps Pro for SUBSCRIPTION_GRACE_MS after).
 */
export type ProProof = { kind: 'google'; data: string; signature: string; checkedAt?: number } | { kind: 'apple'; jws: string };

/** How long a Google subscription keeps Pro on a phone that can't reach the store (7 days). */
export const SUBSCRIPTION_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

// ---- bytes ----

const utf8 = (s: string) => new TextEncoder().encode(s);
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

export function b64ToBytes(s: string): Uint8Array {
  const clean = s.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '');
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const out: number[] = [];
  let bits = 0;
  let acc = 0;
  for (const ch of clean) {
    acc = (acc << 6) | A.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

const b64urlJson = (s: string): unknown => JSON.parse(new TextDecoder().decode(b64ToBytes(s)));

// ---- DER (only what certificates and keys need) ----

export interface Der {
  tag: number;
  /** The whole element (tag, length and value), e.g. the signed part of a certificate. */
  raw: Uint8Array;
  value: Uint8Array;
}

export function readDer(b: Uint8Array, at = 0): Der & { end: number } {
  const tag = b[at];
  let len = b[at + 1];
  let head = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n < 1 || n > 4) throw new Error('bad DER length');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[at + 2 + i];
    head = 2 + n;
  }
  const end = at + head + len;
  if (end > b.length) throw new Error('DER past the end');
  return { tag, raw: b.subarray(at, end), value: b.subarray(at + head, end), end };
}

export function children(d: Der): Der[] {
  const out: Der[] = [];
  for (let at = 0; at < d.value.length; ) {
    const c = readDer(d.value, at);
    out.push(c);
    at = c.end;
  }
  return out;
}

function oid(d: Der): string {
  const v = d.value;
  const parts = [Math.floor(v[0] / 40), v[0] % 40];
  let n = 0;
  for (let i = 1; i < v.length; i++) {
    n = n * 128 + (v[i] & 0x7f);
    if (!(v[i] & 0x80)) {
      parts.push(n);
      n = 0;
    }
  }
  return parts.join('.');
}

const OID = {
  ecPublicKey: '1.2.840.10045.2.1',
  p256: '1.2.840.10045.3.1.7',
  p384: '1.3.132.0.34',
  ecdsaSha256: '1.2.840.10045.4.3.2',
  ecdsaSha384: '1.2.840.10045.4.3.3',
  rsa: '1.2.840.113549.1.1.1',
  /** Apple: Mac App Store receipt signing (on the leaf) and the WWDR intermediate. */
  appleLeaf: '1.2.840.113635.100.6.11.1',
  appleIntermediate: '1.2.840.113635.100.6.2.1',
};

interface Spki {
  alg: string;
  curve: string | null;
  key: Uint8Array;
}

/** SubjectPublicKeyInfo: algorithm, curve (EC) and the key bytes (the BIT STRING without its unused-bits byte). */
function spki(d: Der): Spki {
  const [algId, bits] = children(d);
  const [alg, param] = children(algId);
  return { alg: oid(alg), curve: param && param.tag === 0x06 ? oid(param) : null, key: bits.value.subarray(1) };
}

export interface Cert {
  tbs: Uint8Array;
  sigAlg: string;
  signature: Uint8Array;
  key: Spki;
  /** Extension OIDs present. */
  extensions: string[];
  notBefore: Date | null;
  notAfter: Date | null;
}

function time(d: Der): Date | null {
  const s = new TextDecoder().decode(d.value);
  const m = /^(\d{2}|\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(s);
  if (!m) return null;
  const year = m[1].length === 2 ? (Number(m[1]) < 50 ? 2000 : 1900) + Number(m[1]) : Number(m[1]);
  return new Date(Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
}

export function parseCert(der: Uint8Array): Cert {
  const cert = readDer(der);
  const [tbs, sigAlg, sigBits] = children(cert);
  const f = children(tbs);
  // [0] version is optional; then serial, signature algorithm, issuer, validity, subject, subjectPublicKeyInfo.
  const i = f[0].tag === 0xa0 ? 1 : 0;
  const [notBefore, notAfter] = children(f[i + 3]);
  const extWrap = f.find((x) => x.tag === 0xa3);
  const extensions = extWrap ? children(children(extWrap)[0]).map((e) => oid(children(e)[0])) : [];
  return {
    tbs: tbs.raw,
    sigAlg: oid(children(sigAlg)[0]),
    signature: sigBits.value.subarray(1),
    key: spki(f[i + 5]),
    extensions,
    notBefore: time(notBefore),
    notAfter: time(notAfter),
  };
}

/** Whether `child` is signed by `issuerKey` (ECDSA P-256/P-384 with SHA-256/384). */
export function signedBy(child: Cert, issuerKey: Spki): boolean {
  if (issuerKey.alg !== OID.ecPublicKey) return false;
  const digest = child.sigAlg === OID.ecdsaSha256 ? sha256(child.tbs) : child.sigAlg === OID.ecdsaSha384 ? sha384(child.tbs) : null;
  if (!digest) return false;
  const curve = issuerKey.curve === OID.p256 ? p256 : issuerKey.curve === OID.p384 ? p384 : null;
  if (!curve) return false;
  try {
    return curve.verify(child.signature, digest, issuerKey.key, { prehash: false, format: 'der', lowS: false });
  } catch {
    return false;
  }
}

// ---- Google Play: RSA (SHA1withRSA, PKCS#1 v1.5) over the purchase JSON ----

function bigint(b: Uint8Array): bigint {
  return b.length ? BigInt('0x' + hex(b)) : 0n;
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let r = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return r;
}

/** DigestInfo prefix for SHA-1 (RFC 8017). */
const SHA1_PREFIX = '3021300906052b0e03021a05000414';

export function rsaSha1Verify(message: Uint8Array, signature: Uint8Array, publicKeyDer: Uint8Array): boolean {
  try {
    const key = spki(readDer(publicKeyDer));
    if (key.alg !== OID.rsa) return false;
    const [n, e] = children(readDer(key.key));
    const N = bigint(n.value);
    const size = n.value[0] === 0 ? n.value.length - 1 : n.value.length;
    if (signature.length !== size) return false;
    const m = modPow(bigint(signature), bigint(e.value), N).toString(16).padStart(size * 2, '0');
    const tail = SHA1_PREFIX + hex(sha1(message));
    const pad = size * 2 - 6 - tail.length;
    return pad >= 16 && m === '0001' + 'f'.repeat(pad) + '00' + tail;
  } catch {
    return false;
  }
}

/** Google Play: the signature is right, and the purchase is the Pro product of this app, paid (purchaseState 0). */
export function verifyGoogle(data: string, signature: string, playPublicKeyB64: string | null | undefined): boolean {
  if (!playPublicKeyB64 || !data || !signature) return false;
  if (!rsaSha1Verify(utf8(data), b64ToBytes(signature), b64ToBytes(playPublicKeyB64))) return false;
  try {
    const p = JSON.parse(data) as { packageName?: string; productId?: string; productIds?: string[]; purchaseState?: number };
    const product = isProProduct(p.productId) || (p.productIds ?? []).some(isProProduct);
    return p.packageName === APP_ID && product && (p.purchaseState ?? 0) === 0;
  } catch {
    return false;
  }
}

// ---- Apple: StoreKit 2 signed transaction (JWS, ES256, x5c chain to Apple Root CA - G3) ----

export function verifyApple(jws: string, now: Date = new Date(), rootSha256 = APPLE_ROOT_G3_SHA256): boolean {
  try {
    const [h, p, s] = jws.split('.');
    if (!h || !p || !s) return false;
    const header = b64urlJson(h) as { alg?: string; x5c?: string[] };
    if (header.alg !== 'ES256' || !Array.isArray(header.x5c) || header.x5c.length !== 3) return false;
    const ders = header.x5c.map(b64ToBytes);
    if (hex(sha256(ders[2])) !== rootSha256) return false;
    const [leaf, mid, root] = ders.map(parseCert);
    if (!signedBy(leaf, mid.key) || !signedBy(mid, root.key)) return false;
    if (!leaf.extensions.includes(OID.appleLeaf) || !mid.extensions.includes(OID.appleIntermediate)) return false;
    for (const c of [leaf, mid]) if ((c.notBefore && now < c.notBefore) || (c.notAfter && now > c.notAfter)) return false;
    if (leaf.key.curve !== OID.p256) return false;
    const ok = p256.verify(b64ToBytes(s), utf8(`${h}.${p}`), leaf.key.key, { prehash: true, format: 'compact', lowS: false });
    if (!ok) return false;
    const t = b64urlJson(p) as { bundleId?: string; productId?: string; revocationDate?: number; expiresDate?: number };
    // A subscription is Pro until the end date Apple signed (a day of grace for a renewal not yet fetched).
    const active = t.expiresDate == null ? !isProSubscription(t.productId) : now.getTime() <= t.expiresDate + 24 * 60 * 60 * 1000;
    return t.bundleId === APP_ID && isProProduct(t.productId) && t.revocationDate == null && active;
  } catch {
    return false;
  }
}

/** The product id a proof is for (Apple: read from the signed payload without checking it; use with verifyProof). */
export function proofProduct(proof: ProProof | null | undefined): string | null {
  if (!proof) return null;
  if (proof.kind === 'google') return googleProduct(proof.data);
  try {
    return ((b64urlJson(proof.jws.split('.')[1] ?? '') as { productId?: string }).productId ?? null);
  } catch {
    return null;
  }
}

function googleProduct(data: string): string | null {
  try {
    const p = JSON.parse(data) as { productId?: string; productIds?: string[] };
    return p.productId ?? p.productIds?.[0] ?? null;
  } catch {
    return null;
  }
}

/** Whether a stored or fresh proof unlocks Pro. */
export function verifyProof(proof: ProProof | null | undefined, playPublicKeyB64: string | null | undefined, now: Date = new Date()): boolean {
  if (!proof) return false;
  if (proof.kind === 'google') {
    if (!verifyGoogle(proof.data, proof.signature, playPublicKeyB64)) return false;
    // A subscription needs a recent word from the store (Google signs no end date); lifetime never runs out.
    if (isProSubscription(googleProduct(proof.data))) return proof.checkedAt != null && now.getTime() - proof.checkedAt <= SUBSCRIPTION_GRACE_MS && proof.checkedAt <= now.getTime() + 60_000;
    return true;
  }
  if (proof.kind === 'apple') return verifyApple(proof.jws, now);
  return false;
}
