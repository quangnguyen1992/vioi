// Disallow everything until the owner approves launch (G10) and VIOI_INDEXABLE=1 is set. The console and the
// API are never indexed.
import type { MetadataRoute } from 'next';
import { indexable, SITE_URL } from '../lib/site.ts';

export default function robots(): MetadataRoute.Robots {
  if (!indexable()) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/', disallow: ['/app', '/admin', '/v1', '/cron'] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
