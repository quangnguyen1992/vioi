'use client';
// Ghi bằng câu nói (Design Kit v2 M04). The person types or says one sentence; the server's deterministic parser
// reads the amount and suggests a category; this screen shows a draft to review. Nothing is saved until the
// person presses "Xác nhận lưu".
// Voice uses the browser's own speech recognition (Chrome sends audio to Google, Safari to Apple or on device),
// so the first use asks for consent and says so. The words only fill the text box: nothing goes to Vioi until the
// person reads them and presses "Đọc câu", and nothing is saved until they confirm the draft.
import { useEffect, useRef, useState } from 'react';
import type { Account } from '../../../lib/api.ts';
import { dayLabel, today, vnd } from '../../../lib/format.ts';
import { Icon } from '../icons.tsx';

export interface Draft {
  amount: number; kind: 'income' | 'expense'; memo: string; catId: string; walletId: string; day: string;
  source: 'history' | 'rules' | 'ai' | null; suggestedCatId: string; key: string; tried: boolean;
}

interface Recognition {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
}
const recognizer = (): (new () => Recognition) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
const CONSENT = 'vioi.voice.consent.v1';
const consented = () => { try { return localStorage.getItem(CONSENT) === '1'; } catch { return false; } };
const VOICE_ERROR: Record<string, string> = {
  'not-allowed': 'Trình duyệt chưa cho Vioi dùng micro. Vui lòng cho phép trang này dùng micro rồi thử lại.',
  'service-not-allowed': 'Trình duyệt này đang tắt nhận giọng nói. Bạn có thể gõ câu vào ô.',
  'no-speech': 'Vioi chưa nghe thấy gì. Bấm micro rồi nói lại.',
  'audio-capture': 'Vioi không tìm thấy micro trên máy này. Bạn có thể gõ câu vào ô.',
  network: 'Không kết nối được dịch vụ nhận giọng nói của trình duyệt. Bạn có thể gõ câu vào ô.',
  'language-not-supported': 'Trình duyệt này chưa hỗ trợ nhận giọng nói tiếng Việt. Bạn có thể gõ câu vào ô.',
};

/** The sentence box with an optional microphone. `onSubmit` gets the final text (typed, or heard and then sent). */
export function SayBox({ busy, onSubmit, say }: { busy: boolean; onSubmit: (text: string) => void; say: (m: string) => void }) {
  const [text, setText] = useState(''), [canVoice, setCanVoice] = useState(false);
  const [listening, setListening] = useState(false), [asking, setAsking] = useState(false);
  const rec = useRef<Recognition | null>(null), input = useRef<HTMLInputElement>(null), micBtn = useRef<HTMLButtonElement>(null), panel = useRef<HTMLButtonElement>(null);
  // leaving the page (or the box being reset) stops listening without any late event touching state
  const quiet = () => { const r = rec.current; if (!r) return; r.onresult = r.onerror = r.onend = null; r.abort(); rec.current = null; };
  useEffect(() => { setCanVoice(!!recognizer()); return quiet; }, []);
  useEffect(() => { if (asking) panel.current?.focus(); }, [asking]);

  const listen = () => {
    const Ctor = recognizer();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = 'vi-VN'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    let heard = '', failed = false;
    r.onresult = e => {
      let all = '';
      for (let i = 0; i < e.results.length; i++) all += e.results[i]![0].transcript;
      heard = all.trim(); setText(heard.slice(0, 500));
    };
    r.onerror = e => { failed = true; if (e.error !== 'aborted') say(VOICE_ERROR[e.error] ?? 'Vioi chưa nghe rõ. Vui lòng thử lại hoặc gõ câu vào ô.'); };
    // the heard words stay in the box for the person to read and correct; only "Đọc câu" sends them
    r.onend = () => { setListening(false); rec.current = null; if (!failed && heard) input.current?.focus(); };
    rec.current = r;
    try { r.start(); setListening(true); } catch { rec.current = null; say('Chưa bật được micro. Vui lòng thử lại.'); }
  };
  const mic = () => {
    if (listening) { rec.current?.stop(); return; }
    if (!consented()) { setAsking(true); return; }
    listen();
  };
  const agree = () => { try { localStorage.setItem(CONSENT, '1'); } catch { /* remember for this visit only */ } setAsking(false); micBtn.current?.focus(); listen(); };
  const later = () => { setAsking(false); micBtn.current?.focus(); };

  return <div className="say">
    <form className="say-box" onSubmit={e => { e.preventDefault(); const t = text.trim(); if (t && !busy && !listening) onSubmit(t); }}>
      <label className="grow"><span className="skip">Câu ghi nhanh</span>
        <input ref={input} value={text} onChange={e => setText(e.target.value)} maxLength={500} enterKeyHint="go"
          placeholder={listening ? 'Vioi đang nghe…' : 'Ví dụ: 65k Highlands sáng nay'} /></label>
      {canVoice && <button ref={micBtn} type="button" className={`icon-btn say-mic${listening ? ' on' : ''}`} onClick={mic} aria-pressed={listening}
        aria-label="Ghi bằng giọng nói"><Icon name="mic" size={20} /></button>}
      <button className="say-go" disabled={busy || listening || !text.trim()}>{busy ? 'Đang đọc…' : 'Đọc câu'}</button>
    </form>
    {listening && <p className="muted small" role="status">Vioi đang nghe. Nói một câu như &ldquo;65 nghìn cà phê sáng nay&rdquo;, rồi xem lại chữ trong ô.</p>}
    {asking && <div className="note say-consent" role="dialog" aria-labelledby="voice-h" aria-describedby="voice-d">
      <strong id="voice-h">Dùng micro để ghi bằng giọng nói?</strong>
      <p id="voice-d">Vioi dùng tính năng nhận giọng nói có sẵn của trình duyệt, nên tiếng nói của bạn do nhà phát triển trình duyệt xử lý (ví dụ Google với Chrome, Apple với Safari, có khi ngay trên máy). Vioi không nhận và không lưu bản ghi âm. Chữ nghe được chỉ điền vào ô; bạn sửa nếu cần, bấm &ldquo;Đọc câu&rdquo; rồi xem lại bản nháp trước khi lưu.</p>
      <div className="row"><button ref={panel} type="button" onClick={agree}>Đồng ý, bật micro</button><button type="button" className="ghost" onClick={later}>Để sau</button></div>
    </div>}
  </div>;
}

