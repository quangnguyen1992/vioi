'use client';
import './shell.css';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '../../lib/api.ts';
import { switchLabel } from '../../lib/invite.ts';
import { HouseholdProvider, useHousehold } from '../../lib/household.tsx';
import { MODULES, MODULE_GROUPS, MOBILE_TABS, QUICK_ADD, currentModule, currentTab, type Module } from '../../lib/modules.ts';
import { Wordmark } from '../(site)/wordmark.tsx';
import { Icon } from './icons.tsx';
import { useHash } from './hash.ts';
const KIND = { personal: 'cá nhân', family: 'gia đình', group: 'nhóm' } as Record<string, string>;

function Switcher() {
  const { me, hid, select } = useHousehold();
  if (me.households.length < 2) return null;
  return <label className="switch"><span>Đang xem sổ</span><select value={hid} onChange={e => select(e.target.value)}>
    {me.households.map(h => <option key={h.id} value={h.id}>{switchLabel(h.name, KIND[h.kind] ?? h.kind)}</option>)}</select></label>;
}

function HideToggle() {
  const { hidden, setHidden } = useHousehold();
  return <button type="button" className="navbtn" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>
    <Icon name={hidden ? 'eye' : 'eyeOff'} /><span>{hidden ? 'Hiện số tiền' : 'Ẩn số tiền'}</span></button>;
}

/** A link that also works inside the page already open: Next's Link changes the URL there without a hashchange,
 *  so a #tab target (or leaving one for the plain screen) would not reach the page. Here the page always hears it. */
export function ModuleLink({ href, children, ...rest }: { href: string; children: React.ReactNode } & Omit<React.ComponentProps<typeof Link>, 'href'>) {
  const path = usePathname();
  const i = href.indexOf('#'), target = i < 0 ? href : href.slice(0, i), hash = i < 0 ? '' : href.slice(i);
  const onClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    rest.onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (target !== path || (!hash && !location.hash)) return;
    e.preventDefault();
    if (location.hash !== hash) history.pushState(history.state, '', href);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  };
  return <Link href={href} {...rest} onClick={onClick}>{children}</Link>;
}

function SideModule({ m, on }: { m: Module; on: boolean }) {
  if (!m.href) return (
    <li><span className="mod soon">
      <Icon name={m.icon} /><span>{m.label}</span><span className="soon-tag">Sắp có</span></span></li>
  );
  return <li><ModuleLink href={m.href} className="mod" title={m.vi} aria-current={on ? 'page' : undefined}><Icon name={m.icon} /><span>{m.label}</span></ModuleLink></li>;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(), router = useRouter(), hash = useHash();
  if (path === '/app/dang-nhap') return <>{children}</>;
  const logout = async () => { await api('/v1/auth/logout', { method: 'POST' }).catch(() => undefined); router.replace('/app/dang-nhap'); };
  const on = currentModule(path, hash)?.key, tab = currentTab(path);
  const books = path === '/app/gia-dinh' || path.startsWith('/app/gia-dinh/');
  return (
    <div className="shell">
      <a className="skip" href="#main">Bỏ qua điều hướng</a>
      <HouseholdProvider>
        <nav className="side" aria-label="Điều hướng chính">
          <Link href="/app" className="brand" aria-label="Vioi, tổng quan"><Wordmark height={26} /></Link>
          <Switcher />
          {MODULE_GROUPS.map(g => (
            <div key={g.key} role="group" aria-labelledby={`g-${g.key}`}>
              <p className="group" id={`g-${g.key}`}>{g.label}</p>
              <ul role="list">{MODULES.filter(m => m.group === g.key).map(m => <SideModule key={m.key} m={m} on={on === m.key} />)}</ul>
            </div>
          ))}
          <div className="spacer" />
          <div className="side-foot">
            <Link href="/app/gia-dinh" className="navbtn" aria-current={books ? 'page' : undefined}><Icon name="users" /><span>Sổ và thành viên</span></Link>
            <HideToggle />
            <button type="button" className="navbtn" onClick={logout}><Icon name="logout" /><span>Đăng xuất</span></button>
          </div>
        </nav>

        <header className="mtop">
          <Link href="/app" className="brand" aria-label="Vioi, tổng quan"><Wordmark height={22} /></Link>
          <Switcher />
          <HideToggle />
          <Link href="/app/cai-dat" className="navbtn" aria-label="Cài đặt và bảo mật" aria-current={on === 'settings' ? 'page' : undefined}><Icon name="settings" /></Link>
        </header>

        <main id="main">{children}</main>

        <nav className="tabbar" aria-label="Điều hướng nhanh">
          <div className="capsule">
            {MOBILE_TABS.map(t => (
              <ModuleLink key={t.key} href={t.href} aria-current={tab === t.key ? 'page' : undefined}>
                <Icon name={t.icon} /><span>{t.vi}</span>
              </ModuleLink>
            ))}
          </div>
          <ModuleLink href={QUICK_ADD.href} className="fab" aria-label={QUICK_ADD.label}><Icon name="plus" /></ModuleLink>
        </nav>
      </HouseholdProvider>
    </div>
  );
}
