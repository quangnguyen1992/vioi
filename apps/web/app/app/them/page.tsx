// "Tất cả" (the More tab on a phone): every module that is not already a tab, grouped like the desktop sidebar,
// plus books & members. Modules without a screen are listed as coming, not linked.
import Link from 'next/link';
import { MODULE_GROUPS, moreModules } from '../../../lib/modules.ts';
import { Icon } from '../icons.tsx';
import { ModuleLink } from '../shell.tsx';

export default function MorePage() {
  const mods = moreModules();
  return (
    <>
      <h1>Tất cả</h1>
      <p className="muted" style={{ marginTop: -8, marginBottom: 20 }}>Các phần khác của Vioi. Phần ghi &ldquo;Sắp có&rdquo; đang được làm, chưa dùng được.</p>
      {MODULE_GROUPS.map(g => {
        const list = mods.filter(m => m.group === g.key);
        return (
          <section key={g.key} className="more-grid" aria-labelledby={`more-${g.key}`}>
            <h2 id={`more-${g.key}`}>{g.label}</h2>
            {list.map(m => m.href ? (
              <ModuleLink key={m.key} href={m.href} className="module-link">
                <span className={`tile ${m.tile}`}><Icon name={m.icon} /></span>
                <span>{m.vi}<small>{m.label}</small></span>
              </ModuleLink>
            ) : (
              <div key={m.key} className="module-link soon">
                <span className={`tile ${m.tile}`}><Icon name={m.icon} /></span>
                <span>{m.vi}<small>{m.label}</small></span>
                <span className="soon-tag">Sắp có</span>
              </div>
            ))}
            {g.key === 'workspace' && (
              <Link href="/app/gia-dinh" className="module-link">
                <span className="tile lime"><Icon name="users" /></span>
                <span>Sổ & thành viên<small>Books & members</small></span>
              </Link>
            )}
          </section>
        );
      })}
    </>
  );
}
