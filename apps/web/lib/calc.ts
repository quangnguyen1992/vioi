// Keypad arithmetic for the quick-add screen. The expression is a plain string of numbers and the four
// operators (+ − × ÷), built one key at a time. A number may carry a decimal comma ("12,50") when the
// currency has minor units (exp > 0, e.g. USD cents); for VND (exp 0) there is no comma key. Evaluation is
// exact rational arithmetic on BigInt, with × and ÷ before + and −; each term is rounded once, half away
// from zero, to whole minor units, because the ledger only takes integers. Anything that is not a positive
// safe integer at the end is "no amount" (null).
export type Op = '+' | '−' | '×' | '÷';
export type Key = Op | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | ',' | 'AC' | 'DEL';
const OPS = new Set<string>(['+', '−', '×', '÷']);
const MAX_DIGITS = 15, MAX_LEN = 48;

export const isOp = (c: string | undefined): c is Op => c !== undefined && OPS.has(c);
export const hasOp = (expr: string) => [...expr].some(isOp);

/** Applies one keypad key to the expression and returns the new expression. `exp` is the currency's minor-unit digits. */
export function press(expr: string, key: Key, exp = 0): string {
  if (key === 'AC') return '';
  if (key === 'DEL') return expr.slice(0, -1);
  const last = expr.at(-1);
  if (isOp(key)) {
    if (expr === '') return '';                           // an operator cannot start the expression
    if (isOp(last)) return expr.slice(0, -1) + key;       // pressing another operator replaces the last one
    if (last === ',') expr = expr.slice(0, -1);           // "12," + "+" → "12+"
    return expr.length >= MAX_LEN ? expr : expr + key;
  }
  const current = /([\d,]*)$/.exec(expr)![1]!;            // the number being typed
  if (key === ',') {
    if (exp === 0 || current.includes(',') || expr.length >= MAX_LEN) return expr;
    return expr + (current === '' ? '0,' : ',');
  }
  if (current.includes(',')) {                            // after the comma: at most exp digits, no '000'
    const frac = current.split(',')[1]!;
    if (key === '000') return expr;
    return frac.length >= exp || expr.length >= MAX_LEN ? expr : expr + key;
  }
  if (current === '0') return expr.slice(0, -1) + (key === '000' ? '0' : key); // no leading zeros
  if (current === '' && key === '000') return expr + '0';
  if (current.length + key.length > MAX_DIGITS || expr.length + key.length > MAX_LEN) return expr;
  return expr + key;
}

/** Evaluates the expression into minor units; a trailing operator or comma is ignored. Null for no amount, ÷ 0 or overflow. */
export function evaluate(expr: string, exp = 0): number | null {
  let e = expr;
  while (isOp(e.at(-1)) || e.at(-1) === ',') e = e.slice(0, -1);
  const parts = e.split(/([+−×÷])/);
  const num = (p: string): [bigint, bigint] | null => {
    const m = /^(\d+)(?:,(\d*))?$/.exec(p);
    if (!m) return null;
    const f = m[2] ?? '';
    if (f.length > exp) return null;
    return [BigInt(m[1]! + f), 10n ** BigInt(f.length)];
  };
  const first = num(parts[0] ?? '');
  if (!first) return null;
  // fold × and ÷ into exact fractions per term, round each term once, then add the terms with their signs
  const scale = 10n ** BigInt(exp);
  const terms: bigint[] = [];
  let sign = 1n, [n, d] = first;
  for (let i = 1; i < parts.length; i += 2) {
    const op = parts[i] as Op, x = num(parts[i + 1] ?? '');
    if (!x) return null;
    if (op === '×') { n *= x[0]; d *= x[1]; }
    else if (op === '÷') { if (x[0] === 0n) return null; n *= x[1]; d *= x[0]; }
    else { terms.push(sign * divRound(n * scale, d)); sign = op === '+' ? 1n : -1n; [n, d] = x; }
  }
  terms.push(sign * divRound(n * scale, d));
  const total = terms.reduce((s, t) => s + t, 0n);
  return total > 0n && total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : null;
}

function divRound(a: bigint, b: bigint): bigint {
  const neg = (a < 0n) !== (b < 0n), x = a < 0n ? -a : a, y = b < 0n ? -b : b;
  const q = (2n * x + y) / (2n * y);                       // half away from zero
  return neg ? -q : q;
}

/** "65000+20000" → "65.000 + 20.000"; "1234,5" → "1.234,5" for display. */
export function pretty(expr: string): string {
  return expr.replace(/\d+/g, (d, at: number) => expr[at - 1] === ',' ? d : d.replace(/\B(?=(\d{3})+(?!\d))/g, '.')).replace(/([+−×÷])/g, ' $1 ');
}

/** Puts an amount in minor units (from quick parse or an edit) back into keypad form. */
export function fromAmount(n: number | null, exp = 0): string {
  if (!n || !Number.isSafeInteger(n) || n <= 0) return '';
  if (exp === 0) return String(n);
  const s = String(n).padStart(exp + 1, '0'), int = s.slice(0, -exp), frac = s.slice(-exp).replace(/0+$/, '');
  return frac ? `${int},${frac}` : int;
}
