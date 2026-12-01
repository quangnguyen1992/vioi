import type { MetadataRoute } from 'next';
import { GROUPS } from '../lib/feature-pages.ts';
import { publishedJobs } from '../lib/jobs.ts';
import { POSTS } from '../lib/posts.ts';
import { PAGES, SITE_URL } from '../lib/site.ts';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: MetadataRoute.Sitemap = PAGES.map(p => ({ url: `${SITE_URL}${p.href === '/' ? '' : p.href}`, changeFrequency: 'monthly', priority: p.href === '/' ? 1 : 0.6 }));
  return [
    ...pages,
    ...GROUPS.map(g => ({ url: `${SITE_URL}/tinh-nang/${g.slug}`, changeFrequency: 'monthly' as const, priority: 0.6 })),
    ...POSTS.map(p => ({ url: `${SITE_URL}/blog/${p.slug}`, lastModified: p.date, changeFrequency: 'yearly' as const, priority: 0.5 })),
    ...publishedJobs().map(j => ({ url: `${SITE_URL}/careers/${j.slug}`, lastModified: j.posted, changeFrequency: 'weekly' as const, priority: 0.5 })),
  ];
}
