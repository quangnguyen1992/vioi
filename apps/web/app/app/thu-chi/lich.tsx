'use client';
// Lịch: the month as a Monday-first calendar with money in and out per day, the month's totals, and the
// month's entries grouped by day. Tapping a day narrows the list to that day.
import { useEffect, useMemo, useState } from 'react';
import { api, type Account, type Calendar } from '../../../lib/api.ts';
import { plain } from '../../../lib/categories.ts';
import { compact, currentMonth, dayLabel, monthGrid, monthLabel, shiftMonth, today, vnd } from '../../../lib/format.ts';
import { Icon } from '../icons.tsx';
import { EntryList } from './parts.tsx';

const WEEK = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function Lich({ base, accounts, hidden, version, fail, onReverse }: {
  base: string; accounts: Account[]; hidden: boolean; version: number; fail: (e: unknown) => void; onReverse: (id: string) => void;
}) {
  const [month, setMonth] = useState(currentMonth()), [data, setData] = useState<Calendar | null>(null), [pick, setPick] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api<Calendar>(`${base}/calendar?month=${month}`).then(d => { if (live) setData(d); }, e => { if (live) fail(e); });
    return () => { live = false; };
  }, [base, month, fail, version]);
  useEffect(() => setPick(null), [month]);
  const [q, setQ] = useState(''), [cat, setCat] = useState('');
  const names = useMemo(() => new Map(accounts.map(a => [a.id, a.name])), [accounts]);
  const used = useMemo(() => {
    const ids = new Set((data?.entries ?? []).flatMap(e => e.lines.map(l => l.account_id)));
    return accounts.filter(a => (a.type === 'expense' || a.type === 'income') && ids.has(a.id));
  }, [data, accounts]);
  const byDay = new Map((data?.days ?? []).map(d => [d.date, d]));
  const now = today(), atNow = month >= currentMonth();
  const reversed = useMemo(() => new Set((data?.entries ?? []).map(e => e.reverses_entry_id).filter((x): x is string => !!x)), [data]);
  const needle = plain(q.trim());
  const filtering = !!needle || !!cat;
  const shown = (data?.entries ?? []).filter(e => (!pick || e.occurred_on === pick)
    && (!cat || e.lines.some(l => l.account_id === cat))
    && (!needle || plain(`${e.memo ?? ''} ${e.lines.map(l => names.get(l.account_id) ?? '').join(' ')}`).includes(needle)));
  // what the filtered list adds up to, in the category's own direction
  const sum = filtering ? shown.reduce((s, e) => {
    const l = cat ? e.lines.find(x => x.account_id === cat) : e.lines.find(x => used.some(a => a.id === x.account_id && a.type === 'expense'));
    return s + (l ? Math.abs(l.debit - l.credit) : 0);
  }, 0) : 0;

  return <div className="lich">
    <div className="period">
      <div className="stepper">
        <button type="button" className="icon-btn" onClick={() => setMonth(m => shiftMonth(m, -1))} aria-label="Tháng trước"><Icon name="chevronLeft" size={18} /></button>
        <strong>{monthLabel(month)}</strong>
        <button type="button" className="icon-btn" onClick={() => setMonth(m => shiftMonth(m, 1))} disabled={atNow} aria-label="Tháng sau"><Icon name="chevronRight" size={18} /></button>
      </div>
      <dl className="totals">
        <div><dt>Thu</dt><dd className="num pos">{vnd(data?.income ?? 0, { hidden })}</dd></div>
        <div><dt>Chi</dt><dd className="num">{vnd(data?.expense ?? 0, { hidden })}</dd></div>
        <div><dt>Còn lại</dt><dd className={`num ${(data?.net ?? 0) < 0 ? 'neg' : ''}`}>{vnd(data?.net ?? 0, { hidden, sign: true })}</dd></div>
      </dl>
    </div>

    <div className="split-cal">
      <section className="card cal" aria-label={`Lịch ${monthLabel(month)}`}>
        <div className="cal-grid" role="grid" aria-readonly="true">
          <div role="row" className="cal-row">{WEEK.map(w => <span key={w} role="columnheader" className="cal-wd">{w}</span>)}</div>
          {chunk(monthGrid(month), 7).map((week, i) => <div role="row" className="cal-row" key={i}>{week.map((d, j) => {
            if (!d) return <span role="gridcell" key={j} className="cal-cell blank" />;
            const v = byDay.get(d), future = d > now;
            const label = `${dayLabel(d)}${v ? `: thu ${vnd(v.income, { hidden })}, chi ${vnd(v.expense, { hidden })}` : ''}`;
            return <span role="gridcell" key={d} aria-selected={pick === d}>
              <button type="button" className={`cal-cell${d === now ? ' today' : ''}${pick === d ? ' on' : ''}${v ? ' has' : ''}`} disabled={future} aria-label={label} aria-pressed={pick === d}
                onClick={() => setPick(p => p === d ? null : d)}>
                <span className="d">{Number(d.slice(8))}</span>
                {v && v.income > 0 && <span className="in">{compact(v.income, hidden)}</span>}
                {v && v.expense !== 0 && <span className="out">{compact(v.expense, hidden)}</span>}
              </button></span>;
          })}</div>)}
        </div>
      </section>

      <section className="card" aria-labelledby="cal-list-h">
        <div className="row between"><h2 id="cal-list-h">{pick ? dayLabel(pick) : 'Trong tháng'}</h2>{pick && <button type="button" className="link" onClick={() => setPick(null)}>Cả tháng</button>}</div>
        <div className="find" role="search">
          <label className="find-q"><Icon name="search" size={16} /><span className="skip">Tìm giao dịch</span>
            <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm theo ghi chú, danh mục" maxLength={80} />
            {q && <button type="button" className="icon-btn" onClick={() => setQ('')} aria-label="Xóa tìm kiếm"><Icon name="x" size={14} /></button>}</label>
          <label><span className="skip">Danh mục</span><select value={cat} onChange={e => setCat(e.target.value)}>
            <option value="">Mọi danh mục</option>{used.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        </div>
        {filtering && data && <p className="muted small find-sum" aria-live="polite">{shown.length} giao dịch{shown.length > 0 && <> · {cat && used.find(a => a.id === cat)?.type === 'income' ? 'thu' : 'chi'} <strong className="num">{vnd(sum, { hidden })}</strong></>}</p>}
        {data?.truncated && !pick && <p className="muted small">Đang hiện 500 giao dịch mới nhất của tháng.</p>}
        <EntryList entries={shown} reversedIds={reversed} accounts={accounts} hidden={hidden} onReverse={onReverse}
          empty={<p className="muted">{!data ? 'Đang tải…' : filtering ? 'Không có giao dịch nào khớp.' : pick ? 'Ngày này chưa có giao dịch.' : 'Tháng này chưa có giao dịch.'}</p>} />
      </section>
    </div>
  </div>;
}

function chunk<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  const last = out.at(-1);
  if (last && last.length < n) last.push(...Array<T>(n - last.length).fill(null as T));
  return out;
}
