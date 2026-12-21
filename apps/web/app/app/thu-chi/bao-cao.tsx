'use client';
// Báo cáo: where the money went. Month view is a donut of category shares with a ranked list; year view is
// the month-by-month line for the year with the same ranked list, and a category's twelve months on tap.
// All figures come from /report (whole đồng, computed in SQL); shares here are for display only.
import { useEffect, useMemo, useState } from 'react';
import { api, type Report } from '../../../lib/api.ts';
import { rankTone } from '../../../lib/categories.ts';
import { compact, currentMonth, monthLabel, shiftMonth, vnd } from '../../../lib/format.ts';
import { Icon } from '../icons.tsx';
import { CatTile, Donut, Segmented } from './parts.tsx';

type Mode = 'month' | 'year'; type Side = 'expense' | 'income';
const pct = (v: number, t: number) => t > 0 ? `${(Math.floor(v * 1000 / t) / 10).toLocaleString('vi-VN')}%` : '0%';

export function BaoCao({ base, hidden, version, fail }: { base: string; hidden: boolean; version: number; fail: (e: unknown) => void }) {
  const [mode, setMode] = useState<Mode>('month'), [side, setSide] = useState<Side>('expense');
  const [month, setMonth] = useState(currentMonth()), year = Number(month.slice(0, 4)), mi = Number(month.slice(5)) - 1;
  const [data, setData] = useState<Report | null>(null), [prior, setPrior] = useState<Report | null>(null), [active, setActive] = useState<string | null>(null), [focus, setFocus] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setData(d => d && d.year === year ? d : null);   // never read another year's months while loading
    setPrior(p => p && p.year === year - 1 ? p : null);
    api<Report>(`${base}/report?year=${year}`).then(d => { if (live) setData(d); }, e => { if (live) fail(e); });
    api<Report>(`${base}/report?year=${year - 1}`).then(d => { if (live) setPrior(d); }, () => { /* the comparison is optional */ });
    return () => { live = false; };
  }, [base, year, fail, version]);
  useEffect(() => setFocus(null), [mode, side, year]);

  const now = currentMonth(), atNow = mode === 'month' ? month >= now : year >= Number(now.slice(0, 4));
  const step = (d: number) => setMonth(m => {
    const n = mode === 'month' ? shiftMonth(m, d) : `${Number(m.slice(0, 4)) + d}-${m.slice(5)}`;
    return n > now ? now : n;
  });
  const rows = useMemo(() => (data?.categories ?? [])
    .filter(c => c.type === side)
    .map(c => ({ ...c, value: mode === 'month' ? c.byMonth[mi]! : c.total }))
    .filter(c => c.value > 0)
    .sort((a, b) => b.value - a.value), [data, side, mode, mi]);
  const total = rows.reduce((s, r) => s + r.value, 0);
  // the same figure one period earlier: last month (December of last year for January), or last year
  const before = useMemo(() => {
    const out = new Map<string, number>();
    const src = mode === 'month' && mi > 0 ? data : prior;
    if (!src || (mode === 'month' && mi > 0 && !data)) return null;
    for (const c of src.categories) if (c.type === side) out.set(c.accountId, mode === 'month' ? c.byMonth[mi > 0 ? mi - 1 : 11]! : c.total);
    return out;
  }, [data, prior, mode, mi, side]);
  const beforeTotal = before ? [...before.values()].reduce((s, v) => s + Math.max(v, 0), 0) : 0;
  const than = mode === 'month' ? 'tháng trước' : 'năm trước';
  const slices = [...rows.slice(0, 5).map((r, i) => ({ key: r.accountId, value: r.value, tone: rankTone(i) })),
    ...(rows.length > 5 ? [{ key: 'other', value: rows.slice(5).reduce((s, r) => s + r.value, 0), tone: 0 as const }] : [])];
  const word = side === 'expense' ? 'chi' : 'thu';
  const shown = active && active !== 'other' ? rows.find(r => r.accountId === active) : null;
  const focused = rows.find(r => r.accountId === focus) ?? null;

  return <div className="bao-cao">
    <div className="period">
      <div className="row">
        <Segmented label="Kỳ báo cáo" value={mode} options={[{ value: 'month', label: 'Tháng' }, { value: 'year', label: 'Năm' }]} onChange={setMode} />
        <div className="stepper">
          <button type="button" className="icon-btn" onClick={() => step(-1)} aria-label={mode === 'month' ? 'Tháng trước' : 'Năm trước'}><Icon name="chevronLeft" size={18} /></button>
          <strong>{mode === 'month' ? monthLabel(month) : `Năm ${year}`}</strong>
          <button type="button" className="icon-btn" onClick={() => step(1)} disabled={atNow} aria-label={mode === 'month' ? 'Tháng sau' : 'Năm sau'}><Icon name="chevronRight" size={18} /></button>
        </div>
      </div>
      <Segmented label="Loại" value={side} options={[{ value: 'expense', label: 'Chi' }, { value: 'income', label: 'Thu' }]} onChange={setSide} size="sm" />
    </div>

    <div className="grid split report-grid">
      <section className="card moment-card" aria-label={mode === 'month' ? `Cơ cấu ${word} ${monthLabel(month)}` : `${word} theo tháng năm ${year}`}>
        {mode === 'month'
          ? <Donut slices={slices} active={active} onActive={setActive}>
              <span className="label">{shown ? shown.name : `Tổng ${word}`}</span>
              <span className="value num">{vnd(shown ? shown.value : total, { hidden })}</span>
              {shown ? <span className="label">{pct(shown.value, total)}</span>
                : before && <Delta now={total} then={beforeTotal} than={than} side={side} />}
            </Donut>
          : data && <YearLine data={data} side={side} hidden={hidden} year={year} focus={focused} />}
        {mode === 'year' && data && <YearTotals data={data} hidden={hidden} />}
      </section>

      <section className="card" aria-labelledby="rank-h">
        <h2 id="rank-h">{side === 'expense' ? 'Chi theo danh mục' : 'Thu theo danh mục'}</h2>
        {!data ? <p className="muted">Đang tải…</p> : rows.length === 0 ? <p className="muted">Chưa có khoản {word} nào trong {mode === 'month' ? 'tháng' : 'năm'} này.</p> :
          <ul className="rank">{rows.map((r, i) => {
            const tone = rankTone(i);
            return <li key={r.accountId} className={active === r.accountId || (tone === 0 && active === 'other') ? 'on' : undefined}
              onMouseEnter={() => setActive(tone === 0 ? 'other' : r.accountId)} onMouseLeave={() => setActive(null)}>
              <button type="button" className="rank-row" aria-pressed={mode === 'year' ? focus === r.accountId : undefined}
                onClick={() => mode === 'year' ? setFocus(f => f === r.accountId ? null : r.accountId) : setActive(a => a === r.accountId ? null : r.accountId)}>
                <CatTile name={r.name} type={r.type} tone={tone} />
                <span className="what"><strong>{r.name}</strong><span className="bar"><span className={`tone-${tone}`} style={{ width: `${Math.max(2, r.value * 100 / rows[0]!.value)}%` }} /></span></span>
                <span className="nums"><span className="num">{vnd(r.value, { hidden })}</span>
                  <span className="muted num">{pct(r.value, total)}{before && <> · <Delta now={r.value} then={before.get(r.accountId) ?? 0} than={than} side={side} short /></>}</span></span>
              </button>
            </li>;
          })}</ul>}
        {mode === 'year' && rows.length > 0 && <p className="muted small">Bấm một danh mục để xem từng tháng.</p>}
      </section>
    </div>
  </div>;
}

