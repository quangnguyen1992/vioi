'use client';
// Chia tiền: groups, participants, expenses (equal or custom), who owes whom, and settle-up transfers with a
// VietQR payload when the receiver saved bank details. Balances and the plan come from the API; the console
// only adds up the custom shares to warn before sending (the database checks them again).
import { useCallback, useEffect, useState } from 'react';
import { api, type SplitGroup, type SplitGroupRow } from '../../../lib/api.ts';
import { parseAmountInput, today, vnd } from '../../../lib/format.ts';
import { useHousehold } from '../../../lib/household.tsx';

export default function SplitsPage() {
  const { hid, hidden, household, me } = useHousehold();
  const base = `/v1/households/${hid}/splits`;
  const [groups, setGroups] = useState<SplitGroupRow[] | null>(null), [gid, setGid] = useState<string | null>(null), [g, setG] = useState<SplitGroup | null>(null);
  const [error, setError] = useState<string | null>(null), [ok, setOk] = useState<string | null>(null);
  const loadGroups = useCallback(() => api<{ groups: SplitGroupRow[] }>(base).then(r => { setGroups(r.groups); setGid(cur => cur && r.groups.some(x => x.id === cur) ? cur : r.groups.find(x => !x.archived)?.id ?? null); }).catch(e => setError((e as Error).message)), [base]);
  const loadGroup = useCallback(() => (gid ? api<SplitGroup>(`${base}/${gid}`).then(setG).catch(e => setError((e as Error).message)) : Promise.resolve(setG(null))), [base, gid]);
  useEffect(() => { setGroups(null); void loadGroups(); }, [loadGroups]);
  useEffect(() => { void loadGroup(); }, [loadGroup]);
  const run = async (fn: () => Promise<unknown>, done: string) => { setError(null); setOk(null); try { await fn(); setOk(done); await loadGroups(); await loadGroup(); return true; } catch (e) { setError((e as Error).message); return false; } };
  const readOnly = household.role === 'viewer';
  const m = (n: number, sign = false) => vnd(n, { hidden, sign });
  const name = (id: string) => g?.participants.find(p => p.id === id)?.displayName ?? '—';

  const [newGroup, setNewGroup] = useState('');
  const [pName, setPName] = useState('');
  const [payer, setPayer] = useState(''), [amount, setAmount] = useState(''), [desc, setDesc] = useState(''), [on, setOn] = useState(today());
  const [mode, setMode] = useState<'equal' | 'custom'>('equal'), [picked, setPicked] = useState<string[]>([]), [custom, setCustom] = useState<Record<string, string>>({});
  useEffect(() => { if (g) { setPicked(g.participants.map(p => p.id)); setPayer(g.participants.find(p => p.me)?.id ?? g.participants[0]?.id ?? ''); setCustom({}); } }, [g?.group.id, g?.participants.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = parseAmountInput(amount);
  const customSum = Object.values(custom).reduce((s, v) => s + (parseAmountInput(v) ?? 0), 0);
  const addExpense = (e: React.FormEvent) => { e.preventDefault();
    if (!total) { setError('Số tiền chưa hợp lệ.'); return; }
    const split = mode === 'equal' ? { mode, participantIds: picked }
      : { mode, shares: Object.entries(custom).filter(([, v]) => v.trim()).map(([participantId, v]) => ({ participantId, amount: parseAmountInput(v) ?? -1 })) };
    if (mode === 'custom' && customSum !== total) { setError(`Các phần đang cộng lại ${vnd(customSum)}, cần đúng ${vnd(total)}.`); return; }
    void run(() => api(`${base}/${gid}/expenses`, { method: 'POST', body: { payerId: payer, amount: total, description: desc, occurredOn: on, split } }), 'Đã thêm khoản chi.')
      .then(done => { if (done) { setAmount(''); setDesc(''); setCustom({}); } });
  };
  const mine = g?.participants.find(p => p.me);
  const [bin, setBin] = useState(''), [acct, setAcct] = useState(''), [qrName, setQrName] = useState('');

  return (
    <>
      <h1>Chia tiền</h1>
      <p className="muted">Ghi ai trả, chia cho ai; Vioi tính ai nợ ai và gợi ý số lần chuyển ít nhất. Mã VietQR chỉ giúp mở app ngân hàng, không xác nhận đã trả.</p>
      {error && <p role="alert" className="alert">{error}</p>}
      {ok && <p role="status" className="note">{ok}</p>}
      {!groups ? <p className="muted">Đang tải…</p> : (
        <div className="grid" style={{ gridTemplateColumns: '1fr' }}>
          <div className="row">
            {groups.length > 0 && <label>Nhóm<select value={gid ?? ''} onChange={e => setGid(e.target.value)}>{groups.map(x => <option key={x.id} value={x.id}>{x.name}{x.archived ? ' (đã lưu trữ)' : ''}</option>)}</select></label>}
            {!readOnly && <form className="row" onSubmit={e => { e.preventDefault(); void run(async () => { const r = await api<{ id: string }>(base, { method: 'POST', body: { name: newGroup, myName: me.user.displayName ?? 'Tôi' } }); setGid(r.id); }, 'Đã tạo nhóm.').then(() => setNewGroup('')); }}>
              <label>Nhóm mới<input required maxLength={80} value={newGroup} onChange={e => setNewGroup(e.target.value)} placeholder="Đà Lạt cuối tuần" /></label><button type="submit">Tạo nhóm</button></form>}
          </div>
          {groups.length === 0 && <p className="muted">Chưa có nhóm nào. Tạo một nhóm cho chuyến đi, bữa ăn hay tiền nhà chung.</p>}
          {g && (<>
            <div className="grid">
              <section className="card" aria-labelledby="bal-h">
                <h2 id="bal-h">Ai nợ ai</h2>
                <ul className="list">{g.participants.map(p => { const b = g.balances?.[p.id] ?? 0; return (
                  <li key={p.id}><span>{p.displayName}{p.me && <span className="tag">Bạn</span>}</span>
                    <span className={`num ${b < 0 ? 'neg' : b > 0 ? 'pos' : ''}`}>{b === 0 ? 'Đã xong' : b > 0 ? `được nhận ${m(b)}` : `cần trả ${m(-b)}`}</span></li>); })}</ul>
                <h3>Gợi ý chuyển khoản</h3>
                {g.plan.length === 0 ? <p className="muted">Mọi người đã thanh toán xong.</p> : (
                  <ul className="list">{g.plan.map(t => (
                    <li key={`${t.from}-${t.to}`} style={{ display: 'grid', gap: 6 }}>
                      <div className="row" style={{ justifyContent: 'space-between' }}><span>{name(t.from)} → {name(t.to)}</span><span className="num">{m(t.amount)}</span></div>
                      {t.qr && !hidden && <details><summary>Dữ liệu VietQR</summary><p className="qr">{t.qr}</p><button className="ghost" type="button" onClick={() => navigator.clipboard?.writeText(t.qr!)}>Sao chép</button></details>}
                      {!readOnly && <button className="ghost" type="button" onClick={() => run(() => api(`${base}/${gid}/settlements`, { method: 'POST', body: { fromId: t.from, toId: t.to, amount: t.amount, settledOn: today() } }), 'Đã ghi nhận thanh toán.')}>Ghi nhận đã trả</button>}
                    </li>))}</ul>
                )}
              </section>
              <section className="card" aria-labelledby="pp-h">
                <h2 id="pp-h">Người tham gia</h2>
                <ul className="list">{g.participants.map(p => (
                  <li key={p.id}><span>{p.displayName}{p.linked && !p.me && <span className="tag">Có tài khoản Vioi</span>}{p.qr && <span className="tag">Có VietQR</span>}</span>
                    {!readOnly && (!p.linked || p.me) && <button className="ghost" aria-label={`Bỏ ${p.displayName}`} onClick={() => run(() => api(`${base}/${gid}/participants/${p.id}`, { method: 'DELETE' }), 'Đã bỏ người tham gia.')}>Bỏ</button>}</li>))}</ul>
                {!readOnly && <form className="row" onSubmit={e => { e.preventDefault(); void run(() => api(`${base}/${gid}/participants`, { method: 'POST', body: { displayName: pName } }), 'Đã thêm.').then(() => setPName('')); }}>
                  <label>Tên<input required maxLength={60} value={pName} onChange={e => setPName(e.target.value)} /></label><button type="submit">Thêm người</button></form>}
                {!readOnly && !mine && <button className="ghost" onClick={() => run(() => api(`${base}/${gid}/participants`, { method: 'POST', body: { displayName: me.user.displayName ?? 'Tôi', me: true } }), 'Đã thêm bạn vào nhóm.')}>Thêm tôi vào nhóm</button>}
                {!readOnly && mine && <details><summary>Tài khoản nhận tiền của tôi (VietQR)</summary>
                  <p className="muted">Chỉ bạn sửa được thông tin này. Mã BIN là 6 số của ngân hàng (ví dụ 970436).</p>
                  <form className="grid" onSubmit={e => { e.preventDefault(); void run(() => api(`${base}/${gid}/participants/${mine.id}`, { method: 'PATCH', body: { qr: { bin, account: acct, name: qrName || undefined } } }), 'Đã lưu tài khoản nhận.'); }}>
                    <label>Mã BIN ngân hàng<input required inputMode="numeric" pattern="\d{6}" value={bin} onChange={e => setBin(e.target.value)} /></label>
                    <label>Số tài khoản<input required pattern="[0-9A-Za-z]{1,19}" value={acct} onChange={e => setAcct(e.target.value)} /></label>
                    <label>Tên chủ tài khoản<input maxLength={50} value={qrName} onChange={e => setQrName(e.target.value)} /></label>
                    <div className="row"><button type="submit">Lưu</button>{mine.qr && <button className="ghost" type="button" onClick={() => run(() => api(`${base}/${gid}/participants/${mine.id}`, { method: 'PATCH', body: { qr: null } }), 'Đã xoá tài khoản nhận.')}>Xoá</button>}</div>
                  </form></details>}
              </section>
            </div>
            {!readOnly && !g.group.archived && g.participants.length > 0 && (
              <form className="card grid" onSubmit={addExpense} aria-labelledby="ex-h">
                <h2 id="ex-h" style={{ gridColumn: '1 / -1' }}>Thêm khoản chi</h2>
                <label>Nội dung<input required maxLength={120} value={desc} onChange={e => setDesc(e.target.value)} placeholder="Tiền phòng" /></label>
                <label>Số tiền (₫)<input required inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} aria-invalid={amount !== '' && !total} /></label>
                <label>Ai trả<select value={payer} onChange={e => setPayer(e.target.value)}>{g.participants.map(p => <option key={p.id} value={p.id}>{p.displayName}</option>)}</select></label>
                <label>Ngày<input type="date" required value={on} onChange={e => setOn(e.target.value)} /></label>
                <fieldset style={{ gridColumn: '1 / -1' }}><legend>Chia thế nào</legend>
                  <label className="row"><input type="radio" checked={mode === 'equal'} onChange={() => setMode('equal')} /> Chia đều</label>
                  <label className="row"><input type="radio" checked={mode === 'custom'} onChange={() => setMode('custom')} /> Nhập số tiền từng người</label>
                  {mode === 'equal' ? g.participants.map(p => <label key={p.id} className="row"><input type="checkbox" checked={picked.includes(p.id)} onChange={e => setPicked(e.target.checked ? [...picked, p.id] : picked.filter(x => x !== p.id))} /> {p.displayName}</label>)
                    : <>{g.participants.map(p => <label key={p.id}>{p.displayName}<input inputMode="numeric" value={custom[p.id] ?? ''} onChange={e => setCustom({ ...custom, [p.id]: e.target.value })} /></label>)}
                      <p className={total && customSum !== total ? 'neg' : 'muted'} aria-live="polite">Đã chia {vnd(customSum)}{total ? ` / ${vnd(total)}` : ''}</p></>}
                </fieldset>
                <button type="submit" disabled={mode === 'equal' && picked.length === 0}>Thêm khoản chi</button>
              </form>
            )}
            <section className="card" aria-labelledby="hist-h">
              <h2 id="hist-h">Lịch sử</h2>
              {g.expenses.length === 0 && g.settlements.length === 0 ? <p className="muted">Chưa có khoản nào.</p> : (
                <ul className="list">
                  {g.expenses.map(x => <li key={x.id}><span>{x.occurredOn.split('-').reverse().join('/')} · {x.description}<br /><span className="muted" style={{ fontSize: 13 }}>{name(x.payerId)} trả · chia {Object.keys(x.shares).length} người</span></span>
                    <span className="row"><span className="num">{m(x.amount)}</span>{!readOnly && <button className="ghost" aria-label={`Xoá ${x.description}`} onClick={() => confirm(`Xoá “${x.description}”?`) && run(() => api(`${base}/${gid}/expenses/${x.id}`, { method: 'DELETE' }), 'Đã xoá.')}>Xoá</button>}</span></li>)}
                  {g.settlements.map(s => <li key={s.id}><span>{s.settledOn.split('-').reverse().join('/')} · {name(s.fromId)} đã trả {name(s.toId)}</span>
                    <span className="row"><span className="num">{m(s.amount)}</span>{!readOnly && <button className="ghost" aria-label="Xoá thanh toán" onClick={() => run(() => api(`${base}/${gid}/settlements/${s.id}`, { method: 'DELETE' }), 'Đã xoá.')}>Xoá</button>}</span></li>)}
                </ul>
              )}
              {!readOnly && <button className="ghost" onClick={() => run(() => api(`${base}/${gid}`, { method: 'PATCH', body: { archived: !g.group.archived } }), g.group.archived ? 'Đã mở lại nhóm.' : 'Đã lưu trữ nhóm.')}>{g.group.archived ? 'Mở lại nhóm' : 'Lưu trữ nhóm'}</button>}
            </section>
          </>)}
        </div>
      )}
    </>
  );
}
