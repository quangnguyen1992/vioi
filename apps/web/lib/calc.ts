// Keypad arithmetic for the quick-add screen. The expression is a plain string of digits and the four
// operators (+ − × ÷), built one key at a time. Evaluation is exact integer arithmetic on BigInt, with ×
// and ÷ before + and −. Division rounds half away from zero to whole đồng, because the ledger only takes
// whole đồng. Anything that is not a positive safe integer at the end is "no amount" (null).
export type Op = '+' | '−' | '×' | '÷';
export type Key = Op | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | 'AC' | 'DEL';
const OPS = new Set<string>(['+', '−', '×', '÷']);
const MAX_DIGITS = 15, MAX_LEN = 48;

export const isOp = (c: string | undefined): c is Op => c !== undefined && OPS.has(c);
export const hasOp = (expr: string) => [...expr].some(isOp);

/** Applies one keypad key to the expression and returns the new expression. */
export function press(expr: string, key: Key): string {
  if (key === 'AC') return '';
  if (key === 'DEL') return expr.slice(0, -1);
  const last = expr.at(-1);
  if (isOp(key)) {
    if (expr === '') return '';                           // an operator cannot start the expression
    if (isOp(last)) return expr.slice(0, -1) + key;       // pressing another operator replaces the last one
    return expr.length >= MAX_LEN ? expr : expr + key;
  }
  const current = /(\d*)$/.exec(expr)![1]!;               // the number being typed
  if (current === '0') return expr.slice(0, -1) + (key === '000' ? '0' : key); // no leading zeros
  if (current === '' && key === '000') return expr + '0';
  if (current.length + key.length > MAX_DIGITS || expr.length + key.length > MAX_LEN) return expr;
  return expr + key;
}

/** Evaluates the expression; a trailing operator is ignored. Returns null for no amount, ÷ 0 or overflow. */
export function evaluate(expr: string): number | null {
  const parts = (isOp(expr.at(-1)) ? expr.slice(0, -1) : expr).split(/([+−×÷])/);
  if (parts.length === 0 || parts.some((p, i) => i % 2 === 0 && !/^\d+$/.test(p))) return null;
  // fold × and ÷ into exact fractions per term, round each term once, then add the terms with their signs
  const terms: bigint[] = [];
  let sign = 1n, num = BigInt(parts[0]!), den = 1n;
  for (let i = 1; i < parts.length; i += 2) {
    const op = parts[i] as Op, n = BigInt(parts[i + 1]!);
    if (op === '×') num *= n;
    else if (op === '÷') { if (n === 0n) return null; den *= n; }
    else { terms.push(sign * divRound(num, den)); sign = op === '+' ? 1n : -1n; num = n; den = 1n; }
  }
  terms.push(sign * divRound(num, den));
  const total = terms.reduce((s, t) => s + t, 0n);
  return total > 0n && total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : null;
}

function divRound(a: bigint, b: bigint): bigint {
  const neg = (a < 0n) !== (b < 0n), x = a < 0n ? -a : a, y = b < 0n ? -b : b;
  const q = (2n * x + y) / (2n * y);                       // half away from zero
  return neg ? -q : q;
}

/** "65000+20000" → "65.000 + 20.000" for display. */
export function pretty(expr: string): string {
  return expr.replace(/\d+/g, d => d.replace(/\B(?=(\d{3})+(?!\d))/g, '.')).replace(/([+−×÷])/g, ' $1 ');
}

/** Puts an amount (from quick parse or an edit) back into keypad form. */
export const fromAmount = (n: number | null) => n && Number.isSafeInteger(n) && n > 0 ? String(n) : '';