/** Change against the period before, worded so a rise in spending reads as a caution and a rise in income does not. */
function Delta({ now, then, than, side, short }: { now: number; then: number; than: string; side: Side; short?: boolean }) {
  if (then <= 0) return <span className="delta">{short ? 'mới' : `${than[0]!.toUpperCase()}${than.slice(1)} chưa có`}</span>;
  const c = Math.trunc((now - then) * 100 / then);
  if (c === 0) return <span className="delta">{short ? 'như cũ' : `Như ${than}`}</span>;
  const bad = side === 'expense' ? c > 0 : c < 0;
  return <span className={`delta ${bad ? 'up' : 'down'}`} title={`So với ${than}`}>{c > 0 ? '↑' : '↓'}{Math.abs(c)}%{short ? '' : ` so với ${than}`}</span>;
}

function YearTotals({ data, hidden }: { data: Report; hidden: boolean }) {
  const inc = data.months.reduce((s, m) => s + m.income, 0), exp = data.months.reduce((s, m) => s + m.expense, 0);
  return <dl className="totals inline">
    <div><dt>Thu cả năm</dt><dd className="num pos">{vnd(inc, { hidden })}</dd></div>
    <div><dt>Chi cả năm</dt><dd className="num">{vnd(exp, { hidden })}</dd></div>
    <div><dt>Còn lại</dt><dd className={`num ${inc - exp < 0 ? 'neg' : ''}`}>{vnd(inc - exp, { hidden, sign: true })}</dd></div>
  </dl>;
}

