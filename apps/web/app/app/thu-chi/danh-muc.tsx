'use client';
// Danh mục: wallets, cards and categories of the book, adding new ones, and CSV import with a preview
// before anything is written. Re-importing the same file never duplicates rows (checked on the server).
import { useState } from 'react';
import { api, type Account, type FxInfo } from '../../../lib/api.ts';
import { BASE, CURRENCIES } from '../../../lib/fx.ts';
import { DoiSoat, TyGia } from './doi-soat.tsx';
import { dateLabel, vnd } from '../../../lib/format.ts';
import { Icon } from '../icons.tsx';
import { CatTile } from './parts.tsx';

const TYPE_LABEL: Record<Account['type'], string> = { asset: 'Ví và tài khoản', liability: 'Thẻ tín dụng và khoản nợ', expense: 'Danh mục chi', income: 'Danh mục thu', equity: 'Vốn' };
const NEW_LABEL: Record<'asset' | 'liability' | 'expense' | 'income', string> = { expense: 'Danh mục chi', income: 'Danh mục thu', asset: 'Ví, ngân hàng', liability: 'Thẻ tín dụng, khoản nợ' };
type Preview = { preview: { line: number; date: string; kind: string; amount: number; description: string; duplicate: boolean }[]; errors: { line: number; error: string }[] };

