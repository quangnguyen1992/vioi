import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro, Newsreader } from 'next/font/google';
import './globals.css';
import { indexable } from '../lib/site.ts';

// The brand face (tokens: --vi-font-sans). Self-hosted by next/font at build time: no request to Google at runtime.
const sans = Be_Vietnam_Pro({ subsets: ['vietnamese', 'latin'], weight: ['400', '500', '600', '700'], display: 'swap', variable: '--font-brand' });
// Editorial display face for big headlines on the public site (tokens: --vi-font-display). OFL, full Vietnamese.
const display = Newsreader({ subsets: ['vietnamese', 'latin'], weight: ['500'], display: 'swap', variable: '--font-display' });

export const metadata: Metadata = { title: { default: 'Vioi', template: '%s · Vioi' }, description: 'Vioi là ứng dụng quản lý tài chính cá nhân và gia đình cho người Việt. Hiểu tiền, vui sống.', robots: indexable() ? undefined : { index: false, follow: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#0F1D18' }, { color: '#F5F3EA' }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="vi" className={`${sans.variable} ${display.variable}`}><body>{children}</body></html>;
}
