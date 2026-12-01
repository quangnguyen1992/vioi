'use client';
// Vioi Plan: monthly budgets per expense category and savings goals. Spent and progress come from the API
// summary (SQL on integers); the console only sends limits and targets and formats the result.
import { useCallback, useEffect, useState } from 'react';
import { api, ApiFailure, type Account, type Summary } from '../../../lib/api.ts';
import { currentMonth, monthLabel, parseAmountInput, shiftMonth, vnd } from '../../../lib/format.ts';
import { useHousehold } from '../../../lib/household.tsx';
import { useScrollToHash } from '../hash.ts';

const msg = (e: unknown) => e instanceof ApiFailure ? e.message : 'Chưa thể kết nối. Vui lòng kiểm tra mạng và thử lại.';

export default function KeHoach() {
  const { hid, hidden, household } = useHousehold();
  const canWrite = household.role !== 'viewer';
  const base = `/v1/households/${hid}`;
  const [month, setMonth] = useState(currentMonth());
  const [s, setS] = useState<Summary | null>(null), [accounts, setAccounts] = useState<Account[]>([]);
  useScrollToHash(s !== null);
  const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [sum, a] = await Promise.all([api<Summary>(`${base}/summary?month=${month}`), api<{ accounts: Account[] }>(`${base}/accounts`)]);
      setS(sum); setAccounts(a.accounts); setError(null);
    } catch (e) { setError(msg(e)); }
  }, [base, month]);
  useEffect(() => { setS(null); load(); }, [load]);
  const m = (n: number) => vnd(n, { hidden });
  const categories = accounts.filter(a => a.type === 'expense');
  const savings = accounts.filter(a => a.type === 'asset');
  const nameOf = (id: string) => accounts.find(a => a.id === id)?.name ?? 'Danh mục';

  // ---------- budget form ----------
  const [bCat, setBCat] = useState(''), [bLimit, setBLimit] = useState(''), [busy, setBusy] = useState(false);
  const bAmount = parseAmountInput(bLimit);
  const saveBudget = async (e: React.FormEvent) => {
    e.preventDefault(); if (!bAmount || !bCat) return;
    setBusy(true); setNotice(null);
    try {
      await api(`${base}/budgets`, { method: 'PUT', body: { accountId: bCat, month, limit: bAmount } });
      setNotice(`Đã đặt ngân sách ${nameOf(bCat)} cho ${monthLabel(month).toLocaleLowerCase('vi')}.`);
      setBCat(''); setBLimit(''); await load();
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  };
  const removeBudget = async (id: string, name: string) => {
    if (!confirm(`Bỏ ngân sách ${name} của tháng này?`)) return;
    try { await api(`${base}/budgets/${id}`, { method: 'DELETE' }); await load(); } catch (e) { setError(msg(e)); }
  };

  // ---------- goal form ----------
  const [gName, setGName] = useState(''), [gTarget, setGTarget] = useState(''), [gDue, setGDue] = useState(''), [gAcct, setGAcct] = useState('');
  const gAmount = parseAmountInput(gTarget);
  const addGoal = async (e: React.FormEvent) => {
    e.preventDefault(); if (!gAmount || !gName.trim()) return;
    setBusy(true); setNotice(null);
    try {
      await api(`${base}/goals`, { method: 'POST', body: { name: gName.trim(), target: gAmount, ...(gDue ? { dueOn: gDue } : {}), ...(gAcct ? { accountId: gAcct } : {}) } });
      setNotice(`Đã thêm mục tiêu “${gName.trim()}”.`);
      setGName(''); setGTarget(''); setGDue(''); setGAcct(''); await load();
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  };
  const closeGoal = async (id: string, name: string) => {
    if (!confirm(`Đóng mục tiêu “${name}”? Bạn vẫn xem lại được trong lịch sử.`)) return;
    try { await api(`${base}/goals/${id}`, { method: 'PATCH', body: { closed: true } }); await load(); } catch (e) { setError(msg(e)); }
  };

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div><h1 style={{ marginBottom: 4 }}>Kế hoạch</h1><p className="muted" style={{ margin: '0 0 var(--vi-space-5)' }}>Ngân sách theo tháng và mục tiêu tiết kiệm.</p></div>
        <div className="row" role="group" aria-label="Chọn tháng">
          <button className="ghost" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Tháng trước">‹</button>
          <strong aria-live="polite">{monthLabel(month)}</strong>
          <button className="ghost" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Tháng sau">›</button>
        </div>
      </div>
      {error && <p role="alert" className="alert">{error}</p>}
      {notice && <p role="status" className="note">{notice}</p>}
      {!s ? <p className="muted">Đang tải…</p> : (
        <div className="grid">
          <section id="ngan-sach" className="card" aria-labelledby="b-h">
            <h2 id="b-h">Ngân sách {monthLabel(month).toLocaleLowerCase('vi')}</h2>
            {s.budgets.length === 0 ? <p className="muted">Chưa đặt ngân sách cho tháng này.</p> : (
              <ul className="list">{s.budgets.map(b => {
                const name = nameOf(b.accountId);
                return (<li key={b.id} className="stack">
                  <div className="row" style={{ justifyContent: 'space-between' }}><span>{name}</span><span className="num">{m(b.spent)} / {m(b.limit)}</span></div>
                  <div className={`bar ${b.over ? 'over' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={b.limit} aria-valuenow={b.spent} aria-label={`${name}: đã chi`}><span style={{ width: `${Math.min(100, Math.round(b.spent * 100 / b.limit))}%` }} /></div>
                  <div className="row" style={{ justifyContent: 'space-between', fontSize: 14 }}>
                    {b.over ? <span className="neg">Vượt {m(-b.remaining)}</span> : <span className="muted">Còn {m(b.remaining)}</span>}
                    {canWrite && <button className="link" onClick={() => removeBudget(b.id, name)}>Bỏ</button>}
                  </div>
                </li>);
              })}</ul>
            )}
            {canWrite && (categories.length === 0 ? <p className="muted">Thêm danh mục chi ở Thu chi trước để đặt ngân sách.</p> : (
              <form onSubmit={saveBudget} className="grid" style={{ gridTemplateColumns: '1fr', gap: 'var(--vi-space-3)', marginTop: 'var(--vi-space-4)' }}>
                <label>Danh mục chi<select value={bCat} onChange={e => setBCat(e.target.value)} required>
                  <option value="">Chọn danh mục</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <label>Hạn mức trong tháng<input inputMode="numeric" value={bLimit} onChange={e => setBLimit(e.target.value)} placeholder="Ví dụ 3tr" required
                  aria-describedby="b-amt" />{bLimit && <span id="b-amt" className={bAmount ? 'muted' : 'neg'}>{bAmount ? vnd(bAmount) : 'Số tiền chưa hợp lệ'}</span>}</label>
                <div><button disabled={busy || !bAmount || !bCat}>Lưu ngân sách</button></div>
              </form>))}
          </section>
          <section className="card" aria-labelledby="g-h">
            <h2 id="g-h">Mục tiêu</h2>
            {s.goals.length === 0 ? <p className="muted">Chưa có mục tiêu nào.</p> : (
              <ul className="list">{s.goals.map(g => (
                <li key={g.id} className="stack">
                  <div className="row" style={{ justifyContent: 'space-between' }}><span>{g.name}</span><span className="num">{g.percent}%</span></div>
                  <div className="bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={g.percent} aria-label={g.name}><span style={{ width: `${g.percent}%` }} /></div>
                  <div className="row" style={{ justifyContent: 'space-between', fontSize: 14 }}>
                    <span className="muted">{m(g.saved)} / {m(g.target)}{g.dueOn ? ` · thời hạn ${g.dueOn.split('-').reverse().join('/')}` : ''}</span>
                    {canWrite && <button className="link" onClick={() => closeGoal(g.id, g.name)}>Đóng</button>}
                  </div>
                </li>))}</ul>
            )}
            {canWrite && (
              <form onSubmit={addGoal} className="grid" style={{ gridTemplateColumns: '1fr', gap: 'var(--vi-space-3)', marginTop: 'var(--vi-space-4)' }}>
                <label>Tên mục tiêu<input value={gName} onChange={e => setGName(e.target.value)} maxLength={80} placeholder="Ví dụ Quỹ dự phòng" required /></label>
                <label>Số tiền cần có<input inputMode="numeric" value={gTarget} onChange={e => setGTarget(e.target.value)} placeholder="Ví dụ 50tr" required
                  aria-describedby="g-amt" />{gTarget && <span id="g-amt" className={gAmount ? 'muted' : 'neg'}>{gAmount ? vnd(gAmount) : 'Số tiền chưa hợp lệ'}</span>}</label>
                <label>Thời hạn (không bắt buộc)<input type="date" value={gDue} onChange={e => setGDue(e.target.value)} /></label>
                <label>Theo dõi bằng tài khoản (không bắt buộc)<select value={gAcct} onChange={e => setGAcct(e.target.value)}>
                  <option value="">Không liên kết</option>{savings.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
                <p className="muted" style={{ margin: 0, fontSize: 14 }}>Khi liên kết, tiến độ lấy theo số dư của tài khoản đó.</p>
                <div><button disabled={busy || !gAmount || !gName.trim()}>Thêm mục tiêu</button></div>
              </form>
            )}
          </section>
        </div>
      )}
    </>
  );
}