export function DanhMuc({ base, fx, accounts, hidden, reload, say, fail }: {
  base: string; fx: FxInfo | null; accounts: Account[]; hidden: boolean; reload: () => Promise<void>; say: (m: string) => void; fail: (e: unknown) => void;
}) {
  const money = accounts.filter(a => a.type === 'asset' || a.type === 'liability');
  const [newName, setNewName] = useState(''), [newType, setNewType] = useState<keyof typeof NEW_LABEL>('expense'), [newPrivate, setNewPrivate] = useState(false), [newCur, setNewCur] = useState(BASE);
  const moneyType = newType === 'asset' || newType === 'liability';
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api(`${base}/accounts`, { method: 'POST', body: { name: newName.trim(), type: newType, private: newPrivate || undefined, currency: moneyType && newCur !== BASE ? newCur : undefined } }); say(`Đã thêm ${newName.trim()}.`); setNewName(''); await reload(); }
    catch (err) { fail(err); }
  };

  const [csv, setCsv] = useState(''), [file, setFile] = useState(''), [csvAcct, setCsvAcct] = useState(''), [csvExp, setCsvExp] = useState(''), [csvInc, setCsvInc] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const importCsv = async (commit: boolean) => {
    try {
      const r = await api<Preview & { committed: number }>(`${base}/imports/csv`, { method: 'POST', body: { accountId: csvAcct, expenseAccountId: csvExp, incomeAccountId: csvInc, csv, commit } });
      setPreview(r);
      if (commit) { say(`Đã nhập ${r.committed} giao dịch. Các dòng trùng được bỏ qua.`); await reload(); }
    } catch (e) { fail(e); }
  };
  const readFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 500_000) { say('Tệp lớn hơn 500 KB. Vui lòng chia nhỏ tệp rồi tải lên lại.'); return; }
    setCsv(await f.text()); setFile(f.name); setPreview(null);
  };
  const fresh = preview ? preview.preview.filter(r => !r.duplicate).length : 0;

  return <div className="grid split">
    <section className="card" aria-labelledby="acc-h">
      <h2 id="acc-h">Ví và danh mục</h2>
      {(['asset', 'liability', 'expense', 'income'] as const).map(t => {
        const list = accounts.filter(a => a.type === t);
        if (list.length === 0) return null;
        return <div key={t} className="acc-group"><h3>{TYPE_LABEL[t]}</h3>
          <ul className="acc-tiles">{list.map(a => <li key={a.id}><CatTile name={a.name} type={a.type} size={36} /><span>{a.name}</span>{a.currency !== BASE && <span className="tag">{a.currency}</span>}{a.private && <span className="tag">riêng</span>}</li>)}</ul></div>;
      })}
      <form onSubmit={add} className="add-acc">
        <label>Tên<input required maxLength={80} value={newName} onChange={e => setNewName(e.target.value)} placeholder="Ví dụ: Cà phê, Vietcombank" /></label>
        <label>Loại<select value={newType} onChange={e => setNewType(e.target.value as keyof typeof NEW_LABEL)}>{(Object.keys(NEW_LABEL) as (keyof typeof NEW_LABEL)[]).map(t => <option key={t} value={t}>{NEW_LABEL[t]}</option>)}</select></label>
        {moneyType && <label>Loại tiền<select value={newCur} onChange={e => setNewCur(e.target.value)}>{CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</select></label>}
        <label className="check"><input type="checkbox" checked={newPrivate} onChange={e => setNewPrivate(e.target.checked)} />Chỉ mình tôi thấy</label>
        <button className="ghost" disabled={!newName.trim()}><Icon name="plus" size={16} />Thêm</button>
      </form>
    </section>

    <TyGia base={base} fx={fx} accounts={accounts} reload={reload} say={say} fail={fail} />
    <DoiSoat base={base} accounts={accounts} hidden={hidden} reload={reload} say={say} fail={fail} />

    <section className="card" aria-labelledby="csv-h">
      <h2 id="csv-h">Nhập từ sao kê CSV</h2>
      <p className="muted small">Cần cột Ngày và Số tiền (số âm là chi), có thể thêm Nội dung. Vioi cho xem trước và chỉ ghi khi bạn xác nhận; nhập lại cùng tệp sẽ không bị trùng.</p>
      <div className="csv-form">
        <label className="file"><Icon name="upload" size={18} /><span>{file || 'Chọn tệp CSV'}</span><input type="file" accept=".csv,text/csv" onChange={e => readFile(e.target.files?.[0])} /></label>
        <label>Tài khoản sao kê<select value={csvAcct} onChange={e => setCsvAcct(e.target.value)}><option value="">Chọn…</option>{money.filter(a => a.currency === BASE).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label>Danh mục chi mặc định<select value={csvExp} onChange={e => setCsvExp(e.target.value)}><option value="">Chọn…</option>{accounts.filter(a => a.type === 'expense').map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label>Danh mục thu mặc định<select value={csvInc} onChange={e => setCsvInc(e.target.value)}><option value="">Chọn…</option>{accounts.filter(a => a.type === 'income').map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <button className="ghost" disabled={!csv || !csvAcct || !csvExp || !csvInc} onClick={() => importCsv(false)}>Xem trước</button>
        <button disabled={!preview || preview.errors.length > 0 || fresh === 0} onClick={() => importCsv(true)}>{preview && preview.errors.length > 0 ? 'Sửa dòng chưa đúng rồi xem lại' : `Ghi ${fresh} giao dịch`}</button>
      </div>
      {preview && <div className="scroll" style={{ marginTop: 16 }}>
        {preview.errors.length > 0 && <p role="alert" className="alert">Dòng chưa đúng: {preview.errors.map(e => `${e.line} (${e.error === 'invalid date' ? 'ngày' : e.error === 'invalid amount' ? 'số tiền' : e.error})`).join(', ')}</p>}
        <table><thead><tr><th scope="col">Dòng</th><th scope="col">Ngày</th><th scope="col">Nội dung</th><th scope="col" className="num">Số tiền</th><th scope="col">Trạng thái</th></tr></thead>
          <tbody>{preview.preview.map(r => <tr key={r.line}><td>{r.line}</td><td>{dateLabel(r.date)}</td><td>{r.description}</td><td className={`num ${r.kind === 'expense' ? '' : 'pos'}`}>{vnd(r.kind === 'expense' ? -r.amount : r.amount, { hidden })}</td><td className="muted">{r.duplicate ? 'Đã có' : 'Mới'}</td></tr>)}</tbody></table>
      </div>}
    </section>
  </div>;
}
