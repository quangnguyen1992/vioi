'use client';
// Loan schedule calculator. The schedule is computed in the browser by @vioi/finance-core, the same integer-đồng
// code the API (POST /v1/calc/loan-schedule) and the signed-in console run, so the website never shows a number
// the app would not, and the result can follow every keystroke without a request (or a rate limit).
// Nothing typed here leaves the page.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { loanSchedule } from '@vioi/finance-core';
import { parseAmountInput, vnd } from '../../../../lib/format.ts';

type Method = 'equal-principal' | 'annuity';
type Row = { month: number; principal: number; interest: number; payment: number; balance: number };
type Result = { rows: Row[]; totalInterest: number; totalPayment: number; first: number; max: number };

const RATE = /^\d{1,3}([.,]\d{1,6})?$/;
const AMOUNTS: [string, string][] = [['500tr', '500 triệu'], ['1 tỷ', '1 tỷ'], ['2 tỷ', '2 tỷ'], ['3 tỷ', '3 tỷ']];
const TERMS = [10, 15, 20, 25];
const METHODS: [Method, string, string][] = [
  ['equal-principal', 'Gốc đều', 'lãi theo dư nợ giảm dần'],
  ['annuity', 'Trả đều', 'mỗi tháng một số tiền'],
];

const compute = (principal: number, rate: string, months: number, method: Method): Result | null => {
  try { return loanSchedule(principal, rate, months, method); } catch { return null; }
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Eases a figure from what is on screen to its new value, so a change reads as a change rather than a swap.
 *  Interrupting mid-way continues from the current figure. Off when the reader asks for less motion. */
function useRolling(target: number, ms = 560) {
  const [shown, setShown] = useState(target);
  const at = useRef(target);
  useEffect(() => {
    const from = at.current;
    if (from === target) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { at.current = target; setShown(target); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms), e = 1 - (1 - p) ** 4;
      at.current = Math.round(from + (target - from) * e);
      setShown(at.current);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return shown;
}

function Figure({ value, className }: { value: number; className?: string }) {
  return <span className={`num ${className ?? ''}`}><span aria-hidden="true">{vnd(useRolling(value))}</span><span className="sr-only">{vnd(value)}</span></span>;
}

/** Groups the months into years (or keeps months when the loan is two years or shorter) for the chart and table. */
function buckets(rows: Row[]) {
  const size = rows.length <= 24 ? 1 : 12;
  const out: { label: string; short: string; principal: number; interest: number; payment: number; balance: number; rows: Row[] }[] = [];
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size), n = i / size + 1;
    out.push({
      label: size === 1 ? `Tháng ${n}` : chunk.length < 12 ? `Năm ${n} (${chunk.length} tháng)` : `Năm ${n}`,
      short: String(n),
      principal: sum(chunk.map(r => r.principal)), interest: sum(chunk.map(r => r.interest)), payment: sum(chunk.map(r => r.payment)),
      balance: chunk[chunk.length - 1]!.balance, rows: chunk,
    });
  }
  return { size, list: out };
}

export function LoanCalculator() {
  const [principal, setPrincipal] = useState('1,5 tỷ'), [rate, setRate] = useState('9,5'), [years, setYears] = useState('20');
  const [method, setMethod] = useState<Method>('equal-principal');

  const amount = parseAmountInput(principal);
  const rateText = rate.trim().replace(',', '.');
  const rateOk = RATE.test(rate.trim()) && Number(rateText) <= 100;
  const months = /^\d{1,2}([.,]\d{1,2})?$/.test(years.trim()) ? Math.round(Number(years.trim().replace(',', '.')) * 12) : NaN;
  const termOk = Number.isInteger(months) && months >= 1 && months <= 600;

  // typing stays responsive on a 50-year annuity; the figures catch up a frame later
  // (a primitive key, so React can tell when nothing changed)
  const key = useDeferredValue(amount && rateOk && termOk ? `${amount}|${rateText}|${months}|${method}` : '');
  const calc = useMemo(() => {
    if (!key) return null;
    const [a, r, m, how] = key.split('|') as [string, string, string, Method];
    const result = compute(Number(a), r, Number(m), how);
    return result && { result, other: compute(Number(a), r, Number(m), how === 'annuity' ? 'equal-principal' : 'annuity'), method: how, months: Number(m) };
  }, [key]);
  const live = calc?.result ?? null;
  const kept = useRef<NonNullable<typeof calc> | null>(null);
  if (calc) kept.current = calc;
  const shown = kept.current;
  const stale = !live;

  return (
    <div className="wrap loan">
      <form className="loan-form rise" style={{ ['--d' as string]: 3 }} onSubmit={e => e.preventDefault()} aria-label="Thông tin khoản vay">
        <div className="field">
          <label htmlFor="ln-amount">Số tiền vay</label>
          <div className="affix"><input id="ln-amount" inputMode="decimal" value={principal} onChange={e => setPrincipal(e.target.value)} aria-describedby="ln-amount-hint" aria-invalid={!amount} autoComplete="off" /></div>
          <span id="ln-amount-hint" className={`hint num ${amount ? '' : 'bad'}`}>{amount ? vnd(amount) : 'Ví dụ 800tr hoặc 1,5 tỷ'}</span>
          <div className="chips" role="group" aria-label="Chọn nhanh số tiền vay">
            {AMOUNTS.map(([v, l]) => <button type="button" key={v} className="chip" aria-pressed={parseAmountInput(v) === amount} onClick={() => setPrincipal(v)}>{l}</button>)}
          </div>
        </div>

        <div className="field">
          <label htmlFor="ln-rate">Lãi suất</label>
          <div className="affix"><input id="ln-rate" inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} aria-invalid={!rateOk} aria-describedby={rateOk ? undefined : 'ln-rate-err'} autoComplete="off" /><span aria-hidden="true">%/năm</span></div>
          <input type="range" className="slider" min={0} max={20} step={0.1} aria-label="Kéo để chỉnh lãi suất"
            value={rateOk ? Math.min(Number(rateText), 20) : 0} style={{ ['--p' as string]: `${(rateOk ? Math.min(Number(rateText), 20) : 0) * 5}%` }}
            onChange={e => setRate(String(Number(e.target.value)).replace('.', ','))} />
          {!rateOk && <span id="ln-rate-err" className="hint bad">Nhập lãi suất từ 0 đến 100, ví dụ 9,5</span>}
        </div>

        <div className="field">
          <label htmlFor="ln-years">Thời hạn</label>
          <div className="affix"><input id="ln-years" inputMode="decimal" value={years} onChange={e => setYears(e.target.value)} aria-invalid={!termOk} aria-describedby={termOk ? undefined : 'ln-years-err'} autoComplete="off" /><span aria-hidden="true">năm</span></div>
          <div className="chips" role="group" aria-label="Chọn nhanh thời hạn">
            {TERMS.map(t => <button type="button" key={t} className="chip" aria-pressed={months === t * 12} onClick={() => setYears(String(t))}>{t} năm</button>)}
          </div>
          {!termOk && <span id="ln-years-err" className="hint bad">Thời hạn từ 1 tháng đến 50 năm</span>}
        </div>

        <fieldset className="field">
          <legend>Cách trả</legend>
          <div className="lo-seg" data-v={method === 'annuity' ? 1 : 0}>
            <span className="lo-seg-thumb" aria-hidden="true" />
            {METHODS.map(([v, t, d]) => (
              <label key={v} className="lo-seg-opt">
                <input type="radio" name="ln-method" value={v} checked={method === v} onChange={() => setMethod(v)} />
                <strong>{t}</strong><small>{d}</small>
              </label>
            ))}
          </div>
        </fieldset>

        <p className="fine">Ước tính với lãi suất cố định trong suốt thời hạn, chưa gồm phí và bảo hiểm. Không phải tư vấn vay.</p>
      </form>

      <div className="loan-out rise" style={{ ['--d' as string]: 4 }} data-stale={stale || undefined}>
        <p className="sr-only" role="status">{live
          ? `Tháng đầu trả ${vnd(live.first)}, tổng tiền lãi ${vnd(live.totalInterest)}, tổng phải trả ${vnd(live.totalPayment)}.`
          : 'Số liệu chưa hợp lệ, kết quả bên dưới là của lần nhập trước.'}</p>
        {shown && stale && <p className="lo-stale">Kết quả cho số liệu trước đó. Sửa ô báo lỗi để tính lại.</p>}
        {shown ? <Outcome {...shown} /> : <p className="muted">Nhập số tiền vay, lãi suất và thời hạn để xem lịch trả nợ.</p>}
      </div>
    </div>
  );
}

