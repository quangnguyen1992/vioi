'use client';
// Waitlist and contact forms. Consent is an unticked checkbox the person must tick; the hidden `website` field
// is a honeypot. The API always answers { ok: true }, so the same thank-you shows for a new or repeated address.
import Link from 'next/link';
import { useState } from 'react';
import { api, ApiFailure } from '../../lib/api.ts';

type State = { kind: 'idle' | 'busy' | 'done' } | { kind: 'error'; message: string };
const failure = (e: unknown) => e instanceof ApiFailure ? e.message : 'Chưa gửi được. Vui lòng kiểm tra kết nối mạng và thử lại.';

function Honeypot({ value, set }: { value: string; set: (v: string) => void }) {
  return <label className="hp" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={value} onChange={e => set(e.target.value)} /></label>;
}

function Consent({ id, checked, set, children }: { id: string; checked: boolean; set: (v: boolean) => void; children: React.ReactNode }) {
  return <label className="check" htmlFor={id}><input id={id} type="checkbox" checked={checked} onChange={e => set(e.target.checked)} required /><span>{children}</span></label>;
}

export function WaitlistForm() {
  const [email, setEmail] = useState(''), [consent, setConsent] = useState(false), [website, setWebsite] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setState({ kind: 'busy' });
    try {
      await api('/v1/site/waitlist', { method: 'POST', body: { email: email.trim(), consent: true, locale: 'vi', ...(website ? { website } : {}) } });
      setState({ kind: 'done' });
    } catch (err) { setState({ kind: 'error', message: failure(err) }); }
  };
  if (state.kind === 'done') return <p role="status" className="note">Cảm ơn bạn. Vioi sẽ gửi một email khi bản chính thức sẵn sàng, ngoài ra không gửi gì khác.</p>;
  return (
    <form onSubmit={submit} className="stack" aria-label="Nhận thông báo khi ra mắt">
      <div className="inline-form">
        <label className="hp-label" htmlFor="wl-email" style={{ position: 'absolute', left: -9999 }}>Email</label>
        <input id="wl-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email của bạn" required maxLength={254} />
        <button disabled={state.kind === 'busy' || !consent}>Nhận thông báo khi ra mắt</button>
      </div>
      <Consent id="wl-consent" checked={consent} set={setConsent}>
        Tôi đồng ý để Vioi lưu email này và gửi thông báo khi ra mắt, theo <Link href="/privacy" className="textlink">chính sách quyền riêng tư</Link>. Bạn có thể yêu cầu xóa bất cứ lúc nào.
      </Consent>
      <Honeypot value={website} set={setWebsite} />
      {state.kind === 'error' && <p role="alert" className="alert">{state.message}</p>}
    </form>
  );
}

const TOPICS = [['support', 'Cần hỗ trợ khi dùng Vioi'], ['privacy', 'Dữ liệu cá nhân và quyền riêng tư'], ['business', 'Hợp tác'], ['press', 'Báo chí'], ['other', 'Việc khác']] as const;

