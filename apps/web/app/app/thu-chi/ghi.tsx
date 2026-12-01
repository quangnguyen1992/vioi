'use client';
// Ghi: a sentence box on top (typed or spoken, reviewed as a draft card: see nhap-nhanh.tsx), then the
// one-hand composer. Kind, day, wallet and note on top; the amount comes from a calculator keypad
// (exact integer maths, see lib/calc.ts); the category is one tap on the grid. Every save carries a fresh
// idempotency key made when the form was reset, so a double tap or a retry never posts twice.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, newKey, type Account, type Entry, type FxInfo } from '../../../lib/api.ts';
import { evaluate, fromAmount, hasOp, press, pretty, type Key } from '../../../lib/calc.ts';
import { DEFAULT_CATEGORIES } from '../../../lib/categories.ts';
import { dayLabel, shiftDay, today, vnd } from '../../../lib/format.ts';
import { BASE, CURRENCIES, expOf, money as fmt, nameOf, parseRate, rateLabel, toBase } from '../../../lib/fx.ts';
import { Icon } from '../icons.tsx';
import { CatTile, EntryList, radioKeys, radioTab, Segmented } from './parts.tsx';
import { DraftCard, SayBox, type Draft } from './nhap-nhanh.tsx';
import { dayFromText, noteFromText } from '../../../lib/draft.ts';

type Kind = 'expense' | 'income' | 'refund' | 'transfer';
const KINDS: { value: Kind; label: string }[] = [{ value: 'expense', label: 'Chi' }, { value: 'income', label: 'Thu' }, { value: 'refund', label: 'Hoàn tiền' }, { value: 'transfer', label: 'Chuyển' }];
const KIND_WORD: Record<Kind, string> = { expense: 'khoản chi', income: 'khoản thu', refund: 'khoản hoàn tiền', transfer: 'lần chuyển tiền' };
const PAD: { key: Key | 'OK'; label?: string }[] = [
  { key: '7' }, { key: '8' }, { key: '9' }, { key: '÷' }, { key: 'AC' },
  { key: '4' }, { key: '5' }, { key: '6' }, { key: '×' }, { key: 'DEL' },
  { key: '1' }, { key: '2' }, { key: '3' }, { key: '−' }, { key: 'OK' },
  { key: '0' }, { key: '000' }, { key: '+' },
];
const KEY_NAME: Partial<Record<Key, string>> = { ',': 'dấu phẩy thập phân', '÷': 'chia', '×': 'nhân', '−': 'trừ', '+': 'cộng', AC: 'Xóa hết', DEL: 'Xóa một số' };

