'use client';
// Cài đặt & dữ liệu (M6): consents, self-service export and account deletion. Every rule (recent sign-in, email
// confirmation, sole-owner check, atomic deletion) is enforced by the API and database; this page explains and relays.
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiFailure, downloadExport, type Consent } from '../../../lib/api.ts';
import { LEGAL_VERSIONS } from '../../../lib/site.ts';

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN') : '');

export default function SettingsPage() {
  const router = useRouter();
  const [consents, setConsents] = useState<Consent[] | null>(null);
  const [error, setError] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(''), [reauth, setReauth] = useState(false), [transfer, setTransfer] = useState(false);

  const load = useCallback(async () => {
    try { setConsents((await api<{ consents: Consent[] }>('/v1/me/consents')).consents); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const by = (k: Consent['kind']) => consents?.find(c => c.kind === k);

  const guarded = async (fn: () => Promise<void>, done?: string) => {
    setBusy(true); setError(null); setOk(null);
    try { await fn(); if (done) setOk(done); } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
    return true;
  };
  const record = (kind: Consent['kind'], version: string, granted: boolean, done: string) => guarded(async () => {
    setConsents((await api<{ consents: Consent[] }>('/v1/me/consents', { method: 'POST', body: { kind, version, granted } })).consents);
  }, done);

  const download = () => guarded(async () => { const name = await downloadExport(); setOk(`Đã tải tệp ${name}. Tệp chứa dữ liệu cá nhân của bạn nên hãy cất giữ cẩn thận.`); });

  const remove = (e: React.FormEvent) => {
    e.preventDefault(); setReauth(false); setTransfer(false);
    void (async () => {
      setBusy(true); setError(null); setOk(null);
      try {
        await api('/v1/me/delete', { method: 'POST', body: { confirmEmail: confirm } });
        router.replace('/app/dang-nhap');
      } catch (err) {
        if (err instanceof ApiFailure && err.code === 'reauth_required') setReauth(true);
        else if (err instanceof ApiFailure && err.code === 'transfer_required') setTransfer(true);
        setError((err as Error).message);
      } finally { setBusy(false); }
    })();
  };
  const signOutAgain = async () => { await api('/v1/auth/logout', { method: 'POST' }).catch(() => undefined); router.replace('/app/dang-nhap'); };

  const termsOk = (k: 'terms' | 'privacy') => by(k)?.recorded && by(k)?.version === LEGAL_VERSIONS[k];
  const marketing = by('marketing_email');
  const ai = by('ai_assist');

  return (
    <>
      <h1>Cài đặt & dữ liệu</h1>
      {error && <p role="alert" className="alert">{error}</p>}
      {ok && <p role="status" className="note">{ok}</p>}

      <section className="card" aria-labelledby="cs-h">
        <h2 id="cs-h">Đồng ý và thông báo</h2>
        <p className="muted">Bạn có thể đổi lựa chọn bất cứ lúc nào. Vioi lưu lại thời điểm và phiên bản bạn đã chọn.</p>
        {!consents ? <p className="muted">Đang tải…</p> : (
          <ul className="list">
            <li>
              <span><strong>Email giới thiệu và tin tức từ Vioi</strong><br /><span className="muted">Không bắt buộc, mặc định là tắt. Mã đăng nhập vẫn luôn được gửi khi bạn cần.</span></span>
              <label className="row"><input type="checkbox" role="switch" checked={!!marketing?.granted} disabled={busy}
                onChange={e => void record('marketing_email', 'v1', e.target.checked, e.target.checked ? 'Vioi sẽ gửi email giới thiệu cho bạn.' : 'Đã tắt email giới thiệu.')} />
                <span>{marketing?.granted ? 'Đang bật' : 'Đang tắt'}</span></label>
            </li>
            <li>
              <span><strong>Gợi ý danh mục bằng AI</strong><br /><span className="muted">Khi Vioi không tự nhận ra danh mục từ lịch sử của bạn hay từ khoá quen thuộc, nội dung bạn gõ (đã bỏ số tiền) và tên các danh mục trong sổ được gửi tới Anthropic để gợi ý một danh mục. AI không thấy số dư, không ghi gì vào sổ, bạn luôn là người chọn. Mặc định là tắt.</span></span>
              <label className="row"><input type="checkbox" role="switch" checked={!!ai?.granted} disabled={busy}
                onChange={e => void record('ai_assist', 'v1', e.target.checked, e.target.checked ? 'Đã bật gợi ý danh mục bằng AI.' : 'Đã tắt gợi ý bằng AI.')} />
                <span>{ai?.granted ? 'Đang bật' : 'Đang tắt'}</span></label>
            </li>
            {(['terms', 'privacy'] as const).map(k => (
              <li key={k}>
                <span><strong>{k === 'terms' ? 'Điều khoản sử dụng' : 'Chính sách quyền riêng tư'}</strong> (bản {LEGAL_VERSIONS[k]})<br />
                  <span className="muted">
                    {termsOk(k) ? `Bạn đã đồng ý bản này ngày ${day(by(k)!.at)}.` : by(k)?.recorded ? `Bạn đã đồng ý bản ${by(k)!.version}. Có bản mới hơn.` : 'Chưa ghi nhận.'}
                    {' '}Đang là bản nháp chờ rà soát pháp lý. <Link href={k === 'terms' ? '/terms' : '/privacy'} className="textlink">Đọc bản này</Link>.
                  </span></span>
                {!termsOk(k) && <button className="ghost" disabled={busy} onClick={() => void record(k, LEGAL_VERSIONS[k], true, 'Đã ghi nhận sự đồng ý của bạn.')}>Tôi đã đọc và đồng ý</button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-labelledby="ex-h" style={{ marginTop: 16 }}>
        <h2 id="ex-h">Dữ liệu của tôi</h2>
        <p>Tải về một tệp JSON gồm hồ sơ, danh sách phiên đăng nhập (không có mã phiên), các lựa chọn đồng ý và toàn bộ dữ liệu trong những sổ bạn là thành viên: tài khoản, giao dịch, ngân sách, mục tiêu, tài sản, khoản vay và nhóm chia tiền. Bạn chỉ nhận những gì bạn vốn đã thấy trong Vioi; mục riêng của người khác không có trong tệp.</p>
        <p className="muted">Mỗi giờ bạn tải được tối đa 5 lần. Tệp có dữ liệu cá nhân và tài chính, hãy lưu ở nơi an toàn.</p>
        <button disabled={busy} onClick={() => void download()}>Tải dữ liệu của tôi</button>
      </section>

      <section className="card" aria-labelledby="del-h" style={{ marginTop: 16 }}>
        <h2 id="del-h">Xoá tài khoản</h2>
        <p>Xoá tài khoản là việc không hoàn tác được. Trước khi xoá, bạn nên tải dữ liệu của mình ở mục trên.</p>
        <p><strong>Sẽ bị xoá:</strong></p>
        <ul>
          <li>Email, tên hiển thị, phiên đăng nhập, các lựa chọn đồng ý và mã đăng nhập đang chờ của bạn.</li>
          <li>Mọi sổ chỉ có mình bạn: toàn bộ giao dịch, tài khoản, ngân sách, mục tiêu, tài sản, khoản vay và nhóm chia tiền trong sổ đó (kể cả sổ cá nhân).</li>
          <li>Trong sổ chung, các mục “Chỉ mình tôi xem” của bạn và thông tin nhận tiền VietQR của bạn.</li>
        </ul>
        <p><strong>Sẽ được giữ lại:</strong> trong sổ chung còn người khác, các giao dịch, khoản chi và ghi chú chung vẫn ở lại để sổ của họ không bị sai lệch. Nếu một khoản “Chỉ mình tôi xem” có dùng tài khoản chung, số tiền và ngày của khoản đó cũng được giữ để sổ chung vẫn khớp, nhưng ghi chú bị xoá. Chúng không còn gắn với email hay tên của bạn.</p>
        <p><strong>Cần làm trước nếu có:</strong> nếu bạn là chủ duy nhất của một sổ chung còn thành viên khác, hãy chuyển quyền chủ sổ cho người khác ở trang <Link href="/app/gia-dinh" className="textlink">Sổ & thành viên</Link>.</p>
        <form className="grid" style={{ gridTemplateColumns: '1fr', maxWidth: 420 }} onSubmit={remove}>
          <label>Nhập email đăng nhập của bạn để xác nhận
            <input type="email" required autoComplete="off" value={confirm} onChange={e => setConfirm(e.target.value)} aria-describedby="del-help" /></label>
          <p id="del-help" className="muted" style={{ margin: 0, fontSize: 14 }}>Để an toàn, bạn cần vừa đăng nhập trong vòng 30 phút gần đây.</p>
          <button type="submit" className="danger" disabled={busy || !confirm.trim()}>Xoá tài khoản vĩnh viễn</button>
        </form>
        {reauth && <p role="status" className="note" style={{ marginTop: 12 }}>Phiên đăng nhập của bạn đã cũ. <button type="button" className="ghost" onClick={() => void signOutAgain()}>Đăng nhập lại</button></p>}
        {transfer && <p role="status" className="note" style={{ marginTop: 12 }}>Mở <Link href="/app/gia-dinh" className="textlink">Sổ & thành viên</Link> để chuyển quyền chủ sổ, sau đó quay lại đây.</p>}
      </section>
    </>
  );
}