/** The draft to review. Every field can be changed; saving posts one entry with the draft's idempotency key. */
export function DraftCard({ d, cats, wallets, busy, edit, onSave, onKeypad, onCancel }: {
  d: Draft; cats: Account[]; wallets: Account[]; busy: boolean; edit: (p: Partial<Draft>) => void;
  onSave: () => void; onKeypad: () => void; onCancel: () => void;
}) {
  const word = d.kind === 'income' ? 'khoản thu' : 'khoản chi';
  const ok = !!d.catId && cats.some(c => c.id === d.catId) && wallets.some(w => w.id === d.walletId) && !!d.day && d.day <= today();
  const cat = cats.find(c => c.id === d.catId), suggested = !!cat && d.catId === d.suggestedCatId;
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { head.current?.focus(); }, []);   // a new draft: screen readers and keyboards land on it
  return <section className="card draft" aria-labelledby="draft-h">
    <div className="note draft-note"><Icon name="sparkle" size={18} />
      <div><h2 id="draft-h" ref={head} tabIndex={-1}>Vioi đã chuẩn bị {word}</h2>
        <span>{!cat ? 'Chọn danh mục, rồi kiểm tra thông tin trước khi lưu.'
          : suggested && d.source === 'ai' ? `Danh mục ${cat.name} do AI gợi ý. Kiểm tra thông tin trước khi lưu.`
          : suggested && d.source === 'history' ? `Danh mục ${cat.name} theo lần ghi trước của bạn. Kiểm tra thông tin trước khi lưu.`
          : 'Kiểm tra thông tin trước khi lưu.'}</span></div></div>
    <output className="draft-amount num" aria-label="Số tiền">{vnd(d.amount)}</output>
    <div className="draft-fields">
      <label><span>Nội dung</span><input value={d.memo} maxLength={500} onChange={e => edit({ memo: e.target.value })} placeholder="Không bắt buộc" /></label>
      <label><span>{d.kind === 'income' ? 'Danh mục thu' : 'Danh mục chi'}</span>
        <select value={d.catId} onChange={e => edit({ catId: e.target.value })} aria-invalid={!d.catId}>
          {!d.catId && <option value="">Chọn danh mục…</option>}
          {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label><span>{d.kind === 'income' ? 'Nhận vào' : 'Trả từ'}</span>
        <select value={d.walletId} onChange={e => edit({ walletId: e.target.value })}>
          {wallets.map(w => <option key={w.id} value={w.id}>{w.name}{w.private ? ' · riêng' : ''}</option>)}</select></label>
      <label><span>Ngày</span><input type="date" value={d.day} max={today()} required onChange={e => e.target.value && edit({ day: e.target.value })} />
        <small className="muted">{d.day === today() ? 'Hôm nay' : dayLabel(d.day)}</small></label>
    </div>
    {wallets.length === 0 && <p className="alert small" role="alert">Bạn cần một ví bằng VND để ghi {word} này. Tạo ví ở thẻ Danh mục.</p>}
    <div className="draft-actions">
      <button type="button" className="draft-save" onClick={onSave} disabled={!ok || busy}><Icon name="check" size={18} />{busy ? 'Đang lưu…' : 'Xác nhận lưu'}</button>
      <button type="button" className="ghost" onClick={onKeypad}>Sửa số tiền</button>
      <button type="button" className="ghost" onClick={onCancel}>Bỏ</button>
    </div>
  </section>;
}
