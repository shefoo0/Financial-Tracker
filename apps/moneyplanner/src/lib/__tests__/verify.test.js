// The on-phone purchase checks, against real signatures made here with Node's crypto (an RSA key for Google, and a
// three-certificate ECDSA chain with Apple's extensions for StoreKit). Nothing is mocked in the checks themselves.
// Plain JavaScript: the app's TypeScript has no Node types, and this test needs Node's crypto.
/* global describe, it, expect, Buffer, require */
const crypto = require('crypto');

import { PRO_MONTHLY_ID, PRO_PRODUCT_ID, PRO_YEARLY_ID } from '@/lib/purchases';
import { APP_ID, APPLE_ROOT_G3_SHA256, proofProduct, rsaSha1Verify, SUBSCRIPTION_GRACE_MS, verifyApple, verifyGoogle, verifyProof } from '@/lib/verify';

const b64 = (b) => Buffer.from(b).toString('base64');
const b64url = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

describe('Google Play signed purchase', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const key = b64(publicKey.export({ type: 'spki', format: 'der' }));
  const sign = (data, k = privateKey) => b64(crypto.sign('RSA-SHA1', Buffer.from(data), k));
  const purchase = (o = {}) =>
    JSON.stringify({ orderId: 'GPA.1', packageName: APP_ID, productId: PRO_PRODUCT_ID, purchaseTime: 1, purchaseState: 0, purchaseToken: 'tok', ...o });

  it('accepts a paid Pro purchase of this app signed with the app key', () => {
    const data = purchase();
    expect(verifyGoogle(data, sign(data), key)).toBe(true);
    expect(verifyProof({ kind: 'google', data, signature: sign(data) }, key)).toBe(true);
  });

  it('refuses an edited purchase, another key, another app or product, a pending payment, or no key', () => {
    const data = purchase();
    const sig = sign(data);
    expect(verifyGoogle(data.replace('"purchaseState":0', '"purchaseState":0 '), sig, key)).toBe(false);
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    expect(verifyGoogle(data, sign(data, other), key)).toBe(false);
    for (const o of [{ packageName: 'com.other.app' }, { productId: 'other' }, { purchaseState: 4 }]) {
      const d = purchase(o);
      expect(verifyGoogle(d, sign(d), key)).toBe(false);
    }
    expect(verifyGoogle(data, sig, null)).toBe(false);
    expect(verifyGoogle(data, '', key)).toBe(false);
    expect(rsaSha1Verify(Buffer.from(data), Buffer.from('nonsense'), Buffer.from('nonsense'))).toBe(false);
  });

  it('a subscription needs the store to have confirmed it within 7 days; lifetime never runs out', () => {
    const now = new Date('2026-12-21T12:00:00Z');
    const t = now.getTime();
    for (const productId of [PRO_MONTHLY_ID, PRO_YEARLY_ID]) {
      const data = purchase({ productId });
      const proof = (checkedAt) => ({ kind: 'google', data, signature: sign(data), checkedAt });
      expect(proofProduct(proof(t))).toBe(productId);
      expect(verifyProof(proof(t), key, now)).toBe(true);
      expect(verifyProof(proof(t - SUBSCRIPTION_GRACE_MS + 60_000), key, now)).toBe(true);
      expect(verifyProof(proof(t - SUBSCRIPTION_GRACE_MS - 60_000), key, now)).toBe(false);
      expect(verifyProof(proof(undefined), key, now)).toBe(false);
      // A checked time set in the future (an edited clock or setting) doesn't stretch the grace.
      expect(verifyProof(proof(t + 60 * 60 * 1000), key, now)).toBe(false);
    }
    const data = purchase();
    expect(verifyProof({ kind: 'google', data, signature: sign(data) }, key, new Date('2040-01-01T00:00:00Z'))).toBe(true);
  });
});

// ---- a tiny DER writer, to build certificates for the Apple test ----

