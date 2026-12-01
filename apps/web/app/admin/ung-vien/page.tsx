'use client';
// Applicants console: filter by status and role, read one application, change its status (the applicant is mailed
// unless "Không gửi thư" is ticked), keep an internal note, re-queue a failed CRM sync, delete. Owner and support only;
// the API and the database check the role on every call.
import { useCallback, useEffect, useState } from 'react';
import { api, ApiFailure } from '../../../lib/api.ts';
import { AdminGate, type Me } from '../gate.tsx';

const STATUS: Record<string, string> = { new: 'Mới', screening: 'Đang sàng lọc', interview: 'Phỏng vấn', offer: 'Gửi offer', hired: 'Đã nhận', rejected: 'Không phù hợp', withdrawn: 'Ứng viên rút' };
const CRM: Record<string, string> = { pending: 'Chờ đồng bộ', claimed: 'Đang gửi', synced: 'Đã vào CRM', failed: 'Lỗi đồng bộ' };
const dt = (s: string | null) => s ? new Date(s).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—';

interface Row { id: string; ref: string; job: string; jobTitle: string; name: string; email: string; status: string; crm: string; followedUp: boolean; createdAt: string }
interface Detail extends Omit<Row, 'crm' | 'followedUp'> {
  phone: string | null; cvUrl: string; note: string | null; locale: string; consentVersion: string; consentedAt: string; adminNote: string | null;
  followupAt: string | null; crm: { state: string; attempts: number; ref: string | null; error: string | null; syncedAt: string | null }; updatedAt: string;
}
const msg = (e: unknown) => e instanceof ApiFailure ? e.message : 'Không kết nối được.';

export default function Applicants() {
  return <AdminGate>{(me, signOut) => <Console me={me} signOut={signOut} />}</AdminGate>;
}

