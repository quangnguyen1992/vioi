'use client';
// Admin sign-in: email code + authenticator (TOTP). The session cookie is HttpOnly and scoped to /v1/admin, so this
// page only learns whether it is signed in by asking /v1/admin/me.
import { useEffect, useState } from 'react';
import { api, ApiFailure } from '../../lib/api.ts';
import { Wordmark } from '../(site)/wordmark.tsx';

export interface Me { adminId: string; role: string }

export function AdminGate({ children }: { children: (me: Me, signOut: () => void) => React.ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [email, setEmail] = useState(''), [code, setCode] = useState(''), [totp, setTotp] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const check = () => api<Me>('/v1/admin/me').then(setMe, () => setMe(null));
  useEffect(() => { check(); }, []);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(null); try { await fn(); } catch (e) { setError(e instanceof ApiFailure ? e.message : 'Không kết nối được.'); } finally { setBusy(false); } };
  const signOut = () => { api('/v1/admin/auth/logout', { method: 'POST' }).finally(() => { setMe(null); setChallengeId(null); setCode(''); setTotp(''); }); };

  if (me === undefined) return <p className="adm-wait" role="status">Đang kiểm tra phiên đăng nhập…</p>;
  if (me) return <>{children(me, signOut)}</>;
  return (
    <main className="adm-signin card" id="main">
      <p><Wordmark height={26} /></p>
      <h1>Trang quản trị</h1>
      {error && <p role="alert" className="alert">{error}</p>}
      {!challengeId ? (
        <form className="stack" onSubmit={e => { e.preventDefault(); run(async () => setChallengeId((await api<{ challengeId: string }>('/v1/admin/auth/start', { method: 'POST', body: { email } })).challengeId)); }}>
          <label>Email quản trị<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
          <button disabled={busy}>Gửi mã</button>
        </form>
      ) : (
        <form className="stack" onSubmit={e => { e.preventDefault(); run(async () => { await api('/v1/admin/auth/verify', { method: 'POST', body: { challengeId, email, code, totp } }); await check(); }); }}>
          <label>Mã trong email<input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></label>
          <label>Mã ứng dụng xác thực<input inputMode="numeric" pattern="\d{6}" maxLength={6} required value={totp} onChange={e => setTotp(e.target.value.replace(/\D/g, ''))} /></label>
          <button disabled={busy || code.length !== 6 || totp.length !== 6}>Đăng nhập</button>
          <button type="button" className="ghost" onClick={() => { setChallengeId(null); setCode(''); setTotp(''); }}>Dùng email khác</button>
        </form>
      )}
    </main>
  );
}
