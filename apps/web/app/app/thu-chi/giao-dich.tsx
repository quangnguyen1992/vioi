'use client';
// Giao dịch (Design Kit v2 M03): the month's money in and out, spending by category, and every entry with a
// filter by kind. Tapping a category narrows the list to it. Totals come from the API (whole đồng); the bars only
// scale what was recorded.
import { useEffect, useMemo, useState } from 'react';
import { api, type Account, type Calendar, type Summary } from '../../../lib/api.ts';
import { rankTone } from '../../../lib/categories.ts';
import { currentMonth, monthLabel, shiftMonth, vnd } from '../../../lib/format.ts';
import { Icon } from '../icons.tsx';
import { CatTile, EntryList, Segmented, viewOf } from './parts.tsx';

type Kind = 'all' | 'expense' | 'income' | 'transfer';
const KINDS: { value: Kind; label: string }[] = [
  { value: 'all', label: 'Tất cả' }, { value: 'expense', label: 'Khoản chi' }, { value: 'income', label: 'Khoản thu' }, { value: 'transfer', label: 'Chuyển tiền' },
];
const TOP = 5;

export function GiaoDich({ base, accounts, hidden, version, fail, onReverse }: {
  base: string; accounts: Account[]; hidden: boolean; version: number; fail: (e: unknown) => void; onReverse: (id: string) => void;
}) {
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<{ base: string; month: string; cal: Calendar; sum: Summary } | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([api<Calendar>(`${base}/calendar?month=${month}`), api<Summary>(`${base}/summary?month=${month}`)])
      .then(([cal, sum]) => { if (live) setData({ base, month, cal, sum }); }, e => { if (live) fail(e); });
    return () => { live = false; };
  }, [base, month, fail, version]);
  const d = data?.month === month && data.base === base ? data : null;

  const [kind, setKind] = useState<Kind>('all'), [cat, setCat] = useState<string | null>(null);
  useEffect(() => { setCat(null); }, [month, base]);
  const byId = useMemo(() => new Map(accounts.map(a => [a.id, a])), [accounts]);
  const entries = useMemo(() => (d?.cal.entries ?? []).filter(e => e.fx?.role !== 'foreign'), [d]);
  const reversed = useMemo(() => new Set((d?.cal.entries ?? []).map(e => e.reverses_entry_id).filter((x): x is string => !!x)), [d]);
  const shown = useMemo(() => entries.filter(e => {
    if (cat && !e.lines.some(l => l.account_id === cat)) return false;
    if (kind === 'all') return true;
    const v = viewOf(e, byId);
    if (kind === 'transfer') return v.kind === 'transfer';
    return v.kind === 'flow' && v.cat?.type === kind;
  }), [entries, cat, kind, byId]);

  const top = (d?.sum.categories ?? []).filter(c => c.type === 'expense' && c.amount > 0).sort((a, b) => b.amount - a.amount);
  const max = top[0]?.amount ?? 1;
  const catName = cat ? byId.get(cat)?.name ?? top.find(c => c.accountId === cat)?.name ?? 'Danh mục' : null;
  const atNow = month >= currentMonth(), isNow = month === currentMonth();
  const when = isNow ? 'Tháng này' : monthLabel(month);

  return <div className="gd">
    <div className="period">
      <div className="stepper" role="group" aria-label="Chọn tháng">
        <button type="button" className="icon-btn" onClick={() => setMonth(m => shiftMonth(m, -1))} aria-label="Tháng trước"><Icon name="chevronLeft" size={18} /></button>
        <strong aria-live="polite">{monthLabel(month)}</strong>
        <button type="button" className="icon-btn" onClick={() => setMonth(m => shiftMonth(m, 1))} disabled={atNow} aria-label="Tháng sau"><Icon name="chevronRight" size={18} /></button>
      </div>
    </div>

    <div className="gd-io" aria-busy={!d}>
      <div className="card gd-stat"><span className="label">Thu nhập</span>
        <strong className="num">{d ? vnd(d.cal.income, { hidden }) : '…'}</strong><span className="muted small">{when}</span></div>
      <div className="card gd-stat lime"><span className="label">Chi tiêu</span>
        <strong className="num">{d ? vnd(d.cal.expense, { hidden }) : '…'}</strong><span className="muted small">{when}</span></div>
    </div>

    <div className="gd-cols">
      <section className="card" aria-labelledby="gd-cat-h">
        <h2 id="gd-cat-h">Chi theo danh mục</h2>
        {!d ? <p className="muted">Đang tải…</p> : top.length === 0 ? <p className="muted">{isNow ? 'Tháng này chưa có khoản chi nào.' : `${monthLabel(month)} không có khoản chi nào.`}</p> :
          <ul className="rank">{top.slice(0, TOP).map((c, i) => {
            const on = cat === c.accountId, tone = rankTone(i);
            return <li key={c.accountId}>
              <button type="button" className="rank-row" aria-pressed={on} onClick={() => setCat(on ? null : c.accountId)}>
                <CatTile name={c.name} type={c.type} tone={tone} />
                <span className="what"><strong>{c.name}</strong><span className="bar"><span className={`tone-${tone}`} style={{ width: hidden ? '100%' : `${Math.max(2, c.amount * 100 / max)}%` }} /></span></span>
                <span className="nums"><span className="num">{vnd(c.amount, { hidden })}</span></span>
              </button>
            </li>;
          })}</ul>}
        {d && top.length > 0 && <p className="muted small">{top.length > TOP ? `Và ${top.length - TOP} danh mục khác ở Báo cáo. ` : ''}Bấm một danh mục để lọc danh sách.</p>}
      </section>

      <section className="card" aria-labelledby="gd-list-h">
        <div className="row between gd-list-head"><h2 id="gd-list-h">Giao dịch</h2>
          {catName && <button type="button" className="chip on" onClick={() => setCat(null)} aria-label={`Bỏ lọc danh mục ${catName}`}>{catName}<Icon name="x" size={14} /></button>}</div>
        <Segmented label="Loại giao dịch" value={kind} options={KINDS} onChange={setKind} size="sm" />
        {d?.cal.truncated && <p className="muted small">Đang hiện 500 giao dịch mới nhất của tháng{kind !== 'all' || cat ? ', bộ lọc chỉ tìm trong số này' : ''}.</p>}
        <EntryList entries={shown} reversedIds={reversed} accounts={accounts} hidden={hidden} onReverse={onReverse}
          empty={<p className="muted">{!d ? 'Đang tải…' : kind !== 'all' || cat ? 'Không tìm thấy giao dịch nào.' : isNow ? 'Tháng này chưa có giao dịch.' : `${monthLabel(month)} không có giao dịch.`}</p>} />
      </section>
    </div>
  </div>;
}
