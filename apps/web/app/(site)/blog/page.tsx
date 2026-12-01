// Blog index: newest post as a wide card, the rest in a grid. Banners are drawn from each slug (banner.tsx).
import type { Metadata } from 'next';
import Link from 'next/link';
import { sortedPosts } from '../../../lib/posts.ts';
import { Banner } from '../banner.tsx';
import { dateVi } from './date.ts';

export const metadata: Metadata = {
  title: 'Blog',
  description: 'Mẹo quản lý tiền, kiến thức tài chính cá nhân dễ hiểu và tin mới từ đội ngũ Vioi.',
  alternates: { canonical: '/blog' },
};

export default function Blog() {
  const [first, ...rest] = sortedPosts();
  return (
    <>
      <header className="wrap page-hero">
        <p className="eyebrow"><span className="dot" aria-hidden="true" />Blog</p>
        <h1>Hiểu tiền, từng chút một</h1>
        <p className="lede">Mẹo nhỏ để ghi chép đều tay, kiến thức tài chính cá nhân nói cho dễ hiểu, và tin mới từ đội ngũ Vioi.</p>
      </header>
      <section className="wrap posts" aria-label="Bài viết">
        {first && <PostCard p={first} feature />}
        {rest.map(p => <PostCard key={p.slug} p={p} />)}
      </section>
    </>
  );
}

function PostCard({ p, feature }: { p: ReturnType<typeof sortedPosts>[number]; feature?: boolean }) {
  return (
    <Link href={`/blog/${p.slug}`} className={`post-card${feature ? ' post-feature' : ''}`}>
      <Banner seed={p.slug} glyph={p.glyph} tone={p.tone} size="card" />
      <div>
        <p className="post-meta"><span>{p.tag}</span><time dateTime={p.date}>{dateVi(p.date)}</time><span>{p.minutes} phút đọc</span></p>
        <h2>{p.title}</h2>
        <p>{p.excerpt}</p>
      </div>
    </Link>
  );
}
