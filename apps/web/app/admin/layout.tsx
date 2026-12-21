// Internal console (admins only). The API enforces every permission; this layout only keeps the pages out of search.
import type { Metadata } from 'next';
import './admin.css';

export const metadata: Metadata = { title: 'Quản trị', robots: { index: false, follow: false } };
export default function AdminLayout({ children }: { children: React.ReactNode }) { return <div className="adm">{children}</div>; }
