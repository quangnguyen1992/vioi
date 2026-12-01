'use client';
// Tỷ giá and Đối soát. Rates are typed by the household (there is no market feed); Vioi also remembers the
// last rate used in a transaction. Reconciling compares a wallet's book balance at a date with the bank or
// card statement; an optional adjustment entry closes the gap exactly (the database checks it).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, newKey, type Account, type FxInfo, type Reconcile } from '../../../lib/api.ts';
import { dateLabel, today } from '../../../lib/format.ts';
import { BASE, expOf, money, nameOf, parseMinor, parseRate, rateLabel } from '../../../lib/fx.ts';
import { Icon } from '../icons.tsx';

const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function TyGia({ base, fx, accounts, reload, say, fail }: {
  base: string; fx: FxInfo | null; accounts: Account[]; reload: () => Promise<void>; say: (m: string) => void; fail: (e: unknown) => void;
}) {
  const inUse = useMemo(() => {
    const s = new Set(accounts.filter(a => (a.type === 'asset' || a.type === 'liability') && a.currency !== BASE).map(a => a.currency));
    for (const r of fx?.rates ?? []) s.add(r.currency);
    return [...s].sort();
  }, [accounts, fx]);
  const [cur, setCur] = useState(''), [rateIn, setRateIn] = useState(''), [asOf, setAsOf] = useState(today()), [busy, setBusy] = useState(false);
  const code = cur || inUse[0] || 'USD', rate = parseRate(rateIn);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rate) return;
    setBusy(true);
    try {
      await api(`${base}/fx/rates`, { method: 'PUT', body: { currency: code, rate, asOf } });
      say(`Đã lưu tỷ giá 1 ${code} = ${rateLabel(rate)} ₫ ngày ${dm(asOf)}.`); setRateIn(''); await reload();
    } catch (err) { fail(err); } finally { setBusy(false); }
  };
  return <section className="card" aria-labelledby="fx-h">
    <h2 id="fx-h">Tỷ giá</h2>
    <p className="muted small">Vioi quy đổi ví ngoại tệ sang đồng theo tỷ giá bạn nhập hoặc tỷ giá dùng gần nhất. Vioi không tự lấy tỷ giá thị trường.</p>
    {inUse.length === 0 ? <p className="muted">Chưa có ví ngoại tệ. Bạn thêm ví và chọn loại tiền ở mục Ví và danh mục.</p> :
      <ul className="fx-rates">{inUse.map(c => {
        const r = fx?.rates.find(x => x.currency === c);
        return <li key={c}><span className="cur-tag">{c}</span><span className="grow">{nameOf(c)}</span>
          {r ? <><span className="num">{rateLabel(r.rate)} ₫</span><span className="muted small">{r.source === 'typed' ? 'Bạn nhập' : 'Dùng lần trước'} {dm(r.asOf)}</span></>
            : <span className="muted small">Chưa có tỷ giá</span>}</li>;
      })}</ul>}
    <form className="fx-form" onSubmit={save}>
      <label>Loại tiền<select value={code} onChange={e => setCur(e.target.value)}>
        {(fx?.currencies ?? []).filter(c => c.code !== BASE).map(c => <option key={c.code} value={c.code}>{c.code} · {nameOf(c.code)}</option>)}</select></label>
      <label>1 {code} bằng (₫)<input inputMode="decimal" required value={rateIn} onChange={e => setRateIn(e.target.value)} placeholder="25.400" aria-invalid={!!rateIn && !rate} /></label>
      <label>Ngày<input type="date" required value={asOf} max={today()} onChange={e => e.target.value && setAsOf(e.target.value)} /></label>
      <button className="ghost" disabled={!rate || busy}><Icon name="check" size={16} />Lưu tỷ giá</button>
    </form>
  </section>;
}

