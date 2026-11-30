// Business P&L helpers: strict CSV parsing, report assembly and CSV export. Integer math only (BigInt); no floats.
//
// Categories (fixed): revenue_subscription, revenue_other add to net; cost_infrastructure, cost_people, cost_marketing,
// cost_other subtract. Amounts are whole VND and never negative; the sign comes from the category.
//
// Missing is not zero: a month/category/kind with no rows is null. A month's net (separately for actual and forecast)
// is reported only when EVERY category has at least one row of that kind for the month (a row with amount 0 counts as
// an explicit zero); otherwise it is null, because a net over partial inputs would silently treat missing as zero.
export const CATEGORIES = ['revenue_subscription', 'revenue_other', 'cost_infrastructure', 'cost_people', 'cost_marketing', 'cost_other'] as const;
export type Category = (typeof CATEGORIES)[number];
const REVENUE = new Set<string>(['revenue_subscription', 'revenue_other']);
export const CSV_HEADER = 'period,category,amount,basis,kind,ref,note';
export const MAX_CSV_ROWS = 2000;
export const MAX_MONTHS = 60;
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const PERIOD = /^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$/;

export interface CsvRow { period: string; category: string; amount: string; basis: string; kind: string; ref: string; note: string }
export interface RowError { row: number; problem: string }

/** RFC 4180 subset: comma separated, optional double-quoted fields with "" escapes, LF or CRLF. Rejects anything malformed. */
export function parseCsv(text: string): { records: string[][] } | { error: string } {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (text.includes('\0')) return { error: 'NUL character' };
  const records: string[][] = [];
  let rec: string[] = [], f = '', i = 0, quoted = false, afterQuote = false, fieldStarted = false;
  const endField = () => { rec.push(f); f = ''; fieldStarted = false; afterQuote = false; };
  const endRecord = () => { endField(); records.push(rec); rec = []; };
  while (i < text.length) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i += 2; continue; } quoted = false; afterQuote = true; i++; continue; }
      f += c; i++; continue;
    }
    if (c === ',') { endField(); i++; continue; }
    if (c === '\n' || (c === '\r' && text[i + 1] === '\n')) { endRecord(); i += c === '\r' ? 2 : 1; continue; }
    if (c === '\r') return { error: `bare carriage return in record ${records.length + 1}` };
    if (afterQuote) return { error: `unexpected text after a closing quote in record ${records.length + 1}` };
    if (c === '"') { if (fieldStarted) return { error: `stray quote in record ${records.length + 1}` }; quoted = true; fieldStarted = true; i++; continue; }
    f += c; fieldStarted = true; i++;
  }
  if (quoted) return { error: 'unterminated quoted field' };
  if (fieldStarted || afterQuote || rec.length > 0 || f !== '') endRecord();   // final record without trailing newline
  return { records };
}

/** Parses and validates a whole file. Row numbers are spreadsheet rows: the header is row 1, the first data record is row 2. */
export function parsePnlCsv(text: string): { rows: CsvRow[] } | { errors: RowError[] } {
  const p = parseCsv(text);
  if ('error' in p) return { errors: [{ row: 0, problem: p.error }] };
  const [head, ...data] = p.records;
  if (!head || head.join(',') !== CSV_HEADER) return { errors: [{ row: 1, problem: `header must be exactly ${CSV_HEADER}` }] };
  if (data.length === 0) return { errors: [{ row: 0, problem: 'no data rows' }] };
  if (data.length > MAX_CSV_ROWS) return { errors: [{ row: 0, problem: `more than ${MAX_CSV_ROWS} rows` }] };
  const errors: RowError[] = [], rows: CsvRow[] = [], seen = new Map<string, number>();
  const bad = (row: number, problem: string) => { if (errors.length < 50) errors.push({ row, problem }); };
  data.forEach((f, idx) => {
    const row = idx + 2;
    if (f.length !== 7) return bad(row, `expected 7 fields, found ${f.length}`);
    const [period, category, amount, basis, kind, ref, note] = f as [string, string, string, string, string, string, string];
    let ok = true;
    const fail = (m: string) => { ok = false; bad(row, m); };
    if (!PERIOD.test(period)) fail('period must be YYYY-MM');
    if (!(CATEGORIES as readonly string[]).includes(category)) fail(`category must be one of ${CATEGORIES.join(', ')}`);
    if (!/^[0-9]{1,16}$/.test(amount) || BigInt(amount) > MAX_SAFE) fail('amount must be a whole non-negative number of VND (digits only, at most 9007199254740991)');
    if (basis !== 'cash' && basis !== 'accrual') fail('basis must be cash or accrual');
    if (kind !== 'actual' && kind !== 'forecast') fail('kind must be actual or forecast');
    if (ref.length < 1 || ref.length > 100) fail('ref is required (1 to 100 characters)');
    else if (seen.has(ref)) fail(`duplicate ref (first used on row ${seen.get(ref)})`);
    else seen.set(ref, row);
    if (note.length > 500) fail('note is longer than 500 characters');
    if (ok) rows.push({ period, category, amount, basis, kind, ref, note });
  });
  return errors.length ? { errors } : { rows };
}

export interface Cell { actual: string | null; forecast: string | null }
export interface Month { month: string; categories: Record<Category, Cell>; net: Cell }
export interface Report { from: string; to: string; basis: string; months: Month[] }

export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7));
  const [ty, tm] = [Number(to.slice(0, 4)), Number(to.slice(5, 7))];
  while (y < ty || (y === ty && m <= tm)) { out.push(`${y}-${String(m).padStart(2, '0')}`); if (++m > 12) { m = 1; y++; } }
  return out;
}

export function buildReport(from: string, to: string, basis: string, agg: { month: string; category: string; kind: string; total: string }[]): Report {
  const grid = new Map<string, bigint>();
  for (const a of agg) grid.set(`${a.month}|${a.category}|${a.kind}`, BigInt(a.total));
  const months = monthsBetween(from, to).map(month => {
    const categories = {} as Record<Category, Cell>;
    for (const c of CATEGORIES) categories[c] = { actual: grid.get(`${month}|${c}|actual`)?.toString() ?? null, forecast: grid.get(`${month}|${c}|forecast`)?.toString() ?? null };
    const net = (k: 'actual' | 'forecast') => {
      let sum = 0n;
      for (const c of CATEGORIES) {
        const v = categories[c][k];
        if (v === null) return null;
        sum += REVENUE.has(c) ? BigInt(v) : -BigInt(v);
      }
      return sum.toString();
    };
    return { month, categories, net: { actual: net('actual'), forecast: net('forecast') } };
  });
  return { from, to, basis, months };
}

/** One CSV cell. Cells starting with = + - @ (or a tab/CR) are prefixed with a quote so spreadsheets do not run them as
 *  formulas; a plain integer such as a negative net ("-1500000") is safe and stays a number. */
export function csvCell(v: string | null): string {
  if (v === null) return '';
  let s = v;
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function reportCsv(r: Report): string {
  const lines = ['month,category,actual,forecast'];
  for (const m of r.months) {
    for (const c of CATEGORIES) lines.push([m.month, c, m.categories[c].actual, m.categories[c].forecast].map(csvCell).join(','));
    lines.push([m.month, 'net', m.net.actual, m.net.forecast].map(csvCell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}
