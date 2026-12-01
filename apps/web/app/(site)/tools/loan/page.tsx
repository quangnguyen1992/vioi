// Free loan schedule tool. The calculator is the page's one bright moment; the notes below explain the two
// repayment methods in plain words. Nothing typed here is sent or stored.
import type { Metadata } from 'next';
import Link from 'next/link';
import { LoanCalculator } from './calculator.tsx';

export const metadata: Metadata = {
  title: 'Tính lịch trả nợ',
  description: 'Tính lịch trả nợ theo dư nợ giảm dần hoặc trả đều hằng tháng: tiền gốc, tiền lãi từng tháng và tổng lãi phải trả. Miễn phí, không cần đăng nhập.',
};

const NOTES: [string, string][] = [
  ['Gốc đều, lãi theo dư nợ giảm dần', 'Mỗi tháng trả cùng một phần gốc, còn lãi tính trên số nợ còn lại. Tháng đầu trả nhiều nhất rồi nhẹ dần, và tổng lãi thường thấp hơn.'],
  ['Trả góp đều hằng tháng', 'Mỗi tháng trả gần như cùng một số tiền, dễ lên kế hoạch. Những năm đầu phần lớn là lãi, phần gốc tăng dần về sau, nên tổng lãi cao hơn.'],
  ['Vì sao có thể khác ngân hàng', 'Vioi tính đúng công thức và làm tròn đến đồng. Ngân hàng có thể khác một chút vì phí, ngày trả hay lãi suất thả nổi, nên hãy đối chiếu với hợp đồng vay của bạn.'],
];

export default function LoanTool() {
  return (
    <>
      <header className="wrap page-hero tool-hero">
        <p className="eyebrow rise"><span className="dot" aria-hidden="true" />Công cụ miễn phí</p>
        <h1 className="rise" style={{ ['--d' as string]: 1 }}>Tính lịch trả nợ</h1>
        <p className="lede rise" style={{ ['--d' as string]: 2 }}>Mỗi tháng trả bao nhiêu gốc, bao nhiêu lãi, và cả khoản vay tốn bao nhiêu tiền lãi. Không cần đăng nhập, số liệu bạn nhập không rời khỏi trình duyệt.</p>
      </header>

      <LoanCalculator />

      <section className="wrap loan-notes" aria-labelledby="ln-h">
        <h2 id="ln-h" className="rv">Hai cách trả, hai đường cong</h2>
        <div className="ledger-grid">
          {NOTES.map(([t, d], i) => <div key={t} className="rv" style={{ ['--i' as string]: i }}><h3>{t}</h3><p>{d}</p></div>)}
        </div>
      </section>

      <section className="cta-band">
        <div className="wrap cta-row">
          <div>
            <h2>Theo dõi khoản vay thật của bạn</h2>
            <p className="muted cta-sub">Trong Vioi Assets, khoản vay nằm cạnh tài sản, giúp bạn hiểu rõ tài sản và các khoản nợ.</p>
          </div>
          <div className="actions"><Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link><Link href="/tinh-nang#assets" className="textlink">Xem Vioi Assets</Link></div>
        </div>
      </section>
    </>
  );
}
