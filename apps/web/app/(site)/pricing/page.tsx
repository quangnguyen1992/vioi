// Pricing: the full plan ladder from docs/PRICING.md, with what exists today kept apart from what is coming.
// Only Free can be used today; Vioi Plus is priced but opens with the App Store release (`pending` mark); every line marked `soon` and the Pro and Family plans render with the
// hollow "Sắp có" mark, carry an expected price and no way to pay. Plus figures must match apps/api/src/ai.ts
// (AI_FREE_MONTHLY / AI_PLUS_MONTHLY) and the App Store prices set by `fastlane ios asc_plus`.
import type { Metadata } from 'next';
import Link from 'next/link';
import { RoadmapStages, Soon } from '../roadmap-view.tsx';

export const metadata: Metadata = { title: 'Bảng giá', description: 'Quản lý tài chính miễn phí trên Vioi. Vioi Plus 29.000 ₫/tháng hoặc 249.000 ₫/năm cho người dùng đăng ký sớm, mở đăng ký cùng ứng dụng iPhone. Vioi Pro, Vioi Gia đình và báo cáo nhà đất sắp có.' };

const LINES = [
  'Thu chi, ngân sách và mục tiêu',
  'Ví ngoại tệ, đối soát với sao kê',
  'Chia tiền với bạn bè, kèm VietQR',
  'Tài sản, khoản vay, lịch trả nợ',
  'Sổ chung với gia đình',
];

type Line = { t: string; soon?: true };
type Plan = { key: string; name: string; price: string; per: string; alt?: string; note: string; soon?: true; /** status mark for a plan that exists but cannot be bought yet */ pending?: string; items: Line[] };

const PLANS: Plan[] = [
  { key: 'free', name: 'Miễn phí', price: '0 ₫', per: 'mãi mãi', note: 'Đăng nhập bằng email là dùng được, không cần thẻ.',
    items: [
      { t: 'Mọi tính năng ghi chép, ngân sách, tài sản, sổ chung' },
      { t: 'Tự động gợi ý danh mục theo lịch sử và từ khóa của bạn' },
      { t: '30 lượt gợi ý danh mục bằng AI mỗi tháng, trên web và iPhone, khi bạn bật' },
      { t: 'Vioi Inbox và chụp hóa đơn, vài lượt mỗi tháng', soon: true },
      { t: 'Bản tin thu chi hằng tháng', soon: true },
    ] },
  { key: 'plus', name: 'Vioi Plus', price: '29.000 ₫', per: 'mỗi tháng', alt: 'hoặc 249.000 ₫ mỗi năm. Giá cho người dùng đăng ký sớm.', pending: 'Chưa mở đăng ký',
    note: 'Mở đăng ký cùng ứng dụng Vioi trên App Store, thanh toán qua Apple. Hạn mức áp dụng cho tài khoản, dùng được cả trên web.',
    items: [
      { t: 'Tất cả những gì bản miễn phí có' },
      { t: '300 lượt gợi ý danh mục bằng AI mỗi tháng' },
      { t: 'Ủng hộ Vioi giữ sổ không quảng cáo, không bán dữ liệu' },
      { t: 'Nhiều lượt Vioi Inbox và chụp hóa đơn hơn', soon: true },
      { t: 'Bản tin hằng tuần và widget', soon: true },
    ] },
  { key: 'pro', name: 'Vioi Pro', price: '89.000 ₫', per: 'mỗi tháng, dự kiến', soon: true,
    note: 'Chưa mở đăng ký. Giá có thể thay đổi và chỉ chốt khi Vioi Connect sẵn sàng.',
    items: [
      { t: 'Tất cả những gì Plus có, hạn mức cao hơn', soon: true },
      { t: 'Vioi Connect: đồng bộ ngân hàng qua đối tác được cấp phép', soon: true },
      { t: 'Dự báo dòng tiền, đánh giá khả năng chi trả khoản vay theo kịch bản', soon: true },
      { t: 'Theo dõi đầu tư, xe cộ, giấy tờ có mã hóa', soon: true },
    ] },
  { key: 'family', name: 'Vioi Gia đình', price: '129.000 ₫', per: 'mỗi tháng, dự kiến', soon: true,
    note: 'Chưa mở đăng ký. Một người trả phí, cả sổ chung cùng dùng.',
    items: [
      { t: 'Quyền lợi Pro cho tối đa 5 người cùng sổ', soon: true },
      { t: 'Hạn mức dùng chung cho cả nhà', soon: true },
      { t: 'Mỗi người vẫn có mục riêng tư', soon: true },
    ] },
];

