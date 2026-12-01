'use client';
// Tổng quan: the month at a glance. The forest card answers "how much is left, and am I spending faster than
// last month"; below it the six-month cash flow, net worth, where the money went (with the change against last
// month), budgets against an even pace, expenses that look monthly, and goals. Every figure comes from the API
// (computed in SQL on whole đồng); lib/insights.ts only adds, compares and divides what was recorded.
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api, type Account, type Calendar, type Report, type SplitGroup, type SplitGroupRow, type Summary } from '../../lib/api.ts';
import { rankTone } from '../../lib/categories.ts';
import { compact, currentMonth, longDate, monthLabel, shiftMonth, today, vnd } from '../../lib/format.ts';
import { money as fmt } from '../../lib/fx.ts';
import { useHousehold } from '../../lib/household.tsx';
import { cashflow, change, cumulative, dayOfMonth, daysIn, pace, perDayLeft, recurring, splitTotals, type Recurring } from '../../lib/insights.ts';
import { Icon, type Glyph } from './icons.tsx';
import { ModuleLink } from './shell.tsx';
import { CatTile, EntryList } from './thu-chi/parts.tsx';

interface Data { s: Summary; prev: Summary; cal: Calendar[]; reports: Report[]; accounts: Account[] }
type Splits = ReturnType<typeof splitTotals>;

const QUICK: { href: string; label: string; icon: Glyph; tile: string }[] = [
  { href: '/app/thu-chi#ghi', label: 'Ghi thu chi', icon: 'plus', tile: 'lime' },
  { href: '/app/tai-san', label: 'Tài sản', icon: 'home', tile: 'sky' },
  { href: '/app/chia-tien', label: 'Chia tiền', icon: 'users', tile: 'butter' },
  { href: '/app/ke-hoach#ngan-sach', label: 'Ngân sách', icon: 'target', tile: 'sage' },
];

/** Friends' balances across open groups. Optional: if it fails the card says so, the rest of the page stands. */
const SPLIT_GROUPS = 12;
function useSplits(hid: string): Splits | 'error' | null {
  // keyed by household so a switch never shows the previous book's figures, not even for one frame
  const [v, setV] = useState<{ hid: string; value: Splits | 'error' } | null>(null);
  useEffect(() => {
    let live = true;
    const base = `/v1/households/${hid}/splits`;
    api<{ groups: SplitGroupRow[] }>(base).then(async r => {
      const open = r.groups.filter(g => !g.archived);
      // one request per group, capped; a group that fails to load counts as unknown, not as settled
      const got = await Promise.allSettled(open.slice(0, SPLIT_GROUPS).map(g => api<SplitGroup>(`${base}/${g.id}`)));
      const rows = got.map(x => x.status === 'fulfilled'
        ? { archived: x.value.group.archived, balances: x.value.balances, meId: x.value.participants.find(p => p.me)?.id ?? null }
        : { archived: false, balances: null, meId: null });
      const t = splitTotals(rows);
      if (live) setV({ hid, value: { ...t, unknown: t.unknown + Math.max(0, open.length - SPLIT_GROUPS) } });
    }).catch(() => { if (live) setV({ hid, value: 'error' }); });
    return () => { live = false; };
  }, [hid]);
  return v && v.hid === hid ? v.value : null;
}

export default function Overview() {
  const { hid, hidden, setHidden, household } = useHousehold();
  const splits = useSplits(hid);
  const [month, setMonth] = useState(currentMonth());
  const [d, setD] = useState<Data | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const base = `/v1/households/${hid}`, y = Number(month.slice(0, 4)), y0 = Number(shiftMonth(month, -5).slice(0, 4));
    setD(null); setError(null);
    Promise.all([
      api<Summary>(`${base}/summary?month=${month}`),
      api<Summary>(`${base}/summary?month=${shiftMonth(month, -1)}`),
      Promise.all([-3, -2, -1, 0].map(i => api<Calendar>(`${base}/calendar?month=${shiftMonth(month, i)}`))),
      Promise.all([...new Set([y0, y])].map(yr => api<Report>(`${base}/report?year=${yr}`))),
      api<{ accounts: Account[] }>(`${base}/accounts`),
    ]).then(([s, prev, cal, reports, a]) => { if (live) setD({ s, prev, cal, reports, accounts: a.accounts }); },
      e => { if (live) setError((e as Error).message); });
    return () => { live = false; };
  }, [hid, month]);

  const atNow = month >= currentMonth();
  return <>
    <header className="page-head">
      <div><p className="eyebrow">{longDate(today())} · {household.name}</p><h1>Tổng quan</h1><p className="ov-greet">Chúc bạn một ngày vui vẻ.</p></div>
      <div className="stepper" role="group" aria-label="Chọn tháng">
        <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Tháng trước"><Icon name="chevronLeft" size={18} /></button>
        <strong aria-live="polite">{monthLabel(month)}</strong>
        <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} disabled={atNow} aria-label="Tháng sau"><Icon name="chevronRight" size={18} /></button>
      </div>
    </header>
    {error && <p role="alert" className="alert">{error}</p>}
    {!d ? !error && <div className="ov-skeleton" aria-busy="true"><div className="card month" /><div className="card" /><div className="card" /></div> : <Board d={d} month={month} hidden={hidden} onHide={() => setHidden(!hidden)} splits={splits} />}
  </>;
}

