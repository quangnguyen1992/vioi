import type { Metadata, Viewport } from 'next';
import './globals.css';
import { indexable } from '../lib/site.ts';

export const metadata: Metadata = { title: { default: 'Vioi', template: '%s · Vioi' }, description: 'Hiểu tiền, vui sống.', robots: indexable() ? undefined : { index: false, follow: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#0F1D18' }, { color: '#F5F3EA' }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="vi"><body>{children}</body></html>;
}
