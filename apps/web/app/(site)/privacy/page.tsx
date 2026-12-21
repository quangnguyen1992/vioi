// Privacy notice. Describes only what the code does today (see packages/db migrations and apps/api routes).
// Published for 1.0; legal review remains the owner's call (B6). Processors named: Vercel, Neon, Resend, Google, Anthropic, Apple.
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
  { id: 'ung-vien', label: 'Ứng viên tuyển dụng' },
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
        <p className="stamp rise" style={{ ['--d' as string]: 2 }}>Cập nhật ngày 01/12/2026</p>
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
              <li><strong>Gói Vioi Plus:</strong> nếu bạn mua trong ứng dụng iPhone, Vioi lưu mã giao dịch gốc do Apple cấp, gói đã mua, ngày hết hạn và trạng thái hoàn tiền. Vioi không nhận số thẻ hay thông tin thanh toán của bạn, phần đó do Apple xử lý.</li>
              <li><strong>Gợi ý danh mục bằng AI (nếu bạn bật):</strong> số lượt đã dùng trong tháng.</li>
              <li><strong>Thông tin kỹ thuật:</strong> địa chỉ IP được dùng tạm thời để giới hạn số lần thử, chống lạm dụng.</li>
            </ul>
            <p>Vioi không hỏi mật khẩu ngân hàng, không kết nối vào tài khoản ngân hàng và không giữ tiền của bạn. Website không dùng cookie quảng cáo hay công cụ theo dõi của bên thứ ba. Công cụ tính lịch trả nợ chạy ngay trong trình duyệt, số liệu bạn nhập ở đó không được gửi đi.</p></section>

          <section id="su-dung"><h2>Vioi dùng dữ liệu để làm gì</h2>
            <ul>
              <li>Cho bạn đăng nhập và hiện đúng số liệu của bạn.</li>
              <li>Tính toán tổng thu chi, ngân sách, tài sản ròng và lịch trả nợ. Các phép tính tiền làm bằng số nguyên, không dùng AI.</li>
              <li>Chia sẻ đúng những gì bạn cho phép với thành viên trong sổ chung hoặc nhóm chia tiền.</li>
              <li>Trả lời tin nhắn và gửi tin ra mắt cho người đã đăng ký.</li>
              <li>Gợi ý danh mục bằng AI khi bạn bật tính năng này (xem mục bên dưới).</li>
              <li>Xác nhận gói Vioi Plus bạn đã mua với Apple.</li>
              <li>Bảo vệ tài khoản và hệ thống.</li>
            </ul>
            <p>Vioi không bán dữ liệu của bạn và không dùng số liệu tài chính của bạn để quảng cáo.</p></section>

          <section id="ai-thay"><h2>Ai có thể thấy dữ liệu</h2>
            <p>Trong sổ chung, thành viên thấy các mục chung theo vai trò của họ. Mục bạn đánh dấu riêng tư chỉ mình bạn thấy, kể cả với chủ sổ. Phía Vioi, chỉ một số ít người vận hành được truy cập khi cần hỗ trợ hoặc xử lý sự cố, và việc truy cập đều được ghi lại.</p>
            <p>Vioi dùng các nhà cung cấp dịch vụ sau. Họ chỉ xử lý dữ liệu theo yêu cầu của Vioi, và máy chủ của họ có thể đặt ngoài Việt Nam:</p>
            <ul>
              <li><strong>Vercel:</strong> chạy website và máy chủ ứng dụng.</li>
              <li><strong>Neon:</strong> cơ sở dữ liệu PostgreSQL lưu số liệu của bạn.</li>
              <li><strong>Resend:</strong> gửi và nhận email của hệ thống, ví dụ mã đăng nhập.</li>
              <li><strong>Google Workspace:</strong> hộp thư Vioi dùng để trả lời bạn.</li>
              <li><strong>Anthropic:</strong> chỉ khi bạn bật gợi ý danh mục bằng AI. Khi Vioi không tự nhận ra danh mục từ lịch sử của bạn hay từ khoá quen thuộc, nội dung bạn vừa gõ (đã bỏ mọi con số, nên không có số tiền) và tên các danh mục trong sổ được gửi tới Anthropic để chọn một danh mục. Anthropic không nhận email, số dư hay các giao dịch khác của bạn. Nội dung gõ được gửi nguyên văn (trừ con số), nên nếu ghi chú có tên người khác thì tên đó cũng được gửi. AI chỉ gợi ý, bạn luôn là người chọn, và bạn tắt được bất cứ lúc nào.</li>
              <li><strong>Apple:</strong> xử lý thanh toán khi bạn mua Vioi Plus trong ứng dụng iPhone.</li>
            </ul>
            <p><strong>Ghi bằng giọng nói trên web:</strong> khi bạn bấm micro, Vioi dùng tính năng nhận giọng nói có sẵn của trình duyệt. Tiếng nói do nhà phát triển trình duyệt xử lý theo chính sách của họ (ví dụ Google với Chrome, Apple với Safari, có khi ngay trên máy), không qua máy chủ Vioi. Vioi không nhận và không lưu bản ghi âm. Chữ nghe được chỉ điền vào ô; khi bạn bấm “Đọc câu”, câu đó được xử lý như câu bạn tự gõ, kể cả gợi ý danh mục bằng AI nếu bạn đã bật. Không có gì được lưu cho tới khi bạn xác nhận. Lần đầu dùng, Vioi hỏi bạn trước; nếu không muốn, bạn cứ gõ câu vào ô.</p></section>

          <section id="luu-tru"><h2>Lưu trữ bao lâu</h2>
            <ul>
              <li>Số liệu tài khoản: đến khi bạn xoá tài khoản.</li>
              <li>Tin nhắn qua trang hỗ trợ: không quá 24 tháng. Việc xoá do người vận hành Vioi thực hiện.</li>
              <li>Email đăng ký nhận tin: đến khi bạn yêu cầu xoá hoặc khi Vioi đã gửi tin ra mắt.</li>
              <li>Hồ sơ ứng tuyển: tối đa 12 tháng kể từ ngày nộp, sau đó tự động xoá.</li>
            </ul></section>

          <section id="quyen"><h2>Quyền của bạn</h2>
            <p>Bạn có quyền xem, sửa, xuất và xoá dữ liệu của mình, rút lại sự đồng ý, và phản đối hoặc hạn chế việc xử lý.</p>
            <ul>
              <li><strong>Xuất dữ liệu:</strong> bạn tự tải một tệp JSON chứa dữ liệu của mình trong phần Cài đặt & dữ liệu của ứng dụng web (đăng nhập tại vioi.app/app).</li>
              <li><strong>Xoá tài khoản:</strong> bạn tự xoá trong cùng trang đó. Các sổ chỉ có mình bạn bị xoá hoàn toàn. Trong sổ chung còn người khác, các mục riêng tư của bạn bị xoá, còn các giao dịch và ghi chú chung được giữ lại để sổ của họ không sai lệch, và không còn gắn với email hay tên của bạn. Nếu bạn là chủ duy nhất của một sổ chung, bạn cần chuyển quyền chủ sổ trước.</li>
              <li><strong>Email giới thiệu và gợi ý bằng AI:</strong> mặc định tắt, bạn bật hoặc tắt trong cùng trang. Trên iPhone, gợi ý bằng AI bật tắt trong phần Tài khoản.</li>
            </ul>
            <p>Với các quyền còn lại, hoặc nếu bạn không dùng được các nút trên, hãy gửi yêu cầu qua <Link href="/support" className="textlink">trang hỗ trợ</Link> (chọn chủ đề Dữ liệu cá nhân và quyền riêng tư) hoặc email {CONTACT_EMAIL}. Vioi sẽ xác minh bạn là chủ tài khoản trước khi xử lý.</p></section>

          <section id="ung-vien"><h2>Ứng viên tuyển dụng</h2>
            <p>Khi bạn ứng tuyển qua trang <Link href="/careers" className="textlink">Tuyển dụng</Link>, Vioi nhận họ tên, email, số điện thoại (nếu có), đường link CV và lời nhắn bạn gửi. Vioi không nhận tệp tải lên; CV nằm ở nơi bạn chia sẻ link.</p>
            <ul>
              <li><strong>Dùng để làm gì:</strong> xét tuyển cho vị trí bạn chọn và liên hệ với bạn về hồ sơ đó.</li>
              <li><strong>Email:</strong> thư xác nhận khi nhận hồ sơ, một thư cập nhật sau khoảng 3 ngày nếu hồ sơ vẫn đang xem xét, và thư báo mỗi khi trạng thái hồ sơ thay đổi. Các thư này có đường dẫn tới trang Facebook và blog của Vioi, nhưng Vioi không đưa ứng viên vào danh sách nhận thư quảng cáo.</li>
              <li><strong>Ai thấy:</strong> người phụ trách tuyển dụng của Vioi. Hồ sơ cũng được chuyển sang hệ thống tuyển dụng nội bộ của {LEGAL.group}, tập đoàn mà {LEGAL.company} là thành viên, để xử lý tuyển dụng.</li>
              <li><strong>Lưu bao lâu:</strong> tối đa 12 tháng, rồi tự động xoá. Bạn có thể rút hồ sơ hoặc yêu cầu xoá sớm bằng cách trả lời thư xác nhận hoặc gửi email tới {CONTACT_EMAIL}.</li>
            </ul></section>

          <section id="bao-mat"><h2>Bảo mật</h2>
            <p>Kết nối được mã hoá, phiên đăng nhập dùng cookie chỉ máy chủ đọc được, mỗi sổ được tách biệt ở tầng cơ sở dữ liệu. Ứng dụng iPhone lưu bản sao tạm trên máy với chế độ bảo vệ tệp của iOS và có thể khoá bằng Face ID.</p></section>

          <section id="tre-em"><h2>Trẻ em</h2>
            <p>Vioi dành cho người từ 18 tuổi trở lên.</p></section>
        </article>
      </div>
    </>
  );
}
