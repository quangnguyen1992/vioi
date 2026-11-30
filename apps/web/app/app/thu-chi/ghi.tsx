'use client';
// Ghi: one-hand quick add. Kind, day, wallet and note on top; the amount comes from a calculator keypad
// (exact integer maths, see lib/calc.ts); the category is one tap on the grid. Every save carries a fresh
// idempotency key made when the form was reset, so a double tap or a retry never posts twice.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, newKey, type Account, type Entry } from '../../../lib/api.ts';
import { evaluate, fromAmount, hasOp, press, pretty, type Key } from '../../../lib/calc.ts';
import { DEFAULT_CATEGORIES } from '../../../lib/categories.ts';
import { dayLabel, shiftDay, today, vnd } from '../../../lib/format.ts';
import { Icon } from '../icons.tsx';
import { CatTile, EntryList, radioKeys, radioTab, Segmented } from './parts.tsx';

type Kind = 'expense' | 'income' | 'refund' | 'transfer';
const KINDS: { value: Kind; label: string }[] = [{ value: 'expense', label: 'Chi' }, { value: 'income', label: 'Thu' }, { value: 'refund', label: 'Hoàn tiền' }, { value: 'transfer', label: 'Chuyển' }];
const KIND_WORD: Record<Kind, string> = { expense: 'khoản chi', income: 'khoản thu', refund: 'khoản hoàn tiền', transfer: 'lần chuyển tiền' };
const PAD: { key: Key | 'OK'; label?: string }[] = [
  { key: '7' }, { key: '8' }, { key: '9' }, { key: '÷' }, { key: 'AC' },
  { key: '4' }, { key: '5' }, { key: '6' }, { key: '×' }, { key: 'DEL' },
  { key: '1' }, { key: '2' }, { key: '3' }, { key: '−' }, { key: 'OK' },
  { key: '0' }, { key: '000' }, { key: '+' },
];
const KEY_NAME: Partial<Record<Key, string>> = { '÷': 'chia', '×': 'nhân', '−': 'trừ', '+': 'cộng', AC: 'Xoá hết', DEL: 'Xoá một số' };

