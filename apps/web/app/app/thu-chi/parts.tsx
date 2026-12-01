'use client';
// Pieces shared by the Thu chi tabs: segmented control, category tile, donut, and the day-grouped entry list.
import { useMemo } from 'react';
import type { Account, Entry } from '../../../lib/api.ts';
import { categoryLook, type Tone } from '../../../lib/categories.ts';
import { dayLabel, vnd } from '../../../lib/format.ts';
import { money, rateLabel } from '../../../lib/fx.ts';
import { Icon } from '../icons.tsx';

/** Arrow keys inside a radiogroup move to the next radio and select it, like native radio buttons. */
export function radioKeys(e: React.KeyboardEvent<HTMLElement>) {
  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!d) return;
  const radios = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')];
  const i = radios.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  const n = radios[(i + d + radios.length) % radios.length]!;
  n.focus(); n.click();
}
/** Roving tabindex: only the checked radio (or the first, when none is) is a Tab stop. */
export const radioTab = (checked: boolean, first: boolean, anyChecked: boolean) => checked || (!anyChecked && first) ? 0 : -1;

export function Segmented<T extends string>({ label, value, options, onChange, size }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; size?: 'sm';
}) {
  return <div className={`seg${size ? ' seg-' + size : ''}`} role="radiogroup" aria-label={label} onKeyDown={radioKeys}>
    {options.map(o => <button key={o.value} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1} onClick={() => onChange(o.value)}>{o.label}</button>)}
  </div>;
}

export function CatTile({ name, type, tone, size = 40 }: { name: string; type: string; tone?: Tone | 0; size?: number }) {
  const look = categoryLook(name, type);
  return <span className={`cat tone-${tone ?? look.tone}`} style={{ width: size, height: size }} aria-hidden="true"><Icon name={look.glyph} size={Math.round(size * 0.48)} /></span>;
}

/** Donut of shares. Slices are drawn on a 100-unit circumference with a small gap between them. */
export function Donut({ slices, active, onActive, children }: {
  slices: { key: string; value: number; tone: Tone | 0 }[]; active?: string | null; onActive?: (k: string | null) => void; children?: React.ReactNode;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  let start = 0;
  const gap = slices.length > 1 ? 0.8 : 0;
  return <div className="donut">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="46" className="donut-track" pathLength={100} />
      {total > 0 && slices.map(s => {
        const p = (s.value / total) * 100, from = start; start += p;
        return <circle key={s.key} cx="60" cy="60" r="46" pathLength={100} className={`donut-slice tone-${s.tone}${active === s.key ? ' on' : ''}${active && active !== s.key ? ' dim' : ''}`}
          strokeDasharray={`${Math.max(p - gap, 0.01)} ${100 - Math.max(p - gap, 0.01)}`} strokeDashoffset={-from}
          onMouseEnter={() => onActive?.(s.key)} onMouseLeave={() => onActive?.(null)} />;
      })}
    </svg>
    <div className="donut-center">{children}</div>
  </div>;
}

export type View = { kind: 'flow'; value: number; cat: Account | null; wallet: Account | null } | { kind: 'transfer'; value: number; from: Account | null; to: Account | null };

/** Reads an entry as a person would: money in or out of a category, or a move between their own accounts. */
export function viewOf(e: Entry, byId: Map<string, Account>): View {
  let inc = 0, exp = 0, cat: Account | null = null, wallet: Account | null = null, from: Account | null = null, to: Account | null = null;
  for (const l of e.lines) {
    let a = byId.get(l.account_id) ?? null;
    // a converted movement: the VND leg's clearing line stands for the foreign wallet on the other leg
    if (a?.system_key?.startsWith('fx:') && e.fx?.accountId) a = byId.get(e.fx.accountId) ?? null;
    if (a?.type === 'expense') { exp += l.debit - l.credit; cat ??= a; }
    else if (a?.type === 'income') { inc += l.credit - l.debit; cat ??= a; }
    else { wallet ??= a; if (l.credit > 0) from ??= a; else to ??= a; }
  }
  if (cat) return { kind: 'flow', value: inc - exp, cat, wallet };
  return { kind: 'transfer', value: e.lines.reduce((s, l) => s + l.debit, 0), from, to };
}

const OTHER = 'Tài khoản riêng của thành viên khác';

export function EntryList({ entries: all, reversedIds, accounts, hidden, onReverse, empty }: {
  entries: Entry[]; reversedIds?: Set<string>; accounts: Account[]; hidden: boolean; onReverse?: (id: string) => void; empty?: React.ReactNode;
}) {
  const byId = useMemo(() => new Map(accounts.map(a => [a.id, a])), [accounts]);
  // the foreign leg of a conversion is shown through its VND leg, which carries the fx details
  const entries = useMemo(() => all.filter(e => e.fx?.role !== 'foreign'), [all]);
  const reversed = useMemo(() => reversedIds ?? new Set(entries.map(e => e.reverses_entry_id).filter(Boolean)), [entries, reversedIds]);
  const days = useMemo(() => {
    const m = new Map<string, Entry[]>();
    for (const e of entries) m.set(e.occurred_on, [...(m.get(e.occurred_on) ?? []), e]);
    return [...m.entries()];
  }, [entries]);
  if (entries.length === 0) return <>{empty ?? <p className="muted">Chưa có giao dịch nào.</p>}</>;
  return <div className="days">{days.map(([day, list]) => {
    const views = list.map(e => viewOf(e, byId));
    const net = views.reduce((s, v) => s + (v.kind === 'flow' ? v.value : 0), 0);
    return <section key={day} className="day" aria-label={dayLabel(day)}>
      <header><span>{dayLabel(day, false)}</span><span className={`num ${net < 0 ? 'neg' : net > 0 ? 'pos' : 'muted'}`}>{vnd(net, { hidden, sign: true })}</span></header>
      <ul>{list.map((e, i) => {
        const v = views[i]!;
        const title = v.kind === 'flow' ? (v.cat?.name ?? OTHER) : 'Chuyển tiền';
        const sub = v.kind === 'flow' ? v.wallet?.name : `${v.from?.name ?? OTHER} → ${v.to?.name ?? OTHER}`;
        return <li key={e.id} className={reversed.has(e.id) || e.reverses_entry_id ? 'struck' : undefined}>
          {v.kind === 'flow' && v.cat ? <CatTile name={v.cat.name} type={v.cat.type} /> : <span className="cat tone-0" style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="transfer" size={19} /></span>}
          <div className="what">
            <strong>{title}{e.visibility === 'private' && <span className="tag">riêng</span>}{e.reverses_entry_id && <span className="tag">giao dịch hủy</span>}{reversed.has(e.id) && <span className="tag">đã hủy</span>}</strong>
            <span className="muted">{[e.memo, sub, e.fx && (hidden ? e.fx.currency : `${money(e.fx.amount, e.fx.currency)} × ${rateLabel(e.fx.rate)}`)].filter(Boolean).join(' · ') || '—'}</span>
          </div>
          <span className={`num amt ${v.kind === 'flow' ? (v.value < 0 ? 'neg-ink' : 'pos') : 'muted'}`}>{v.kind === 'flow' ? vnd(v.value, { hidden, sign: true }) : vnd(v.value, { hidden })}</span>
          {onReverse && !e.reverses_entry_id && !reversed.has(e.id) && <button type="button" className="icon-btn" onClick={() => onReverse(e.id)} aria-label={`Hủy giao dịch ${title} ${dayLabel(day)}`} title="Hủy giao dịch"><Icon name="undo" size={16} /></button>}
        </li>;
      })}</ul>
    </section>;
  })}</div>;
}