export function ContactForm({ initialTopic = 'support' }: { initialTopic?: (typeof TOPICS)[number][0] }) {
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [topic, setTopic] = useState<string>(initialTopic);
  const [message, setMessage] = useState(''), [consent, setConsent] = useState(false), [website, setWebsite] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setState({ kind: 'busy' });
    try {
      await api('/v1/site/contact', { method: 'POST', body: { name: name.trim(), email: email.trim(), topic, message: message.trim(), consent: true, locale: 'vi', ...(website ? { website } : {}) } });
      setState({ kind: 'done' });
    } catch (err) { setState({ kind: 'error', message: failure(err) }); }
  };
  if (state.kind === 'done') return <p role="status" className="note">Vioi đã nhận tin nhắn của bạn và sẽ trả lời qua email trong vài ngày làm việc.</p>;
  return (
    <form onSubmit={submit} className="stack" aria-label="Gửi tin nhắn cho Vioi">
      <label>Tên của bạn<input value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={120} required /></label>
      <label>Email để Vioi trả lời<input type="email" inputMode="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={254} required /></label>
      <label>Chủ đề<select value={topic} onChange={e => setTopic(e.target.value)}>{TOPICS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label>Nội dung<textarea value={message} onChange={e => setMessage(e.target.value)} maxLength={4000} rows={6} required
        placeholder="Không gửi mật khẩu, mã đăng nhập hay số tài khoản ngân hàng qua biểu mẫu này." /></label>
      <Consent id="ct-consent" checked={consent} set={setConsent}>
        Tôi đồng ý để Vioi lưu tin nhắn này tối đa 24 tháng để trả lời, theo <Link href="/privacy" className="textlink">chính sách quyền riêng tư</Link>.
      </Consent>
      <Honeypot value={website} set={setWebsite} />
      {state.kind === 'error' && <p role="alert" className="alert">{state.message}</p>}
      <div><button disabled={state.kind === 'busy' || !consent}>Gửi tin nhắn</button></div>
    </form>
  );
}

/** Apply for one published role. Only a link to the CV is collected (no file upload), plus an optional note. */
export function ApplyForm({ job, title }: { job: string; title: string }) {
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [phone, setPhone] = useState('');
  const [cv, setCv] = useState(''), [note, setNote] = useState(''), [consent, setConsent] = useState(false), [website, setWebsite] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setState({ kind: 'busy' });
    try {
      await api('/v1/site/apply', { method: 'POST', body: {
        job, name: name.trim(), email: email.trim(), phone: phone.trim(), cvUrl: cv.trim(), note: note.trim(),
        consent: true, locale: 'vi', ...(website ? { website } : {}) } });
      setState({ kind: 'done' });
    } catch (err) { setState({ kind: 'error', message: failure(err) }); }
  };
  if (state.kind === 'done') return <div role="status" className="note">
    <strong>Vioi đã nhận hồ sơ của bạn.</strong>
    <p>Một email xác nhận đang được gửi tới {email.trim()}. Vioi đọc mọi hồ sơ và báo kết quả cho bạn qua email trong khoảng 7 ngày làm việc.</p>
  </div>;
  return (
    <form onSubmit={submit} className="stack" aria-label={`Ứng tuyển ${title}`}>
      <label>Họ và tên<input value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={120} required /></label>
      <label>Email<input type="email" inputMode="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={254} required /></label>
      <label>Số điện thoại <small>(không bắt buộc)</small><input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={20} pattern="[0-9 +().\-]{8,20}" /></label>
      <label>Đường dẫn CV hoặc LinkedIn<input type="url" inputMode="url" value={cv} onChange={e => setCv(e.target.value)} maxLength={500} required
        placeholder="https://" /><small>Google Drive, Dropbox, LinkedIn hoặc trang cá nhân. Bạn nhớ mở quyền xem cho người có đường dẫn.</small></label>
      <label>Vài dòng về bạn <small>(không bắt buộc)</small><textarea value={note} onChange={e => setNote(e.target.value)} maxLength={3000} rows={4} /></label>
      <Consent id="ap-consent" checked={consent} set={setConsent}>
        Tôi đồng ý để Vioi lưu hồ sơ này tối đa 12 tháng cho việc tuyển dụng, chuyển vào hệ thống tuyển dụng của VNIS Group, và gửi email về hồ sơ, theo <Link href="/privacy#ung-vien" className="textlink">chính sách quyền riêng tư</Link>.
      </Consent>
      <Honeypot value={website} set={setWebsite} />
      {state.kind === 'error' && <p role="alert" className="alert">{state.message}</p>}
      <div><button disabled={state.kind === 'busy' || !consent}>{state.kind === 'busy' ? 'Đang gửi…' : 'Gửi hồ sơ'}</button></div>
    </form>
  );
}