export function Ghi({ base, accounts, entries, hidden, reload, say, fail, onReverse }: {
  base: string; accounts: Account[]; entries: Entry[]; hidden: boolean; reload: () => Promise<void>;
  say: (m: string) => void; fail: (e: unknown) => void; onReverse: (id: string) => void;
}) {
  const money = useMemo(() => accounts.filter(a => a.type === 'asset' || a.type === 'liability'), [accounts]);
  const [kind, setKind] = useState<Kind>('expense');
  const [expr, setExpr] = useState(''), [accountId, setAccountId] = useState(''), [otherId, setOtherId] = useState('');
  const [day, setDay] = useState(today()), [memo, setMemo] = useState(''), [quick, setQuick] = useState('');
  const [key, setKey] = useState(newKey), [busy, setBusy] = useState(false);
  // a retry of the same payload keeps its key (the server replays it); a changed payload after a failure gets a new one
  const tried = useRef<string | null>(null);
  useEffect(() => { if (!money.some(a => a.id === accountId) && money[0]) setAccountId(money[0].id); }, [money, accountId]);
  const targets = useMemo(() => accounts.filter(a => kind === 'income' ? a.type === 'income' : kind === 'transfer' ? (a.type === 'asset' || a.type === 'liability') && a.id !== accountId : a.type === 'expense'), [accounts, kind, accountId]);
  const amount = evaluate(expr), pending = hasOp(expr);
  const ready = !!amount && !!accountId && targets.some(t => t.id === otherId) && !busy;

  const save = useCallback(async () => {
    if (!ready || !amount) return;
    setBusy(true);
    const body = { kind, amount, accountId, otherAccountId: otherId, occurredOn: day, memo: memo.trim() || undefined };
    const sig = JSON.stringify(body);
    let k = key;
    if (tried.current !== null && tried.current !== sig) { k = newKey(); setKey(k); }
    tried.current = sig;
    try {
      await api(`${base}/transactions`, { method: 'POST', body: { ...body, idempotencyKey: k } });
      tried.current = null;
      say(`Đã ghi ${KIND_WORD[kind]} ${vnd(amount)}.`);
      setExpr(''); setMemo(''); setOtherId(''); setKey(newKey()); await reload();
    } catch (e) { fail(e); } finally { setBusy(false); }
  }, [ready, amount, base, kind, accountId, otherId, day, memo, key, say, fail, reload]);

  const tap = useCallback((k: Key | 'OK') => {
    if (k !== 'OK') { setExpr(x => press(x, k)); return; }
    if (pending) { setExpr(fromAmount(amount)); return; }   // first OK finishes the sum, the next one saves
    void save();
  }, [pending, amount, save]);

  // typing on a keyboard drives the keypad, except while a text field has focus
  const tapRef = useRef(tap), composer = useRef<HTMLElement>(null);
  useEffect(() => { tapRef.current = tap; });
  useEffect(() => {
    const map: Record<string, Key | 'OK'> = { '+': '+', '-': '−', '*': '×', x: '×', '/': '÷', Backspace: 'DEL', Escape: 'AC', Delete: 'AC', Enter: 'OK', '=': 'OK' };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || t.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) return;
      // only from the page itself or from inside the composer, never from other controls (tabs, list buttons)
      if (t !== document.body && !composer.current?.contains(t)) return;
      if (e.key === 'Enter' && t.closest('button')) return;  // Enter on a focused button presses that button
      const k = /^\d$/.test(e.key) ? e.key as Key : map[e.key];
      if (!k) return;
      e.preventDefault(); tapRef.current(k);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const parse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await api<{ parsed: { amount: number; kind: 'income' | 'expense'; category: string; note: string } | null; suggestedAccount: { id: string } | null }>(`${base}/quick-parse`, { method: 'POST', body: { text: quick } });
      if (!r.parsed) { say('Vioi chưa hiểu chắc số tiền. Bạn thử lại, ví dụ "cà phê 65k" hoặc "lương 15 triệu".'); return; }
      setKind(r.parsed.kind); setExpr(fromAmount(r.parsed.amount)); setMemo(r.parsed.note || r.parsed.category);
      setOtherId(r.suggestedAccount?.id ?? ''); setKey(newKey()); tried.current = null; setQuick('');
      say(r.suggestedAccount ? 'Bạn xem lại rồi bấm Ghi nhé.' : 'Bạn chọn danh mục rồi bấm Ghi nhé.');
    } catch (err) { fail(err); }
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
    <form className="quick" onSubmit={parse}>
      <Icon name="pen" size={18} />
      <label className="grow"><span className="skip">Gõ nhanh</span><input value={quick} onChange={e => setQuick(e.target.value)} maxLength={500} placeholder="Gõ nhanh: cà phê 65k, lương 15 triệu" /></label>
      <button className="ghost" disabled={!quick.trim()}>Điền</button>
    </form>

    {needsSetup && <div className="card setup">
      <div><h2>Bắt đầu với bộ danh mục gợi ý</h2>
        <p className="muted">Ăn uống, Cà phê, Đi lại, Nhà cửa, Hoá đơn, Mua sắm, Sức khoẻ, Giáo dục, Giải trí, Quà tặng; Lương, Thưởng, Thu khác{money.length === 0 ? ' và ví Tiền mặt' : ''}. Bạn sửa được sau.</p></div>
      <button type="button" onClick={seed} disabled={seeding}>{seeding ? 'Đang tạo…' : 'Tạo danh mục'}</button>
    </div>}

    <section ref={composer} className="card composer" aria-label="Ghi giao dịch">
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
          <output className={`amount${amount ? '' : ' zero'}`} aria-label="Số tiền">{vnd(amount ?? 0)}</output>
        </div>

        <div className="compose-fields">
          {money.length > 1 && <div className="chips" role="radiogroup" onKeyDown={radioKeys} aria-label={kind === 'transfer' ? 'Từ tài khoản' : 'Ví hoặc tài khoản'}>
            {money.map((a, i) => <button key={a.id} type="button" role="radio" aria-checked={accountId === a.id} tabIndex={radioTab(accountId === a.id, i === 0, money.some(m => m.id === accountId))} className="chip" onClick={() => { setAccountId(a.id); if (otherId === a.id) setOtherId(''); }}>
              <Icon name={a.type === 'liability' ? 'card' : 'wallet'} size={16} />{a.name}{a.private ? ' · riêng' : ''}</button>)}
          </div>}
          {money.length === 1 && <p className="muted small">{kind === 'transfer' ? 'Từ' : 'Ghi vào'} {money[0]!.name}</p>}
          <label className="note-field"><span className="skip">Ghi chú</span><input value={memo} maxLength={500} onChange={e => setMemo(e.target.value)} placeholder="Ghi chú (không bắt buộc)" /></label>
        </div>

        <div>
          <h2 className="grid-title">{kind === 'transfer' ? 'Chuyển đến' : kind === 'income' ? 'Danh mục thu' : 'Danh mục chi'}</h2>
          {targets.length === 0 ? <p className="muted">{kind === 'transfer' ? 'Bạn cần ít nhất hai ví hoặc tài khoản để chuyển tiền.' : 'Chưa có danh mục. Bạn tạo ở thẻ Danh mục nhé.'}</p> :
            <div className="cat-grid" role="radiogroup" onKeyDown={radioKeys} aria-label={kind === 'transfer' ? 'Chuyển đến' : 'Danh mục'}>
              {targets.map((a, i) => <button key={a.id} type="button" role="radio" aria-checked={otherId === a.id} tabIndex={radioTab(otherId === a.id, i === 0, targets.some(t => t.id === otherId))} className="cat-pick" onClick={() => setOtherId(a.id)}>
                <CatTile name={a.name} type={a.type} size={44} /><span>{a.name}</span></button>)}
            </div>}
        </div>
      </div>

      <div className="keypad" role="group" aria-label="Bàn phím số">
        {PAD.map(({ key: k }) => k === 'OK'
          ? <button key="ok" type="button" className="key ok" onClick={() => tap('OK')} disabled={pending ? !amount : !ready} aria-label={pending ? 'Tính' : 'Ghi giao dịch'}>
              {pending ? <Icon name="equals" size={22} /> : busy ? '…' : <><Icon name="check" size={22} /><span>Ghi</span></>}</button>
          : <button key={k} type="button" className={`key${/\d/.test(k) ? '' : ' fn'}`} onClick={() => tap(k)} aria-label={KEY_NAME[k] ?? k}>
              {k === 'DEL' ? <Icon name="backspace" size={20} /> : k}</button>)}
      </div>
    </section>

    <section className="card" aria-labelledby="recent-h">
      <h2 id="recent-h">Gần đây</h2>
      <EntryList entries={entries} accounts={accounts} hidden={hidden} onReverse={onReverse} />
    </section>
  </div>;
}
