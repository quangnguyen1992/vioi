// Pricing: the full plan ladder from docs/PRICING.md, with what exists today kept apart from what is coming.
// Only Free and Vioi Plus can be used today; every line marked `soon` and the Pro and Family plans render with the
// hollow "Sắp có" mark, carry an expected price and no way to pay. Plus figures must match apps/api/src/ai.ts
// (AI_FREE_MONTHLY / AI_PLUS_MONTHLY) and the App Store prices set by `fastlane ios asc_plus`.
import type { Metadata } from 'next';
import Link from 'next/link';
import { RoadmapStages, Soon } from '../roadmap-view.tsx';

export const metadata: Metadata = { title: 'Bảng giá', description: 'Ghi chép trên Vioi luôn miễn phí. Vioi Plus 29.000đ/tháng hoặc 249.000đ/năm cho người ủng hộ sớm, mở bán cùng ứng dụng iPhone. Pro, Gia đình và báo cáo nhà đất sắp có.' };

const LINES = [
  'Thu chi, ngân sách và mục tiêu',
  'Ví ngoại tệ, đối soát với sao kê',
  'Chia tiền với bạn bè, kèm VietQR',
  'Tài sản, khoản vay, lịch trả nợ',
  'Sổ chung với gia đình',
];

type Line = { t: string; soon?: true };
type Plan = { key: string; name: string; price: string; per: string; alt?: string; note: string; soon?: true; items: Line[] };

const PLANS: Plan[] = [
  { key: 'free', name: 'Miễn phí', price: '0 ₫', per: 'mãi mãi', note: 'Đăng nhập bằng email là dùng được, không cần thẻ.',
    items: [
      { t: 'Mọi tính năng ghi chép, ngân sách, tài sản, sổ chung' },
      { t: 'Danh mục tự nhận theo lịch sử và từ khoá của bạn' },
      { t: '30 lượt gợi ý danh mục bằng AI mỗi tháng, trên web và iPhone, khi bạn bật' },
      { t: 'Vioi Inbox và chụp hoá đơn, vài lượt mỗi tháng', soon: true },
      { t: 'Bản tin thu chi hằng tháng', soon: true },
    ] },
  { key: 'plus', name: 'Vioi Plus', price: '29.000 ₫', per: 'mỗi tháng', alt: 'hoặc 249.000 ₫ mỗi năm. Giá cho người ủng hộ sớm.',
    note: 'Mở bán cùng ứng dụng Vioi trên App Store, thanh toán qua Apple. Hạn mức áp dụng cho tài khoản, dùng được cả trên web.',
    items: [
      { t: 'Tất cả những gì bản miễn phí có' },
      { t: '300 lượt gợi ý danh mục bằng AI mỗi tháng' },
      { t: 'Ủng hộ Vioi giữ sổ không quảng cáo, không bán dữ liệu' },
      { t: 'Nhiều lượt Vioi Inbox và chụp hoá đơn hơn', soon: true },
      { t: 'Bản tin hằng tuần và widget', soon: true },
    ] },
  { key: 'pro', name: 'Vioi Pro', price: '89.000 ₫', per: 'mỗi tháng, dự kiến', soon: true,
    note: 'Chưa bán. Giá có thể đổi, chỉ chốt khi Vioi Connect sẵn sàng.',
    items: [
      { t: 'Tất cả những gì Plus có, hạn mức cao hơn', soon: true },
      { t: 'Vioi Connect: đồng bộ ngân hàng qua đối tác được cấp phép', soon: true },
      { t: 'Dự báo dòng tiền, thử sức chịu của khoản vay', soon: true },
      { t: 'Theo dõi đầu tư, xe cộ, giấy tờ có mã hoá', soon: true },
    ] },
  { key: 'family', name: 'Vioi Gia đình', price: '129.000 ₫', per: 'mỗi tháng, dự kiến', soon: true,
    note: 'Chưa bán. Một người trả, cả sổ chung cùng dùng.',
    items: [
      { t: 'Quyền lợi Pro cho tối đa 5 người cùng sổ', soon: true },
      { t: 'Hạn mức dùng chung cho cả nhà', soon: true },
      { t: 'Mỗi người vẫn có mục riêng tư', soon: true },
    ] },
];

