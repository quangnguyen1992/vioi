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
  description: 'Sổ thu chi cho người Việt: ghi bằng tiếng Việt quen thuộc, ngoại tệ có quy đổi, đối soát với sao kê, ngân sách, chia tiền với bạn bè, tài sản và khoản vay của cả nhà.',
};

const JSON_LD = {
  '@context': 'https://schema.org', '@type': 'Organization', name: 'Vioi', url: 'https://vioi.app', slogan: 'Hiểu tiền, vui sống.',
  parentOrganization: { '@type': 'Organization', name: 'Công ty Cổ phần Học thuật Thông minh', alternateName: 'Clever Academy', taxID: '0106793422' },
};

const ROWS = [
  {
    id: 'ghi', eyebrow: 'Vioi Money', title: 'Ghi một khoản chi trong vài giây',
    body: 'Gõ “phở 50k” hay “lương 25tr”, hoặc bấm trên bàn phím số có sẵn phép cộng trừ nhân chia. Lịch tháng cho thấy ngày nào tiêu nhiều, bấm vào là thấy từng khoản.',
    points: ['Hiểu cách viết 45k, 2,5tr, 1 tỷ', 'Nhập sao kê CSV, nhập lại không bị trùng', 'Báo cáo theo danh mục và cả năm'],
    art: <CalendarVignette />,
  },
  {
    id: 'ngoai-te', eyebrow: 'Ngoại tệ và đối soát', title: 'Tiêu bằng đô, sổ vẫn tính bằng đồng',
    body: 'Ví USD, EUR, JPY và 12 loại tiền khác. Ghi khoản chi bằng ngoại tệ theo tỷ giá bạn được áp, Vioi quy ra đồng và giữ cả hai con số. Cuối tháng, đối chiếu từng ví với sao kê ngân hàng.',
    points: ['Tỷ giá do bạn nhập, Vioi nhớ tỷ giá lần trước', 'Đối soát cho thấy giao dịch từ lần khớp trước', 'Bút toán điều chỉnh chỉ ghi khi bạn chọn'],
    art: <FxVignette />,
  },
  {
    id: 'ke-hoach', eyebrow: 'Vioi Plan', title: 'Biết còn bao nhiêu trước khi tiêu',
    body: 'Đặt hạn mức cho từng danh mục mỗi tháng và mục tiêu tiết kiệm có hạn chót. Vioi cho thấy phần còn lại và khoản nào đã vượt.',
    points: ['Hạn mức riêng cho từng danh mục', 'Mục tiêu có số tiền và ngày cần đạt', 'Tổng quan so với tháng trước'],
    art: <PlanVignette />,
  },
  {
    id: 'chia-tien', eyebrow: 'Vioi Together', title: 'Đi chơi xong, chia tiền không ngại',
    body: 'Ai trả gì cứ ghi vào nhóm. Vioi tính mỗi người còn nợ bao nhiêu và gợi ý cách trả ít lần chuyển khoản nhất, kèm thông tin VietQR của người nhận.',
    points: ['Chia đều hoặc theo phần', 'Bạn bè không cần cài Vioi', 'Đánh dấu đã trả khi chuyển xong'],
    art: <SplitVignette />,
  },
  {
    id: 'tai-san', eyebrow: 'Vioi Assets', title: 'Cả nhà có bao nhiêu, nợ bao nhiêu',
    body: 'Ghi tài sản và khoản vay để thấy tài sản ròng. Lịch trả nợ tách gốc và lãi từng tháng, theo dư nợ giảm dần hoặc trả đều. Giá trị chưa biết để trống, không bị tính thành 0.',
    points: ['Lịch trả nợ làm tròn đến đồng', 'Ví ngoại tệ quy đổi theo tỷ giá mới nhất', 'Sổ chung với gia đình, mục riêng vẫn riêng'],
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
            <p className="eyebrow"><span className="dot" aria-hidden="true" />Sổ thu chi cho người Việt</p>
            <h1>Hiểu tiền, vui sống.</h1>
            <p className="lede">Vioi ghi thu chi bằng tiếng Việt quen thuộc, quy đổi ngoại tệ, đối soát với sao kê, chia tiền với bạn bè và theo dõi tài sản của cả nhà ở một nơi.</p>
            <div className="actions">
              <Link href="/app/dang-nhap" className="btn">Dùng thử trên web</Link>
              <Link href="/tinh-nang" className="textlink">Xem các tính năng</Link>
            </div>
            <ul className="facts">
              <li><Icon name="check" size={16} />Ghi chép miễn phí</li>
              <li><Icon name="check" size={16} />Không hỏi mật khẩu ngân hàng</li>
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
          <h2 id="l-h">Sổ sách tính như kế toán, đọc như nhật ký</h2>
          <div className="ledger-grid">
            <div><span className="big">Số nguyên</span><h3>cho mọi số tiền</h3><p>Số tiền lưu bằng đồng hoặc xu, không dùng số thập phân trôi nổi. Phép chia và quy đổi làm tròn một lần, theo cùng một quy tắc ở máy chủ và trong ứng dụng.</p></div>
            <div><span className="big">Hai vế</span><h3>cho mỗi giao dịch</h3><p>Tiền ra khỏi ví nào thì vào danh mục đó, luôn cân bằng. Cơ sở dữ liệu từ chối mọi bút toán lệch.</p></div>
            <div><span className="big">Một lần</span><h3>dù lỡ bấm hai lần</h3><p>Mạng chập chờn hay lỡ bấm đúp, Vioi vẫn chỉ ghi một lần. Muốn sửa thì đảo bút toán, bản gốc vẫn còn để đối chiếu.</p></div>
          </div>
        </div>
      </section>

      <section className="wrap promises-band" aria-labelledby="p-h">
        <h2 id="p-h">Tiền của bạn, dữ liệu của bạn</h2>
        <ul className="promises">
          <li><Icon name="wallet" size={20} /><h3>Không giữ tiền</h3><p>Vioi không phải ví điện tử hay ngân hàng. Tiền của bạn vẫn ở chỗ cũ.</p></li>
          <li><Icon name="lock" size={20} /><h3>Không cần mật khẩu ngân hàng</h3><p>Bạn tự ghi hoặc nhập tệp CSV. Vioi không đăng nhập vào tài khoản ngân hàng nào.</p></li>
          <li><Icon name="users" size={20} /><h3>Mục riêng là riêng</h3><p>Trong sổ chung, mục bạn đánh dấu riêng tư chỉ mình bạn thấy, kể cả với chủ sổ.</p></li>
          <li><Icon name="book" size={20} /><h3>Mang dữ liệu đi lúc nào cũng được</h3><p>Tải dữ liệu của bạn hoặc xoá tài khoản ngay trong phần Cài đặt. Vioi không bán dữ liệu.</p></li>
        </ul>
      </section>

      <section className="wrap roadmap-band" aria-labelledby="r-h">
        <p className="eyebrow rv"><span className="soon-dot" aria-hidden="true" />Lộ trình</p>
        <h2 id="r-h" className="rv">Sổ sách miễn phí hôm nay, bớt việc tay hơn ngày mai</h2>
        <p className="lede rv">Ghi chép trên Vioi luôn miễn phí. Những gì Vioi đang làm tiếp sẽ vào các gói Plus, Pro và Gia đình, chỉ khi đã chạy thật.</p>
        <RoadmapStages compact />
        <div className="actions"><Link href="/tinh-nang#lo-trinh" className="textlink">Xem lộ trình chi tiết</Link><Link href="/pricing#goi" className="textlink">So sánh các gói</Link></div>
      </section>

      <section className="cta-band" id="nhan-tin" aria-labelledby="w-h">
        <div className="wrap split">
          <div>
            <h2 id="w-h">Nhận tin từ Vioi</h2>
            <p className="lede">Dùng Vioi trên web ngay hôm nay. Để lại email, Vioi báo bạn khi ứng dụng iPhone có trên App Store.</p>
          </div>
          <WaitlistForm />
        </div>
      </section>
    </>
  );
}
