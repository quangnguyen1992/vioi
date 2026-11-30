'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '../../lib/api.ts';
import { switchLabel } from '../../lib/invite.ts';
import { HouseholdProvider, useHousehold } from '../../lib/household.tsx';
import { isCurrent, NAV, type NavItem } from '../../lib/features.ts';
import { Wordmark } from '../(site)/wordmark.tsx';
import { Icon } from './icons.tsx';
const KIND = { personal: 'cá nhân', family: 'gia đình', group: 'nhóm' } as Record<string, string>;
// books/members and settings sit apart from the daily screens; on a phone they move to the top bar
const ACCOUNT = new Set(['/app/gia-dinh', '/app/cai-dat']);

function Switcher() {
  const { me, hid, select } = useHousehold();
  if (me.households.length < 2) return null;
  return <label className="switch"><span>Đang xem sổ</span><select value={hid} onChange={e => select(e.target.value)}>
    {me.households.map(h => <option key={h.id} value={h.id}>{switchLabel(h.name, KIND[h.kind] ?? h.kind)}</option>)}</select></label>;
}

function HideToggle() {
  const { hidden, setHidden } = useHousehold();
  return <button className="navbtn" aria-pressed={hidden} onClick={() => setHidden(!hidden)}><Icon name={hidden ? 'eye' : 'eyeOff'} /><span>{hidden ? 'Hiện số tiền' : 'Ẩn số tiền'}</span></button>;
}

function NavLink({ n, path, extra }: { n: NavItem; path: string; extra?: boolean }) {
  return (
    <Link href={n.href} className={extra ? 'extra' : undefined} aria-current={isCurrent(path, n.href) ? 'page' : undefined}>
      <Icon name={n.icon} />
      <span className="nav-text"><span className={n.short ? 'long' : undefined}>{n.label}</span>{n.short && <span className="short">{n.short}</span>}{n.hint && <small>{n.hint}</small>}</span>
    </Link>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(), router = useRouter();
  if (path === '/app/dang-nhap') return <>{children}</>;
  const logout = async () => { await api('/v1/auth/logout', { method: 'POST' }).catch(() => undefined); router.replace('/app/dang-nhap'); };
  const main = NAV.filter(n => !ACCOUNT.has(n.href)), account = NAV.filter(n => ACCOUNT.has(n.href));
  return (
    <div className="shell">
      <a className="skip" href="#main">Bỏ qua điều hướng</a>
      <HouseholdProvider>
        <nav className="side" aria-label="Điều hướng chính">
          <Link href="/app" className="brand" aria-label="Vioi, tổng quan"><Wordmark height={26} /></Link>
          <Switcher />
          <div className="nav">
            {main.map(n => <NavLink key={n.href} n={n} path={path} />)}
            <p className="nav-label" aria-hidden="true">Sổ và tài khoản</p>
            {account.map(n => <NavLink key={n.href} n={n} path={path} extra />)}
          </div>
          <div className="spacer" />
          <div className="side-foot">
            {account.map(n => <Link key={n.href} href={n.href} className="navbtn top-only" aria-current={isCurrent(path, n.href) ? 'page' : undefined}><Icon name={n.icon} /><span>{n.label}</span></Link>)}
            <HideToggle />
            <button className="navbtn" onClick={logout}><Icon name="logout" /><span>Đăng xuất</span></button>
          </div>
        </nav>
        <main id="main">{children}</main>
      </HouseholdProvider>
    </div>
  );
}
