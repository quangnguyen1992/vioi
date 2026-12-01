'use client';
// Accepting an invite. The token arrives in the URL fragment (never sent to the server by the browser); it is
// read once, removed from the address bar, and sent in the request body.
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../../lib/api.ts';
import { useHousehold } from '../../../lib/household.tsx';
import { tokenFromHash } from '../../../lib/invite.ts';

export default function AcceptInvite() {
  const { reload, select } = useHousehold();
  const router = useRouter();
  const [token, setToken] = useState<string | null | undefined>(undefined), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const read = useRef(false);
  useEffect(() => {
    if (read.current) return; read.current = true;
    setToken(tokenFromHash(location.hash));
    history.replaceState(null, '', location.pathname);
  }, []);
  const accept = async () => {
    setBusy(true); setError(null);
    try { const r = await api<{ householdId: string }>('/v1/invites/accept', { method: 'POST', body: { token } }); await reload(); select(r.householdId); router.replace('/app/gia-dinh'); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <>
      <h1>Lời mời vào sổ chung</h1>
      {token === undefined ? <p className="muted">Đang đọc lời mời…</p> : token === null ? <p role="alert" className="alert">Đường dẫn lời mời chưa đúng. Vui lòng mở lại đúng đường dẫn người mời đã gửi.</p> : (
        <div className="card" style={{ maxWidth: 520 }}>
          <p>Khi tham gia, bạn sẽ thấy các tài khoản, giao dịch và tài sản chung của sổ đó. Mục riêng của bạn ở sổ khác vẫn giữ riêng.</p>
          {error && <p role="alert" className="alert">{error}</p>}
          <button onClick={accept} disabled={busy}>{busy ? 'Đang tham gia…' : 'Tham gia sổ'}</button>
        </div>
      )}
    </>
  );
}
