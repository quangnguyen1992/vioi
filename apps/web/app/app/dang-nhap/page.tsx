'use client';
// Email OTP sign-in (web client → HttpOnly cookie), Design Kit v2 M01. Passkey, Apple and Google arrive with the
// IdP decision (B1); until then they are neither drawn nor promised.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { takeInvite } from '../../../lib/household.tsx';
import { tokenFromHash } from '../../../lib/invite.ts';
import { api, ApiFailure } from '../../../lib/api.ts';
import Link from 'next/link';
import { Wordmark } from '../../(site)/wordmark.tsx';
import { Icon } from '../icons.tsx';
import { Vivi } from '../vivi.tsx';

export default function SignIn() {
  const router = useRouter();
  const [email, setEmail] = useState(''), [code, setCode] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(null); try { await fn(); } catch (e) { setError(e instanceof ApiFailure ? e.message : 'Chưa thể kết nối. Vui lòng kiểm tra mạng và thử lại.'); } finally { setBusy(false); } };
  const start = (e: React.FormEvent) => { e.preventDefault(); run(async () => { setChallengeId((await api<{ challengeId: string }>('/v1/auth/email/start', { method: 'POST', body: { email } })).challengeId); }); };
  const verify = (e: React.FormEvent) => { e.preventDefault(); run(async () => { await api('/v1/auth/email/verify', { method: 'POST', body: { challengeId, email, code, client: 'web' } }); const inv = takeInvite(), t = inv ? tokenFromHash(inv) : null; router.replace(t ? `/app/moi#${t}` : '/app'); }); };
  return (
    <div className="center signin"><main className="card auth" id="main">
      <p className="brand"><Wordmark height={30} /></p>
      {!challengeId ? <>
        <Vivi size={112} />
        <h1>Rất vui được gặp bạn!</h1>
        <p className="auth-sub">Hiểu tiền, vui sống.</p>
      </> : <>
        <h1>Nhập mã xác thực</h1>
        <p className="auth-sub">Mã đã gửi tới <strong>{email}</strong>. Mã có hiệu lực 10 phút.</p>
      </>}
      {error && <p role="alert" className="alert">{error}</p>}
      {!challengeId ? (
        <form onSubmit={start} className="grid" style={{ gridTemplateColumns: '1fr' }}>
          <label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
          <button disabled={busy} className="auth-go"><Icon name="inbox" size={19} />Tiếp tục với email</button>
          <p className="muted small" style={{ margin: 0 }}>Vioi gửi mã gồm 6 chữ số tới email của bạn. Hiện Vioi chỉ hỗ trợ đăng nhập bằng email.</p>
        </form>
      ) : (
        <form onSubmit={verify} className="grid" style={{ gridTemplateColumns: '1fr' }}>
          <label>Mã 6 chữ số<input autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></label>
          <button disabled={busy || code.length !== 6} className="auth-go">Đăng nhập</button>
          <button type="button" className="ghost" onClick={() => { setChallengeId(null); setCode(''); }}>Dùng email khác</button>
        </form>
      )}
      <aside className="auth-trust"><strong>Tiền của bạn. Dữ liệu của bạn.</strong>
        <span>Vioi không giữ tiền, không hỏi mật khẩu ngân hàng, không bán dữ liệu.</span></aside>
      <p className="auth-legal"><Link href="/terms">Điều khoản sử dụng</Link> · <Link href="/privacy">Chính sách quyền riêng tư</Link></p>
    </main></div>
  );
}
