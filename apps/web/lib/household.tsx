'use client';
// Loads the signed-in user's households once per page, remembers the selected one, redirects to sign-in on 401.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiFailure, type Me } from './api.ts';
import { pickHousehold } from './pick.ts';

type Household = Me['households'][number];
interface HouseholdCtx { me: Me; hid: string; household: Household; select: (id: string) => void; reload: () => Promise<void>; hidden: boolean; setHidden: (v: boolean) => void }
const Ctx = createContext<HouseholdCtx | null>(null);
export const useHousehold = () => { const v = useContext(Ctx); if (!v) throw new Error('outside HouseholdProvider'); return v; };

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };

/** An invite link opened while signed out survives the sign-in detour (this tab only). */
function keepInvite() {
  try { if (location.pathname === '/app/moi' && location.hash) sessionStorage.setItem('vioi.invite', location.hash); } catch { /* storage unavailable */ }
}
export function takeInvite(): string | null {
  try { const v = sessionStorage.getItem('vioi.invite'); sessionStorage.removeItem('vioi.invite'); return v; } catch { return null; }
}

export function HouseholdProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHiddenState] = useState(false);
  const reload = useCallback(async () => {
    try { setMe(await api<Me>('/v1/me')); }
    catch (e) { if (e instanceof ApiFailure && e.status === 401) { keepInvite(); router.replace('/app/dang-nhap'); } else setError(e instanceof Error ? e.message : 'Lỗi không xác định'); }
  }, [router]);
  useEffect(() => { setHiddenState(read('vioi.hide') === '1'); setSelected(read('vioi.household')); void reload(); }, [reload]);
  const setHidden = (v: boolean) => { setHiddenState(v); write('vioi.hide', v ? '1' : '0'); };
  const select = (id: string) => { setSelected(id); write('vioi.household', id); };
  if (error) return <p role="alert" className="alert">{error}</p>;
  if (!me) return <p className="muted" aria-live="polite">Đang tải…</p>;
  const household = pickHousehold(me.households, selected);
  if (!household) return <p role="alert" className="alert">Tài khoản của bạn chưa có sổ nào. Vui lòng liên hệ bộ phận hỗ trợ của Vioi.</p>;
  return <Ctx.Provider value={{ me, hid: household.id, household, select, reload, hidden, setHidden }}>{children}</Ctx.Provider>;
}