const PROMISES: [string, string, string][] = [
  ['Không khoá', 'tính năng đang có', 'Ghi chép, ngân sách, chia tiền, tài sản và sổ chung luôn miễn phí. Gói trả phí chỉ thêm, không lấy đi thứ gì của bản miễn phí.'],
  ['Giữ giá', 'cho người đến sớm', 'Khi Plus có thêm tính năng, giá cho người đăng ký mới dự kiến là 49.000 ₫ mỗi tháng hoặc 399.000 ₫ mỗi năm. Ai đăng ký Plus từ bây giờ và gia hạn liên tục vẫn giữ giá đã mua. Nếu gói hết hạn rồi đăng ký lại, giá lúc đó sẽ áp dụng.'],
  ['Huỷ dễ', 'ngay trên iPhone', 'Plus gia hạn tự động qua Apple. Bạn huỷ bất cứ lúc nào trong Cài đặt > Apple ID > Đăng ký, gói vẫn dùng đến hết kỳ đã trả.'],
];

export default function Pricing() {
  return (
    <>
      <section className="wrap price-hero">
        <div>
          <p className="eyebrow rise"><span className="dot" aria-hidden="true" />Bảng giá</p>
          <h1 className="rise" style={{ ['--d' as string]: 1 }}>Sổ sách miễn phí, trả phí cho phần Vioi làm thay bạn</h1>
          <p className="lede rise" style={{ ['--d' as string]: 2 }}>Mọi tính năng ghi chép đều miễn phí, không giới hạn thời gian, không cần thẻ. Các gói trả phí dành cho những việc tốn công thật: AI, đọc hoá đơn, đồng bộ ngân hàng, dữ liệu nhà đất. Hôm nay bạn dùng được bản Miễn phí và Vioi Plus. Các phần còn lại đang được làm.</p>
          <div className="actions rise" style={{ ['--d' as string]: 3 }}><Link href="/app/dang-nhap" className="btn">Dùng trên web</Link><a href="#goi" className="textlink">So sánh các gói</a></div>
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
        <div className="plans-head">
          <h2 id="goi-h" className="rv">Bốn gói: Miễn phí dùng ngay, Plus mở bán cùng ứng dụng iPhone</h2>
          <p className="plans-key rv"><span className="sr-only">Chú thích: chấm đặc là dùng được, chấm rỗng là sắp có. </span><span className="live-mark"><span className="live-dot" aria-hidden="true" />Có ngay</span><Soon /></p>
        </div>
        <div className="plans four">
          {PLANS.map((p, i) => (
            <article key={p.key} className={`plan rv ${p.key}${p.soon ? ' is-soon' : ''}`} style={{ ['--i' as string]: i }} aria-labelledby={`plan-${p.key}`}>
              <h3 id={`plan-${p.key}`}>{p.name}{p.soon && <Soon />}</h3>
              <p className="plan-price"><b className="num">{p.price}</b><span>{p.per}</span></p>
              {p.alt && <p className="plan-alt">{p.alt}</p>}
              <ul>
                {p.items.map(l => (
                  <li key={l.t} className={l.soon ? 'li-soon' : undefined}>
                    <span className={l.soon ? 'soon-dot' : 'live-dot'} aria-hidden="true" />
                    <span>{l.t}{l.soon && !p.soon && <span className="sr-only"> (sắp có)</span>}</span>
                  </li>
                ))}
              </ul>
              <p className="plan-note">{p.note}</p>
            </article>
          ))}
        </div>

        <div className="addon rv">
          <div>
            <h3>Báo cáo nhà đất <Soon /></h3>
            <p>Báo cáo tham khảo cho một căn nhà, căn hộ hay mảnh đất, kèm bằng chứng giá và mức độ chắc chắn. Không phải thẩm định giá. Chỉ bán khi Vioi có đủ dữ liệu cho khu vực đó.</p>
          </div>
          <p className="addon-price"><b className="num">79.000 ₫</b><span>một báo cáo, dự kiến</span><span>149.000 ₫ khi so sánh 3 căn</span></p>
        </div>

        <p className="muted plans-foot">Gợi ý AI chỉ chạy khi bạn bật trong phần Cài đặt, và chỉ khi Vioi không tự nhận ra danh mục. AI chỉ gợi ý, không tính tiền và không ghi gì vào sổ. Giá Plus đã gồm thuế, áp dụng cho App Store Việt Nam. Phần đánh dấu “Sắp có” chưa bán và chưa thu tiền; giá dự kiến có thể đổi trước khi ra mắt, và Vioi sẽ báo trước.</p>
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

      <section className="wrap roadmap-band" aria-labelledby="lt-h">
        <h2 id="lt-h" className="rv">Vioi đang làm gì tiếp</h2>
        <p className="lede rv">Thứ tự dưới đây là kế hoạch, chưa phải lời hứa về ngày ra mắt. Tính năng nào xong, Vioi chuyển nó lên phần “Có ngay”.</p>
        <RoadmapStages compact />
        <p><Link href="/tinh-nang#lo-trinh" className="textlink">Xem chi tiết lộ trình</Link></p>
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