const W = 640, H = 220, PL = 8, PR = 8, PT = 24, PB = 28;

/** The year month by month. With a category in focus it becomes that category's twelve bars. */
function YearLine({ data, side, hidden, year, focus }: { data: Report; side: Side; hidden: boolean; year: number; focus: Report['categories'][number] | null }) {
  const now = currentMonth(), lastMonth = Number(now.slice(0, 4)) === year ? Number(now.slice(5)) : Number(now.slice(0, 4)) > year ? 12 : 0;
  const values = focus ? focus.byMonth.map(v => Math.max(v, 0)) : data.months.map(m => side === 'expense' ? m.expense : m.income);
  const shown = values.slice(0, Math.max(lastMonth, 1));
  const max = Math.max(...values, 1), total = values.reduce((s, v) => s + v, 0), avg = lastMonth > 0 ? Math.floor(total / lastMonth) : 0;
  const x = (i: number) => PL + (i + 0.5) * (W - PL - PR) / 12, y = (v: number) => PT + (1 - v / (max * 1.08)) * (H - PT - PB);
  const [hover, setHover] = useState<number | null>(null);
  const cur = hover ?? (lastMonth > 0 ? lastMonth - 1 : null);
  const path = smooth(shown.map((v, i) => [x(i), y(v)]));
  const word = side === 'expense' ? 'Chi' : 'Thu';
  return <div className="yearline">
    <div className="yl-head">
      <div><span className="label">{focus ? focus.name : `${word} năm ${year}`}</span><span className="value num">{vnd(total, { hidden })}</span></div>
      <div className="yl-side"><span className="label">{cur !== null ? `Tháng ${cur + 1}` : 'Trung bình'}</span><span className="num">{vnd(cur !== null ? values[cur]! : avg, { hidden })}</span>
        {lastMonth > 0 && <span className="label">Trung bình {vnd(avg, { hidden })}/tháng</span>}</div>
    </div>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${focus ? focus.name : word} theo tháng năm ${year}`} onMouseLeave={() => setHover(null)}>
      {[0.25, 0.5, 0.75, 1].map(f => <line key={f} className="yl-grid" x1={PL} x2={W - PR} y1={y(max * f)} y2={y(max * f)} />)}
      {avg > 0 && <line className="yl-avg" x1={PL} x2={W - PR} y1={y(avg)} y2={y(avg)} />}
      {focus
        ? values.map((v, i) => <rect key={i} className={`yl-bar${i === cur ? ' on' : ''}`} x={x(i) - 14} width={28} y={y(v)} height={Math.max(H - PB - y(v), v > 0 ? 2 : 0)} rx={6} />)
        : <>
            {shown.length > 1 && <path className="yl-area" d={`${path} L${x(shown.length - 1)},${H - PB} L${x(0)},${H - PB} Z`} />}
            <path className="yl-line" d={path} />
            {shown.map((v, i) => <circle key={i} className={`yl-dot${i === cur ? ' on' : ''}`} cx={x(i)} cy={y(v)} r={i === cur ? 5 : 3} />)}
          </>}
      {values.map((v, i) => <g key={i}>
        <text className={`yl-x${i === cur ? ' on' : ''}`} x={x(i)} y={H - 8} textAnchor="middle">T{i + 1}</text>
        <rect x={x(i) - (W - PL - PR) / 24} width={(W - PL - PR) / 12} y={0} height={H} fill="transparent" onMouseEnter={() => setHover(i)}>
          <title>{`Tháng ${i + 1}: ${hidden ? '••••' : compact(v)}`}</title></rect>
      </g>)}
    </svg>
  </div>;
}

/** Catmull-Rom through the points, as cubic Béziers; flat ends, no overshoot below zero handled by the scale. */
function smooth(p: [number, number][]): string {
  if (p.length === 0) return '';
  let d = `M${p[0]![0]},${p[0]![1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] ?? p[i]!, p1 = p[i]!, p2 = p[i + 1]!, p3 = p[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${Math.min(c1[1]!, H - PB)} ${c2[0]},${Math.min(c2[1]!, H - PB)} ${p2[0]},${p2[1]}`;
  }
  return d;
}
