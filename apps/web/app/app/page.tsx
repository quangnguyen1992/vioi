'use client';
// Tổng quan: month income/expense, categories, net worth, budgets and goals. Figures come from the API
// summary (computed in SQL on integers); the console only formats them.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, type Summary } from '../../lib/api.ts';
import { currentMonth, monthLabel, shiftMonth, vnd } from '../../lib/format.ts';
import { useHousehold } from '../../lib/household.tsx';

export default function Overview() {
  const { hid, hidden, household } = useHousehold();
  const [month, setMonth] = useState(currentMonth());
  const [s, setS] = useState<Summary | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => { setS(null); api<Summary>(`/v1/households/${hid}/summary?month=${month}`).then(setS).catch(e => setError((e as Error).message)); }, [hid, month]);
  const m = (n: number, sign = false) => vnd(n, { hidden, sign });
  const expenses = s?.categories.filter(c => c.type === 'expense' && c.amount > 0).sort((a, b) => b.amount - a.amount) ?? [];
  const top = Math.max(1, ...expenses.map(c => c.amount));
  return (
    <>
      <header className="page-head">
        <div><p className="eyebrow">{household.name}</p><h1>Tổng quan</h1></div>
        <div className="stepper" role="group" aria-label="Chọn tháng">
          <button className="ghost" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Tháng trước">‹</button>
          <strong aria-live="polite">{monthLabel(month)}</strong>
          <button className="ghost" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Tháng sau">›</button>
        </div>
      </header>
      {error && <p role="alert" className="alert">{error}</p>}
      {!s ? <p className="muted">Đang tải…</p> : (
        <div className="grid" style={{ gridTemplateColumns: '1fr', gap: 24 }}>
          <section className="card month" aria-label="Thu chi trong tháng">
            <div className="figures">
              <div className="stat lead"><div className="label">Còn lại trong tháng</div><div className={`value ${s.net < 0 ? 'neg' : ''}`}>{m(s.net, true)}</div></div>
              <div className="stat"><div className="label">Thu</div><div className="value">{m(s.income)}</div></div>
              <div className="stat"><div className="label">Chi</div><div className="value">{m(s.expense)}</div></div>
            </div>
            {s.income > 0 && !hidden && (() => {
              const used = Math.round(s.expense * 100 / s.income);
              return <div className="flow">
                <div className={`bar ${used > 100 ? 'over' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, used)} aria-label="Phần thu đã chi"><span style={{ width: `${Math.min(100, used)}%` }} /></div>
                <p className="muted">{used > 100 ? `Chi vượt thu ${used - 100}% trong tháng` : `Đã chi ${used}% số thu trong tháng`}</p>
              </div>;
            })()}
          </section>
          <div className="grid split">
            <section className="card" aria-labelledby="cat-h">
              <h2 id="cat-h">Chi theo danh mục</h2>
              {expenses.length === 0 ? <div className="empty"><span>Chưa có khoản chi nào trong tháng này.</span><Link href="/app/thu-chi">Ghi khoản chi đầu tiên</Link></div> : (
                <ul className="list cats">{expenses.map(c => (
                  <li key={c.accountId} className="stack">
                    <div className="row" style={{ justifyContent: 'space-between' }}><span>{c.name}</span><span className="num">{m(c.amount)}</span></div>
                    <div className="bar" aria-hidden="true"><span style={{ width: `${Math.round(c.amount * 100 / top)}%` }} /></div>
                  </li>))}</ul>
              )}
            </section>
            <section className="card" aria-labelledby="nw-h">
              <h2 id="nw-h">Tài sản ròng</h2>
              <div className="big">{m(s.netWorth.net)}</div>
              <p className="muted" style={{ margin: '6px 0 20px', fontSize: 14 }}>Tài sản {m(s.netWorth.assets)} · Nợ {m(s.netWorth.liabilities)}</p>
              <ul className="list">{s.netWorth.accounts.map(a => <li key={a.accountId}><span>{a.name}</span><span className="num">{m(a.type === 'liability' ? -a.balance : a.balance)}</span></li>)}</ul>
            </section>
          </div>
          <div className="grid">
            <section className="card" aria-labelledby="b-h">
              <h2 id="b-h">Ngân sách</h2>
              {s.budgets.length === 0 ? <div className="empty"><span>Chưa đặt ngân sách cho tháng này.</span><Link href="/app/ke-hoach">Đặt ngân sách</Link></div> : (
                <ul className="list">{s.budgets.map(b => {
                  const name = s.categories.find(c => c.accountId === b.accountId)?.name ?? 'Danh mục';
                  return (<li key={b.id} className="stack">
                    <div className="row" style={{ justifyContent: 'space-between' }}><span>{name}</span><span className="num">{m(b.spent)} / {m(b.limit)}</span></div>
                    <div className={`bar ${b.over ? 'over' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={b.limit} aria-valuenow={b.spent} aria-label={`${name}: đã chi`}><span style={{ width: `${Math.min(100, Math.round(b.spent * 100 / b.limit))}%` }} /></div>
                    {b.over && <span className="neg" style={{ fontSize: 14 }}>Vượt {m(-b.remaining)}</span>}
                  </li>);
                })}</ul>
              )}
            </section>
            <section className="card" aria-labelledby="g-h">
              <h2 id="g-h">Mục tiêu</h2>
              {s.goals.length === 0 ? <div className="empty"><span>Chưa có mục tiêu nào.</span><Link href="/app/ke-hoach">Tạo mục tiêu</Link></div> : (
                <ul className="list">{s.goals.map(g => (
                  <li key={g.id} className="stack">
                    <div className="row" style={{ justifyContent: 'space-between' }}><span>{g.name}</span><span className="num">{g.percent}%</span></div>
                    <div className="bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={g.percent} aria-label={g.name}><span style={{ width: `${g.percent}%` }} /></div>
                    <span className="muted" style={{ fontSize: 14 }}>{m(g.saved)} / {m(g.target)}</span>
                  </li>))}</ul>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
