// Home. The feature rows describe only what has shipped (lib/features.ts status 'live', plus multi-currency and
// reconciliation inside Money). The roadmap band near the end (roadmap.ts) is the only place coming features
// appear, always marked "Sắp có" and never offered for sale. The one bright moment
// is the hero scene: a sentence typed in Vietnamese becoming an entry in the month. Every figure is synthetic.
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '../app/icons.tsx';
import { WaitlistForm } from './forms.tsx';
import { RoadmapStages } from './roadmap-view.tsx';
import { AssetsVignette, CalendarVignette, FxVignette, HeroScene, PlanVignette, SplitVignette } from './vignettes.tsx';

export const metadata: Metadata = {
  title: { absolute: 'Vioi · Hiểu tiền, vui sống.' },
  description: 'Ứng dụng quản lý tài chính cá nhân và gia đình cho người Việt: ghi thu chi bằng tiếng Việt quen thuộc, lên ngân sách và mục tiêu tiết kiệm, chia tiền với bạn bè, theo dõi tài sản và khoản vay.',
};

const JSON_LD = {
  '@context': 'https://schema.org', '@type': 'Organization', name: 'Vioi', url: 'https://vioi.app', slogan: 'Hiểu tiền, vui sống.',
  parentOrganization: { '@type': 'Organization', name: 'Công ty Cổ phần Học thuật Thông minh', alternateName: 'Clever Academy', taxID: '0106793422' },
};

