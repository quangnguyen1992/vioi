'use client';
// Header links with the current section marked (aria-current), so the lime dot sits under where you are.
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS: [string, string][] = [['/tinh-nang', 'Tính năng'], ['/pricing', 'Bảng giá'], ['/tools/loan', 'Công cụ'], ['/blog', 'Blog'], ['/gioi-thieu', 'Về Vioi']];

export function HeadNav() {
  const path = usePathname() ?? '';
  return (
    <nav aria-label="Trang" className="head-nav">
      {LINKS.map(([href, label]) => <Link key={href} href={href} aria-current={path === href || path.startsWith(`${href}/`) ? 'page' : undefined}>{label}</Link>)}
    </nav>
  );
}
