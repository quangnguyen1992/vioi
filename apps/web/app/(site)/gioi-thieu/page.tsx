// About Vioi: why it exists, the principles it is built on, and who makes it. Only facts the owner confirmed
// (lib/site.ts LEGAL) are stated about the company; no team size, funding or user counts.
import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTACT_EMAIL, LEGAL } from '../../../lib/site.ts';

export const metadata: Metadata = {
  title: { absolute: 'Về Vioi' },
  description: 'Vioi là ứng dụng quản lý tài chính cá nhân và gia đình cho người Việt, do Clever Academy phát triển. Vì sao Vioi ra đời và những nguyên tắc Vioi theo đuổi.',
};

const PRINCIPLES: [string, string][] = [
  ['Ghi theo cách bạn vẫn nói', 'Người Việt nói “45k”, “2,5tr”, “1 tỷ”. Vioi hiểu đúng cách viết ấy, để ghi một khoản chi không lâu hơn nhắn một tin.'],
  ['Con số phải đúng đến đồng', 'Mọi số tiền được tính chính xác đến từng đồng và làm tròn theo một quy tắc thống nhất. Sai một đồng là lỗi, không phải chuyện nhỏ.'],
  ['Không đoán thay bạn', 'Chưa có tỷ giá thì nói chưa có. Giá trị tài sản chưa biết thì để trống. Vioi không lấp chỗ trống bằng con số trông có vẻ đúng.'],
  ['Riêng tư là mặc định', 'Vioi không giữ tiền, không hỏi mật khẩu ngân hàng, không bán dữ liệu. Trong sổ chung, mục riêng tư chỉ mình bạn thấy.'],
  ['Nói thật về những gì đang có', 'Trang này chỉ nhắc tới tính năng đã chạy được. Tính năng chưa hoàn thiện luôn được ghi “Sắp có”.'],
];

export default function About() {
  return (
    <>
      <header className="wrap page-hero">
        <p className="eyebrow"><span className="dot" aria-hidden="true" />Về Vioi</p>
        <h1>Quản lý tài chính cho cả nhà, bằng tiếng Việt</h1>
        <p className="lede">Nhiều gia đình vẫn ghi chi tiêu vào sổ tay, ghi chú điện thoại hay một bảng tính tự làm. Vioi giữ sự đơn giản của cuốn sổ ấy, và làm phần cộng trừ, quy đổi, đối chiếu cho chính xác.</p>
      </header>

      <section className="wrap about-story">
        <div>
          <h2>Vì sao có Vioi</h2>
          <p>Ứng dụng tài chính nước ngoài thường giả định bạn nối tài khoản ngân hàng, tiêu bằng một loại tiền và tự quản lý một mình. Ở Việt Nam, tiền mặt vẫn phổ biến, nhiều người có tài khoản ngoại tệ, và tiền nhà thường là chuyện chung của cả gia đình.</p>
          <p>Vioi bắt đầu từ những thói quen đó: ghi nhanh bằng chữ quen thuộc, giữ ngoại tệ đúng loại tiền của nó, chia tiền với bạn bè không ngại, và để vợ chồng, bố mẹ, con cái cùng nhìn một cuốn sổ mà vẫn có phần riêng.</p>
        </div>
        <figure className="about-quote">
          <blockquote>Hiểu tiền, vui sống.</blockquote>
          <figcaption>Biết rõ tiền đi đâu để bớt lo, chứ không phải để chi tiêu ít hơn mức bạn muốn.</figcaption>
        </figure>
      </section>

      <section className="wrap principles" aria-labelledby="pr-h">
        <h2 id="pr-h">Những điều Vioi giữ</h2>
        <ol>{PRINCIPLES.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ol>
      </section>

      <section className="wrap about-company" aria-labelledby="co-h">
        <h2 id="co-h">Ai làm Vioi</h2>
        <dl>
          <div><dt>Phát triển bởi</dt><dd>{LEGAL.brand} ({LEGAL.company})</dd></div>
          <div><dt>Thành viên của</dt><dd>{LEGAL.group}</dd></div>
          <div><dt>Mã số thuế</dt><dd className="num">{LEGAL.taxCode}</dd></div>
          <div><dt>Liên hệ</dt><dd><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></dd></div>
        </dl>
        <p className="muted">Nếu bạn muốn cùng làm Vioi, xem <Link href="/careers">trang tuyển dụng</Link>.</p>
      </section>

      <section className="cta-band">
        <div className="wrap cta-row">
          <h2>Bắt đầu quản lý tài chính</h2>
          <div className="actions"><Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link><Link href="/tinh-nang" className="textlink">Xem các tính năng</Link></div>
        </div>
      </section>
    </>
  );
}