const len = (n) => (n < 128 ? Buffer.from([n]) : n < 256 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 0xff]));
const tlv = (tag, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([tag]), len(body.length), body]);
};
const seq = (...p) => tlv(0x30, ...p);
const oidDer = (s) => {
  const [a, b, ...rest] = s.split('.').map(Number);
  const bytes = [a * 40 + b];
  for (const n of rest) {
    const chunk = [n & 0x7f];
    for (let v = n >> 7; v > 0; v >>= 7) chunk.unshift((v & 0x7f) | 0x80);
    bytes.push(...chunk);
  }
  return tlv(0x06, Buffer.from(bytes));
};
const utc = (d) => tlv(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'));
const name = (cn) => seq(tlv(0x31, seq(oidDer('2.5.4.3'), tlv(0x0c, Buffer.from(cn)))));

function cert(subject, issuer, pub, signer, hash, ext, from, to) {
  const sigAlg = seq(oidDer(hash === 'sha256' ? '1.2.840.10045.4.3.2' : '1.2.840.10045.4.3.3'));
  const extensions = tlv(0xa3, seq(seq(oidDer(ext), tlv(0x04, Buffer.from([0x05, 0x00])))));
  const tbs = seq(tlv(0xa0, tlv(0x02, Buffer.from([2]))), tlv(0x02, Buffer.from([1])), sigAlg, name(issuer), seq(utc(from), utc(to)), name(subject), pub.export({ type: 'spki', format: 'der' }), extensions);
  const sig = crypto.sign(hash, tbs, signer);
  return seq(tbs, sigAlg, tlv(0x03, Buffer.concat([Buffer.from([0]), sig])));
}

describe('Apple StoreKit 2 signed transaction', () => {
  const ec = (namedCurve) => crypto.generateKeyPairSync('ec', { namedCurve });
  const root = ec('P-384');
  const mid = ec('P-384');
  const leaf = ec('P-256');
  const from = new Date('2025-01-01T00:00:00Z');
  const to = new Date('2030-01-01T00:00:00Z');
  const rootCert = cert('Root', 'Root', root.publicKey, root.privateKey, 'sha384', '2.5.29.19', from, to);
  const midCert = cert('WWDR', 'Root', mid.publicKey, root.privateKey, 'sha384', '1.2.840.113635.100.6.2.1', from, to);
  const leafCert = cert('Leaf', 'WWDR', leaf.publicKey, mid.privateKey, 'sha256', '1.2.840.113635.100.6.11.1', from, to);
  const rootHash = crypto.createHash('sha256').update(rootCert).digest('hex');
  const now = new Date('2026-12-21T00:00:00Z');

  function jws(payload, chain = [leafCert, midCert, rootCert], key = leaf.privateKey) {
    const h = b64url(JSON.stringify({ alg: 'ES256', x5c: chain.map(b64) }));
    const p = b64url(JSON.stringify(payload));
    const s = crypto.sign('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' });
    return `${h}.${p}.${b64url(s)}`;
  }
  const pro = { bundleId: APP_ID, productId: PRO_PRODUCT_ID, transactionId: '1' };

  it('accepts the Pro transaction of this app, signed down a chain from the trusted root', () => {
    expect(verifyApple(jws(pro), now, rootHash)).toBe(true);
  });

  it('refuses another root (only Apple Root CA - G3 is trusted on the phone)', () => {
    expect(verifyApple(jws(pro), now)).toBe(false);
    expect(APPLE_ROOT_G3_SHA256).toHaveLength(64);
  });

  it('refuses an edited payload, a wrong signer, a broken chain, expired certificates, other products or a refund', () => {
    const good = jws(pro);
    const [h, , s] = good.split('.');
    expect(verifyApple(`${h}.${b64url(JSON.stringify({ ...pro, transactionId: '2' }))}.${s}`, now, rootHash)).toBe(false);
    expect(verifyApple(jws(pro, undefined, ec('P-256').privateKey), now, rootHash)).toBe(false);
    const stranger = ec('P-384');
    const fakeMid = cert('WWDR', 'Root', mid.publicKey, stranger.privateKey, 'sha384', '1.2.840.113635.100.6.2.1', from, to);
    expect(verifyApple(jws(pro, [leafCert, fakeMid, rootCert]), now, rootHash)).toBe(false);
    expect(verifyApple(jws(pro), new Date('2031-01-01T00:00:00Z'), rootHash)).toBe(false);
    expect(verifyApple(jws({ ...pro, productId: 'other' }), now, rootHash)).toBe(false);
    expect(verifyApple(jws({ ...pro, bundleId: 'com.other' }), now, rootHash)).toBe(false);
    expect(verifyApple(jws({ ...pro, revocationDate: 1 }), now, rootHash)).toBe(false);
    expect(verifyApple('not.a.jws', now, rootHash)).toBe(false);
  });

  it('a subscription is Pro until the end date Apple signed, plus a day of grace', () => {
    const t = now.getTime();
    const day = 24 * 60 * 60 * 1000;
    for (const productId of [PRO_MONTHLY_ID, PRO_YEARLY_ID]) {
      const sub = { ...pro, productId };
      expect(verifyApple(jws({ ...sub, expiresDate: t + 30 * day }), now, rootHash)).toBe(true);
      expect(verifyApple(jws({ ...sub, expiresDate: t - day / 2 }), now, rootHash)).toBe(true);
      expect(verifyApple(jws({ ...sub, expiresDate: t - 2 * day }), now, rootHash)).toBe(false);
      // A subscription with no end date is not trusted.
      expect(verifyApple(jws(sub), now, rootHash)).toBe(false);
      expect(proofProduct({ kind: 'apple', jws: jws(sub) })).toBe(productId);
    }
  });

  it('refuses a leaf without Apple\'s receipt-signing marker', () => {
    const plainLeaf = cert('Leaf', 'WWDR', leaf.publicKey, mid.privateKey, 'sha256', '2.5.29.19', from, to);
    expect(verifyApple(jws(pro, [plainLeaf, midCert, rootCert]), now, rootHash)).toBe(false);
  });
});