function Board({ d, month, hidden, onHide, splits }: { d: Data; month: string; hidden: boolean; onHide: () => void; splits: Splits | 'error' | null }) {
  const { s, prev, cal, reports, accounts } = d;
  const m = (n: number, sign = false) => vnd(n, { hidden, sign });
  const now = today(), day = dayOfMonth(month, now), isNow = month === now.slice(0, 7);
  const cur = cumulative(cal[3]!.days, month), last = cumulative(cal[2]!.days, shiftMonth(month, -1));
  const p = pace(cur, last, day), left = perDayLeft(s.net, month, now);
  const flows = cashflow(reports, month);
  const names = new Map(accounts.map(a => [a.id, a.name]));
  const repeats = useMemo(() => recurring(cal.map(c => ({ month: c.month, entries: c.entries })), new Set(accounts.filter(a => a.type === 'expense').map(a => a.id))), [cal, accounts]);
  const before = new Map(prev.categories.map(c => [c.accountId, c.amount]));
  const top = s.categories.filter(c => c.type === 'expense' && c.amount > 0).sort((a, b) => b.amount - a.amount);
  const used = s.income > 0 ? Math.round(s.expense * 100 / s.income) : null;
  // the reversal may fall outside the five shown, so strike from the whole month; foreign fx legs are shown via their VND leg
  const reversedIds = useMemo(() => new Set(cal[3]!.entries.map(e => e.reverses_entry_id).filter((x): x is string => !!x)), [cal]);
  const recent = useMemo(() => cal[3]!.entries.filter(e => e.fx?.role !== 'foreign').sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)).slice(0, 5), [cal]);

  return <div className="ov">
    <section className="card month ov-hero" aria-label={`Thu chi ${monthLabel(month)}`}>
      <button type="button" className="ov-eye" onClick={onHide} aria-label={hidden ? 'Hiện số tiền' : 'Ẩn số tiền'} title={hidden ? 'Hiện số tiền' : 'Ẩn số tiền'}>
        <Icon name={hidden ? 'eye' : 'eyeOff'} size={20} /></button>
      <div className="ov-figures">
        <div className="stat lead"><div className="label">{isNow ? 'Còn lại tháng này' : `Còn lại ${monthLabel(month).toLowerCase()}`}</div><div className={`value ${s.net < 0 ? 'neg' : ''}`}>{m(s.net, true)}</div></div>
        {isNow && s.net < 0 && <p className="ov-left">Tháng này đã chi nhiều hơn thu {m(-s.net)}</p>}
        <dl className="ov-io">
          <div><dt>Thu</dt><dd className="num">{m(s.income)}</dd></div>
          <div><dt>Chi</dt><dd className="num">{m(s.expense)}</dd></div>
          {used !== null && !hidden && <div><dt>Đã chi</dt><dd className="num">{used}% số thu</dd></div>}
        </dl>
      </div>
      <PaceChart cur={cur} last={last} day={day} hidden={hidden} pace={p} isNow={isNow} />
    </section>

    <nav className="ov-quick" aria-label="Thao tác nhanh">
      {QUICK.map(q => <ModuleLink key={q.href} href={q.href}><span className={`tile ${q.tile}`}><Icon name={q.icon} /></span><span>{q.label}</span></ModuleLink>)}
    </nav>

    <div className="ov-kpis">
      <div className="card ov-kpi lime">
        {isNow && left ? <><span className="label">Có thể chi mỗi ngày</span><strong className="num">{m(left.perDay)}</strong>
            <span className="muted small">{left.daysLeft > 1 ? `trong ${left.daysLeft} ngày còn lại của tháng` : 'Hôm nay là ngày cuối tháng'}</span></>
          : isNow && s.income === 0 ? <><span className="label">Có thể chi mỗi ngày</span><strong>Chưa tính được</strong>
            <span className="muted small">Ghi khoản thu của tháng để Vioi chia đều số còn lại theo ngày</span></>
          : isNow ? <><span className="label">Còn lại tháng này</span><strong className={`num${s.net < 0 ? ' neg' : ''}`}>{m(s.net, true)}</strong>
            <span className="muted small">{s.net < 0 ? 'Đã chi nhiều hơn thu, chưa còn khoản để chia theo ngày' : 'Đã chi vừa đúng bằng số thu'}</span></>
          : <><span className="label">Còn lại cuối tháng</span><strong className={`num${s.net < 0 ? ' neg' : ''}`}>{m(s.net, true)}</strong><span className="muted small">{monthLabel(month)}</span></>}
      </div>
      <Link className="card ov-kpi" href="/app/chia-tien">
        <span className="label">Chia tiền</span>
        <SplitKpi v={splits} hidden={hidden} />
      </Link>
    </div>

    <section className="card" aria-labelledby="rc-h">
      <div className="row between"><h2 id="rc-h">{isNow ? 'Gần đây' : `Giao dịch cuối ${monthLabel(month).toLowerCase()}`}</h2>{recent.length > 0 && isNow && <ModuleLink className="ov-more" href="/app/thu-chi#giao-dich">Xem tất cả<Icon name="chevronRight" size={16} /></ModuleLink>}</div>
      <EntryList entries={recent} reversedIds={reversedIds} accounts={accounts} hidden={hidden}
        empty={<div className="empty"><span>{isNow ? 'Tháng này chưa có giao dịch nào.' : 'Tháng này không có giao dịch nào.'}</span>{isNow && <ModuleLink href="/app/thu-chi#ghi">Ghi khoản đầu tiên</ModuleLink>}</div>} />
    </section>

    <div className="ov-row wide">
      <section className="card" aria-labelledby="cf-h">
        <div className="row between"><h2 id="cf-h">Dòng tiền 6 tháng</h2><span className="ov-legend"><i className="in" />Thu<i className="out" />Chi</span></div>
        <CashFlow rows={flows} month={month} hidden={hidden} />
      </section>
      <section className="card" aria-labelledby="nw-h">
        <h2 id="nw-h">Tài sản ròng</h2>
        <div className="big">{m(s.netWorth.net)}</div>
        <NetSplit assets={s.netWorth.assets} debts={s.netWorth.liabilities} hidden={hidden} />
        <ul className="ov-accts">{s.netWorth.accounts.map(a => <li key={a.accountId}>
          <CatTile name={a.name} type={a.type} size={32} /><span className="grow">{a.name}
            {a.currency !== 'VND' && <small className="muted num">{fmt(a.type === 'liability' ? -a.native : a.native, a.currency, { hidden })}</small>}</span>
          <span className={`num${a.balance === null ? ' muted' : ''}`}>{a.balance === null ? 'Chưa có tỷ giá' : m(a.type === 'liability' ? -a.balance : a.balance)}</span></li>)}</ul>
        {s.netWorth.accounts.some(a => a.balance === null) && <p className="muted small"><Link href="/app/thu-chi#danh-muc">Nhập tỷ giá</Link> để tính ví ngoại tệ vào tài sản ròng.</p>}
      </section>
    </div>

    <div className="ov-row">
      <section className="card" aria-labelledby="cat-h">
        <div className="row between"><h2 id="cat-h">Chi nhiều nhất</h2>{top.length > 0 && <Link className="ov-more" href="/app/thu-chi#bao-cao">Báo cáo<Icon name="chevronRight" size={16} /></Link>}</div>
        {top.length === 0 ? <div className="empty"><span>Chưa có khoản chi nào trong tháng này.</span><Link href="/app/thu-chi#ghi">Ghi khoản chi đầu tiên</Link></div> :
          <ul className="ov-cats">{top.slice(0, 6).map((c, i) => {
            const ch = change(c.amount, before.get(c.accountId) ?? 0);
            return <li key={c.accountId}>
              <CatTile name={c.name} type="expense" tone={rankTone(i)} size={36} />
              <span className="grow"><strong>{c.name}</strong>
                <span className="muted small">{ch === null ? 'Tháng trước chưa có' : ch === 0 ? 'Như tháng trước' : `${ch > 0 ? 'Tăng' : 'Giảm'} ${Math.abs(ch)}% so với tháng trước`}</span></span>
              <span className="num">{m(c.amount)}</span>
            </li>;
          })}</ul>}
      </section>
      <section className="card" aria-labelledby="b-h">
        <div className="row between"><h2 id="b-h">Ngân sách</h2>{s.budgets.length > 0 && <Link className="ov-more" href="/app/ke-hoach">Sửa<Icon name="chevronRight" size={16} /></Link>}</div>
        {s.budgets.length === 0 ? <div className="empty"><span>Chưa đặt ngân sách cho tháng này.</span><Link href="/app/ke-hoach">Đặt ngân sách</Link></div> :
          <ul className="ov-budgets">{s.budgets.map(b => {
            const name = names.get(b.accountId) ?? s.categories.find(c => c.accountId === b.accountId)?.name ?? 'Danh mục';
            const usedPct = Math.min(100, b.spent * 100 / b.limit), even = isNow ? day * 100 / daysIn(month) : 100;
            const fast = !b.over && isNow && usedPct > even + 5;
            return <li key={b.id}>
              <div className="row between"><span className="row"><CatTile name={name} type="expense" size={28} />{name}</span>
                <span className="num small">{m(b.spent)} <span className="muted">/ {m(b.limit)}</span></span></div>
              <div className={`ov-bar${b.over ? ' over' : fast ? ' fast' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={b.limit} aria-valuenow={Math.min(b.spent, b.limit)} aria-label={`${name}: đã chi`}>
                <span style={{ width: `${usedPct}%` }} />
                {isNow && <i style={{ left: `${even}%` }} title="Nhịp chi đều đến hôm nay" />}
              </div>
              <span className={`small ${b.over ? 'neg' : 'muted'}`}>{b.over ? `Vượt ${m(-b.remaining)}` : fast ? `Còn ${m(b.remaining)} · đang chi nhanh hơn nhịp đều` : `Còn ${m(b.remaining)}`}</span>
            </li>;
          })}</ul>}
        {s.budgets.length > 0 && isNow && <p className="muted small ov-hint"><i className="ov-tick" aria-hidden="true" />Vạch dọc là mức chi đều đến hôm nay</p>}
      </section>
    </div>

    <div className="ov-row">
      <section className="card" aria-labelledby="rec-h">
        <h2 id="rec-h">Có vẻ định kỳ</h2>
        <RecurringList items={repeats} names={names} hidden={hidden} />
      </section>
      <section className="card" aria-labelledby="g-h">
        <div className="row between"><h2 id="g-h">Mục tiêu</h2>{s.goals.length > 0 && <Link className="ov-more" href="/app/ke-hoach">Xem<Icon name="chevronRight" size={16} /></Link>}</div>
        {s.goals.length === 0 ? <div className="empty"><span>Chưa có mục tiêu nào.</span><Link href="/app/ke-hoach">Tạo mục tiêu</Link></div> :
          <ul className="ov-goals">{s.goals.map(g => <li key={g.id}>
            <Ring percent={g.percent} />
            <span className="grow"><strong>{g.name}</strong><span className="muted small num">{m(g.saved)} / {m(g.target)}</span></span>
          </li>)}</ul>}
      </section>
    </div>
  </div>;
}

function SplitKpi({ v, hidden }: { v: Splits | 'error' | null; hidden: boolean }) {
  if (v === null) return <><strong className="num muted">…</strong><span className="muted small">Đang tải</span></>;
  if (v === 'error') return <><strong>Chưa tải được</strong><span className="muted small">Mở Chia tiền để xem</span></>;
  const note = v.unknown > 0 ? ` · ${v.unknown} nhóm chưa tính được` : '';
  if (v.owed === 0 && v.owe === 0) {
    if (v.unknown > 0) return <><strong>Chưa tính hết</strong><span className="muted small">{v.unknown} nhóm chưa tính được, mở Chia tiền để xem</span></>;
    if (v.open === 0) return <><strong>Chưa có nhóm</strong><span className="muted small">Chia tiền ăn, chuyến đi với bạn bè</span></>;
    return <><strong>Đã xong hết</strong><span className="muted small">Không ai nợ ai</span></>;
  }
  return <>
    {v.owed > 0 && <span className="ov-kpi-line"><span className="muted small">Bạn được nhận</span><strong className="num pos">{vnd(v.owed, { hidden })}</strong></span>}
    {v.owe > 0 && <span className="ov-kpi-line"><span className="muted small">Bạn cần trả</span><strong className="num">{vnd(v.owe, { hidden })}</strong></span>}
    <span className="muted small">{v.open} nhóm đang mở{note}</span>
  </>;
}

const PW = 520, PH = 200, PX = 4, PT = 16, PB = 26;

/** This month's running spend (lime) against last month's (dashed), day by day. */
function PaceChart({ cur, last, day, hidden, pace: p, isNow }: { cur: number[]; last: number[]; day: number; hidden: boolean; pace: ReturnType<typeof pace>; isNow: boolean }) {
  const n = cur.length, shown = cur.slice(0, day), prior = last.slice(0, n);
  const max = Math.max(1, shown.at(-1) ?? 0, prior.at(-1) ?? 0) * 1.1;
  const x = (i: number) => PX + i * (PW - 2 * PX) / (n - 1), y = (v: number) => PT + (1 - v / max) * (PH - PT - PB);
  const line = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const ch = p ? change(p.now, p.then) : null;
  const say = !p ? 'Chưa có số liệu' : p.then === 0 ? `Đã chi ${hidden ? '••••' : compact(p.now)} đến ${isNow ? 'hôm nay' : 'cuối tháng'}`
    : p.diff === 0 ? 'Bằng cùng kỳ tháng trước' : `${p.diff > 0 ? 'Nhiều hơn' : 'Ít hơn'} ${hidden ? '••••' : compact(Math.abs(p.diff))}${ch !== null && !hidden ? ` (${Math.abs(ch)}%)` : ''} so với cùng kỳ tháng trước`;
  return <figure className="pace">
    <figcaption><span className="label">Nhịp chi trong tháng</span><span className={`pace-say${p && p.diff > 0 && p.then > 0 ? ' up' : ''}`}>{say}</span></figcaption>
    <svg viewBox={`0 0 ${PW} ${PH}`} role="img" aria-label={`Chi tiêu cộng dồn theo ngày. ${say}.`}>
      {[0.5, 1].map(f => <line key={f} className="pace-grid" x1={PX} x2={PW - PX} y1={y(max * f / 1.1)} y2={y(max * f / 1.1)} />)}
      {prior.length > 1 && <path className="pace-last" d={line(prior)} />}
      {shown.length > 1 && <path className="pace-area" d={`${line(shown)} L${x(shown.length - 1)},${PH - PB} L${x(0)},${PH - PB} Z`} />}
      {shown.length > 1 && <path className="pace-cur" d={line(shown)} />}
      {shown.length > 0 && <circle className="pace-dot" cx={x(shown.length - 1)} cy={y(shown.at(-1)!)} r={5} />}
      {[1, 8, 15, 22, n].map(dd => <text key={dd} className="pace-x" x={x(dd - 1)} y={PH - 6} textAnchor={dd === 1 ? 'start' : dd === n ? 'end' : 'middle'}>{dd}</text>)}
    </svg>
    <div className="pace-key"><span><i className="cur" />Tháng này</span><span><i className="last" />Tháng trước</span></div>
  </figure>;
}

const CW = 560, CH = 200, CB = 28, CT = 12;

/** Income and expense per month as paired bars; the selected month is drawn at full strength. */
function CashFlow({ rows, month, hidden }: { rows: { month: string; income: number; expense: number }[]; month: string; hidden: boolean }) {
  const max = Math.max(1, ...rows.flatMap(r => [r.income, r.expense])) * 1.08;
  const slot = CW / rows.length, bw = Math.min(22, slot / 4);
  const h = (v: number) => v / max * (CH - CB - CT);
  const [hover, setHover] = useState<number | null>(null);
  const focus = hover ?? rows.length - 1, f = rows[focus]!;
  const net = f.income - f.expense;
  return <div className="cf">
    <dl className="cf-read">
      <div><dt>{monthLabel(f.month)}</dt><dd className={`num ${net < 0 ? 'neg' : ''}`}>{vnd(net, { hidden, sign: true })}</dd></div>
      <div><dt>Thu</dt><dd className="num">{vnd(f.income, { hidden })}</dd></div>
      <div><dt>Chi</dt><dd className="num">{vnd(f.expense, { hidden })}</dd></div>
    </dl>
    <svg viewBox={`0 0 ${CW} ${CH}`} role="img" aria-label={`Thu và chi ${rows.length} tháng, đến ${monthLabel(month)}`} onMouseLeave={() => setHover(null)}>
      <line className="cf-base" x1={0} x2={CW} y1={CH - CB} y2={CH - CB} />
      {rows.map((r, i) => {
        const cx = slot * (i + 0.5), on = i === focus;
        return <g key={r.month} className={on ? 'on' : undefined} onMouseEnter={() => setHover(i)}>
          <rect x={slot * i} y={0} width={slot} height={CH} fill="transparent" />
          <rect className="cf-in" x={cx - bw - 2} width={bw} y={CH - CB - h(r.income)} height={Math.max(h(r.income), r.income > 0 ? 2 : 0)} rx={4} />
          <rect className="cf-out" x={cx + 2} width={bw} y={CH - CB - h(r.expense)} height={Math.max(h(r.expense), r.expense > 0 ? 2 : 0)} rx={4} />
          <text className="cf-x" x={cx} y={CH - 8} textAnchor="middle">T{Number(r.month.slice(5))}</text>
          <title>{`${monthLabel(r.month)}: thu ${hidden ? '••••' : compact(r.income)}, chi ${hidden ? '••••' : compact(r.expense)}`}</title>
        </g>;
      })}
    </svg>
  </div>;
}

/** Assets against debts as one split bar. */
function NetSplit({ assets, debts, hidden }: { assets: number; debts: number; hidden: boolean }) {
  const total = assets + debts;
  return <div className="nw-split">
    <div className="nw-bar" aria-hidden="true">{total > 0 && <><span className="a" style={{ flexGrow: assets }} />{debts > 0 && <span className="d" style={{ flexGrow: debts }} />}</>}</div>
    <div className="row between small"><span><i className="a" />Tài sản <span className="num">{vnd(assets, { hidden })}</span></span><span><i className="d" />Nợ <span className="num">{vnd(debts, { hidden })}</span></span></div>
  </div>;
}

function RecurringList({ items, names, hidden }: { items: Recurring[]; names: Map<string, string>; hidden: boolean }) {
  if (items.length === 0) return <p className="muted">Khi một khoản chi lặp lại khoảng cùng số tiền trong ba tháng, Vioi sẽ gợi ý ở đây để bạn khỏi quên.</p>;
  const total = items.reduce((s, r) => s + r.amount, 0);
  return <>
    <p className="muted small">Khoảng <strong className="num">{vnd(total, { hidden })}</strong> mỗi tháng, nhận ra từ các tháng gần đây. Đây chỉ là gợi ý từ sổ của bạn.</p>
    <ul className="ov-rec">{items.map(r => {
      const name = names.get(r.accountId) ?? 'Danh mục';
      return <li key={r.accountId}>
        <span className="rec-day"><span className="small muted">ngày</span><strong className="num">{r.day}</strong></span>
        <span className="grow"><strong>{r.memo && r.memo !== name ? r.memo : name}</strong><span className="muted small">{name} · {r.months} tháng gần đây</span></span>
        <span className="rec-r"><span className="num">{vnd(r.amount, { hidden })}</span>
          <span className={`small ${r.seenThisMonth ? 'pos' : 'muted'}`}>{r.seenThisMonth ? 'Đã ghi tháng này' : 'Chưa thấy tháng này'}</span></span>
      </li>;
    })}</ul>
  </>;
}

function Ring({ percent }: { percent: number }) {
  const p = Math.max(0, Math.min(100, percent));
  return <span className="ring" role="img" aria-label={`Đạt ${percent}%`}>
    <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" className="ring-t" pathLength={100} />
      <circle cx="22" cy="22" r="18" className="ring-v" pathLength={100} strokeDasharray={`${p} 100`} /></svg>
    <span className="num">{percent}%</span>
  </span>;
}
