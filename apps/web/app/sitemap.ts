import type { MetadataRoute } from 'next';
import { PAGES, SITE_URL } from '../lib/site.ts';

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map(p => ({ url: `${SITE_URL}${p.href === '/' ? '' : p.href}`, changeFrequency: 'monthly', priority: p.href === '/' ? 1 : 0.6 }));
}
