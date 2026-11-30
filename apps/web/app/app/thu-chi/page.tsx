'use client';
// Thu chi: Vietnamese quick input (parse → confirm → post), manual form, recent entries with reversal,
// CSV import with preview before commit, and account setup. Every post carries a fresh idempotency key
// created when the form is shown, so a double click or retry never posts twice.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiFailure, newKey, type Account, type Entry } from '../../../lib/api.ts';
import { dateLabel, flow, parseAmountInput, today, vnd } from '../../../lib/format.ts';
import { useHousehold } from '../../../lib/household.tsx';

type Kind = 'expense' | 'income' | 'refund' | 'transfer';
const KIND_LABEL: Record<Kind, string> = { expense: 'Chi', income: 'Thu', refund: 'Hoàn tiền', transfer: 'Chuyển khoản' };
const TYPE_LABEL: Record<Account['type'], string> = { asset: 'Tài sản (ví, ngân hàng)', liability: 'Nợ (thẻ tín dụng, khoản vay)', income: 'Danh mục thu', expense: 'Danh mục chi', equity: 'Vốn' };
const msg = (e: unknown) => e instanceof ApiFailure ? e.message : 'Không kết nối được. Bạn thử lại nhé.';

export default function ThuChi() {
  const { hid, hidden } = useHousehold();
  const base = `/v1/households/${hid}`;
  const [accounts, setAccounts] = useState<Account[]>([]), [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null), [notice, setNotice] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [a, e] = await Promise.all([api<{ accounts: Account[] }>(`${base}/accounts`), api<{ entries: Entry[] }>(`${base}/entries?limit=50`)]);
      setAccounts(a.accounts); setEntries(e.entries);
    } catch (e) { setError(msg(e)); }
  }, [base]);
  useEffect(() => { load(); }, [load]);
  const money = accounts.filter(a => a.type === 'asset' || a.type === 'liability');
  const name = (id: string) => accounts.find(a => a.id === id)?.name ?? 'Tài khoản riêng của thành viên khác';

  // ---------- transaction form ----------
  const [kind, setKind] = useState<Kind>('expense');
  const [amount, setAmount] = useState(''), [accountId, setAccountId] = useState(''), [otherId, setOtherId] = useState('');
  // with a single wallet there is nothing to choose
  useEffect(() => { if (!accountId && money.length === 1) setAccountId(money[0]!.id); }, [accountId, money]);
  const [occurredOn, setOccurredOn] = useState(today()), [memo, setMemo] = useState('');
  const [key, setKey] = useState(newKey), [busy, setBusy] = useState(false);
  const others = useMemo(() => accounts.filter(a => kind === 'income' ? a.type === 'income' : kind === 'transfer' ? (a.type === 'asset' || a.type === 'liability') && a.id !== accountId : a.type === 'expense'), [accounts, kind, accountId]);
  const parsedAmount = parseAmountInput(amount);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!parsedAmount) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await api(`${base}/transactions`, { method: 'POST', body: { kind, amount: parsedAmount, accountId, otherAccountId: otherId, occurredOn, memo: memo || undefined, idempotencyKey: key } });
      setNotice(`Đã ghi ${KIND_LABEL[kind].toLowerCase()} ${vnd(parsedAmount)}.`); setAmount(''); setMemo(''); setKey(newKey()); await load();
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  };

  // ---------- quick input ----------
  const [quick, setQuick] = useState('');
  const parse = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setNotice(null);
    try {
      const r = await api<{ parsed: { amount: number; kind: 'income' | 'expense'; category: string; note: string } | null; suggestedAccount: { id: string } | null }>(`${base}/quick-parse`, { method: 'POST', body: { text: quick } });
      if (!r.parsed) { setNotice('Vioi chưa hiểu chắc số tiền. Bạn nhập lại, ví dụ "cà phê 65k" hoặc "lương 15 triệu".'); return; }
      setKind(r.parsed.kind); setAmount(String(r.parsed.amount)); setMemo(r.parsed.note || r.parsed.category);
      if (r.suggestedAccount) setOtherId(r.suggestedAccount.id); else setOtherId('');
      setKey(newKey()); setNotice('Bạn kiểm tra lại thông tin bên dưới rồi bấm Ghi nhé.');
    } catch (e) { setError(msg(e)); }
  };

  // ---------- reversal ----------
  const reverse = async (id: string) => {
    if (!confirm('Đảo bút toán này? Vioi sẽ ghi một bút toán ngược lại, bản gốc vẫn được giữ.')) return;
    try { await api(`${base}/entries/${id}/reverse`, { method: 'POST', body: { idempotencyKey: `rev-${id}` } }); setNotice('Đã đảo bút toán.'); await load(); }
    catch (e) { setError(msg(e)); }
  };

  // ---------- CSV ----------
  const [csv, setCsv] = useState(''), [csvAcct, setCsvAcct] = useState(''), [csvExp, setCsvExp] = useState(''), [csvInc, setCsvInc] = useState('');
  const [preview, setPreview] = useState<{ preview: { line: number; date: string; kind: string; amount: number; description: string; duplicate: boolean }[]; errors: { line: number; error: string }[] } | null>(null);
  const importCsv = async (commit: boolean) => {
    setError(null); setNotice(null);
    try {
      const r = await api<{ preview: NonNullable<typeof preview>['preview']; errors: NonNullable<typeof preview>['errors']; committed: number }>(`${base}/imports/csv`, { method: 'POST', body: { accountId: csvAcct, expenseAccountId: csvExp, incomeAccountId: csvInc, csv, commit } });
      setPreview(r);
      if (commit) { setNotice(`Đã nhập ${r.committed} giao dịch. Các dòng trùng được bỏ qua.`); await load(); }
    } catch (e) { setError(msg(e)); }
  };
  const readFile = async (f: File | undefined) => { if (!f) return; if (f.size > 500_000) { setError('Tệp lớn hơn 500 KB. Bạn chia nhỏ tệp nhé.'); return; } setCsv(await f.text()); setPreview(null); };

  // ---------- accounts ----------
  const [newName, setNewName] = useState(''), [newType, setNewType] = useState<Account['type']>('expense'), [newPrivate, setNewPrivate] = useState(false);
  const addAccount = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    try { await api(`${base}/accounts`, { method: 'POST', body: { name: newName, type: newType, private: newPrivate || undefined } }); setNewName(''); await load(); }
    catch (e) { setError(msg(e)); }
  };

  const m = (n: number) => vnd(n, { hidden });
  return (
    <>
      <h1>Thu chi</h1>
      <div aria-live="polite">{error && <p role="alert" className="alert">{error}</p>}{notice && <p className="note">{notice}</p>}</div>
      <div className="grid" style={{ gridTemplateColumns: '1fr' }}>
        <section className="card" aria-labelledby="q-h">
          <h2 id="q-h">Nhập nhanh</h2>
          <form onSubmit={parse} className="row">
            <label style={{ flex: 1, minWidth: 220 }}><span className="skip">Câu nhập nhanh</span><input value={quick} onChange={e => setQuick(e.target.value)} maxLength={500} placeholder="cà phê 65k, lương 15 triệu…" /></label>
            <button disabled={!quick.trim()}>Phân tích</button>
          </form>
        </section>

        <section className="card" aria-labelledby="t-h">
          <h2 id="t-h">Ghi giao dịch</h2>
          {money.length === 0 ? <p className="muted">Bạn tạo ít nhất một tài khoản ví hoặc ngân hàng ở cuối trang trước nhé.</p> : (
            <form onSubmit={submit} className="grid">
              <label>Loại<select value={kind} onChange={e => { setKind(e.target.value as Kind); setOtherId(''); }}>{(Object.keys(KIND_LABEL) as Kind[]).map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
              <label>Số tiền (₫)<input inputMode="numeric" required value={amount} onChange={e => setAmount(e.target.value)} aria-invalid={amount !== '' && !parsedAmount} placeholder="65.000" /></label>
              <label>{kind === 'transfer' ? 'Từ tài khoản' : 'Tài khoản'}<select required value={accountId} onChange={e => setAccountId(e.target.value)}><option value="">Chọn…</option>{money.map(a => <option key={a.id} value={a.id}>{a.name}{a.private ? ' (riêng)' : ''}</option>)}</select></label>
              <label>{kind === 'transfer' ? 'Đến tài khoản' : 'Danh mục'}<select required value={otherId} onChange={e => setOtherId(e.target.value)}><option value="">Chọn…</option>{others.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              <label>Ngày<input type="date" required value={occurredOn} max={today()} onChange={e => setOccurredOn(e.target.value)} /></label>
              <label>Ghi chú<input value={memo} maxLength={500} onChange={e => setMemo(e.target.value)} /></label>
              <div className="row" style={{ alignSelf: 'end' }}><button disabled={busy || !parsedAmount || !accountId || !otherId}>Ghi</button></div>
            </form>
          )}
        </section>

        <section className="card" aria-labelledby="e-h">
          <h2 id="e-h">Giao dịch gần đây</h2>
          {entries.length === 0 ? <p className="muted">Chưa có giao dịch nào.</p> : (
            <div style={{ overflowX: 'auto' }}><table>
              <thead><tr><th scope="col">Ngày</th><th scope="col">Nội dung</th><th scope="col" className="hide-sm">Tài khoản</th><th scope="col" className="num">Số tiền</th><th scope="col"><span className="skip">Thao tác</span></th></tr></thead>
              <tbody>{entries.map(e => {
                const amt = e.lines.reduce((s, l) => s + l.debit, 0);
                return (<tr key={e.id}>
                  <td>{dateLabel(e.occurred_on)}</td>
                  <td>{e.memo ?? <span className="muted">—</span>}{e.visibility === 'private' && <span className="muted"> · riêng</span>}</td>
                  <td className="muted hide-sm">{flow(e.lines).map(name).join(' → ')}</td>
                  <td className="num">{m(amt)}</td>
                  <td>{!e.reverses_entry_id && <button className="ghost" onClick={() => reverse(e.id)}>Đảo</button>}</td>
                </tr>);
              })}</tbody>
            </table></div>
          )}
        </section>

        <section className="card" aria-labelledby="c-h">
          <h2 id="c-h">Nhập từ CSV</h2>
          <p className="muted" style={{ marginTop: 0 }}>Cần cột Ngày và Số tiền (số âm là chi). Có thể thêm Nội dung và Danh mục. Vioi xem trước, chỉ ghi khi bạn xác nhận; nhập lại cùng tệp sẽ không bị trùng.</p>
          <div className="grid">
            <label>Tệp CSV<input type="file" accept=".csv,text/csv" onChange={e => readFile(e.target.files?.[0])} /></label>
            <label>Tài khoản sao kê<select value={csvAcct} onChange={e => setCsvAcct(e.target.value)}><option value="">Chọn…</option>{money.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
            <label>Danh mục chi mặc định<select value={csvExp} onChange={e => setCsvExp(e.target.value)}><option value="">Chọn…</option>{accounts.filter(a => a.type === 'expense').map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
            <label>Danh mục thu mặc định<select value={csvInc} onChange={e => setCsvInc(e.target.value)}><option value="">Chọn…</option>{accounts.filter(a => a.type === 'income').map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="ghost" disabled={!csv || !csvAcct || !csvExp || !csvInc} onClick={() => importCsv(false)}>Xem trước</button>
            <button disabled={!preview || preview.errors.length > 0 || preview.preview.every(r => r.duplicate)} onClick={() => importCsv(true)}>{preview && preview.errors.length > 0 ? 'Sửa dòng chưa đúng rồi xem lại' : `Ghi ${preview ? preview.preview.filter(r => !r.duplicate).length : 0} giao dịch`}</button>
          </div>
          {preview && (<div style={{ marginTop: 12, overflowX: 'auto' }}>
            {preview.errors.length > 0 && <p role="alert" className="alert">Dòng chưa đúng: {preview.errors.map(e => `${e.line} (${e.error === 'invalid date' ? 'ngày' : e.error === 'invalid amount' ? 'số tiền' : e.error})`).join(', ')}</p>}
            <table><thead><tr><th scope="col">Dòng</th><th scope="col">Ngày</th><th scope="col">Nội dung</th><th scope="col" className="num">Số tiền</th><th scope="col">Trạng thái</th></tr></thead>
              <tbody>{preview.preview.map(r => <tr key={r.line}><td>{r.line}</td><td>{dateLabel(r.date)}</td><td>{r.description}</td><td className={`num ${r.kind === 'expense' ? 'neg' : 'pos'}`}>{m(r.kind === 'expense' ? -r.amount : r.amount)}</td><td className="muted">{r.duplicate ? 'Đã có' : 'Mới'}</td></tr>)}</tbody></table>
          </div>)}
        </section>

        <section className="card" aria-labelledby="a-h">
          <h2 id="a-h">Tài khoản và danh mục</h2>
          <ul className="list">{accounts.map(a => <li key={a.id}><span>{a.name}{a.private ? ' · riêng' : ''}</span><span className="muted">{TYPE_LABEL[a.type]}</span></li>)}</ul>
          <form onSubmit={addAccount} className="grid" style={{ marginTop: 12 }}>
            <label>Tên<input required maxLength={80} value={newName} onChange={e => setNewName(e.target.value)} /></label>
            <label>Loại<select value={newType} onChange={e => setNewType(e.target.value as Account['type'])}>{(['asset', 'liability', 'expense', 'income'] as const).map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select></label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={newPrivate} onChange={e => setNewPrivate(e.target.checked)} style={{ minHeight: 0 }} />Chỉ mình tôi thấy</label>
            <div className="row" style={{ alignSelf: 'end' }}><button className="ghost">Thêm</button></div>
          </form>
        </section>
      </div>
    </>
  );
}
