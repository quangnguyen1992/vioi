// Pricing. Every bookkeeping feature is free; Vioi Plus (App Store subscription, bought in the iPhone app) only
// raises the monthly AI category-suggestion allowance and supports the product. Figures here must match
// apps/api/src/ai.ts (AI_FREE_MONTHLY / AI_PLUS_MONTHLY) and the App Store prices set by `fastlane ios asc_plus`.
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Bảng giá', description: 'Mọi tính năng ghi chép của Vioi đều miễn phí. Vioi Plus 29.000đ/tháng hoặc 249.000đ/năm cho nhiều gợi ý AI hơn và để ủng hộ Vioi.' };

const LINES = [
  'Thu chi, ngân sách và mục tiêu',
  'Ví ngoại tệ, đối soát với sao kê',
  'Chia tiền với bạn bè, kèm VietQR',
  'Tài sản, khoản vay, lịch trả nợ',
  'Sổ chung với gia đình',
];

const PLANS = [
  { name: 'Miễn phí', price: '0 ₫', per: 'mãi mãi', note: 'Đăng nhập bằng email là dùng được, không cần thẻ.',
    items: ['Mọi tính năng ghi chép, ngân sách, tài sản, sổ chung', 'Nhận diện danh mục theo lịch sử và từ khoá của bạn', '30 lượt gợi ý danh mục bằng AI mỗi tháng (khi bạn bật)'] },
  { name: 'Vioi Plus', price: '29.000 ₫', per: 'mỗi tháng', alt: 'hoặc 249.000 ₫ mỗi năm, tiết kiệm gần 30%', note: 'Mua trong ứng dụng Vioi trên iPhone, thanh toán qua Apple.',
    items: ['Tất cả những gì bản miễn phí có', '300 lượt gợi ý danh mục bằng AI mỗi tháng', 'Ủng hộ Vioi giữ sổ không quảng cáo, không bán dữ liệu'] },
];

const PROMISES: [string, string, string][] = [
  ['Không khoá', 'tính năng đang có', 'Ghi chép, ngân sách, chia tiền, tài sản và sổ chung luôn miễn phí. Plus không lấy đi thứ gì của bản miễn phí.'],
  ['Huỷ dễ', 'ngay trên iPhone', 'Plus gia hạn tự động qua Apple. Bạn huỷ bất cứ lúc nào trong Cài đặt > Apple ID > Đăng ký, gói vẫn dùng đến hết kỳ đã trả.'],
  ['Không bán', 'dữ liệu, dù miễn phí', 'Dù miễn phí hay trả phí, Vioi không bán dữ liệu của bạn và không dùng số liệu tài chính của bạn để quảng cáo.'],
];

export default function Pricing() {
  return (
    <>
      <section className="wrap price-hero">
        <div>
          <p className="eyebrow rise"><span className="dot" aria-hidden="true" />Bảng giá</p>
          <h1 className="rise" style={{ ['--d' as string]: 1 }}>Sổ sách miễn phí, Plus nếu bạn muốn</h1>
          <p className="lede rise" style={{ ['--d' as string]: 2 }}>Mọi tính năng ghi chép đều miễn phí, không giới hạn thời gian, không cần thẻ thanh toán. Vioi Plus dành cho ai muốn nhiều gợi ý AI hơn và muốn ủng hộ Vioi.</p>
          <div className="actions rise" style={{ ['--d' as string]: 3 }}><Link href="/app/dang-nhap" className="btn">Dùng trên web</Link><a href="#goi" className="textlink">So sánh hai gói</a></div>
        </div>

        <div className="receipt-wrap">
          <figure className="receipt" aria-label="Biên nhận: năm nhóm tính năng, mỗi nhóm 0 đồng, tổng mỗi tháng 0 đồng">
            <div className="rc-head" aria-hidden="true"><span>Vioi</span><span className="num">Biên nhận · bản miễn phí</span></div>
            <ul aria-hidden="true">
              {LINES.map((l, i) => <li key={l} style={{ ['--d' as string]: i }}><span>{l}</span><i /><b className="num">0 ₫</b></li>)}
            </ul>
            <div className="rc-total" aria-hidden="true"><span>Tổng mỗi tháng</span><b className="num">0 ₫</b></div>
            <span className="stamp-mark" aria-hidden="true">Miễn phí</span>
            <figcaption>Cảm ơn bạn đã dùng Vioi</figcaption>
          </figure>
        </div>
      </section>

      <section className="wrap plans-band" id="goi" aria-labelledby="goi-h">
        <h2 id="goi-h" className="rv">Hai gói, khác nhau ở gợi ý AI</h2>
        <div className="plans">
          {PLANS.map((p, i) => (
            <article key={p.name} className={`plan rv${i ? ' plus' : ''}`} style={{ ['--i' as string]: i }} aria-labelledby={`plan-${i}`}>
              <h3 id={`plan-${i}`}>{p.name}</h3>
              <p className="plan-price"><b className="num">{p.price}</b><span>{p.per}</span></p>
              {p.alt && <p className="plan-alt">{p.alt}</p>}
              <ul>{p.items.map(t => <li key={t}>{t}</li>)}</ul>
              <p className="plan-note">{p.note}</p>
            </article>
          ))}
        </div>
        <p className="muted plans-foot">Gợi ý AI chỉ chạy khi bạn bật trong phần Cài đặt, và chỉ khi Vioi không tự nhận ra danh mục. AI chỉ gợi ý, không tính tiền và không ghi gì vào sổ. Giá đã gồm thuế, áp dụng cho App Store Việt Nam.</p>
      </section>

      <section className="ledger-band" aria-labelledby="pr-h">
        <div className="wrap">
          <h2 id="pr-h" className="rv">Trả phí thì khác gì?</h2>
          <div className="ledger-grid">
            {PROMISES.map(([big, sub, body], i) => (
              <div key={big} className="rv" style={{ ['--i' as string]: i }}><span className="big">{big}</span><h3>{sub}</h3><p>{body}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="cta-band">
        <div className="wrap cta-row">
          <h2>Mở cuốn sổ đầu tiên</h2>
          <div className="actions"><Link href="/app/dang-nhap" className="btn">Dùng trên web</Link><Link href="/support" className="textlink">Có câu hỏi? Hỏi Vioi</Link></div>
        </div>
      </section>
    </>
  );
}
