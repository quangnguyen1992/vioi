'use client';
// Loan schedule calculator. The math runs on the API (finance-core, integer đồng, POST /v1/calc/loan-schedule),
// the same code the signed-in console uses, so the website never shows a number the app would not.
import { useState } from 'react';
import { api, ApiFailure, type Schedule } from '../../../../lib/api.ts';
import { parseAmountInput, vnd } from '../../../../lib/format.ts';

const RATE = /^\d{1,3}([.,]\d{1,6})?$/;

export function LoanCalculator() {
  const [principal, setPrincipal] = useState('1,5 tỷ'), [rate, setRate] = useState('9,5'), [years, setYears] = useState('20');
  const [method, setMethod] = useState<'annuity' | 'equal-principal'>('equal-principal');
  const [result, setResult] = useState<Schedule | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const amount = parseAmountInput(principal);
  const months = Math.round(Number(years.replace(',', '.')) * 12);
  const rateOk = RATE.test(rate.trim()) && Number(rate.replace(',', '.')) <= 100;
  const valid = !!amount && rateOk && Number.isInteger(months) && months >= 1 && months <= 600;

  const run = async (e: React.FormEvent) => {
    e.preventDefault(); if (!valid) return;
    setBusy(true); setError(null);
    try {
      setResult(await api<Schedule>('/v1/calc/loan-schedule', { method: 'POST', body: { principal: amount, rate: rate.trim().replace(',', '.'), months, method } }));
    } catch (err) { setError(err instanceof ApiFailure ? err.message : 'Không tính được lúc này. Bạn thử lại sau nhé.'); setResult(null); }
    finally { setBusy(false); }
  };

  return (
    <div className="calc">
      <form onSubmit={run} aria-label="Thông tin khoản vay">
        <label>Số tiền vay<input inputMode="decimal" value={principal} onChange={e => setPrincipal(e.target.value)} aria-describedby="p-hint" required />
          <span id="p-hint" className={amount ? 'muted' : 'neg'}>{amount ? vnd(amount) : 'Ví dụ 800tr hoặc 1,5 tỷ'}</span></label>
        <label>Lãi suất mỗi năm (%)<input inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} required aria-invalid={!rateOk} /></label>
        <label>Thời hạn vay (năm)<input inputMode="decimal" value={years} onChange={e => setYears(e.target.value)} required aria-invalid={!(months >= 1 && months <= 600)} /></label>
        <label>Cách trả<select value={method} onChange={e => setMethod(e.target.value as typeof method)}>
          <option value="equal-principal">Gốc đều, lãi theo dư nợ giảm dần</option>
          <option value="annuity">Trả đều mỗi tháng (gốc + lãi)</option></select></label>
        <div><button disabled={busy || !valid}>{busy ? 'Đang tính…' : 'Tính lịch trả nợ'}</button></div>
        <p className="muted" style={{ fontSize: 14, margin: 0 }}>Ước tính với lãi suất cố định trong suốt thời hạn, chưa gồm phí và bảo hiểm. Không phải tư vấn vay.</p>
      </form>
      <div aria-live="polite">
        {error && <p role="alert" className="alert">{error}</p>}
        {!result ? <p className="muted">Nhập thông tin rồi bấm Tính để xem lịch trả nợ.</p> : (
          <>
            <div className="figures">
              <div><small>Tháng đầu trả</small><strong>{vnd(result.first)}</strong></div>
              <div><small>Tổng tiền lãi</small><strong>{vnd(result.totalInterest)}</strong></div>
              <div><small>Tổng phải trả</small><strong>{vnd(result.totalPayment)}</strong></div>
            </div>
            <div className="scroll" tabIndex={0} aria-label="Lịch trả nợ từng tháng">
              <table className="tbl">
                <thead><tr><th scope="col">Tháng</th><th scope="col">Gốc</th><th scope="col">Lãi</th><th scope="col">Phải trả</th><th scope="col">Dư nợ còn</th></tr></thead>
                <tbody>{result.rows.map(r => <tr key={r.month}><td>{r.month}</td><td>{vnd(r.principal)}</td><td>{vnd(r.interest)}</td><td>{vnd(r.payment)}</td><td>{vnd(r.balance)}</td></tr>)}</tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
