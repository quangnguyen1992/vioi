// Terms of use. Published for 1.0; legal review remains the owner's call (B6).
import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTACT_EMAIL, LEGAL } from '../../../lib/site.ts';
import { Toc, type TocItem } from '../legal.tsx';

export const metadata: Metadata = { title: 'Điều khoản sử dụng', description: 'Điều khoản sử dụng Vioi, gồm gói Vioi Plus mua qua App Store.' };

const TOC: TocItem[] = [
  { id: 'vioi-la-gi', label: 'Vioi là gì' },
  { id: 'khong-tu-van', label: 'Không phải tư vấn tài chính' },
  { id: 'tai-khoan', label: 'Tài khoản của bạn' },
  { id: 'muc-dich', label: 'Dùng đúng mục đích' },
  { id: 'plus', label: 'Vioi Plus' },
  { id: 'thay-doi', label: 'Thay đổi và gián đoạn' },
  { id: 'du-lieu', label: 'Dữ liệu của bạn' },
  { id: 'lien-he', label: 'Liên hệ' },
];

export default function Terms() {
  return (
    <>
      <div className="read-progress" aria-hidden="true" />
      <header className="wrap page-hero legal-hero">
        <p className="eyebrow rise"><span className="dot" aria-hidden="true" />Pháp lý</p>
        <h1 className="rise" style={{ ['--d' as string]: 1 }}>Điều khoản sử dụng</h1>
        <p className="stamp rise" style={{ ['--d' as string]: 2 }}>Cập nhật ngày 01/12/2026</p>
      </header>

      <div className="wrap legal">
        <Toc items={TOC} />
        <article className="legal-body">
          <section id="vioi-la-gi"><h2>Vioi là gì</h2>
            <p>Vioi là công cụ giúp bạn ghi chép và theo dõi tài chính cá nhân, do {LEGAL.company} ({LEGAL.brand}) phát triển. Vioi không phải ngân hàng, ví điện tử hay tổ chức tín dụng, không giữ tiền và không thực hiện giao dịch thay bạn.</p></section>

          <section id="khong-tu-van"><h2>Không phải tư vấn tài chính</h2>
            <p>Lịch trả nợ, khả năng vay và các con số khác trong Vioi là ước tính dựa trên dữ liệu bạn nhập, để bạn tham khảo. Đây không phải tư vấn đầu tư, tư vấn vay hay cam kết của bất kỳ ngân hàng nào. Trước quyết định lớn, bạn nên đối chiếu với hợp đồng và hỏi ý kiến chuyên gia.</p></section>

          <section id="tai-khoan"><h2>Tài khoản của bạn</h2>
            <ul>
              <li>Bạn từ 18 tuổi trở lên và cung cấp email của chính mình.</li>
              <li>Bạn giữ an toàn hộp thư và thiết bị dùng để đăng nhập.</li>
              <li>Khi mời người khác vào sổ chung, bạn chịu trách nhiệm về việc chia sẻ đó và có thể thu hồi bất cứ lúc nào.</li>
            </ul></section>

          <section id="muc-dich"><h2>Dùng đúng mục đích</h2>
            <p>Bạn không dùng Vioi để lưu nội dung trái pháp luật, dò quét hay tấn công hệ thống, hoặc truy cập dữ liệu của người khác. Vioi có thể tạm khóa tài khoản vi phạm sau khi thông báo cho bạn.</p></section>

          <section id="plus"><h2>Vioi Plus</h2>
            <ul>
              <li>Mọi tính năng ghi chép của Vioi đều miễn phí. Vioi Plus là gói đăng ký tự gia hạn, mua trong ứng dụng Vioi trên iPhone, giá 29.000 ₫ mỗi tháng hoặc 249.000 ₫ mỗi năm (giá trên App Store Việt Nam, đã gồm thuế). Plus nâng lượt gợi ý danh mục bằng AI từ 30 lên 300 mỗi tháng.</li>
              <li>Apple thu tiền qua tài khoản Apple của bạn. Gói tự gia hạn trừ khi bạn hủy ít nhất 24 giờ trước khi kỳ hiện tại kết thúc, trong Cài đặt &gt; Apple ID &gt; Đăng ký. Sau khi hủy, gói vẫn dùng được đến hết kỳ đã trả.</li>
              <li>Giá cho người đăng ký mới có thể tăng khi Plus có thêm tính năng (dự kiến 49.000 ₫ mỗi tháng). Nếu bạn đang đăng ký và gia hạn liên tục, bạn giữ giá đã mua. Nếu gói hết hạn hoặc đã hủy rồi đăng ký lại, giá lúc đăng ký lại sẽ được áp dụng.</li>
              <li>Vioi Pro, Vioi Gia đình và báo cáo nhà đất chưa mở đăng ký. Giá nêu trên trang Bảng giá chỉ là dự kiến; khi ra mắt, Vioi sẽ cập nhật điều khoản này trước khi thu tiền.</li>
              <li>Hoàn tiền do Apple xử lý theo chính sách của Apple, tại reportaproblem.apple.com.</li>
              <li>Gói gắn với tài khoản Vioi đã mua. Xóa tài khoản Vioi không tự hủy gói trên Apple, bạn cần hủy trong Cài đặt của iPhone.</li>
              <li>Ngoài các điều khoản này, việc mua còn theo <a className="textlink" href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">Thỏa thuận cấp phép tiêu chuẩn của Apple</a>.</li>
            </ul></section>

          <section id="thay-doi"><h2>Thay đổi và gián đoạn</h2>
            <p>Vioi có thể cập nhật tính năng, và đôi khi gặp lỗi hoặc phải tạm ngừng để bảo trì. Vioi cố gắng giữ an toàn dữ liệu của bạn, nhưng bạn nên giữ bản gốc các giấy tờ quan trọng ở nơi khác. Khi điều khoản thay đổi quan trọng, Vioi báo trước trong ứng dụng hoặc qua email.</p></section>

          <section id="du-lieu"><h2>Dữ liệu của bạn</h2>
            <p>Số liệu bạn nhập thuộc về bạn. Cách Vioi xử lý dữ liệu được nêu trong <Link href="/privacy" className="textlink">chính sách quyền riêng tư</Link>.</p></section>

          <section id="lien-he"><h2>Liên hệ</h2>
            <p>Mọi câu hỏi về điều khoản, bạn gửi tới <a className="textlink" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p></section>
        </article>
      </div>
    </>
  );
}
