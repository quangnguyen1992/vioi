'use client';
// Loads the signed-in user's first household once per page; redirects to sign-in on 401.
import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiFailure, type Me } from './api.ts';

const Ctx = createContext<{ me: Me; hid: string; hidden: boolean; setHidden: (v: boolean) => void } | null>(null);
export const useHousehold = () => { const v = useContext(Ctx); if (!v) throw new Error('outside HouseholdProvider'); return v; };

export function HouseholdProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHiddenState] = useState(false);
  useEffect(() => {
    try { setHiddenState(localStorage.getItem('vioi.hide') === '1'); } catch { /* storage unavailable */ }
    api<Me>('/v1/me').then(setMe).catch((e: unknown) => {
      if (e instanceof ApiFailure && e.status === 401) router.replace('/app/dang-nhap'); else setError(e instanceof Error ? e.message : 'Lỗi không xác định');
    });
  }, [router]);
  const setHidden = (v: boolean) => { setHiddenState(v); try { localStorage.setItem('vioi.hide', v ? '1' : '0'); } catch { /* ignore */ } };
  if (error) return <p role="alert" className="alert">{error}</p>;
  if (!me) return <p className="muted" aria-live="polite">Đang tải…</p>;
  return <Ctx.Provider value={{ me, hid: me.households[0]!.id, hidden, setHidden }}>{children}</Ctx.Provider>;
}