const ROWS = [
  {
    id: 'ghi', eyebrow: 'Vioi Money', title: 'Ghi chi tiêu, dễ như nhắn tin',
    body: 'Chỉ cần nhập “cà phê 45k” hay “lương 25tr”, Vioi sẽ nhận diện số tiền và gợi ý danh mục phù hợp. Bạn chỉ cần kiểm tra và lưu lại. Lịch tháng cho thấy ngày nào chi nhiều, bấm vào là thấy từng khoản.',
    points: ['Hiểu cách viết 45k, 2,5tr, 1 tỷ', 'Nhập sao kê CSV, nhập lại không bị trùng', 'Báo cáo theo danh mục và theo năm'],
    art: <CalendarVignette />,
  },
  {
    id: 'ngoai-te', eyebrow: 'Ngoại tệ và đối chiếu số dư', title: 'Chi tiêu ở đâu, quản lý ở đó',
    body: 'Dù dùng tiền Việt hay ngoại tệ, bạn vẫn theo dõi được các khoản chi và số dư tài khoản tại một nơi. Vioi có ví USD, EUR, JPY và 12 loại tiền khác, ghi theo tỷ giá thực tế khi giao dịch, quy ra đồng và giữ cả hai con số. Cuối tháng, đối chiếu từng ví với sao kê ngân hàng.',
    points: ['Tỷ giá do bạn nhập, Vioi nhớ tỷ giá lần trước', 'Thấy các giao dịch kể từ lần đối chiếu gần nhất', 'Chỉ ghi điều chỉnh số dư khi bạn đồng ý'],
    art: <FxVignette />,
  },
  {
    id: 'ke-hoach', eyebrow: 'Vioi Plan', title: 'Tiết kiệm có mục tiêu, chi tiêu có kế hoạch',
    body: 'Lên ngân sách hằng tháng cho từng danh mục, theo dõi số tiền còn lại và từng bước thực hiện những mục tiêu quan trọng của bạn.',
    points: ['Ngân sách riêng cho từng danh mục', 'Mục tiêu có số tiền và thời hạn', 'So sánh với tháng trước'],
    art: <PlanVignette />,
  },
  {
    id: 'chia-tien', eyebrow: 'Vioi Together', title: 'Chia tiền dễ dàng, vui trọn cuộc hẹn',
    body: 'Từ bữa ăn cùng bạn bè đến chuyến du lịch, ai trả gì cứ ghi vào nhóm. Vioi tính mỗi người cần trả bao nhiêu, gợi ý cách thanh toán ít lần chuyển khoản nhất và hiện thông tin VietQR của người nhận để bạn chuyển trong app ngân hàng.',
    points: ['Chia đều hoặc theo phần', 'Bạn bè không cần cài Vioi', 'Đánh dấu đã trả khi chuyển xong'],
    art: <SplitVignette />,
  },
  {
    id: 'tai-san', eyebrow: 'Vioi Assets', title: 'Hiểu rõ tài sản bạn đang có',
    body: 'Theo dõi tài sản, tiền tiết kiệm và các khoản vay để có cái nhìn đầy đủ hơn về tình hình tài chính của mình. Lịch trả nợ tách tiền gốc và tiền lãi từng tháng, theo dư nợ giảm dần hoặc trả góp đều. Giá trị chưa biết để trống, không bị tính thành 0.',
    points: ['Lịch trả nợ làm tròn đến đồng', 'Ví ngoại tệ quy đổi theo tỷ giá gần nhất trong sổ', 'Sổ chung với gia đình, mục riêng tư chỉ mình bạn thấy'],
    art: <AssetsVignette />,
  },
];

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <section className="hero-band">
        <div className="wrap hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="dot" aria-hidden="true" />Quản lý tài chính dành cho người Việt</p>
            <h1>Hiểu tiền, vui sống.</h1>
            <p className="lede">Quản lý thu chi, lên kế hoạch tiết kiệm, chia tiền cùng bạn bè và theo dõi tài sản của cả gia đình. Tất cả trong một ứng dụng đơn giản, dễ dùng.</p>
            <div className="actions">
              <Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link>
              <Link href="/tinh-nang" className="textlink">Khám phá Vioi</Link>
            </div>
            <ul className="facts">
              <li><Icon name="check" size={16} />Miễn phí ghi chép</li>
              <li><Icon name="check" size={16} />Không cần thẻ để bắt đầu</li>
              <li><Icon name="check" size={16} />Không yêu cầu mật khẩu ngân hàng</li>
            </ul>
          </div>
          <HeroScene />
        </div>
      </section>

      <nav className="wrap jump" aria-label="Các phần chính">
        {ROWS.map(r => <a key={r.id} href={`#${r.id}`}>{r.eyebrow}</a>)}
      </nav>

      {ROWS.map((r, i) => (
        <section key={r.id} id={r.id} className={`wrap row-feature${i % 2 ? ' flip' : ''}`} aria-labelledby={`${r.id}-h`}>
          <div className="rf-copy">
            <p className="eyebrow"><span className="dot" aria-hidden="true" />{r.eyebrow}</p>
            <h2 id={`${r.id}-h`}>{r.title}</h2>
            <p>{r.body}</p>
            <ul className="ticks">{r.points.map(p => <li key={p}><Icon name="check" size={16} />{p}</li>)}</ul>
          </div>
          <div className="rf-art">{r.art}</div>
        </section>
      ))}

      <section className="ledger-band" aria-labelledby="l-h">
        <div className="wrap">
          <h2 id="l-h">Chính xác trong tính toán, đơn giản khi sử dụng</h2>
          <p className="lede">Vioi giúp bạn theo dõi các giao dịch và số dư một cách nhất quán, đồng thời lưu lại lịch sử để bạn dễ dàng kiểm tra khi cần.</p>
          <div className="ledger-grid">
            <div><span className="big">Từng đồng</span><h3>trong mọi phép tính</h3><p>Số tiền được tính chính xác đến từng đồng. Quy đổi ngoại tệ và chia tiền làm tròn theo cùng một quy tắc, trên web cũng như trong ứng dụng.</p></div>
            <div><span className="big">Luôn khớp</span><h3>giữa ví và báo cáo</h3><p>Mỗi khoản đều ghi rõ tiền ra từ ví nào, vào danh mục nào, nên số dư và báo cáo luôn khớp với nhau.</p></div>
            <div><span className="big">Một lần</span><h3>dù lỡ bấm hai lần</h3><p>Mạng chập chờn hay lỡ bấm đúp, Vioi vẫn chỉ ghi một lần. Khi bạn hủy một giao dịch, bản gốc vẫn còn trong lịch sử để kiểm tra.</p></div>
          </div>
        </div>
      </section>

      <section className="wrap promises-band" aria-labelledby="p-h">
        <h2 id="p-h">An tâm quản lý tiền bạc</h2>
        <ul className="promises">
          <li><Icon name="wallet" size={20} /><h3>Không giữ tiền</h3><p>Vioi không phải ví điện tử hay ngân hàng. Tiền của bạn vẫn ở chỗ cũ.</p></li>
          <li><Icon name="lock" size={20} /><h3>Không cần mật khẩu ngân hàng</h3><p>Bạn tự ghi hoặc nhập tệp CSV. Vioi không đăng nhập vào tài khoản ngân hàng nào.</p></li>
          <li><Icon name="users" size={20} /><h3>Bảo vệ thông tin tài chính riêng tư</h3><p>Trong sổ chung, mục bạn đánh dấu riêng tư chỉ mình bạn thấy, kể cả với chủ sổ.</p></li>
          <li><Icon name="book" size={20} /><h3>Mang dữ liệu đi lúc nào cũng được</h3><p>Tải dữ liệu của bạn hoặc xóa tài khoản ngay trong phần Cài đặt. Vioi không bán dữ liệu.</p></li>
        </ul>
        <p><Link href="/privacy" className="textlink">Vioi lưu những gì và bạn có những quyền gì</Link></p>
      </section>

      <section className="wrap roadmap-band" aria-labelledby="r-h">
        <p className="eyebrow rv"><span className="soon-dot" aria-hidden="true" />Lộ trình</p>
        <h2 id="r-h" className="rv">Vioi đang không ngừng hoàn thiện</h2>
        <p className="lede rv">Những tính năng mới đang được phát triển để giúp bạn tiết kiệm thời gian, hiểu rõ tình hình tài chính và chủ động hơn trong các quyết định về tiền bạc. Ghi chép trên Vioi luôn miễn phí. Các tính năng dưới đây chưa dùng được và sẽ vào các gói Plus, Pro và Gia đình khi chính thức ra mắt.</p>
        <RoadmapStages compact />
        <div className="actions"><Link href="/tinh-nang#lo-trinh" className="textlink">Xem lộ trình chi tiết</Link><Link href="/pricing#goi" className="textlink">So sánh các gói</Link></div>
      </section>

      <section className="cta-band" id="nhan-tin" aria-labelledby="w-h">
        <div className="wrap split">
          <div>
            <h2 id="w-h">Nhận thông báo khi ra mắt</h2>
            <p className="lede">Bạn có thể dùng Vioi trên web ngay hôm nay. Để lại email để Vioi báo khi ứng dụng iPhone có mặt trên App Store.</p>
          </div>
          <WaitlistForm />
        </div>
      </section>
    </>
  );
}
