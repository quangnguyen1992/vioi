'use client';
// Tài sản & khoản vay: manual assets and loans, net worth (unknown values listed as missing, never as zero)
// and the amortization schedule. All figures come from the API (finance-core integer math).
import { useCallback, useEffect, useState } from 'react';
import { api, type Assets, type Loan, type Schedule } from '../../../lib/api.ts';
import { parseAmountInput, today, vnd } from '../../../lib/format.ts';
import { useHousehold } from '../../../lib/household.tsx';
import { useScrollToHash } from '../hash.ts';
import { percentInput } from '../../../lib/invite.ts';

const KIND: Record<string, string> = { property: 'Bất động sản', vehicle: 'Xe', deposit: 'Tiền gửi', gold: 'Vàng', securities: 'Chứng khoán', other: 'Khác' };

export default function AssetsPage() {
  const { hid, hidden, household } = useHousehold();
  const [d, setD] = useState<Assets | null>(null), [error, setError] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null);
  useScrollToHash(d !== null);
  const load = useCallback(() => api<Assets>(`/v1/households/${hid}/assets`).then(setD).catch(e => setError((e as Error).message)), [hid]);
  useEffect(() => { setD(null); void load(); }, [load]);
  const m = (n: number | null) => (n == null ? 'Chưa có giá trị' : vnd(n, { hidden }));
  const run = async (fn: () => Promise<unknown>, done: string) => { setError(null); setOk(null); try { await fn(); setOk(done); await load(); } catch (e) { setError((e as Error).message); } };

  // asset form
  const [aName, setAName] = useState(''), [aKind, setAKind] = useState('property'), [aValue, setAValue] = useState(''), [aOwn, setAOwn] = useState('100');
  const [aStatus, setAStatus] = useState<'owned' | 'watchlist'>('owned'), [aPrivate, setAPrivate] = useState(false);
  const addAsset = (e: React.FormEvent) => { e.preventDefault();
    const value = aValue.trim() ? parseAmountInput(aValue) : null, ownership = percentInput(aOwn);
    if ((aValue.trim() && value == null) || ownership == null) { setError('Giá trị hoặc tỷ lệ sở hữu chưa hợp lệ.'); return; }
    void run(() => api(`/v1/households/${hid}/assets`, { method: 'POST', body: { name: aName, kind: aKind, status: aStatus, value, ownership, private: aPrivate, valuedOn: value == null ? null : today() } }), 'Đã thêm tài sản.')
      .then(() => { setAName(''); setAValue(''); setAKind('property'); setAOwn('100'); setAStatus('owned'); setAPrivate(false); });
  };
  // loan form
  const [lName, setLName] = useState(''), [lPrincipal, setLPrincipal] = useState(''), [lRate, setLRate] = useState(''), [lMonths, setLMonths] = useState('240');
  const [lMethod, setLMethod] = useState<'annuity' | 'equal-principal'>('annuity'), [lStart, setLStart] = useState(today()), [lBalance, setLBalance] = useState(''), [lAsset, setLAsset] = useState(''), [lPrivate, setLPrivate] = useState(false);
  const addLoan = (e: React.FormEvent) => { e.preventDefault();
    const principal = parseAmountInput(lPrincipal), rate = percentInput(lRate), months = Number(lMonths), balance = lBalance.trim() ? parseAmountInput(lBalance) : null;
    if (!principal || rate == null || !Number.isInteger(months) || months < 1 || months > 600 || (lBalance.trim() && balance == null)) { setError('Thông tin khoản vay chưa hợp lệ.'); return; }
    void run(() => api(`/v1/households/${hid}/loans`, { method: 'POST', body: { name: lName, principal, rate, months, method: lMethod, startOn: lStart, balance, assetId: lAsset || null, private: lPrivate } }), 'Đã thêm khoản vay.')
      .then(() => { setLName(''); setLPrincipal(''); setLBalance(''); setLRate(''); setLAsset(''); setLPrivate(false); });
  };
  const [schedule, setSchedule] = useState<{ loan: Loan; s: Schedule } | null>(null);
  const showSchedule = (loan: Loan) => api<Schedule>(`/v1/households/${hid}/loans/${loan.id}/schedule`).then(s => setSchedule({ loan, s })).catch(e => setError((e as Error).message));
  const readOnly = household.role === 'viewer';

  return (
    <>
      <h1>Tài sản & khoản vay</h1>
      <p className="muted">Bạn tự nhập giá trị; Vioi không định giá hộ. Mục chưa có giá trị được ghi riêng, không tính là 0.</p>
      {error && <p role="alert" className="alert">{error}</p>}
      {ok && <p role="status" className="note">{ok}</p>}
      {!d ? <p className="muted">Đang tải…</p> : (
        <div className="grid" style={{ gridTemplateColumns: '1fr' }}>
          {!d.netWorth ? <p role="status" className="note">Tổng quá lớn để tính chính xác. Bạn kiểm tra lại các giá trị đã nhập nhé.</p> : <section className="grid" aria-label="Tài sản ròng">
            <div className="card stat"><div className="label">Tài sản (theo phần sở hữu)</div><div className="value">{m(d.netWorth.gross)}</div></div>
            <div className="card stat"><div className="label">Dư nợ</div><div className="value neg">{m(d.netWorth.debt)}</div></div>
            <div className="card stat"><div className="label">Tài sản ròng</div><div className={`value ${d.netWorth.net < 0 ? 'neg' : ''}`}>{m(d.netWorth.net)}</div>
              {d.netWorth.missing > 0 && <div className="muted" style={{ fontSize: 13 }}>{d.netWorth.missing} mục chưa có giá trị, chưa được tính</div>}</div>
          </section>}
          <div className="grid">
            <section className="card" aria-labelledby="as-h">
              <h2 id="as-h">Tài sản</h2>
              {d.assets.length === 0 ? <p className="muted">Chưa có tài sản nào.</p> : (
                <ul className="list">{d.assets.map(a => (
                  <li key={a.id}>
                    <span>{a.name}<span className="tag">{KIND[a.kind]}</span>{a.status === 'watchlist' && <span className="tag">Đang theo dõi</span>}{a.private && <span className="tag">Riêng</span>}
                      {a.ownership !== '100' && <span className="tag">{a.ownership.replace('.', ',')}%</span>}</span>
                    <span className="row"><span className="num">{m(a.value)}</span>
                      {!readOnly && <button className="ghost" aria-label={`Xoá ${a.name}`} onClick={() => confirm(`Xoá “${a.name}”?`) && run(() => api(`/v1/households/${hid}/assets/${a.id}`, { method: 'DELETE' }), 'Đã xoá.')}>Xoá</button>}</span>
                  </li>))}</ul>
              )}
            </section>
            <section id="khoan-vay" className="card" aria-labelledby="ln-h">
              <h2 id="ln-h">Khoản vay</h2>
              {d.loans.length === 0 ? <p className="muted">Chưa có khoản vay nào.</p> : (
                <ul className="list">{d.loans.map(l => (
                  <li key={l.id}>
                    <span>{l.name}{l.private && <span className="tag">Riêng</span>}<br /><span className="muted" style={{ fontSize: 13 }}>{vnd(l.principal, { hidden })} · {l.rate.replace('.', ',')}%/năm · {l.months} tháng</span></span>
                    <span className="row"><span className="num">{l.balance == null ? 'Chưa có dư nợ' : vnd(l.balance, { hidden })}</span>
                      <button className="ghost" onClick={() => showSchedule(l)}>Lịch trả</button>
                      {!readOnly && <button className="ghost" aria-label={`Xoá ${l.name}`} onClick={() => confirm(`Xoá “${l.name}”?`) && run(() => api(`/v1/households/${hid}/loans/${l.id}`, { method: 'DELETE' }), 'Đã xoá.')}>Xoá</button>}</span>
                  </li>))}</ul>
              )}
            </section>
          </div>
          {schedule && (
            <section className="card" aria-labelledby="sc-h">
              <div className="row" style={{ justifyContent: 'space-between' }}><h2 id="sc-h">Lịch trả: {schedule.loan.name}</h2><button className="ghost" onClick={() => setSchedule(null)}>Đóng</button></div>
              <p className="muted">Kỳ đầu {vnd(schedule.s.first, { hidden })} · Kỳ cao nhất {vnd(schedule.s.max, { hidden })} · Tổng lãi {vnd(schedule.s.totalInterest, { hidden })}. Lịch tham khảo với lãi suất cố định; lãi thả nổi thực tế có thể khác.</p>
              <div className="scroll"><table className="tbl"><thead><tr><th scope="col">Kỳ</th><th scope="col">Gốc</th><th scope="col">Lãi</th><th scope="col">Trả</th><th scope="col">Còn lại</th></tr></thead>
                <tbody>{schedule.s.rows.map(r => <tr key={r.month}><td>{r.month}</td><td>{vnd(r.principal, { hidden })}</td><td>{vnd(r.interest, { hidden })}</td><td>{vnd(r.payment, { hidden })}</td><td>{vnd(r.balance, { hidden })}</td></tr>)}</tbody></table></div>
            </section>
          )}
          {!readOnly && <div className="grid">
            <form className="card grid" onSubmit={addAsset} aria-labelledby="fa-h" style={{ gridTemplateColumns: '1fr' }}>
              <h2 id="fa-h">Thêm tài sản</h2>
              <label>Tên<input required maxLength={80} value={aName} onChange={e => setAName(e.target.value)} placeholder="Căn hộ, xe máy, sổ tiết kiệm…" /></label>
              <label>Loại<select value={aKind} onChange={e => setAKind(e.target.value)}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label>Giá trị ước tính (₫, để trống nếu chưa biết)<input inputMode="numeric" value={aValue} onChange={e => setAValue(e.target.value)} /></label>
              <label>Phần sở hữu (%)<input inputMode="decimal" value={aOwn} onChange={e => setAOwn(e.target.value)} /></label>
              <label>Trạng thái<select value={aStatus} onChange={e => setAStatus(e.target.value as 'owned')}><option value="owned">Đang sở hữu</option><option value="watchlist">Đang theo dõi (không tính)</option></select></label>
              {household.kind !== 'personal' && <label className="row"><input type="checkbox" checked={aPrivate} onChange={e => setAPrivate(e.target.checked)} /> Chỉ mình tôi xem</label>}
              <button type="submit">Thêm tài sản</button>
            </form>
            <form className="card grid" onSubmit={addLoan} aria-labelledby="fl-h" style={{ gridTemplateColumns: '1fr' }}>
              <h2 id="fl-h">Thêm khoản vay</h2>
              <label>Tên<input required maxLength={80} value={lName} onChange={e => setLName(e.target.value)} placeholder="Vay mua nhà" /></label>
              <label>Số tiền vay (₫)<input inputMode="numeric" required value={lPrincipal} onChange={e => setLPrincipal(e.target.value)} /></label>
              <label>Lãi suất năm (%)<input inputMode="decimal" required value={lRate} onChange={e => setLRate(e.target.value)} placeholder="9,5" /></label>
              <label>Kỳ hạn (tháng)<input inputMode="numeric" required value={lMonths} onChange={e => setLMonths(e.target.value)} /></label>
              <label>Cách trả<select value={lMethod} onChange={e => setLMethod(e.target.value as 'annuity')}><option value="annuity">Trả đều hằng tháng</option><option value="equal-principal">Gốc đều, lãi giảm dần</option></select></label>
              <label>Ngày giải ngân<input type="date" required value={lStart} onChange={e => setLStart(e.target.value)} /></label>
              <label>Dư nợ hiện tại theo ngân hàng (₫, để trống nếu chưa biết)<input inputMode="numeric" value={lBalance} onChange={e => setLBalance(e.target.value)} /></label>
              <label>Gắn với tài sản<select value={lAsset} onChange={e => setLAsset(e.target.value)}><option value="">Không</option>{d.assets.filter(a => lPrivate || !a.private).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              {household.kind !== 'personal' && <label className="row"><input type="checkbox" checked={lPrivate} onChange={e => setLPrivate(e.target.checked)} /> Chỉ mình tôi xem</label>}
              <button type="submit">Thêm khoản vay</button>
            </form>
          </div>}
        </div>
      )}
    </>
  );
}
