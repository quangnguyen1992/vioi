// Features in detail. The groups describe what a person can do today (web app, plus the iPhone app where a line
// says so). The roadmap below them comes from ../roadmap.ts and is always marked "Sắp có", never as available.
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon, type Glyph } from '../../app/icons.tsx';
import { RoadmapStages, Soon } from '../roadmap-view.tsx';

export const metadata: Metadata = {
  title: 'Tính năng',
  description: 'Những gì Vioi làm được hôm nay: thu chi, ngoại tệ và đối soát, ngân sách, mục tiêu, chia tiền, tài sản, khoản vay, sổ chung gia đình và bảo mật. Kèm lộ trình các tính năng sắp có.',
};

const GROUPS: { id: string; icon: Glyph; name: string; title: string; items: [string, string][] }[] = [
  { id: 'money', icon: 'wallet', name: 'Vioi Money', title: 'Thu chi hằng ngày', items: [
    ['Gõ nhanh bằng tiếng Việt', '“cà phê 45k”, “lương 25tr”: Vioi điền số tiền, loại và gợi ý danh mục để bạn xem lại trước khi ghi.'],
    ['Bàn phím số có phép tính', 'Cộng, trừ, nhân, chia ngay khi nhập. Phép chia làm tròn đến đồng.'],
    ['Lịch tháng', 'Mỗi ngày một ô với tổng thu chi, ngày tiêu nhiều nổi bật. Tìm theo ghi chú hoặc danh mục.'],
    ['Danh mục tự nhận', 'Vioi học từ những lần bạn ghi trước và từ khoá quen thuộc để chọn sẵn danh mục. Trên web và iPhone, nếu bạn bật, AI gợi ý thêm khi Vioi chưa nhận ra; AI không tính tiền và không tự ghi sổ.'],
    ['Báo cáo', 'Cơ cấu chi theo danh mục, so với tháng trước, và thu chi từng tháng trong năm.'],
    ['Nhập sao kê CSV', 'Xem trước từng dòng trước khi ghi. Nhập lại cùng tệp không tạo bản trùng.'],
    ['Đảo bút toán', 'Không xoá lịch sử. Ghi sai thì đảo, bản gốc và bản đảo đều còn để đối chiếu.'],
  ] },
  { id: 'fx', icon: 'transfer', name: 'Ngoại tệ', title: 'Ngoại tệ và đối soát', items: [
    ['15 loại ngoại tệ', 'USD, EUR, JPY, KRW, CNY, SGD, THB, GBP, AUD, CAD, HKD, TWD, MYR, CHF, NZD. Ví và thẻ giữ số dư bằng đúng loại tiền đó.'],
    ['Quy đổi khi ghi', 'Nhập số tiền bằng ngoại tệ và tỷ giá bạn được áp, Vioi cho thấy ngay số đồng tương ứng và lưu cả hai.'],
    ['Tỷ giá của bạn', 'Vioi không tự lấy tỷ giá thị trường. Bạn nhập tỷ giá theo ngày, Vioi nhớ tỷ giá dùng lần trước.'],
    ['Tài sản ròng có ngoại tệ', 'Ví ngoại tệ được quy ra đồng theo tỷ giá mới nhất; chưa có tỷ giá thì Vioi nói rõ, không tự đoán.'],
    ['Đối soát với sao kê', 'Nhập số dư trên sao kê, xem chênh lệch và các giao dịch từ lần khớp trước.'],
    ['Điều chỉnh khi bạn chọn', 'Nếu muốn, Vioi ghi một bút toán điều chỉnh đúng bằng phần chênh. Không chọn thì chỉ lưu lại để xem sau.'],
  ] },
  { id: 'plan', icon: 'target', name: 'Vioi Plan', title: 'Ngân sách và mục tiêu', items: [
    ['Hạn mức theo danh mục', 'Đặt số tiền tối đa cho từng danh mục chi mỗi tháng, thấy ngay còn bao nhiêu.'],
    ['Mục tiêu tiết kiệm', 'Số tiền cần có và ngày cần đạt, kèm phần trăm đã đạt.'],
    ['Tổng quan tháng', 'Thu, chi, dòng tiền 6 tháng và các khoản lặp lại hằng tháng như tiền nhà, điện, internet.'],
  ] },
  { id: 'together', icon: 'users', name: 'Vioi Together', title: 'Chia tiền cùng bạn bè', items: [
    ['Nhóm chi tiêu', 'Mỗi chuyến đi hay bữa ăn là một nhóm. Ai trả gì ghi vào, chia đều hoặc theo phần.'],
    ['Cách trả gọn nhất', 'Vioi tính số dư từng người và gợi ý ít lần chuyển khoản nhất.'],
    ['VietQR', 'Kèm thông tin VietQR của người nhận để chuyển khoản cho nhanh. Bạn bè không cần cài Vioi.'],
  ] },
  { id: 'assets', icon: 'layers', name: 'Vioi Assets', title: 'Tài sản và khoản vay', items: [
    ['Tài sản ròng', 'Ghi tài sản và khoản nợ để thấy tài sản ròng. Giá trị chưa biết để trống, không bị tính thành 0.'],
    ['Lịch trả nợ', 'Dư nợ giảm dần hoặc trả đều hằng tháng, tách gốc và lãi từng kỳ, làm tròn đến đồng.'],
    ['Công cụ miễn phí', 'Tính lịch trả nợ trên web không cần đăng nhập.'],
  ] },
  { id: 'family', icon: 'book', name: 'Sổ chung', title: 'Sổ chung với gia đình', items: [
    ['Nhiều thành viên', 'Mời người thân vào sổ với vai trò chủ sổ, quản trị, thành viên hoặc chỉ xem.'],
    ['Mục riêng tư', 'Ví và giao dịch đánh dấu riêng chỉ mình bạn thấy, kể cả với chủ sổ.'],
    ['Ẩn số tiền', 'Một nút để che mọi con số khi mở Vioi ở chỗ đông người.'],
  ] },
  { id: 'safety', icon: 'lock', name: 'An toàn', title: 'Bảo mật và dữ liệu', items: [
    ['Đăng nhập bằng mã email', 'Không mật khẩu để lộ. Bật thêm ứng dụng xác thực (TOTP) nếu muốn.'],
    ['Quản lý phiên đăng nhập', 'Xem thiết bị đang đăng nhập và đăng xuất từ xa.'],
    ['Tải và xoá dữ liệu', 'Tải dữ liệu của bạn hoặc xoá tài khoản ngay trong Cài đặt.'],
  ] },
];

