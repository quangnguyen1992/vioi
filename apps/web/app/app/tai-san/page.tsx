'use client';
// Tài sản & khoản vay (kit M05): net worth hero, owned assets grouped by kind, watched assets kept apart, loans with
// their schedule. Unknown values are listed as missing, never as zero. Totals come from the API; group totals use the
// same finance-core netWorth in the browser, so every figure is exact integer đồng.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { netWorth } from '@vioi/finance-core';
import { api, type Asset, type Assets, type Loan, type Schedule } from '../../../lib/api.ts';
import { parseAmountInput, today, vnd } from '../../../lib/format.ts';
import { useHousehold } from '../../../lib/household.tsx';
import { useScrollToHash } from '../hash.ts';
import { percentInput } from '../../../lib/invite.ts';
import { Icon, type Glyph } from '../icons.tsx';

const KINDS: [kind: string, label: string, icon: Glyph, tone: string][] = [
  ['property', 'Bất động sản', 'home', 'lime'], ['vehicle', 'Xe', 'car', 'sky'], ['deposit', 'Tiền gửi', 'landmark', 'butter'],
  ['gold', 'Vàng', 'layers', 'peach'], ['securities', 'Chứng khoán', 'chart', 'lavender'], ['other', 'Khác', 'wallet', 'sage']];
const KIND: Record<string, string> = Object.fromEntries(KINDS.map(([k, l]) => [k, l]));
/** Owned share of a group's known values (null if a value is out of range), plus how many have no value yet. */
const groupTotal = (items: Asset[]) => { try { return netWorth(items, []); } catch { return null; } };

