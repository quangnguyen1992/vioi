'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '../../lib/api.ts';
import { switchLabel } from '../../lib/invite.ts';
import { HouseholdProvider, useHousehold } from '../../lib/household.tsx';

const NAV = [
  { href: '/app', label: 'Tổng quan' }, { href: '/app/thu-chi', label: 'Thu chi' }, { href: '/app/tai-san', label: 'Tài sản & khoản vay' },
  { href: '/app/chia-tien', label: 'Chia tiền' }, { href: '/app/gia-dinh', label: 'Sổ & thành viên' },
];
const KIND = { personal: 'cá nhân', family: 'gia đình', group: 'nhóm' } as Record<string, string>;

function Switcher() {
  const { me, hid, select } = useHousehold();
  if (me.households.length < 2) return null;
  return <label className="switch">Đang xem sổ<select value={hid} onChange={e => select(e.target.value)}>
    {me.households.map(h => <option key={h.id} value={h.id}>{switchLabel(h.name, KIND[h.kind] ?? h.kind)}</option>)}</select></label>;
}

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
          <Switcher />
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
