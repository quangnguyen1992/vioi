// Home. Only features that have shipped (FEATURES status 'live') are described; nothing about bank sync,
// valuation or AI. The moment is the quick-add card: a sentence typed in Vietnamese becomes an entry.
import type { Metadata } from 'next';
import Link from 'next/link';
import { FEATURES } from '../../lib/features.ts';
import { vnd } from '../../lib/format.ts';
import { WaitlistForm } from './forms.tsx';

export const metadata: Metadata = {
  title: { absolute: 'Vioi · Hiểu tiền, vui sống.' },
  description: 'Ứng dụng tài chính cá nhân cho người Việt: ghi thu chi bằng tiếng Việt quen thuộc, đặt ngân sách, chia tiền với bạn bè, theo dõi tài sản và khoản vay.',
};

const COPY: Record<string, string> = {
  money: 'Gõ “cà phê 45k” hay “lương 25tr”, Vioi điền sẵn số tiền và danh mục. Có sẵn tệp CSV từ ngân hàng thì nhập một lần.',
  together: 'Chia tiền đi chơi, ăn uống với bạn bè. Vioi tính ai cần trả ai, ít lần chuyển nhất, kèm thông tin VietQR.',
  plan: 'Đặt hạn mức chi theo từng danh mục mỗi tháng và mục tiêu tiết kiệm có hạn. Thấy ngay còn bao nhiêu.',
  assets: 'Ghi tài sản và khoản vay để thấy tài sản ròng. Giá trị chưa biết để trống, không bị tính thành 0.',
  loans: 'Lịch trả nợ từng tháng, tách gốc và lãi, theo dư nợ giảm dần hoặc trả đều.',
};

const JSON_LD = {
  '@context': 'https://schema.org', '@type': 'Organization', name: 'Vioi', url: 'https://vioi.app', slogan: 'Hiểu tiền, vui sống.',
  parentOrganization: { '@type': 'Organization', name: 'Công ty Cổ phần Học thuật Thông minh', alternateName: 'Clever Academy', taxID: '0106793422' },
};

export default function Home() {
  const live = FEATURES.filter(f => f.status === 'live' && COPY[f.key]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <section className="wrap hero">
        <div>
          <h1>Hiểu tiền, vui sống.</h1>
          <p className="lede">Vioi giúp bạn ghi thu chi bằng tiếng Việt quen thuộc, chia tiền với bạn bè và theo dõi tài sản, khoản vay của cả nhà ở một nơi.</p>
          <div className="actions">
            <Link href="/app/dang-nhap" className="btn">Dùng thử trên web</Link>
            <a href="#nhan-tin" className="textlink">Nhận tin ra mắt</a>
          </div>
        </div>
        <figure className="moment" aria-label="Ví dụ: gõ cà phê 45k để ghi một khoản chi">
          <div className="typed">cà phê 45k<span className="caret" aria-hidden="true" /></div>
          <div className="arrow" aria-hidden="true">Vioi hiểu là</div>
          <div className="entry">
            <div className="top"><span>Cà phê</span><span>{vnd(-45_000)}</span></div>
            <div className="meta">Ăn uống · Hôm nay · Ví tiền mặt</div>
          </div>
          <div className="tally">
            <div><small>Ăn uống tháng này</small><strong>{vnd(1_845_000)}</strong><div className="bar"><span style={{ width: '62%' }} /></div></div>
            <div><small>Còn trong ngân sách</small><strong>{vnd(1_155_000)}</strong></div>
          </div>
          <figcaption className="hp">Số liệu minh hoạ</figcaption>
        </figure>
      </section>

      <section className="band" aria-labelledby="f-h">
        <div className="wrap">
          <h2 id="f-h">Những việc Vioi làm được hôm nay</h2>
          <div className="features">
            {live.map(f => (
              <div key={f.key} className="feature">
                <div className="name">{f.name}</div>
                <h3>{f.subtitle}</h3>
                <p>{COPY[f.key]}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="band" aria-labelledby="p-h">
        <div className="wrap">
          <h2 id="p-h">Tiền của bạn, dữ liệu của bạn</h2>
          <ul className="promises">
            <li><h3>Không giữ tiền</h3><p>Vioi không phải ví điện tử hay ngân hàng. Tiền của bạn vẫn ở chỗ cũ.</p></li>
            <li><h3>Không cần mật khẩu ngân hàng</h3><p>Bạn tự ghi hoặc nhập tệp CSV. Vioi không đăng nhập vào tài khoản ngân hàng nào.</p></li>
            <li><h3>Không bán dữ liệu</h3><p>Mục riêng tư trong sổ chung chỉ mình bạn thấy. Số liệu khoản vay là ước tính để tham khảo, không phải tư vấn đầu tư.</p></li>
          </ul>
        </div>
      </section>

      <section className="band" id="nhan-tin" aria-labelledby="w-h">
        <div className="wrap split">
          <div>
            <h2 id="w-h">Vioi đang thử nghiệm</h2>
            <p className="lede" style={{ marginBottom: 0 }}>Bản web dùng được ngay, ứng dụng iPhone đang thử nội bộ. Để lại email, Vioi báo bạn một lần khi ra mắt chính thức.</p>
          </div>
          <WaitlistForm />
        </div>
      </section>
    </>
  );
}
