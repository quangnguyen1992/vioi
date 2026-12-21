// Template variable validation. Variables are flat strings (they travel as JSON in mail_outbox). Unknown keys,
// missing required keys and malformed values are refused. Errors name fields only, never values (a value may be a code).
import { ORIGIN } from './brand.ts';

export type Field =
  | { kind: 'code'; required?: boolean }                          // six digits
  | { kind: 'text'; max: number; required?: boolean }             // one line
  | { kind: 'multiline'; max: number; required?: boolean }
  | { kind: 'int'; min: number; max: number; required?: boolean } // ranged integer, decimal digits
  | { kind: 'money'; required?: boolean }                         // integer VND, up to 13 digits
  | { kind: 'date'; required?: boolean }                          // YYYY-MM-DD
  | { kind: 'datetime'; required?: boolean }                      // ISO 8601 UTC, e.g. 2026-11-30T09:15:00Z
  | { kind: 'ref'; required?: boolean }                           // ticket reference
  | { kind: 'flag'; required?: boolean }                          // '0' | '1'
  | { kind: 'enum'; values: readonly string[]; required?: boolean }
  | { kind: 'url'; required?: boolean };                          // https://vioi.app/... only
export type Spec = Record<string, Field>;
export type Vars = Record<string, string>;

export class EmailValidationError extends Error {
  readonly fields: string[];
  constructor(fields: string[]) { super(`email variables invalid: ${fields.join(', ')}`); this.name = 'EmailValidationError'; this.fields = fields; }
}

// control characters, bidi overrides/isolates, zero-width, line/paragraph separators and BOM
const BAD = /[\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069\u2028\u2029\ufeff]/u;
const URL_PATHS = ['/app', '/support', '/v1/email/unsubscribe'];

function dateOk(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return false;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  return d.getUTCFullYear() === +m[1]! && d.getUTCMonth() === +m[2]! - 1 && d.getUTCDate() === +m[3]!;
}

function valid(f: Field, v: string): boolean {
  switch (f.kind) {
    case 'code': return /^\d{6}$/.test(v);
    case 'text': return v.length >= 1 && v.length <= f.max && v === v.trim() && !BAD.test(v);
    case 'multiline': {
      const n = v.replace(/\r\n?/g, '\n');
      return n.trim().length >= 1 && n.length <= f.max && !BAD.test(n.replace(/\n/g, ''));
    }
    case 'int': return /^-?\d{1,9}$/.test(v) && Number(v) >= f.min && Number(v) <= f.max;
    case 'money': return /^\d{1,13}$/.test(v) && (v === '0' || !v.startsWith('0'));
    case 'date': return dateOk(v);
    case 'datetime': return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v) && dateOk(v.slice(0, 10)) && !Number.isNaN(Date.parse(v));
    case 'ref': return /^[A-Z0-9-]{4,20}$/.test(v);
    case 'flag': return v === '0' || v === '1';
    case 'enum': return f.values.includes(v);
    case 'url': {
      if (v.length > 500 || BAD.test(v) || /\s/.test(v)) return false;
      let u: URL; try { u = new URL(v); } catch { return false; }
      return u.origin === ORIGIN && !u.username && !u.password
        && URL_PATHS.some(p => u.pathname === p || u.pathname.startsWith(`${p}/`));
    }
  }
}

export function validateVars(spec: Spec, input: unknown): Vars {
  const bad: string[] = [];
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new EmailValidationError(['(vars)']);
  const src = input as Record<string, unknown>;
  const out: Vars = {};
  for (const k of Object.keys(src)) if (!Object.hasOwn(spec, k)) bad.push(`${k} (unknown)`);
  for (const [k, f] of Object.entries(spec)) {
    const v = src[k];
    if (v === undefined || v === null || v === '') { if (f.required) bad.push(`${k} (missing)`); continue; }
    if (typeof v !== 'string' || !valid(f, v)) { bad.push(k); continue; }
    out[k] = f.kind === 'multiline' ? v.replace(/\r\n?/g, '\n') : v;
  }
  if (bad.length) throw new EmailValidationError(bad);
  return out;
}