const PROMISES: [string, string, string][] = [
  ['Giữ nguyên', 'các quyền lợi miễn phí', 'Ghi chép, ngân sách, chia tiền, tài sản và sổ chung luôn miễn phí. Gói trả phí chỉ thêm tính năng, không lấy đi quyền lợi nào của bản miễn phí.'],
  ['Giữ giá', 'cho người đăng ký sớm', 'Khi Plus có thêm tính năng, giá cho người đăng ký mới dự kiến là 49.000 ₫ mỗi tháng hoặc 399.000 ₫ mỗi năm. Người đăng ký Plus ở mức giá đầu tiên và gia hạn liên tục vẫn giữ giá đã mua. Nếu gói hết hạn rồi đăng ký lại, giá tại thời điểm đó sẽ áp dụng.'],
  ['Hủy dễ', 'ngay trên iPhone', 'Plus gia hạn tự động qua Apple. Bạn có thể hủy bất cứ lúc nào trong Cài đặt > Apple ID > Đăng ký; gói vẫn dùng được đến hết kỳ đã trả.'],
];

export default function Pricing() {
  return (
    <>
      <section className="wrap price-hero">
        <div>
          <p className="eyebrow rise"><span className="dot" aria-hidden="true" />Bảng giá</p>
          <h1 className="rise" style={{ ['--d' as string]: 1 }}>Quản lý tài chính miễn phí. Nâng cấp khi bạn cần nhiều hơn.</h1>
          <p className="lede rise" style={{ ['--d' as string]: 2 }}>Bắt đầu với các tính năng quản lý tài chính miễn phí của Vioi, không giới hạn thời gian, không cần thẻ. Khi cần thêm công cụ tự động hóa và phân tích chuyên sâu, bạn có thể chọn gói phù hợp với nhu cầu của mình. Hôm nay bạn dùng được bản Miễn phí. Vioi Plus sẽ mở đăng ký cùng ứng dụng iPhone; các gói còn lại đang được phát triển.</p>
          <div className="actions rise" style={{ ['--d' as string]: 3 }}><Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link><a href="#goi" className="textlink">So sánh các gói</a></div>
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
          <h2 id="goi-h" className="rv">Bốn gói: Miễn phí dùng ngay, Plus mở đăng ký cùng ứng dụng iPhone</h2>
          <p className="plans-key rv"><span className="sr-only">Chú thích: chấm đặc là dùng được, chấm rỗng là sắp có. </span><span className="live-mark"><span className="live-dot" aria-hidden="true" />Có ngay</span><Soon /></p>
        </div>
        <div className="plans four">
          {PLANS.map((p, i) => (
            <article key={p.key} className={`plan rv ${p.key}${p.soon ? ' is-soon' : ''}`} style={{ ['--i' as string]: i }} aria-labelledby={`plan-${p.key}`}>
              <h3 id={`plan-${p.key}`}>{p.name}{p.soon && <Soon />}{p.pending && <Soon label={p.pending} />}</h3>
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

        <p className="muted plans-foot">Gợi ý AI chỉ chạy khi bạn bật trong phần Cài đặt, và chỉ khi Vioi không tự nhận ra danh mục. AI chỉ gợi ý, không tính tiền và không ghi gì vào sổ. Giá Plus đã gồm thuế, áp dụng cho App Store Việt Nam. Phần đánh dấu “Sắp có” chưa mở đăng ký và chưa thu tiền; giá dự kiến có thể thay đổi trước khi ra mắt và Vioi sẽ thông báo trước.</p>
      </section>

      <section className="ledger-band" aria-labelledby="pr-h">
        <div className="wrap">
          <h2 id="pr-h" className="rv">Gói trả phí khác gì bản miễn phí?</h2>
          <div className="ledger-grid">
            {PROMISES.map(([big, sub, body], i) => (
              <div key={big} className="rv" style={{ ['--i' as string]: i }}><span className="big">{big}</span><h3>{sub}</h3><p>{body}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap roadmap-band" aria-labelledby="lt-h">
        <h2 id="lt-h" className="rv">Vioi đang làm gì tiếp</h2>
        <p className="lede rv">Thứ tự dưới đây là kế hoạch, chưa phải lời hứa về ngày ra mắt. Tính năng nào hoàn thành sẽ được chuyển lên phần “Có ngay”.</p>
        <RoadmapStages compact />
        <p><Link href="/tinh-nang#lo-trinh" className="textlink">Xem chi tiết lộ trình</Link></p>
      </section>

      <section className="cta-band">
        <div className="wrap cta-row">
          <h2>Bắt đầu quản lý tài chính</h2>
          <div className="actions"><Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link><Link href="/support" className="textlink">Bạn có câu hỏi? Liên hệ Vioi</Link></div>
        </div>
      </section>
    </>
  );
}
