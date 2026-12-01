'use client';
// Khả năng mua & vay (kit M09): what a home loan would cost each month and what is left, computed in the browser by
// finance-core's affordability() (the same integer math as POST /v1/calc/affordability). Nothing typed here is sent or
// stored. It is a cash-flow estimate, never a credit decision.
import { useMemo, useState } from 'react';
import { affordability } from '@vioi/finance-core';
import { parseAmountInput, vnd } from '../../../../lib/format.ts';
import { percentInput } from '../../../../lib/invite.ts';
import { useHousehold } from '../../../../lib/household.tsx';
import { Icon } from '../../icons.tsx';
import Link from 'next/link';

const STATUS = {
  'cashflow-possible': ['Dòng tiền có vẻ đáp ứng được', 'Tiền trả nợ chiếm dưới 35% thu nhập và vẫn còn dư khi lãi tăng 3 điểm.'],
  caution: ['Cần cân nhắc thêm', 'Tiền trả nợ chiếm 35–50% thu nhập. Bạn có thể cân nhắc kéo dài thời hạn vay, tăng tiền trả trước hoặc chọn mức giá thấp hơn.'],
  pressure: ['Dòng tiền có thể bị căng', 'Với các con số này, dòng tiền hằng tháng có thể bị âm hoặc trả nợ vượt nửa thu nhập. Điều chỉnh một chút là kết quả sẽ khác.'],
} as const;

export default function Affordability() {
  const { hidden } = useHousehold();
  const [f, setF] = useState({ price: '', cash: '', reserve: '', feePct: '0', rate: '', years: '20', income: '', living: '', other: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  // optional fields: blank or a typed 0 mean zero (parseAmountInput only accepts positive amounts)
  const amt = (v: string, optional = false) => (optional && /^\s*0*\s*$/.test(v) ? 0 : parseAmountInput(v));

  const out = useMemo(() => {
    const price = amt(f.price), cash = amt(f.cash, true), reserve = amt(f.reserve, true), income = amt(f.income);
    const living = amt(f.living, true), other = amt(f.other, true), rate = percentInput(f.rate), feePct = percentInput(f.feePct || '0');
    const years = /^\d{1,2}$/.test(f.years.trim()) ? Number(f.years) : NaN;
    if (!f.price.trim() || !f.income.trim() || !f.rate.trim()) return null;   // not filled in yet
    if (price == null || income == null || rate == null || cash == null || reserve == null || living == null || other == null || feePct == null || !Number.isInteger(years) || years < 1 || years > 50)
      return { error: 'Một vài ô chưa đúng định dạng. Số tiền có thể gõ 2,5 tỷ hoặc 800tr; lãi suất như 9,5; thời hạn từ 1 đến 50 năm.' };
    try { return { r: affordability({ price, cash, reserve, income, living, other, feePct, rate, months: years * 12 }) }; }
    catch (e) { return { error: (e as Error).message }; }
  }, [f]);

  const m = (n: number) => vnd(n, { hidden });
  const r = out && 'r' in out ? out.r : null;
  return (
    <>
      <Link className="ov-more" href="/app/tai-san"><Icon name="chevronLeft" size={16} />Tài sản & khoản vay</Link>
      <h1>Khả năng mua và vay</h1>
      <p className="muted">Ước tính dòng tiền khi vay mua nhà, trả đều hằng tháng. Những gì bạn gõ chỉ nằm trên máy này, không được gửi đi hay lưu lại.</p>
      <div className="grid ka">
        <form className="card grid" style={{ gridTemplateColumns: '1fr' }} onSubmit={e => e.preventDefault()} aria-labelledby="ka-f">
          <h2 id="ka-f">Thông tin của bạn</h2>
          <label>Giá nhà (₫)<input inputMode="decimal" required value={f.price} onChange={set('price')} placeholder="3 tỷ" /></label>
          <label>Tiền mặt sẵn có (₫)<input inputMode="decimal" value={f.cash} onChange={set('cash')} placeholder="1 tỷ" /></label>
          <label>Giữ lại làm dự phòng (₫)<input inputMode="decimal" value={f.reserve} onChange={set('reserve')} placeholder="100tr" /></label>
          <label>Thuế, phí khi mua (% giá nhà)<input inputMode="decimal" value={f.feePct} onChange={set('feePct')} /></label>
          <label>Lãi suất/năm (%)<input inputMode="decimal" required value={f.rate} onChange={set('rate')} placeholder="9,5" /></label>
          <label>Thời hạn vay (năm)<input inputMode="numeric" required value={f.years} onChange={set('years')} /></label>
          <label>Thu nhập/tháng của cả nhà (₫)<input inputMode="decimal" required value={f.income} onChange={set('income')} placeholder="40tr" /></label>
          <label>Sinh hoạt/tháng (₫)<input inputMode="decimal" value={f.living} onChange={set('living')} placeholder="15tr" /></label>
          <label>Trả nợ khác/tháng (₫)<input inputMode="decimal" value={f.other} onChange={set('other')} placeholder="0" /></label>
        </form>

        <div className="grid" style={{ gridTemplateColumns: '1fr', alignContent: 'start' }} aria-live="polite">
          {!out ? <section className="card"><h2>Kết quả</h2><p className="muted">Nhập giá nhà, lãi suất và thu nhập để xem số tiền trả mỗi tháng.</p></section>
            : 'error' in out ? <p role="alert" className="alert">{out.error}</p>
            : r && <>
              <section className="card month" aria-label="Trả góp dự kiến">
                <div className="stat lead"><div className="label">Trả góp dự kiến/tháng</div><div className="value">{m(r.monthly)}</div></div>
                <p className="ov-left">Vay {m(r.principal)} trong {Number(f.years)} năm · trả trước {m(r.down)}{r.fees > 0 ? ` · thuế phí ${m(r.fees)}` : ''}</p>
              </section>
              {r.shortfall > 0 && <p role="status" className="alert">Tiền mặt chưa đủ cho dự phòng và thuế phí: còn thiếu {m(r.shortfall)}.</p>}
              <div className="ov-kpis ts-kpis">
                <div className="card ov-kpi"><span className="label">Còn lại/tháng</span><strong className={`num${r.remaining < 0 ? ' neg' : ''}`}>{vnd(r.remaining, { hidden, sign: true })}</strong><span className="muted small">sau sinh hoạt và trả nợ</span></div>
                <div className="card ov-kpi"><span className="label">Tỷ lệ trả nợ</span><strong className="num">{(Math.round(r.dti * 1000) / 10).toLocaleString('vi-VN')}%</strong><span className="muted small">trên thu nhập</span></div>
              </div>
              <section className="card ka-stress" aria-labelledby="ka-s">
                <h2 id="ka-s">Nếu lãi tăng thêm 3 điểm</h2>
                <p>Trả mỗi tháng khoảng <strong className="num">{m(r.stressed)}</strong>, còn lại <strong className={`num${r.stressRemaining < 0 ? ' neg' : ''}`}>{vnd(r.stressRemaining, { hidden, sign: true })}</strong>.</p>
                <p className="small">Chưa gồm chi phí sở hữu như phí quản lý, bảo hiểm, sửa chữa.</p>
              </section>
              <section className="card" aria-labelledby="ka-v">
                <h2 id="ka-v">{STATUS[r.status][0]}</h2>
                <p className="muted">{STATUS[r.status][1]}</p>
                <p className="muted small">Đây là ước tính dòng tiền, không phải kết quả thẩm định hay cam kết cho vay của ngân hàng. Lãi suất thả nổi thực tế có thể khác.</p>
              </section>
            </>}
        </div>
      </div>
    </>
  );
}