export function DoiSoat({ base, accounts, hidden, reload, say, fail }: {
  base: string; accounts: Account[]; hidden: boolean; reload: () => Promise<void>; say: (m: string) => void; fail: (e: unknown) => void;
}) {
  const wallets = useMemo(() => accounts.filter(a => (a.type === 'asset' || a.type === 'liability') && !a.system_key), [accounts]);
  const [id, setId] = useState(''), [asOf, setAsOf] = useState(today()), [stmt, setStmt] = useState('');
  const [data, setData] = useState<Reconcile | null>(null), [busy, setBusy] = useState(false), [key, setKey] = useState(newKey), [all, setAll] = useState(false);
  const acct = wallets.find(w => w.id === id) ?? wallets[0];
  const cur = acct?.currency ?? BASE;
  const load = useCallback(async () => {
    if (!acct) return;
    try { setData(await api<Reconcile>(`${base}/accounts/${acct.id}/reconcile?asOf=${asOf}`)); } catch (e) { setData(null); fail(e); }
  }, [base, acct, asOf, fail]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setKey(newKey()); }, [acct?.id, asOf, stmt]);    // any change is a new request

  const statement = parseMinor(stmt, cur);
  const fresh = data && data.account.id === acct?.id && data.asOf === asOf ? data : null;
  const diff = fresh && statement !== null ? statement - fresh.book : null;
  const owed = acct?.type === 'liability';
  const save = async (adjust: boolean) => {
    if (!acct || statement === null) return;
    setBusy(true);
    try {
      const r = await api<{ difference: number; adjustmentEntryId: string | null }>(`${base}/accounts/${acct.id}/reconcile`, { method: 'POST', body: { asOf, statement, adjust: adjust || undefined, idempotencyKey: key } });
      say(r.difference === 0 ? `${acct.name} khớp sao kê ngày ${dm(asOf)}.` : r.adjustmentEntryId ? `Đã ghi khoản điều chỉnh số dư ${money(r.difference, cur, { sign: true })} cho ${acct.name}.` : `Đã lưu đối soát, còn lệch ${money(r.difference, cur, { sign: true })}.`);
      setStmt(''); setKey(newKey()); await reload(); await load();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  if (wallets.length === 0) return null;
  return <section className="card recon" aria-labelledby="rc-h">
    <h2 id="rc-h">Đối soát với sao kê</h2>
    <p className="muted small">Nhập số dư trên sao kê ngân hàng hoặc thẻ. Vioi so sánh với số dư trong sổ, liệt kê các giao dịch kể từ lần đối chiếu gần nhất và chỉ ghi khoản điều chỉnh số dư khi bạn chọn.</p>
    <div className="recon-form">
      <label>Ví hoặc thẻ<select value={acct?.id ?? ''} onChange={e => { setId(e.target.value); setStmt(''); }}>
        {wallets.map(w => <option key={w.id} value={w.id}>{w.name}{w.currency !== BASE ? ` · ${w.currency}` : ''}</option>)}</select></label>
      <label>Ngày sao kê<input type="date" required value={asOf} max={today()} onChange={e => e.target.value && setAsOf(e.target.value)} /></label>
      <label className="wide">{owed ? 'Dư nợ trên sao kê' : 'Số dư trên sao kê'} ({cur === BASE ? '₫' : cur})
        <input inputMode="decimal" value={stmt} onChange={e => setStmt(e.target.value)} placeholder={expOf(cur) ? '1.250,50' : '12.500.000'} aria-invalid={!!stmt && statement === null} /></label>
    </div>
    {fresh && <dl className="recon-sum">
      <div><dt>Theo sổ Vioi</dt><dd className="num">{money(fresh.book, cur, { hidden })}</dd></div>
      <div><dt>Theo sao kê</dt><dd className="num">{statement === null ? '—' : money(statement, cur, { hidden })}</dd></div>
      <div><dt>Chênh lệch</dt><dd className={`num ${diff === 0 ? 'pos' : diff ? 'neg-ink' : 'muted'}`}>{diff === null ? '—' : diff === 0 ? 'Khớp' : money(diff, cur, { hidden, sign: true })}</dd></div>
    </dl>}
    <div className="row" style={{ marginTop: 16 }}>
      <button className="ghost" disabled={statement === null || !fresh || busy} onClick={() => save(false)}>{diff === 0 ? 'Đánh dấu đã khớp' : 'Lưu, chưa điều chỉnh'}</button>
      {diff !== null && diff !== 0 && <button disabled={busy} onClick={() => save(true)}>Ghi điều chỉnh {money(diff, cur, { hidden, sign: true })}</button>}
    </div>
    {fresh && <>
      <h3 className="recon-h">{fresh.since ? `Giao dịch từ sau ${dm(fresh.since)}` : 'Giao dịch đến ngày sao kê'}<span className="muted small"> · {fresh.movements.length}{fresh.truncated ? '+' : ''}</span></h3>
      {fresh.movements.length === 0 ? <p className="muted small">Không có giao dịch nào trong khoảng này.</p> :
        <><ul className="recon-moves">{(all ? fresh.movements : fresh.movements.slice(0, 8)).map(m => <li key={m.entryId}>
          <span className="muted small num">{dateLabel(m.occurredOn)}</span><span className="grow">{m.memo || '—'}</span>
          <span className={`num ${m.amount < 0 ? 'neg-ink' : 'pos'}`}>{money(m.amount, cur, { hidden, sign: true })}</span></li>)}</ul>
        {fresh.movements.length > 8 && <button type="button" className="ghost small-btn" onClick={() => setAll(v => !v)}>{all ? 'Thu gọn' : `Xem tất cả ${fresh.movements.length}`}</button>}</>}
      {fresh.history.length > 0 && <>
        <h3 className="recon-h">Các lần đối chiếu trước</h3>
        <ul className="recon-moves">{fresh.history.map(h => <li key={h.id}>
          <span className="muted small num">{dm(h.asOf)}</span>
          <span className="grow">{h.statement === h.book ? 'Khớp' : h.adjusted ? 'Đã điều chỉnh' : 'Còn lệch'}</span>
          <span className="num">{money(h.statement, cur, { hidden })}</span></li>)}</ul></>}
    </>}
    {!fresh && <p className="muted small">Đang tải số dư…</p>}
  </section>;
}