export default function Features() {
  return (
    <>
      <header className="wrap page-hero">
        <p className="eyebrow"><span className="dot" aria-hidden="true" />Tính năng</p>
        <h1>Những gì Vioi làm được hôm nay, và sắp tới</h1>
        <p className="lede">Các nhóm dưới đây đã dùng được trên bản web. Những gì đang làm nằm riêng ở phần Lộ trình cuối trang, luôn có dấu <Soon /> để không lẫn với phần đã có.</p>
        <nav className="jump" aria-label="Nhóm tính năng">{GROUPS.map(g => <a key={g.id} href={`#${g.id}`}>{g.title}</a>)}<a href="#lo-trinh">Lộ trình</a></nav>
      </header>
      {GROUPS.map(g => (
        <section key={g.id} id={g.id} className="wrap fgroup" aria-labelledby={`${g.id}-h`}>
          <div className="fg-head">
            <span className="fg-icon" aria-hidden="true"><Icon name={g.icon} size={20} /></span>
            <p className="eyebrow">{g.name}</p>
            <h2 id={`${g.id}-h`}>{g.title}</h2>
          </div>
          <dl className="fg-items">{g.items.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
        </section>
      ))}
      <section id="lo-trinh" className="wrap roadmap-band" aria-labelledby="lo-trinh-h">
        <p className="eyebrow"><span className="soon-dot" aria-hidden="true" />Lộ trình, sắp có</p>
        <h2 id="lo-trinh-h">Vioi đang làm gì tiếp</h2>
        <p className="lede">Thứ tự là kế hoạch, chưa phải lời hứa về ngày ra mắt. Vioi không hỏi mật khẩu ngân hàng và không tự ghi sổ thay bạn, kể cả ở những tính năng này. Xem gói nào sẽ có gì ở <Link href="/pricing#goi" className="textlink">Bảng giá</Link>.</p>
        <RoadmapStages />
      </section>
      <section className="cta-band">
        <div className="wrap cta-row">
          <h2>Thử với sổ của bạn</h2>
          <div className="actions"><Link href="/app/dang-nhap" className="btn">Dùng thử trên web</Link><Link href="/pricing" className="textlink">Xem bảng giá</Link></div>
        </div>
      </section>
    </>
  );
}
