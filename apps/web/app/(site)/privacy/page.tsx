// Privacy notice. Describes only what the code does today (see packages/db migrations and apps/api routes).
// Status: draft pending legal review (B6). Providers not yet chosen (hosting, B1) are named as such.
import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTACT_EMAIL, LEGAL } from '../../../lib/site.ts';
import { Toc, type TocItem } from '../legal.tsx';

export const metadata: Metadata = { title: 'Quyền riêng tư', description: 'Vioi thu thập dữ liệu gì, dùng để làm gì, lưu bao lâu và bạn có những quyền gì.' };

const TOC: TocItem[] = [
  { id: 'trach-nhiem', label: 'Ai chịu trách nhiệm' },
  { id: 'thu-thap', label: 'Vioi thu thập gì' },
  { id: 'su-dung', label: 'Dùng để làm gì' },
  { id: 'ai-thay', label: 'Ai có thể thấy dữ liệu' },
  { id: 'luu-tru', label: 'Lưu trữ bao lâu' },
  { id: 'quyen', label: 'Quyền của bạn' },
  { id: 'bao-mat', label: 'Bảo mật' },
  { id: 'tre-em', label: 'Trẻ em' },
];

export default function Privacy() {
  return (
    <>
      <div className="read-progress" aria-hidden="true" />
      <header className="wrap page-hero legal-hero">
        <p className="eyebrow rise"><span className="dot" aria-hidden="true" />Pháp lý</p>
        <h1 className="rise" style={{ ['--d' as string]: 1 }}>Chính sách quyền riêng tư</h1>
        <p className="stamp rise" style={{ ['--d' as string]: 2 }}>Cập nhật ngày 30/11/2026</p>
        <p className="draft-note rise" style={{ ['--d' as string]: 3 }}>Đây là bản nháp trong giai đoạn thử nghiệm, đang chờ rà soát pháp lý. Bản chính thức sẽ được đăng trước khi Vioi ra mắt, và Vioi sẽ báo bạn nếu có thay đổi quan trọng.</p>
      </header>

      <div className="wrap legal">
        <Toc items={TOC} />
        <article className="legal-body">
          <section id="trach-nhiem"><h2>Ai chịu trách nhiệm về dữ liệu của bạn</h2>
            <p>{LEGAL.company} ({LEGAL.brand}), thành viên của {LEGAL.group}, mã số thuế {LEGAL.taxCode}, là đơn vị phát triển Vioi và chịu trách nhiệm xử lý dữ liệu cá nhân của bạn. Liên hệ: <a className="textlink" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p></section>

          <section id="thu-thap"><h2>Vioi thu thập gì</h2>
            <ul>
              <li><strong>Tài khoản:</strong> email để gửi mã đăng nhập, tên hiển thị nếu bạn đặt, ngôn ngữ và múi giờ.</li>
              <li><strong>Số liệu bạn tự nhập:</strong> ví, danh mục, khoản thu chi, ngân sách, mục tiêu, tài sản, khoản vay, nhóm chia tiền và thông tin VietQR bạn điền cho người nhận.</li>
              <li><strong>Phiên đăng nhập và bảo mật:</strong> phiên đăng nhập, thiết lập xác thực hai lớp nếu bạn bật, nhật ký các thao tác quan trọng (ví dụ đăng nhập, mời thành viên) để phát hiện truy cập bất thường.</li>
              <li><strong>Biểu mẫu trên website:</strong> email đăng ký nhận tin, hoặc tên, email và nội dung tin nhắn bạn gửi qua trang hỗ trợ, kèm thời điểm bạn đồng ý.</li>
              <li><strong>Thông tin kỹ thuật:</strong> địa chỉ IP được dùng tạm thời để giới hạn số lần thử, chống lạm dụng.</li>
            </ul>
            <p>Vioi không hỏi mật khẩu ngân hàng, không kết nối vào tài khoản ngân hàng và không giữ tiền của bạn. Website không dùng cookie quảng cáo hay công cụ theo dõi của bên thứ ba. Công cụ tính lịch trả nợ chạy ngay trong trình duyệt, số liệu bạn nhập ở đó không được gửi đi.</p></section>

          <section id="su-dung"><h2>Vioi dùng dữ liệu để làm gì</h2>
            <ul>
              <li>Cho bạn đăng nhập và hiện đúng số liệu của bạn.</li>
              <li>Tính toán tổng thu chi, ngân sách, tài sản ròng và lịch trả nợ. Các phép tính tiền làm bằng số nguyên, không dùng AI.</li>
              <li>Chia sẻ đúng những gì bạn cho phép với thành viên trong sổ chung hoặc nhóm chia tiền.</li>
              <li>Trả lời tin nhắn và gửi tin ra mắt cho người đã đăng ký.</li>
              <li>Bảo vệ tài khoản và hệ thống.</li>
            </ul>
            <p>Vioi không bán dữ liệu của bạn và không dùng số liệu tài chính của bạn để quảng cáo.</p></section>

          <section id="ai-thay"><h2>Ai có thể thấy dữ liệu</h2>
            <p>Trong sổ chung, thành viên thấy các mục chung theo vai trò của họ. Mục bạn đánh dấu riêng tư chỉ mình bạn thấy, kể cả với chủ sổ. Phía Vioi, chỉ một số ít người vận hành được truy cập khi cần hỗ trợ hoặc xử lý sự cố, và việc truy cập đều được ghi lại.</p>
            <p>Vioi dùng nhà cung cấp dịch vụ để vận hành: Resend để gửi và nhận email của hệ thống, Google Workspace cho hộp thư Vioi dùng để trả lời bạn. Nhà cung cấp máy chủ và cơ sở dữ liệu sẽ được nêu tên tại đây trước khi ra mắt. Các bên này chỉ xử lý dữ liệu theo yêu cầu của Vioi.</p></section>

          <section id="luu-tru"><h2>Lưu trữ bao lâu</h2>
            <ul>
              <li>Số liệu tài khoản: đến khi bạn xoá tài khoản.</li>
              <li>Tin nhắn qua trang hỗ trợ: không quá 24 tháng. Trong giai đoạn thử nghiệm, việc xoá do người vận hành thực hiện.</li>
              <li>Email đăng ký nhận tin: đến khi bạn yêu cầu xoá hoặc khi Vioi đã gửi tin ra mắt.</li>
            </ul></section>

          <section id="quyen"><h2>Quyền của bạn</h2>
            <p>Bạn có quyền xem, sửa, xuất và xoá dữ liệu của mình, rút lại sự đồng ý, và phản đối hoặc hạn chế việc xử lý.</p>
            <ul>
              <li><strong>Xuất dữ liệu:</strong> bạn tự tải một tệp JSON chứa dữ liệu của mình trong phần Cài đặt & dữ liệu của ứng dụng web (đăng nhập tại vioi.app/app).</li>
              <li><strong>Xoá tài khoản:</strong> bạn tự xoá trong cùng trang đó. Các sổ chỉ có mình bạn bị xoá hoàn toàn. Trong sổ chung còn người khác, các mục riêng tư của bạn bị xoá, còn các giao dịch và ghi chú chung được giữ lại để sổ của họ không sai lệch, và không còn gắn với email hay tên của bạn. Nếu bạn là chủ duy nhất của một sổ chung, bạn cần chuyển quyền chủ sổ trước.</li>
              <li><strong>Email giới thiệu:</strong> mặc định tắt, bạn bật hoặc tắt trong cùng trang.</li>
            </ul>
            <p>Với các quyền còn lại, hoặc nếu bạn không dùng được các nút trên, hãy gửi yêu cầu qua <Link href="/support" className="textlink">trang hỗ trợ</Link> (chọn chủ đề Dữ liệu cá nhân và quyền riêng tư) hoặc email {CONTACT_EMAIL}. Vioi sẽ xác minh bạn là chủ tài khoản trước khi xử lý.</p></section>

          <section id="bao-mat"><h2>Bảo mật</h2>
            <p>Kết nối được mã hoá, phiên đăng nhập dùng cookie chỉ máy chủ đọc được, mỗi sổ được tách biệt ở tầng cơ sở dữ liệu. Ứng dụng iPhone lưu bản sao tạm trên máy với chế độ bảo vệ tệp của iOS và có thể khoá bằng Face ID.</p></section>

          <section id="tre-em"><h2>Trẻ em</h2>
            <p>Vioi dành cho người từ 18 tuổi trở lên.</p></section>
        </article>
      </div>
    </>
  );
}
