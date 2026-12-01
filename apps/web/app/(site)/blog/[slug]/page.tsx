// One blog post with Article data for search engines. Body blocks are rendered as plain elements (lib/posts.ts).
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { POSTS, postBySlug, sortedPosts, type Block } from '../../../../lib/posts.ts';
import { LEGAL, SITE_URL } from '../../../../lib/site.ts';
import { Banner } from '../../banner.tsx';
import { dateVi } from '../date.ts';

export const dynamicParams = false;
export function generateStaticParams() { return POSTS.map(p => ({ slug: p.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = postBySlug((await params).slug);
  if (!p) return {};
  return { title: p.title, description: p.excerpt, alternates: { canonical: `/blog/${p.slug}` },
    openGraph: { type: 'article', title: p.title, description: p.excerpt, publishedTime: p.date } };
}

function render(b: Block, i: number) {
  if ('p' in b) return <p key={i}>{b.p}</p>;
  if ('h2' in b) return <h2 key={i}>{b.h2}</h2>;
  if ('ul' in b) return <ul key={i}>{b.ul.map(x => <li key={x}>{x}</li>)}</ul>;
  if ('ol' in b) return <ol key={i}>{b.ol.map(x => <li key={x}>{x}</li>)}</ol>;
  if ('callout' in b) return <p key={i} className="callout">{b.callout}</p>;
  const num = new Set(b.table.num ?? []);
  return <div key={i} className="table-wrap"><table>
    <thead><tr>{b.table.head.map((h, j) => <th key={h} scope="col" className={num.has(j) ? 'num' : undefined}>{h}</th>)}</tr></thead>
    <tbody>{b.table.rows.map(r => <tr key={r[0]}>{r.map((c, j) => <td key={j} className={num.has(j) ? 'num' : undefined}>{c}</td>)}</tr>)}</tbody>
  </table></div>;
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = postBySlug((await params).slug);
  if (!p) notFound();
  const more = sortedPosts().filter(x => x.slug !== p.slug).slice(0, 2);
  const ld = {
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.excerpt,
    datePublished: p.date, inLanguage: 'vi', mainEntityOfPage: `${SITE_URL}/blog/${p.slug}`,
    author: { '@type': 'Organization', name: 'Vioi' },
    publisher: { '@type': 'Organization', name: `Vioi (${LEGAL.brand})`, url: SITE_URL },
  };
  return (
    <article className="wrap article">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <p className="crumbs muted small"><Link href="/blog">Blog</Link> / {p.tag}</p>
      <h1>{p.title}</h1>
      <p className="post-meta"><time dateTime={p.date}>{dateVi(p.date)}</time><span>{p.minutes} phút đọc</span><span>Đội ngũ Vioi</span></p>
      <Banner seed={p.slug} glyph={p.glyph} tone={p.tone} />
      <p className="lede">{p.excerpt}</p>
      <div className="prose">{p.body.map(render)}</div>
      <footer className="article-foot">
        {p.cta && <Link href={p.cta.href} className="btn">{p.cta.label}</Link>}
        <Link href="/blog" className="textlink">Tất cả bài viết</Link>
      </footer>
      {more.length > 0 && <section className="fd-sec" aria-labelledby="doc-them">
        <h2 id="doc-them">Đọc thêm</h2>
        <div className="posts">{more.map(m => <Link key={m.slug} href={`/blog/${m.slug}`} className="post-card">
          <Banner seed={m.slug} glyph={m.glyph} tone={m.tone} size="card" />
          <div><h2>{m.title}</h2><p>{m.excerpt}</p></div></Link>)}</div>
      </section>}
    </article>
  );
}