export default function AssetsPage() {
  const { hid, hidden, setHidden, household } = useHousehold();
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
  const owned = d?.assets.filter(a => a.status === 'owned') ?? [], watched = d?.assets.filter(a => a.status !== 'owned') ?? [];
  const groups = KINDS.map(([kind, label, icon, tone]) => ({ kind, label, icon, tone, items: owned.filter(a => a.kind === kind) }))
    .filter(g => g.items.length > 0).map(g => ({ ...g, total: groupTotal(g.items) }));
  const assetList = (items: Asset[]) => (
    <ul className="list">{items.map(a => (
      <li key={a.id}>
        <span>{a.name}{a.status !== 'owned' && <span className="tag">{KIND[a.kind]}</span>}{a.private && <span className="tag">Riêng</span>}
          {a.ownership !== '100' && <span className="tag">Sở hữu {a.ownership.replace('.', ',')}%</span>}</span>
        <span className="row"><span className="num">{m(a.value)}</span>
          {!readOnly && <button className="ghost" aria-label={`Xóa ${a.name}`} onClick={() => confirm(`Xóa “${a.name}”?`) && run(() => api(`/v1/households/${hid}/assets/${a.id}`, { method: 'DELETE' }), 'Đã xóa.')}>Xóa</button>}</span>
      </li>))}</ul>);

  return (
    <>
      <h1>Tài sản và khoản vay</h1>
      <p className="muted">Bạn tự nhập giá trị; Vioi không định giá hộ. Mục chưa có giá trị được ghi riêng, không tính là 0.</p>
      {error && <p role="alert" className="alert">{error}{!d && <> <button type="button" className="ghost" onClick={() => { setError(null); void load(); }}>Thử lại</button></>}</p>}
      {ok && <p role="status" className="note">{ok}</p>}
      {!d ? (!error && <div className="ov-skeleton" aria-busy="true" aria-label="Đang tải"><div className="card month" /><div className="card" /></div>) : (
        <div className="grid" style={{ gridTemplateColumns: '1fr' }}>
          {!d.netWorth ? <p role="status" className="note">Tổng quá lớn để tính chính xác. Vui lòng kiểm tra lại các giá trị đã nhập.</p> : <>
            <section className="card month ov-hero" aria-label="Tài sản ròng">
              <button type="button" className="ov-eye" onClick={() => setHidden(!hidden)} aria-label={hidden ? 'Hiện số tiền' : 'Ẩn số tiền'} title={hidden ? 'Hiện số tiền' : 'Ẩn số tiền'}>
                <Icon name={hidden ? 'eye' : 'eyeOff'} size={20} /></button>
              <div className="ov-figures">
                <div className="stat lead"><div className="label">Tài sản ròng ước tính</div><div className={`value ${d.netWorth.net < 0 ? 'neg' : ''}`}>{vnd(d.netWorth.net, { hidden })}</div></div>
                <p className="ov-left">{d.netWorth.missing > 0 ? `${d.netWorth.missing} mục chưa có giá trị nên chưa được tính.` : 'Theo phần sở hữu của bạn, trừ dư nợ đã nhập.'}</p>
              </div>
              <Mix groups={groups} gross={d.netWorth.gross} />
            </section>
            <div className="ov-kpis ts-kpis">
              <div className="card ov-kpi"><span className="label">Tổng tài sản</span><strong className="num">{vnd(d.netWorth.gross, { hidden })}</strong><span className="muted small">{owned.length} mục đang sở hữu</span></div>
              <div className="card ov-kpi"><span className="label">Tổng nợ</span><strong className="num">{vnd(d.netWorth.debt, { hidden })}</strong><span className="muted small">{d.loans.length} khoản vay</span></div>
            </div>
          </>}
          <section className="card" aria-labelledby="as-h">
            <h2 id="as-h">Bạn đang sở hữu</h2>
            {groups.length === 0 ? <p className="muted">Chưa có tài sản nào.{!readOnly && ' Thêm tài sản như nhà, xe hay sổ tiết kiệm ở cuối trang để theo dõi tài sản ròng.'}</p> : groups.map(g => (
              <div key={g.kind} className="ts-group">
                <div className="ts-ghead"><span className={`tile ${g.tone}`}><Icon name={g.icon} size={20} /></span>
                  <span><strong>{g.label}</strong><br /><span className="muted small">{g.items.length} mục{g.total && g.total.missing > 0 ? ` · ${g.total.missing} chưa có giá trị` : ''}</span></span>
                  <span className="num">{!g.total ? '—' : g.total.missing === g.items.length ? 'Chưa có giá trị' : vnd(g.total.gross, { hidden })}</span></div>
                {assetList(g.items)}
              </div>))}
          </section>
          {watched.length > 0 && <section className="card" aria-labelledby="wt-h">
            <h2 id="wt-h">Đang theo dõi</h2>
            <p className="muted small">Tài sản bạn đang để ý, chưa sở hữu. Không tính vào tài sản ròng.</p>
            {assetList(watched)}
          </section>}
          <section id="khoan-vay" className="card" aria-labelledby="ln-h">
            <h2 id="ln-h">Khoản vay</h2>
            {d.loans.length === 0 ? <p className="muted">Chưa có khoản vay nào.</p> : (
              <ul className="list">{d.loans.map(l => (
                <li key={l.id}>
                  <span>{l.name}{l.private && <span className="tag">Riêng</span>}<br /><span className="muted" style={{ fontSize: 13 }}>{vnd(l.principal, { hidden })} · {l.rate.replace('.', ',')}%/năm · {l.months} tháng</span></span>
                  <span className="row"><span className="num">{l.balance == null ? 'Chưa có dư nợ' : vnd(l.balance, { hidden })}</span>
                    <button className="ghost" onClick={() => showSchedule(l)}>Lịch trả</button>
                    {!readOnly && <button className="ghost" aria-label={`Xóa ${l.name}`} onClick={() => confirm(`Xóa “${l.name}”?`) && run(() => api(`/v1/households/${hid}/loans/${l.id}`, { method: 'DELETE' }), 'Đã xóa.')}>Xóa</button>}</span>
                </li>))}</ul>
            )}
            <Link className="ov-more" href="/app/tai-san/kha-nang-mua">Tính khả năng mua nhà & vay<Icon name="chevronRight" size={16} /></Link>
          </section>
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
              <label>Thời hạn vay (tháng)<input inputMode="numeric" required value={lMonths} onChange={e => setLMonths(e.target.value)} /></label>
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

/** Share of owned value by kind: a bar with the same figures as a text list beside it (percentages only, so it is
 *  safe to show while amounts are hidden). Groups with no known value are left out. */
function Mix({ groups, gross }: { groups: { kind: string; label: string; tone: string; total: { gross: number } | null }[]; gross: number }) {
  const parts = groups.filter(g => g.total && g.total.gross > 0).map(g => ({ ...g, pct: g.total!.gross / gross * 100 }));
  if (gross <= 0 || parts.length === 0) return <p className="ts-mix-empty">Khi bạn nhập giá trị tài sản, phần chia theo loại sẽ hiện ở đây.</p>;
  return <figure className="ts-mix">
    <figcaption className="label">Cơ cấu tài sản</figcaption>
    <div className="ts-bar" aria-hidden="true">{parts.map(p => <span key={p.kind} className={`tile ${p.tone}`} style={{ width: `${p.pct}%` }} />)}</div>
    <ul>{parts.map(p => <li key={p.kind}><span className={`tile ${p.tone}`} aria-hidden="true" />{p.label}<span className="num">{p.pct < 1 ? '<1' : Math.round(p.pct)}%</span></li>)}</ul>
  </figure>;
}
