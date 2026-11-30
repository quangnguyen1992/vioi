'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '../../lib/api.ts';
import { HouseholdProvider, useHousehold } from '../../lib/household.tsx';

const NAV = [{ href: '/app', label: 'Tổng quan' }, { href: '/app/thu-chi', label: 'Thu chi' }];

function HideToggle() {
  const { hidden, setHidden } = useHousehold();
  return <button className="ghost" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>{hidden ? 'Hiện số tiền' : 'Ẩn số tiền'}</button>;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(), router = useRouter();
  if (path === '/app/dang-nhap') return <>{children}</>;
  const logout = async () => { await api('/v1/auth/logout', { method: 'POST' }).catch(() => undefined); router.replace('/app/dang-nhap'); };
  return (
    <div className="shell">
      <a className="skip" href="#main">Bỏ qua điều hướng</a>
      <HouseholdProvider>
        <nav className="side" aria-label="Điều hướng chính">
          <p className="brand">Vioi</p>
          <div className="nav">{NAV.map(n => <Link key={n.href} href={n.href} aria-current={path === n.href ? 'page' : undefined}>{n.label}</Link>)}</div>
          <div className="spacer" />
          <HideToggle />
          <button className="ghost" onClick={logout}>Đăng xuất</button>
        </nav>
        <main id="main">{children}</main>
      </HouseholdProvider>
    </div>
  );
}
