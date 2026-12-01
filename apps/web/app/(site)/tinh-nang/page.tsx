// Features overview: one card per group linking to /tinh-nang/<slug>, then every item in full. The groups describe what a person can do today (web app, plus the iPhone app where a line
// says so). The roadmap below them comes from ../roadmap.ts and is always marked "Sắp có", never as available.
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '../../app/icons.tsx';
import { GROUPS, DETAILS } from '../../../lib/feature-pages.ts';
import { Banner, TONES } from '../banner.tsx';
import { RoadmapStages, Soon } from '../roadmap-view.tsx';

export const metadata: Metadata = {
  title: 'Tính năng',
  description: 'Những gì Vioi làm được hôm nay: thu chi, ngoại tệ và đối soát, ngân sách, mục tiêu, chia tiền, tài sản, khoản vay, sổ chung gia đình và bảo mật. Kèm lộ trình các tính năng sắp có.',
};

export default function Features() {
  return (
    <>
      <header className="wrap page-hero">
        <p className="eyebrow"><span className="dot" aria-hidden="true" />Tính năng</p>
        <h1>Những gì Vioi làm được hôm nay, và sắp tới</h1>
        <p className="lede">Các nhóm dưới đây đã dùng được trên bản web. Những gì đang phát triển nằm riêng ở phần Lộ trình cuối trang, luôn có dấu <Soon /> để không lẫn với phần đã có.</p>
        <nav className="jump" aria-label="Nhóm tính năng">{GROUPS.map(g => <a key={g.id} href={`#${g.id}`}>{g.title}</a>)}<a href="#lo-trinh">Lộ trình</a></nav>
      </header>
      <section className="wrap fcards" aria-label="Các nhóm tính năng">
        {GROUPS.map((g, i) => (
          <Link key={g.id} id={g.id} href={`/tinh-nang/${g.slug}`} className="fcard">
            <Banner seed={g.slug} glyph={g.icon} tone={TONES[i % TONES.length]} size="card" />
            <div className="fc-body">
              <p className="eyebrow">{g.name}</p>
              <h3>{g.title}</h3>
              <p>{DETAILS[g.slug]?.lede}</p>
              <span className="more">Xem chi tiết <span aria-hidden="true">→</span></span>
            </div>
          </Link>
        ))}
      </section>
      {GROUPS.map(g => (
        <section key={g.id} className="wrap fgroup" aria-labelledby={`${g.id}-h`}>
          <div className="fg-head">
            <span className="fg-icon" aria-hidden="true"><Icon name={g.icon} size={20} /></span>
            <p className="eyebrow">{g.name}</p>
            <h2 id={`${g.id}-h`}><Link href={`/tinh-nang/${g.slug}`}>{g.title}</Link></h2>
          </div>
          <dl className="fg-items">{g.items.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
        </section>
      ))}
      <section id="lo-trinh" className="wrap roadmap-band" aria-labelledby="lo-trinh-h">
        <p className="eyebrow"><span className="soon-dot" aria-hidden="true" />Lộ trình, sắp có</p>
        <h2 id="lo-trinh-h">Vioi đang phát triển những gì</h2>
        <p className="lede">Thứ tự là kế hoạch, chưa phải lời hứa về ngày ra mắt. Vioi không hỏi mật khẩu ngân hàng và không tự ghi sổ thay bạn, kể cả ở những tính năng này. Xem gói nào sẽ có gì ở <Link href="/pricing#goi" className="textlink">Bảng giá</Link>.</p>
        <RoadmapStages />
      </section>
      <section className="cta-band">
        <div className="wrap cta-row">
          <h2>Bắt đầu quản lý tài chính</h2>
          <div className="actions"><Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link><Link href="/pricing" className="textlink">Xem bảng giá</Link></div>
        </div>
      </section>
    </>
  );
}
