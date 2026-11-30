import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Bảng giá', description: 'Vioi miễn phí trong giai đoạn thử nghiệm. Nếu có gói trả phí, Vioi báo trước và bạn tự chọn.' };

// No paid plan exists at 1.0; prices are not announced until the owner approves them.
export default function Pricing() {
  return (
    <div className="wrap doc">
      <h1>Bảng giá</h1>
      <p className="lede">Trong giai đoạn thử nghiệm, Vioi miễn phí và không giới hạn thời gian dùng thử.</p>
      <div className="plan">
        <h2 style={{ fontSize: 20, margin: 0 }}>Vioi</h2>
        <div className="price">0 ₫</div>
        <ul>
          <li>Thu chi, ngân sách và mục tiêu tiết kiệm</li>
          <li>Ví ngoại tệ có quy đổi, đối soát với sao kê</li>
          <li>Chia tiền với bạn bè, kèm thông tin VietQR</li>
          <li>Tài sản, khoản vay và lịch trả nợ</li>
          <li>Sổ chung với gia đình, mục riêng tư vẫn giữ riêng</li>
        </ul>
        <Link href="/app/dang-nhap" className="btn">Dùng thử trên web</Link>
      </div>
      <h2>Sau này có thu phí không?</h2>
      <p>Có thể Vioi sẽ có gói trả phí cho các tính năng mới. Nếu có, Vioi báo trước để bạn tự quyết định có nâng cấp hay không, và không tự trừ tiền của bạn.</p>
      <p>Dù miễn phí hay trả phí, Vioi không bán dữ liệu của bạn.</p>
    </div>
  );
}
