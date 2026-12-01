// Public website shell: quiet header (wordmark, four links, one action), the page, and the legal footer.
import Link from 'next/link';
import { FACEBOOK_URL, LEGAL, PAGES } from '../../lib/site.ts';
import { HeadNav } from './head-nav.tsx';
import { Wordmark } from './wordmark.tsx';
import './site.css';
import './pages.css';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site">
      <a className="skip" href="#main">Bỏ qua điều hướng</a>
      <header className="site-head">
        <div className="wrap head-row">
          <Link href="/" className="home-link" aria-label="Vioi, trang chủ"><Wordmark /></Link>
          <HeadNav />
          <Link href="/app/dang-nhap" className="btn small">Đăng nhập</Link>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="site-foot">
        <div className="wrap foot-grid">
          <div>
            <Wordmark height={24} />
            <p className="muted">Hiểu tiền, vui sống.</p>
            <a className="social" href={FACEBOOK_URL} rel="noopener" target="_blank">
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.62 23.1 24 18.1 24 12.07Z"/></svg>
              Facebook Vioi<span className="skip"> (mở thẻ mới)</span>
            </a>
          </div>
          <nav aria-label="Liên kết cuối trang"><ul>{PAGES.slice(1).map(p => <li key={p.href}><Link href={p.href}>{p.label}</Link></li>)}</ul></nav>
          <p className="legal">
            Vioi được phát triển bởi {LEGAL.brand} ({LEGAL.company}), thành viên của {LEGAL.group}. MST {LEGAL.taxCode}.
          </p>
        </div>
      </footer>
    </div>
  );
}
