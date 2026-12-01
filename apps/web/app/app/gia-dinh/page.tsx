'use client';
// Sổ & thành viên: display name, create a family/group book, members and roles, invite links, leaving.
// Every permission is enforced by the database functions; the console hides buttons only for clarity.
import { useCallback, useEffect, useState } from 'react';
import { api, type Invite, type Member, type Role } from '../../../lib/api.ts';
import { useHousehold } from '../../../lib/household.tsx';
import { inviteLink, ROLE_LABEL } from '../../../lib/invite.ts';

export default function HouseholdPage() {
  const { hid, household, me, reload, select } = useHousehold();
  const [members, setMembers] = useState<Member[] | null>(null), [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null), [link, setLink] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setMembers((await api<{ members: Member[] }>(`/v1/households/${hid}/members`)).members);
      setInvites((await api<{ invites: Invite[] }>(`/v1/households/${hid}/invites`)).invites);
    } catch (e) { setError((e as Error).message); }
  }, [hid]);
  useEffect(() => { setMembers(null); setLink(null); void load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, done: string) => { setError(null); setOk(null); try { await fn(); setOk(done); await load(); return true; } catch (e) { setError((e as Error).message); return false; } };
  const role = household.role as Role, isOwner = role === 'owner', isAdmin = role === 'owner' || role === 'admin', shared = household.kind !== 'personal';
  // the API refuses to let the last owner leave; hide the button rather than show an action that always fails
  const soleOwner = isOwner && (members ?? []).filter(m => m.role === 'owner').length <= 1;

  const [name, setName] = useState(me.user.displayName ?? '');
  const [newName, setNewName] = useState(''), [kind, setKind] = useState<'family' | 'group'>('family');
  const [invRole, setInvRole] = useState<Role>('member');

  return (
    <>
      <h1>Sổ và thành viên</h1>
      {error && <p role="alert" className="alert">{error}</p>}
      {ok && <p role="status" className="note">{ok}</p>}
      <div className="grid">
        <form className="card grid" style={{ gridTemplateColumns: '1fr' }} onSubmit={e => { e.preventDefault(); void run(async () => { await api('/v1/me/profile', { method: 'PUT', body: { displayName: name } }); await reload(); }, 'Đã lưu tên hiển thị.'); }}>
          <h2>Tên hiển thị</h2>
          <p className="muted">Thành viên khác trong sổ thấy bạn bằng tên này, không thấy email của bạn.</p>
          <label>Tên<input maxLength={60} value={name} onChange={e => setName(e.target.value)} /></label>
          <button type="submit">Lưu</button>
        </form>
        <form className="card grid" style={{ gridTemplateColumns: '1fr' }} onSubmit={e => { e.preventDefault(); void run(async () => { const r = await api<{ id: string }>('/v1/households', { method: 'POST', body: { name: newName, kind } }); await reload(); select(r.id); setNewName(''); }, 'Đã tạo sổ mới.'); }}>
          <h2>Tạo sổ chung</h2>
          <p className="muted">Sổ gia đình hoặc nhóm để cùng ghi thu chi, tài sản, chia tiền. Sổ cá nhân của bạn vẫn giữ riêng.</p>
          <label>Tên sổ<input required maxLength={80} value={newName} onChange={e => setNewName(e.target.value)} placeholder="Nhà mình" /></label>
          <label>Loại<select value={kind} onChange={e => setKind(e.target.value as 'family')}><option value="family">Gia đình</option><option value="group">Nhóm</option></select></label>
          <button type="submit">Tạo sổ</button>
        </form>
      </div>
      <section className="card" aria-labelledby="mb-h" style={{ marginTop: 16 }}>
        <h2 id="mb-h">Thành viên của “{household.name}”</h2>
        {!shared && <p className="muted">Đây là sổ cá nhân, chỉ mình bạn dùng. Tạo sổ chung để mời người khác.</p>}
        {shared && <p className="note">Trong sổ chung, mọi thành viên thấy các tài khoản và giao dịch chung (kể cả dòng đối ứng của giao dịch từ tài khoản riêng). Mục đánh dấu “Chỉ mình tôi xem” chỉ người tạo thấy.</p>}
        {!members ? <p className="muted">Đang tải…</p> : (
          <ul className="list">{members.map(mb => (
            <li key={mb.userId}>
              <span>{mb.displayName ?? 'Thành viên chưa đặt tên'}{mb.me && <span className="tag">Bạn</span>}</span>
              <span className="row">
                {isOwner && !mb.me ? <label><span className="skip">Vai trò</span><select value={mb.role} onChange={e => run(() => api(`/v1/households/${hid}/members/${mb.userId}`, { method: 'PATCH', body: { role: e.target.value } }), 'Đã đổi vai trò.')}>
                  {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label> : <span className="tag">{ROLE_LABEL[mb.role]}</span>}
                {shared && !mb.me && (isOwner || (role === 'admin' && (mb.role === 'member' || mb.role === 'viewer'))) &&
                  <button className="ghost" onClick={() => confirm(`Mời ${mb.displayName ?? 'thành viên này'} ra khỏi sổ?`) && run(() => api(`/v1/households/${hid}/members/${mb.userId}`, { method: 'DELETE' }), 'Đã mời ra khỏi sổ.')}>Mời ra</button>}
              </span>
            </li>))}</ul>
        )}
        {shared && !soleOwner && <button className="ghost" onClick={() => confirm(`Rời khỏi “${household.name}”? Bạn sẽ không xem được sổ này nữa.`) && run(async () => { await api(`/v1/me/households/${hid}`, { method: 'DELETE' }); await reload(); }, 'Bạn đã rời sổ.')}>Rời sổ này</button>}
      </section>
      {shared && isAdmin && (
        <section className="card" aria-labelledby="iv-h" style={{ marginTop: 16 }}>
          <h2 id="iv-h">Mời người vào sổ</h2>
          <p className="muted">Đường dẫn mời chỉ dùng được một lần và hết hạn sau 3 ngày. Ai có đường dẫn cũng vào được sổ, vì vậy chỉ gửi riêng cho người bạn muốn mời.</p>
          <form className="row" onSubmit={e => { e.preventDefault(); void run(async () => { const r = await api<{ token: string }>(`/v1/households/${hid}/invites`, { method: 'POST', body: { role: invRole } }); setLink(inviteLink(location.origin, r.token)); }, 'Đã tạo link mời.'); }}>
            <label>Vai trò<select value={invRole} onChange={e => setInvRole(e.target.value as Role)}>{(isOwner ? ['admin', 'member', 'viewer'] : ['member', 'viewer']).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></label>
            <button type="submit">Tạo đường dẫn mời</button>
          </form>
          {link && <div className="note" style={{ marginTop: 12 }}><p style={{ margin: 0 }}>Đường dẫn chỉ hiện một lần:</p><p className="qr">{link}</p><button className="ghost" onClick={() => navigator.clipboard?.writeText(link)}>Sao chép</button></div>}
          {invites.length > 0 && <><h3>Lời mời đang mở</h3><ul className="list">{invites.map(i => (
            <li key={i.id}><span>{ROLE_LABEL[i.role]} · hết hạn {new Date(i.expiresAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>
              <button className="ghost" onClick={() => run(() => api(`/v1/households/${hid}/invites/${i.id}`, { method: 'DELETE' }), 'Đã thu hồi lời mời.')}>Thu hồi</button></li>))}</ul></>}
        </section>
      )}
    </>
  );
}
