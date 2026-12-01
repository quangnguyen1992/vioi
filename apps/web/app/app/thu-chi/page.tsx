'use client';
// Thu chi: five tabs over one book. Giao dịch (month totals, spending by category, every entry), Ghi (quick add with keypad and category grid), Lịch (month calendar),
// Báo cáo (donut and year line), Danh mục (wallets, categories, CSV import). The open tab lives in the URL
// hash so a reload or a shared link lands on the same tab.
import { useCallback, useEffect, useState } from 'react';
import { api, ApiFailure, type Account, type Entry, type FxInfo } from '../../../lib/api.ts';
import { useHousehold } from '../../../lib/household.tsx';
import { Icon, type Glyph } from '../icons.tsx';
import { BaoCao } from './bao-cao.tsx';
import { DanhMuc } from './danh-muc.tsx';
import { Ghi } from './ghi.tsx';
import { GiaoDich } from './giao-dich.tsx';
import { Lich } from './lich.tsx';

type Tab = 'giao-dich' | 'ghi' | 'lich' | 'bao-cao' | 'danh-muc';
const TABS: { id: Tab; label: string; icon: Glyph }[] = [
  { id: 'giao-dich', label: 'Giao dịch', icon: 'wallet' }, { id: 'ghi', label: 'Ghi', icon: 'pen' }, { id: 'lich', label: 'Lịch', icon: 'calendar' },
  { id: 'bao-cao', label: 'Báo cáo', icon: 'pie' }, { id: 'danh-muc', label: 'Danh mục', icon: 'tag' },
];
const msg = (e: unknown) => e instanceof ApiFailure ? e.message : 'Chưa thể kết nối. Vui lòng kiểm tra mạng và thử lại.';

export default function ThuChi() {
  const { hid, hidden } = useHousehold();
  const base = `/v1/households/${hid}`;
  const [tab, setTab] = useState<Tab>('giao-dich');
  useEffect(() => {
    // no hash = Giao dịch, so "Money" in the nav always lands on the month's list (quick add links to #ghi); other anchors (skip link) leave the tab alone
    const read = () => { const h = location.hash.slice(1); if (!h) setTab('giao-dich'); else if (TABS.some(t => t.id === h)) setTab(h as Tab); };
    read(); window.addEventListener('hashchange', read); return () => window.removeEventListener('hashchange', read);
  }, []);
  // on a narrow phone the tab strip scrolls; keep the open tab in view (only the strip moves, not the page)
  useEffect(() => { const b = document.getElementById(`tab-${tab}`), strip = b?.parentElement; if (!b || !strip) return; const r = b.getBoundingClientRect(), sr = strip.getBoundingClientRect(); strip.scrollLeft += r.left - sr.left - (sr.width - r.width) / 2; }, [tab]);
  // replaceState fires no hashchange; announce it so the nav highlights Accounts / Cash Flow to match the tab
  const open = (t: Tab) => { setTab(t); history.replaceState(history.state, '', `#${t}`); window.dispatchEvent(new HashChangeEvent('hashchange')); };

  const [fx, setFx] = useState<FxInfo | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]), [entries, setEntries] = useState<Entry[]>([]), [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState<string | null>(null);
  const fail = useCallback((e: unknown) => { setNotice(null); setError(msg(e)); }, []);
  const say = useCallback((m: string) => { setError(null); setNotice(m); }, []);
  const reload = useCallback(async () => {
    try {
      const [a, e, f] = await Promise.all([api<{ accounts: Account[] }>(`${base}/accounts`), api<{ entries: Entry[] }>(`${base}/entries?limit=16`), api<FxInfo>(`${base}/fx`)]);
      setAccounts(a.accounts); setFx(f); setEntries(e.entries); setVersion(v => v + 1);
    } catch (e) { fail(e); }
  }, [base, fail]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 5000); return () => clearTimeout(t); }, [notice]);

  const reverse = useCallback(async (id: string) => {
    if (!confirm('Hủy giao dịch này? Vioi ghi một giao dịch ngược lại để số dư trở về như trước; bản gốc vẫn còn trong lịch sử.')) return;
    try { await api(`${base}/entries/${id}/reverse`, { method: 'POST', body: { idempotencyKey: `rev-${id}` } }); say('Đã hủy giao dịch.'); await reload(); }
    catch (e) { fail(e); }
  }, [base, say, fail, reload]);

  return <>
    <div className="page-head tabs-head">
      <h1>Thu chi</h1>
      <div className="tabs" role="tablist" aria-label="Thu chi">
        {TABS.map(t => <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-controls="tc-panel" aria-selected={tab === t.id} tabIndex={tab === t.id ? 0 : -1}
          onClick={() => open(t.id)} onKeyDown={e => {
            const i = TABS.findIndex(x => x.id === tab), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (d) { e.preventDefault(); const n = TABS[(i + d + TABS.length) % TABS.length]!; open(n.id); document.getElementById(`tab-${n.id}`)?.focus(); }
          }}><Icon name={t.icon} size={18} /><span>{t.label}</span></button>)}
      </div>
    </div>
    <div aria-live="polite" className="toast-zone">{error && <p role="alert" className="alert">{error}</p>}{notice && <p className="note">{notice}</p>}</div>
    <div id="tc-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
      {tab === 'giao-dich' && <GiaoDich base={base} accounts={accounts} hidden={hidden} version={version} fail={fail} onReverse={reverse} />}
      {tab === 'ghi' && <Ghi base={base} fx={fx} accounts={accounts} entries={entries} hidden={hidden} reload={reload} say={say} fail={fail} onReverse={reverse} />}
      {tab === 'lich' && <Lich base={base} accounts={accounts} hidden={hidden} version={version} fail={fail} onReverse={reverse} />}
      {tab === 'bao-cao' && <BaoCao base={base} hidden={hidden} version={version} fail={fail} />}
      {tab === 'danh-muc' && <DanhMuc base={base} fx={fx} accounts={accounts} hidden={hidden} reload={reload} say={say} fail={fail} />}
    </div>
  </>;
}