function Console({ me, signOut }: { me: Me; signOut: () => void }) {
  const [rows, setRows] = useState<Row[]>([]), [next, setNext] = useState<string | null>(null);
  const [status, setStatus] = useState(''), [job, setJob] = useState('');
  const [open, setOpen] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [loading, setLoading] = useState(true);
  const allowed = me.role === 'owner' || me.role === 'support';

  const load = useCallback(async (before?: string) => {
    setLoading(true); setError(null);
    const q = new URLSearchParams({ limit: '50', ...(status ? { status } : {}), ...(job ? { job } : {}), ...(before ? { before } : {}) });
    try {
      const r = await api<{ applications: Row[]; nextBefore: string | null }>(`/v1/admin/applications?${q}`);
      setRows(prev => before ? [...prev, ...r.applications] : r.applications); setNext(r.nextBefore);
    } catch (e) { setError(msg(e)); } finally { setLoading(false); }
  }, [status, job]);
  useEffect(() => { if (allowed) load(); }, [load, allowed]);
  const jobs = [...new Map(rows.map(r => [r.job, r.jobTitle])).entries()];

  return (
    <div className="adm-wrap">
      <header className="adm-head">
        <div><p className="eyebrow">Quản trị · Tuyển dụng</p><h1>Ứng viên</h1></div>
        <div className="adm-me"><span className="pill">{me.role}</span><button className="ghost" onClick={signOut}>Đăng xuất</button></div>
      </header>
      {!allowed ? <p className="alert">Vai trò {me.role} không xem được hồ sơ ứng viên.</p> : <>
        <div className="adm-filters" role="group" aria-label="Lọc">
          <label>Trạng thái<select value={status} onChange={e => setStatus(e.target.value)}>
            <option value="">Tất cả</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Vị trí<select value={job} onChange={e => setJob(e.target.value)}>
            <option value="">Tất cả</option>{jobs.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <button className="ghost" onClick={() => load()} disabled={loading}>Tải lại</button>
        </div>
        {error && <p role="alert" className="alert">{error}</p>}
        <div className="adm-grid">
          <div className="adm-list">
            {rows.length === 0 && !loading && <p className="muted">Chưa có hồ sơ nào.</p>}
            <ul>
              {rows.map(r => (
                <li key={r.id}>
                  <button className={`adm-row${open === r.id ? ' on' : ''}`} onClick={() => setOpen(r.id)} aria-current={open === r.id}>
                    <span className="adm-row-top"><strong>{r.name}</strong><span className={`st st-${r.status}`}>{STATUS[r.status]}</span></span>
                    <span className="muted small">{r.jobTitle} · {r.ref} · {dt(r.createdAt)}</span>
                    <span className="muted small">{r.email} · {CRM[r.crm]}{r.followedUp ? ' · đã gửi thư nhắc' : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
            {next && <button className="ghost" onClick={() => load(next)} disabled={loading}>Xem thêm</button>}
          </div>
          <div className="adm-detail">
            {open ? <DetailPane key={open} id={open} onChanged={() => load()} onDeleted={() => { setOpen(null); load(); }} />
              : <p className="muted">Chọn một hồ sơ để xem chi tiết.</p>}
          </div>
        </div>
      </>}
    </div>
  );
}

function DetailPane({ id, onChanged, onDeleted }: { id: string; onChanged: () => void; onDeleted: () => void }) {
  const [d, setD] = useState<Detail | null>(null), [error, setError] = useState<string | null>(null), [info, setInfo] = useState<string | null>(null);
  const [status, setStatus] = useState(''), [note, setNote] = useState(''), [silent, setSilent] = useState(false), [busy, setBusy] = useState(false);
  const fetchOne = useCallback(async () => {
    try { const r = (await api<{ application: Detail }>(`/v1/admin/applications/${id}`)).application; setD(r); setStatus(r.status); setNote(r.adminNote ?? ''); }
    catch (e) { setError(msg(e)); }
  }, [id]);
  useEffect(() => { fetchOne(); }, [fetchOne]);
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true); setError(null); setInfo(null);
    try { const m = await fn(); if (m) setInfo(m); } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  };
  if (!d) return error ? <p role="alert" className="alert">{error}</p> : <p className="muted" role="status">Đang tải…</p>;

  const save = () => run(async () => {
    const body: Record<string, unknown> = {};
    if (status !== d.status) { body.status = status; if (silent) body.notify = false; }
    if (note !== (d.adminNote ?? '')) body.adminNote = note;
    if (!Object.keys(body).length) return 'Không có gì thay đổi.';
    const r = await api<{ changed: boolean; mailed: boolean }>(`/v1/admin/applications/${id}`, { method: 'PATCH', body });
    await fetchOne(); onChanged();
    return r.mailed ? 'Đã lưu và xếp thư báo cho ứng viên.' : 'Đã lưu.';
  });
  const resync = () => run(async () => { await api(`/v1/admin/applications/${id}/resync`, { method: 'POST' }); await fetchOne(); onChanged(); return 'Đã đưa lại vào hàng đợi CRM.'; });
  const remove = () => { if (window.confirm(`Xoá vĩnh viễn hồ sơ ${d.ref}? Không thể hoàn tác.`)) run(async () => { await api(`/v1/admin/applications/${id}`, { method: 'DELETE' }); onDeleted(); }); };

  return (
    <article className="adm-card">
      <h2>{d.name}</h2>
      <p className="muted">{d.jobTitle} · {d.ref}</p>
      <dl className="adm-dl">
        <dt>Email</dt><dd><a href={`mailto:${d.email}`}>{d.email}</a></dd>
        <dt>Điện thoại</dt><dd>{d.phone ? <a href={`tel:${d.phone.replace(/[^\d+]/g, '')}`}>{d.phone}</a> : '—'}</dd>
        <dt>CV</dt><dd><a href={d.cvUrl} target="_blank" rel="noopener noreferrer nofollow">{d.cvUrl}</a></dd>
        <dt>Nộp lúc</dt><dd>{dt(d.createdAt)}</dd>
        <dt>Đồng ý</dt><dd>Phiên bản {d.consentVersion}, {dt(d.consentedAt)}</dd>
        <dt>Thư nhắc ngày 3</dt><dd>{d.followupAt ? dt(d.followupAt) : 'Chưa gửi'}</dd>
        <dt>VNIS CRM</dt><dd>{CRM[d.crm.state]}{d.crm.ref ? ` · ${d.crm.ref}` : ''}{d.crm.error ? ` · ${d.crm.error}` : ''}{d.crm.attempts ? ` · ${d.crm.attempts} lần thử` : ''}</dd>
      </dl>
      {d.note && <><h3>Lời nhắn của ứng viên</h3><p className="adm-note">{d.note}</p></>}
      <div className="stack">
        <label>Trạng thái<select value={status} onChange={e => setStatus(e.target.value)}>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        {status !== d.status && status !== 'new' && <label className="check"><input type="checkbox" checked={silent} onChange={e => setSilent(e.target.checked)} /><span>Không gửi thư báo cho ứng viên</span></label>}
        <label>Ghi chú nội bộ<textarea rows={4} maxLength={4000} value={note} onChange={e => setNote(e.target.value)} /></label>
        {error && <p role="alert" className="alert">{error}</p>}
        {info && <p role="status" className="note">{info}</p>}
        <div className="adm-actions">
          <button onClick={save} disabled={busy}>Lưu</button>
          {d.crm.state === 'failed' && <button className="ghost" onClick={resync} disabled={busy}>Gửi lại sang CRM</button>}
          <button className="danger" onClick={remove} disabled={busy}>Xoá hồ sơ</button>
        </div>
      </div>
    </article>
  );
}
