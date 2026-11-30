import type { Metadata } from 'next';
import { LoanCalculator } from './calculator.tsx';

export const metadata: Metadata = {
  title: 'Tính lịch trả nợ',
  description: 'Tính lịch trả nợ theo dư nợ giảm dần hoặc trả đều hằng tháng: tiền gốc, tiền lãi từng tháng và tổng lãi phải trả. Miễn phí, không cần đăng nhập.',
};

export default function LoanTool() {
  return (
    <div className="wrap">
      <div className="doc" style={{ paddingBottom: 'var(--vi-space-6)' }}>
        <h1>Tính lịch trả nợ</h1>
        <p className="lede" style={{ marginBottom: 0 }}>Nhập số tiền vay, lãi suất và kỳ hạn để xem mỗi tháng trả bao nhiêu gốc, bao nhiêu lãi. Không cần đăng nhập, Vioi không lưu số liệu bạn nhập ở đây.</p>
      </div>
      <LoanCalculator />
    </div>
  );
}