function Outcome({ result, other, method, months }: { result: Result; other: Result | null; method: Method; months: number }) {
  const last = result.rows[result.rows.length - 1]!;
  const principalTotal = result.totalPayment - result.totalInterest;
  const interestShare = result.totalPayment ? result.totalInterest / result.totalPayment : 0;
  const { size, list } = useMemo(() => buckets(result.rows), [result]);
  const peak = Math.max(...list.map(b => b.payment), 1);
  const [pick, setPick] = useState(0);
  const at = list[Math.min(pick, list.length - 1)]!;

  const diff = other ? other.totalInterest - result.totalInterest : 0;
  const compare = !other || diff === 0 ? null : method === 'equal-principal'
    ? <>Nếu chọn trả góp đều hằng tháng, tổng lãi là <b className="num">{vnd(other.totalInterest)}</b>, nhiều hơn <b className="num">{vnd(diff)}</b>, đổi lại tháng đầu chỉ phải trả <b className="num">{vnd(other.first)}</b>.</>
    : <>Nếu chọn trả gốc đều, tổng lãi là <b className="num">{vnd(other.totalInterest)}</b>, ít hơn <b className="num">{vnd(-diff)}</b>, nhưng tháng đầu phải trả <b className="num">{vnd(other.first)}</b>.</>;

  return (
    <>
      <div className="lo-head">
        <small>Tháng đầu trả</small>
        <Figure value={result.first} className="lo-big" />
        <p className="muted">{method === 'equal-principal'
          ? <>rồi giảm dần, còn <span className="num">{vnd(last.payment)}</span> ở tháng thứ {months}</>
          : <>mỗi tháng gần như bằng nhau, trong {months} tháng</>}</p>
      </div>

      <div className="lo-split">
        <div className="lo-bar" aria-hidden="true"><i style={{ width: `${(1 - interestShare) * 100}%` }} /><i style={{ width: `${interestShare * 100}%` }} /></div>
        <dl>
          <div><dt><i className="k-p" aria-hidden="true" />Tiền gốc</dt><dd><Figure value={principalTotal} /></dd></div>
          <div><dt><i className="k-i" aria-hidden="true" />Tổng tiền lãi</dt><dd><Figure value={result.totalInterest} /></dd></div>
          <div><dt>Tổng phải trả</dt><dd><Figure value={result.totalPayment} className="strong" /></dd></div>
        </dl>
      </div>

      <figure className="lo-chart">
        <figcaption>
          <span>{size === 1 ? 'Gốc và lãi từng tháng' : 'Gốc và lãi từng năm'}</span>
          <span className="readout num" aria-live="off">{at.label} · gốc {vnd(at.principal)} · lãi {vnd(at.interest)} · còn nợ {vnd(at.balance)}</span>
        </figcaption>
        <div className="cols" style={{ ['--n' as string]: list.length }}>
          {list.map((b, i) => (
            <button type="button" key={i} className="col" aria-current={i === pick || undefined} aria-label={`${b.label}: gốc ${vnd(b.principal)}, lãi ${vnd(b.interest)}, còn nợ ${vnd(b.balance)}`}
              onMouseEnter={() => setPick(i)} onFocus={() => setPick(i)} onClick={() => setPick(i)} style={{ ['--i' as string]: i }}>
              <span className="stack" style={{ height: `${(b.payment / peak) * 100}%` }}>
                <span className="s-i" style={{ flexGrow: b.interest }} /><span className="s-p" style={{ flexGrow: b.principal }} />
              </span>
            </button>
          ))}
        </div>
        <div className="axis num" aria-hidden="true"><span>{list[0]!.short}</span><span>{list[Math.floor((list.length - 1) / 2)]!.short}</span><span>{list[list.length - 1]!.short}</span></div>
      </figure>

      {compare && <p className="lo-compare">{compare}</p>}

      <YearTable list={list} size={size} />
    </>
  );
}

