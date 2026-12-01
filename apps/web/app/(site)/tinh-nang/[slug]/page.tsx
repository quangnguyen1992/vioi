// One page per feature group: what it does today, how to start, common questions (also as FAQPage data) and the
// other groups. Content lives in lib/feature-pages.ts so the overview, these pages and the sitemap never disagree.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '../../../app/icons.tsx';
import { DETAILS, GROUPS, groupBySlug } from '../../../../lib/feature-pages.ts';
import { SITE_URL } from '../../../../lib/site.ts';
import { Banner, TONES } from '../../banner.tsx';

export const dynamicParams = false;
export function generateStaticParams() { return GROUPS.map(g => ({ slug: g.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const g = groupBySlug(slug), d = DETAILS[slug];
  if (!g || !d) return {};
  return { title: `${g.title} | Tính năng`, description: d.lede, alternates: { canonical: `/tinh-nang/${slug}` } };
}

export default async function FeatureDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = groupBySlug(slug), d = DETAILS[slug];
  if (!g || !d) notFound();
  const i = GROUPS.indexOf(g);
  const faqLd = {
    '@context': 'https://schema.org', '@type': 'FAQPage', url: `${SITE_URL}/tinh-nang/${slug}`,
    mainEntity: d.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd).replace(/</g, '\\u003c') }} />
      <header className="wrap fd-hero">
        <div>
          <p className="crumbs"><Link href="/tinh-nang">Tính năng</Link> / {g.name}</p>
          <h1>{g.title}</h1>
          <p className="lede">{d.lede}</p>
          <div className="actions"><Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link><Link href="/pricing" className="textlink">Xem bảng giá</Link></div>
        </div>
        <Banner seed={g.slug} glyph={g.icon} tone={TONES[i % TONES.length]} caption={g.name} />
      </header>
      <section className="wrap fd-sec" aria-labelledby="co-gi">
        <h2 id="co-gi">Dùng được ngay hôm nay</h2>
        <dl className="fg-items">{g.items.map(([t, x]) => <div key={t}><dt>{t}</dt><dd>{x}</dd></div>)}</dl>
      </section>
      <section className="wrap fd-sec" aria-labelledby="bat-dau">
        <h2 id="bat-dau">Bắt đầu thế nào</h2>
        <ol className="fd-steps">{d.steps.map(([t, x]) => <li key={t}><h3>{t}</h3><p>{x}</p></li>)}</ol>
      </section>
      <section className="wrap fd-sec" aria-labelledby="hoi-dap">
        <h2 id="hoi-dap">Câu hỏi thường gặp</h2>
        <div className="faq">{d.faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
      <section className="wrap fd-sec" aria-labelledby="khac">
        <h2 id="khac">Tính năng khác</h2>
        <nav className="fd-next" aria-labelledby="khac">
          {GROUPS.filter(o => o.slug !== slug).map(o => <Link key={o.slug} href={`/tinh-nang/${o.slug}`}><Icon name={o.icon} size={18} />{o.title}</Link>)}
        </nav>
      </section>
      <section className="cta-band">
        <div className="wrap cta-row">
          <h2>Bắt đầu quản lý tài chính</h2>
          <div className="actions"><Link href="/app/dang-nhap" className="btn">Bắt đầu miễn phí</Link><Link href="/tinh-nang#lo-trinh" className="textlink">Xem lộ trình</Link></div>
        </div>
      </section>
    </>
  );
}