export function Ghi({ base, fx, accounts, entries, hidden, reload, say, fail, onReverse }: {
  base: string; fx: FxInfo | null; accounts: Account[]; entries: Entry[]; hidden: boolean; reload: () => Promise<void>;
  say: (m: string) => void; fail: (e: unknown) => void; onReverse: (id: string) => void;
}) {
  const money = useMemo(() => accounts.filter(a => a.type === 'asset' || a.type === 'liability'), [accounts]);
  const [kind, setKind] = useState<Kind>('expense');
  const [expr, setExpr] = useState(''), [accountId, setAccountId] = useState(''), [otherId, setOtherId] = useState('');
  const [day, setDay] = useState(today()), [memo, setMemo] = useState('');
  const [key, setKey] = useState(newKey), [busy, setBusy] = useState(false);
  // a retry of the same payload keeps its key (the server replays it); a changed payload after a failure gets a new one
  const tried = useRef<string | null>(null);
  useEffect(() => { if (!money.some(a => a.id === accountId) && money[0]) setAccountId(money[0].id); }, [money, accountId]);
  const targets = useMemo(() => accounts.filter(a => kind === 'income' ? a.type === 'income' : kind === 'transfer' ? (a.type === 'asset' || a.type === 'liability') && a.id !== accountId : a.type === 'expense'), [accounts, kind, accountId]);
  // Which currency the amount is typed in. A foreign wallet (or, in a transfer, a foreign destination) decides it;
  // with only VND accounts the person may pick one, e.g. a card payment abroad. Categories are always VND.
  const byId = useMemo(() => new Map(accounts.map(a => [a.id, a])), [accounts]);
  const wallet = byId.get(accountId), other = targets.some(t => t.id === otherId) ? byId.get(otherId) : undefined;
  const foreign = [wallet, kind === 'transfer' ? other : undefined].filter((a): a is Account => !!a && a.currency !== BASE);
  const [picked, setPicked] = useState(BASE);
  const mixed = foreign.length === 2 && foreign[0]!.currency !== foreign[1]!.currency;
  const cur = foreign[0]?.currency ?? picked, exp = expOf(cur);
  const sameForeign = foreign.length === 2 && !mixed;              // USD wallet → USD wallet: no conversion
  const converts = cur !== BASE && !sameForeign;
  const privateFx = converts && foreign.length > 0 && [wallet, other].some(a => a?.private);
  const known = fx?.rates.find(r => r.currency === cur);
  const [rateIn, setRateIn] = useState('');
  const curRef = useRef(cur);
  useEffect(() => {                                                 // a new currency: clear the amount, prefill the last rate
    if (curRef.current !== cur) { curRef.current = cur; setExpr(''); }
    setRateIn(known ? rateLabel(known.rate) : '');
  }, [cur, known?.rate]); // eslint-disable-line react-hooks/exhaustive-deps
  const rate = converts ? parseRate(rateIn) : null;
  const amount = evaluate(expr, exp), pending = hasOp(expr);
  const inBase = converts && amount && rate ? toBase(amount, rate, cur) : null;
  const ready = !!amount && !!accountId && targets.some(t => t.id === otherId) && !busy && !mixed && !privateFx && (!converts || inBase !== null);

  const save = useCallback(async () => {
    if (!ready || !amount) return;
    setBusy(true);
    const body = { kind, amount, accountId, otherAccountId: otherId, occurredOn: day, memo: memo.trim() || undefined, fx: converts && rate ? { currency: cur, rate } : undefined };
    const sig = JSON.stringify(body);
    let k = key;
    if (tried.current !== null && tried.current !== sig) { k = newKey(); setKey(k); }
    tried.current = sig;
    try {
      await api(`${base}/transactions`, { method: 'POST', body: { ...body, idempotencyKey: k } });
      tried.current = null;
      say(`Đã ghi ${KIND_WORD[kind]} ${fmt(amount, cur)}${inBase ? ` (≈ ${vnd(inBase)})` : ''}.`);
      setExpr(''); setMemo(''); setOtherId(''); setKey(newKey()); await reload();
    } catch (e) { fail(e); } finally { setBusy(false); }
  }, [ready, amount, base, kind, accountId, otherId, day, memo, key, say, fail, reload, converts, rate, cur, inBase]);

  const tap = useCallback((k: Key | 'OK') => {
    if (k !== 'OK') { setExpr(x => press(x, k, exp)); return; }
    if (pending) { setExpr(fromAmount(amount, exp)); return; }   // first OK finishes the sum, the next one saves
    void save();
  }, [pending, amount, save, exp]);

  // typing on a keyboard drives the keypad, except while a text field has focus
  const tapRef = useRef(tap), composer = useRef<HTMLElement>(null);
  useEffect(() => { tapRef.current = tap; });
  useEffect(() => {
    const map: Record<string, Key | 'OK'> = { '+': '+', '-': '−', '*': '×', x: '×', '/': '÷', Backspace: 'DEL', Escape: 'AC', Delete: 'AC', Enter: 'OK', '=': 'OK', ',': ',', '.': ',' };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || t.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) return;
      // only from the page itself or from inside the composer, never from other controls (tabs, list buttons)
      if (composer.current?.hidden || (t !== document.body && !composer.current?.contains(t))) return;
      if (e.key === 'Enter' && t.closest('button')) return;  // Enter on a focused button presses that button
      const k = /^\d$/.test(e.key) ? e.key as Key : map[e.key];
      if (!k) return;
      e.preventDefault(); tapRef.current(k);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // A sentence becomes a draft card to review (M04); "Sửa số tiền" moves it into the keypad composer instead.
  const [draft, setDraft] = useState<Draft | null>(null), [reading, setReading] = useState(false), [saving, setSaving] = useState(false), [sayKey, setSayKey] = useState(0);   // a new key empties the sentence box
  const vndWallets = useMemo(() => money.filter(a => a.currency === BASE), [money]);
  const asked = useRef(0);                                         // only the latest sentence may set the draft
  const backToBox = () => requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.say-box input')?.focus());
  const parse = async (text: string) => {
    if (reading || saving) return;
    const n = ++asked.current;
    setReading(true);
    try {
      const r = await api<{ parsed: { amount: number; kind: 'income' | 'expense'; category: string; note: string } | null; suggestedAccount: { id: string; name: string } | null; source?: 'history' | 'rules' | 'ai' | null }>(`${base}/quick-parse`, { method: 'POST', body: { text } });
      if (n !== asked.current) return;
      if (!r.parsed) { say(`Vioi chưa hiểu chắc số tiền trong câu "${text.slice(0, 60)}". Bạn thử lại, ví dụ "cà phê 65k" hoặc "lương 15 triệu".`); return; }
      const wallet = vndWallets.find(a => a.id === accountId) ?? vndWallets[0];
      setDraft({ amount: r.parsed.amount, kind: r.parsed.kind, memo: noteFromText(text), catId: r.suggestedAccount?.id ?? '', suggestedCatId: r.suggestedAccount?.id ?? '', walletId: wallet?.id ?? '',
        day: dayFromText(text, today()) ?? today(), source: r.source ?? null, key: newKey(), tried: false });
    } catch (err) { fail(err); } finally { setReading(false); }
  };
  // after a failed save the same draft retries with the same key; any edit after that gets a fresh one
  const edit = (p: Partial<Draft>) => setDraft(d => d && ({ ...d, ...p, ...(d.tried ? { key: newKey(), tried: false } : {}) }));
  const saveDraft = async () => {
    if (!draft || saving) return;
    setSaving(true); setDraft(d => d && { ...d, tried: true });
    try {
      await api(`${base}/transactions`, { method: 'POST', body: { kind: draft.kind, amount: draft.amount, accountId: draft.walletId, otherAccountId: draft.catId,
        occurredOn: draft.day, memo: draft.memo.trim() || undefined, idempotencyKey: draft.key } });
      say(`Đã ghi ${KIND_WORD[draft.kind]} ${vnd(draft.amount)}.`); setDraft(null); setSayKey(k => k + 1); backToBox(); await reload();
    } catch (e) { fail(e); } finally { setSaving(false); }
  };
  const toKeypad = () => {
    if (!draft) return;
    setPicked(BASE); setKind(draft.kind); setAccountId(draft.walletId || accountId); setExpr(fromAmount(draft.amount)); setMemo(draft.memo);
    setOtherId(draft.catId); setDay(draft.day); setKey(newKey()); tried.current = null; setDraft(null); setSayKey(k => k + 1);
  };

  const [seeding, setSeeding] = useState(false);
  const seed = async () => {
    setSeeding(true);
    try {
      const have = new Set(accounts.map(a => a.name.toLowerCase()));
      const list = [...(money.length === 0 ? [{ name: 'Tiền mặt', type: 'asset' as const }] : []), ...DEFAULT_CATEGORIES].filter(c => !have.has(c.name.toLowerCase()));
      for (const c of list) await api(`${base}/accounts`, { method: 'POST', body: { name: c.name, type: c.type } });
      await reload(); say(`Đã tạo ${list.length} danh mục. Bạn đổi tên hoặc thêm bớt ở thẻ Danh mục.`);
    } catch (e) { fail(e); } finally { setSeeding(false); }
  };

  const isToday = day >= today();
  const needsSetup = money.length === 0 || accounts.filter(a => a.type === 'expense').length < 3;
  return <div className="ghi">
    <SayBox key={sayKey} busy={reading} onSubmit={t => void parse(t)} say={say} />
    {draft && <DraftCard d={draft} cats={accounts.filter(a => a.type === draft.kind)} wallets={vndWallets} busy={saving} edit={edit}
      onSave={() => void saveDraft()} onKeypad={toKeypad} onCancel={() => { asked.current++; setDraft(null); backToBox(); }} />}

    {needsSetup && <div className="card setup">
      <div><h2>Bắt đầu với bộ danh mục gợi ý</h2>
        <p className="muted">Ăn uống, Cà phê, Đi lại, Nhà cửa, Hóa đơn, Mua sắm, Sức khỏe, Giáo dục, Giải trí, Quà tặng; Lương, Thưởng, Thu khác{money.length === 0 ? ' và ví Tiền mặt' : ''}. Bạn sửa được sau.</p></div>
      <button type="button" onClick={seed} disabled={seeding}>{seeding ? 'Đang tạo…' : 'Tạo danh mục'}</button>
    </div>}

    <section ref={composer} className="card composer" aria-label="Ghi giao dịch" hidden={!!draft}>
      <div className="compose-main">
        <div className="compose-top">
          <Segmented label="Loại giao dịch" value={kind} options={KINDS} onChange={k => { setKind(k); setOtherId(''); }} />
          <div className="stepper day-step">
            <button type="button" className="icon-btn" onClick={() => setDay(d => shiftDay(d, -1))} aria-label="Ngày trước"><Icon name="chevronLeft" size={18} /></button>
            <label className="day-pick"><span>{isToday ? 'Hôm nay' : dayLabel(day)}</span>
              <input type="date" value={day} max={today()} required onChange={e => e.target.value && setDay(e.target.value)} onClick={e => { try { e.currentTarget.showPicker?.(); } catch { /* picker unavailable */ } }} aria-label="Chọn ngày" /></label>
            <button type="button" className="icon-btn" onClick={() => setDay(d => shiftDay(d, 1))} disabled={isToday} aria-label="Ngày sau"><Icon name="chevronRight" size={18} /></button>
          </div>
        </div>

        <div className="amount-line" aria-live="polite">
          <span className="expr">{pending ? pretty(expr) : ' '}</span>
          <output className={`amount${amount ? '' : ' zero'}`} aria-label="Số tiền">{fmt(amount ?? 0, cur)}</output>
          {foreign.length === 0
            ? <label className="cur-pick"><span className="skip">Loại tiền</span><select value={picked} onChange={e => setPicked(e.target.value)}>
                {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</select></label>
            : <span className="cur-tag" title={nameOf(cur)}>{cur}</span>}
        </div>
        {converts && <div className="fx-line">
          <label><span>Tỷ giá 1 {cur} =</span><input inputMode="decimal" value={rateIn} onChange={e => setRateIn(e.target.value)} placeholder="25.400" aria-invalid={!!rateIn && !rate} />₫</label>
          <span className="muted num">{inBase ? `≈ ${vnd(inBase)}` : rateIn && !rate ? 'Tỷ giá chưa đúng' : amount && rate ? 'Số tiền quá nhỏ để quy đổi' : known ? `Tỷ giá ${known.source === 'typed' ? 'bạn nhập' : 'dùng lần trước'} ${known.asOf.slice(8, 10)}/${known.asOf.slice(5, 7)}` : 'Nhập tỷ giá thực tế khi giao dịch'}</span>
        </div>}
        {mixed && <p className="alert small" role="alert">Vioi chưa chuyển trực tiếp giữa hai ví khác ngoại tệ ({foreign[0]!.currency} và {foreign[1]!.currency}). Vui lòng chuyển qua một ví VND.</p>}
        {privateFx && <p className="alert small" role="alert">Ví riêng tư chưa ghi được giao dịch cần quy đổi. Bạn dùng ví chung hoặc ghi bằng {foreign[0]!.currency} giữa các ví cùng loại tiền.</p>}

        <div className="compose-fields">
          {money.length > 1 && <div className="chips" role="radiogroup" onKeyDown={radioKeys} aria-label={kind === 'transfer' ? 'Từ tài khoản' : 'Ví hoặc tài khoản'}>
            {money.map((a, i) => <button key={a.id} type="button" role="radio" aria-checked={accountId === a.id} tabIndex={radioTab(accountId === a.id, i === 0, money.some(m => m.id === accountId))} className="chip" onClick={() => { setAccountId(a.id); if (otherId === a.id) setOtherId(''); }}>
              <Icon name={a.type === 'liability' ? 'card' : 'wallet'} size={16} />{a.name}{a.currency !== BASE ? ` · ${a.currency}` : ''}{a.private ? ' · riêng' : ''}</button>)}
          </div>}
          {money.length === 1 && <p className="muted small">{kind === 'transfer' ? 'Từ' : 'Ghi vào'} {money[0]!.name}</p>}
          <label className="note-field"><span className="skip">Ghi chú</span><input value={memo} maxLength={500} onChange={e => setMemo(e.target.value)} placeholder="Ghi chú (không bắt buộc)" /></label>
        </div>

        <div>
          <h2 className="grid-title">{kind === 'transfer' ? 'Chuyển đến' : kind === 'income' ? 'Danh mục thu' : 'Danh mục chi'}</h2>
          {targets.length === 0 ? <p className="muted">{kind === 'transfer' ? 'Bạn cần ít nhất hai ví hoặc tài khoản để chuyển tiền.' : 'Chưa có danh mục. Tạo danh mục ở thẻ Danh mục để bắt đầu ghi.'}</p> :
            <div className="cat-grid" role="radiogroup" onKeyDown={radioKeys} aria-label={kind === 'transfer' ? 'Chuyển đến' : 'Danh mục'}>
              {targets.map((a, i) => <button key={a.id} type="button" role="radio" aria-checked={otherId === a.id} tabIndex={radioTab(otherId === a.id, i === 0, targets.some(t => t.id === otherId))} className="cat-pick" onClick={() => setOtherId(a.id)}>
                <CatTile name={a.name} type={a.type} size={44} /><span>{a.name}{a.currency !== BASE ? ` · ${a.currency}` : ''}</span></button>)}
            </div>}
        </div>
      </div>

      <div className="keypad" role="group" aria-label="Bàn phím số">
        {PAD.map(({ key: k0 }) => { const k = k0 === '000' && exp > 0 ? ',' : k0; return k === 'OK'
          ? <button key="ok" type="button" className="key ok" onClick={() => tap('OK')} disabled={pending ? !amount : !ready} aria-label={pending ? 'Tính' : 'Ghi giao dịch'}>
              {pending ? <Icon name="equals" size={22} /> : busy ? '…' : <><Icon name="check" size={22} /><span>Ghi</span></>}</button>
          : <button key={k} type="button" className={`key${/\d/.test(k) ? '' : ' fn'}`} onClick={() => tap(k)} aria-label={KEY_NAME[k] ?? k}>
              {k === 'DEL' ? <Icon name="backspace" size={20} /> : k}</button>; })}
      </div>
    </section>

    <section className="card" aria-labelledby="recent-h">
      <h2 id="recent-h">Gần đây</h2>
      <EntryList entries={entries} accounts={accounts} hidden={hidden} onReverse={onReverse} />
    </section>
  </div>;
}