function YearTable({ list, size }: { list: ReturnType<typeof buckets>['list']; size: number }) {
  const [open, setOpen] = useState<number | null>(null);
  if (size === 1) return (
    <div className="lo-table"><table className="tbl">
      <thead><tr><th scope="col">Tháng</th><th scope="col">Gốc</th><th scope="col">Lãi</th><th scope="col">Phải trả</th><th scope="col">Còn nợ</th></tr></thead>
      <tbody>{list[0] && list.flatMap(b => b.rows).map(r => <tr key={r.month}><td>{r.month}</td><td>{vnd(r.principal)}</td><td>{vnd(r.interest)}</td><td>{vnd(r.payment)}</td><td>{vnd(r.balance)}</td></tr>)}</tbody>
    </table></div>
  );
  return (
    <div className="lo-table">
      <table className="tbl">
        <caption>Lịch trả nợ theo năm. Bấm vào một năm để xem từng tháng.</caption>
        <thead><tr><th scope="col">Năm</th><th scope="col">Gốc</th><th scope="col">Lãi</th><th scope="col">Phải trả</th><th scope="col">Còn nợ cuối kỳ</th></tr></thead>
        {list.map((b, i) => (
          <tbody key={i} data-open={open === i || undefined}>
            <tr className="yr">
              <th scope="row"><button type="button" className="yr-btn" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>{b.label}</button></th>
              <td>{vnd(b.principal)}</td><td>{vnd(b.interest)}</td><td>{vnd(b.payment)}</td><td>{vnd(b.balance)}</td>
            </tr>
            {open === i && b.rows.map((r, j) => (
              <tr key={r.month} className="mo" style={{ ['--j' as string]: j }}><td>Tháng {r.month}</td><td>{vnd(r.principal)}</td><td>{vnd(r.interest)}</td><td>{vnd(r.payment)}</td><td>{vnd(r.balance)}</td></tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
