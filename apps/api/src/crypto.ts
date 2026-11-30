// Secrets handling: tokens are random 256-bit values given to the client once; only SHA-256 reaches the DB.
// OTP codes are HMAC-SHA256(pepper, challenge-scope|email|code). TOTP per RFC 6238 (SHA-1, 30 s, 6 digits).
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const newToken = () => randomBytes(32).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest();
export const newOtp = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export function otpHash(pepper: Buffer, audience: string, email: string, code: string) {
  return createHmac('sha256', pepper).update(`${audience}\n${email}\n${code}`, 'utf8').digest();
}

// ---------- TOTP ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf: Buffer) {
  let bits = 0, value = 0, out = '';
  for (const b of buf) { value = (value << 8) | b; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function hotp(secret: Buffer, counter: bigint, digits = 6) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(counter);
  const h = createHmac('sha1', secret).update(msg).digest();
  const o = h[h.length - 1]! & 0xf;
  const n = ((h[o]! & 0x7f) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!;
  return String(n % 10 ** digits).padStart(digits, '0');
}
/** Returns the matching time step (within ±1 step) or null. Constant-time comparison per candidate. */
export function totpStep(secret: Buffer, code: string, nowMs = Date.now()): bigint | null {
  if (!/^\d{6}$/.test(code)) return null;
  const step = BigInt(Math.floor(nowMs / 30_000));
  let found: bigint | null = null;
  for (const s of [step - 1n, step, step + 1n]) {
    if (timingSafeEqual(Buffer.from(hotp(secret, s)), Buffer.from(code)) && found === null) found = s;
  }
  return found;
}

// ---------- AES-256-GCM for TOTP seeds ----------
export function seal(key: Buffer, plain: Buffer) {
  if (key.length !== 32) throw new Error('TOTP encryption key must be 32 bytes');
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}
export function open(key: Buffer, sealed: Buffer) {
  if (key.length !== 32) throw new Error('TOTP encryption key must be 32 bytes');
  const d = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12));
  d.setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([d.update(sealed.subarray(28)), d.final()]);
}
