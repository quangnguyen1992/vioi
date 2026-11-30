// Public website shell: quiet header (wordmark, four links, one action), the page, and the legal footer.
import Link from 'next/link';
import { LEGAL, PAGES } from '../../lib/site.ts';
import { Wordmark } from './wordmark.tsx';
import './site.css';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site">
      <a className="skip" href="#main">Bỏ qua điều hướng</a>
      <header className="site-head">
        <div className="wrap head-row">
          <Link href="/" className="home-link" aria-label="Vioi, trang chủ"><Wordmark /></Link>
          <nav aria-label="Trang" className="head-nav">
            <Link href="/tinh-nang">Tính năng</Link>
            <Link href="/pricing">Bảng giá</Link>
            <Link href="/tools/loan">Công cụ</Link>
            <Link href="/gioi-thieu">Về Vioi</Link>
          </nav>
          <Link href="/app/dang-nhap" className="btn small">Đăng nhập</Link>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="site-foot">
        <div className="wrap foot-grid">
          <div>
            <Wordmark height={24} />
            <p className="muted">Hiểu tiền, vui sống.</p>
          </div>
          <nav aria-label="Liên kết cuối trang"><ul>{PAGES.slice(1).map(p => <li key={p.href}><Link href={p.href}>{p.label}</Link></li>)}</ul></nav>
          <p className="legal">
            Vioi được phát triển bởi {LEGAL.brand} ({LEGAL.company}), thành viên của {LEGAL.group}. MST {LEGAL.taxCode}.
            <br />Vioi đang thử nghiệm và chưa phát hành chính thức.
          </p>
        </div>
      </footer>
    </div>
  );
}
