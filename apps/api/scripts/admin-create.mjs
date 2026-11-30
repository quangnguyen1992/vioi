#!/usr/bin/env node
// Provision an admin (owner DB rights; never through the API). Prints the TOTP otpauth URI once, to the
// operator's terminal only. The seed is stored in admin_users (owner-only table, no runtime access) and verified
// in SQL by admin_sign_in. Usage: DATABASE_OWNER_URL=... node scripts/admin-create.mjs <email> <role>
import pg from 'pg';
import { randomBytes } from 'node:crypto';

const [email, role] = process.argv.slice(2);
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !['owner', 'editor', 'support', 'finance'].includes(role)) {
  console.error('usage: admin-create.mjs <email> <owner|editor|support|finance>'); process.exit(2);
}
const url = process.env.DATABASE_OWNER_URL;
if (!url) { console.error('DATABASE_OWNER_URL is required'); process.exit(2); }
const secret = randomBytes(20);
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
let bits = 0, value = 0, b32 = '';
for (const b of secret) { value = (value << 8) | b; bits += 8; while (bits >= 5) { b32 += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } }
if (bits > 0) b32 += B32[(value << (5 - bits)) & 31];
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query('insert into admin_users(email, role, totp_secret) values ($1,$2,$3)', [email.toLowerCase(), role, secret]);
} finally { await client.end(); }
console.log(`otpauth://totp/Vioi%20Admin:${encodeURIComponent(email)}?secret=${b32}&issuer=Vioi%20Admin&digits=6&period=30`);
