// Pricing. No paid plan exists at 1.0 and prices are not announced until the owner approves them, so the page
// is one honest receipt: everything that ships today, each line 0 ₫. The receipt prints once on load.
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Bảng giá', description: 'Vioi miễn phí trong giai đoạn thử nghiệm. Nếu có gói trả phí, Vioi báo trước và bạn tự chọn.' };

const LINES = [
  'Thu chi, ngân sách và mục tiêu',
  'Ví ngoại tệ, đối soát với sao kê',
  'Chia tiền với bạn bè, kèm VietQR',
  'Tài sản, khoản vay, lịch trả nợ',
  'Sổ chung với gia đình',
];

const PROMISES: [string, string, string][] = [
  ['Báo trước', 'nếu có gói trả phí', 'Có thể sau này Vioi có gói trả phí cho tính năng mới. Nếu có, Vioi báo trước để bạn tự quyết định nâng cấp hay không.'],
  ['Không tự trừ', 'tiền của bạn', 'Không có thẻ nào được lưu khi bạn dùng thử, nên cũng không có khoản nào bị trừ mà bạn không biết.'],
  ['Không bán', 'dữ liệu, dù miễn phí', 'Dù miễn phí hay trả phí, Vioi không bán dữ liệu của bạn và không dùng số liệu tài chính của bạn để quảng cáo.'],
];

export default function Pricing() {
  return (
    <>
      <section className="wrap price-hero">
        <div>
          <p className="eyebrow rise"><span className="dot" aria-hidden="true" />Bảng giá</p>
          <h1 className="rise" style={{ ['--d' as string]: 1 }}>Miễn phí khi Vioi còn thử nghiệm</h1>
          <p className="lede rise" style={{ ['--d' as string]: 2 }}>Mọi tính năng đang có, không giới hạn thời gian dùng thử, không cần thẻ thanh toán. Đăng nhập bằng email là dùng được ngay.</p>
          <div className="actions rise" style={{ ['--d' as string]: 3 }}><Link href="/app/dang-nhap" className="btn">Dùng thử trên web</Link><Link href="/tinh-nang" className="textlink">Xem các tính năng</Link></div>
        </div>

        <div className="receipt-wrap">
          <figure className="receipt" aria-label="Biên nhận: năm nhóm tính năng, mỗi nhóm 0 đồng, tổng mỗi tháng 0 đồng">
            <div className="rc-head" aria-hidden="true"><span>Vioi</span><span className="num">Biên nhận · 11/2026</span></div>
            <ul aria-hidden="true">
              {LINES.map((l, i) => <li key={l} style={{ ['--d' as string]: i }}><span>{l}</span><i /><b className="num">0 ₫</b></li>)}
            </ul>
            <div className="rc-total" aria-hidden="true"><span>Tổng mỗi tháng</span><b className="num">0 ₫</b></div>
            <span className="stamp-mark" aria-hidden="true">Miễn phí</span>
            <figcaption>Cảm ơn bạn đã dùng thử Vioi</figcaption>
          </figure>
        </div>
      </section>

      <section className="ledger-band" aria-labelledby="pr-h">
        <div className="wrap">
          <h2 id="pr-h" className="rv">Sau này có thu phí không?</h2>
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
          <div className="actions"><Link href="/app/dang-nhap" className="btn">Dùng thử trên web</Link><Link href="/support" className="textlink">Có câu hỏi? Hỏi Vioi</Link></div>
        </div>
      </section>
    </>
  );
}
