// CSV import parsing (pure). RFC 4180 quoting; Vietnamese bank exports use DD/MM/YYYY and '.' grouping.
// Amounts are whole đồng; decimals are rejected rather than rounded. Cells are only ever treated as text.
export interface CsvRow { line: number; date: string; amount: number; description: string; category: string | null }
export interface CsvError { line: number; error: string }

export class CsvFormatError extends Error {}

export function parseCsv(text: string, maxRows = 2000): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', i = 0, quoted = false;
  const s = text.replace(/^﻿/, '');
  const push = () => {
    row.push(cell); cell = '';
    if (row.some(c => c.trim() !== '')) rows.push(row);
    row = [];
    if (rows.length > maxRows + 1) throw new CsvFormatError('too many rows');
  };
  while (i < s.length) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i += 2; continue; } quoted = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === '') { quoted = true; i++; continue; }
    if (ch === ',' || ch === ';' || ch === '\t') { row.push(cell); cell = ''; i++; continue; }
    if (ch === '\r' || ch === '\n') { push(); i += ch === '\r' && s[i + 1] === '\n' ? 2 : 1; continue; }
    cell += ch; i++;
  }
  if (quoted) throw new CsvFormatError('unterminated quote');
  push();
  return rows;
}

const HEADERS: Record<string, string[]> = {
  date: ['date', 'ngày', 'ngay', 'ngày giao dịch'],
  amount: ['amount', 'số tiền', 'so tien'],
  description: ['description', 'mô tả', 'mo ta', 'nội dung', 'noi dung', 'memo'],
  category: ['category', 'danh mục', 'danh muc'],
};

export function parseDate(v: string): string | null {
  const t = v.trim();
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (r) { y = +r[1]!; m = +r[2]!; d = +r[3]!; }
  else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) { d = +r[1]!; m = +r[2]!; y = +r[3]!; }
  else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (y < 2000 || y > 2100 || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Whole đồng with optional sign and '.' or ',' thousands grouping (groups of exactly 3). */
export function parseAmount(v: string): number | null {
  const t = v.trim().replace(/\s|đ$|vnd$/gi, '');
  const m = /^([+-]?)(\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+|\d+)$/.exec(t);
  if (!m) return null;
  const n = BigInt(m[2]!.replace(/[.,]/g, ''));
  if (n === 0n || n > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(n) * (m[1] === '-' ? -1 : 1);
}

export function readStatement(text: string): { rows: CsvRow[]; errors: CsvError[] } {
  const grid = parseCsv(text);
  if (grid.length < 2) return { rows: [], errors: [{ line: 1, error: 'header and at least one row required' }] };
  const head = grid[0]!.map(h => h.trim().toLowerCase().normalize('NFC'));
  const col = (k: string) => head.findIndex(h => HEADERS[k]!.includes(h));
  const ci = { date: col('date'), amount: col('amount'), description: col('description'), category: col('category') };
  if (ci.date < 0 || ci.amount < 0) return { rows: [], errors: [{ line: 1, error: 'missing date or amount column' }] };
  const rows: CsvRow[] = [], errors: CsvError[] = [];
  grid.slice(1).forEach((r, i) => {
    const line = i + 2;
    const date = parseDate(r[ci.date] ?? ''), amount = parseAmount(r[ci.amount] ?? '');
    if (!date) { errors.push({ line, error: 'invalid date' }); return; }
    if (amount === null) { errors.push({ line, error: 'invalid amount' }); return; }
    const description = (ci.description >= 0 ? r[ci.description] ?? '' : '').trim().slice(0, 500);
    const category = ci.category >= 0 ? (r[ci.category] ?? '').trim().slice(0, 80) || null : null;
    rows.push({ line, date, amount, description, category });
  });
  return { rows, errors };
}
