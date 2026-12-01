// Small static pictures of the real screens, drawn in HTML so they stay sharp, themeable and honest: every
// figure is synthetic and labelled as such on the page, and every screen shown exists in the product today.
import { vnd } from '../../lib/format.ts';
import { money } from '../../lib/fx.ts';

/** Hero: the quick-add line becoming an entry, inside the month it lands in. */
export function HeroScene() {
  const days = [0, 0, 120, 45, 0, 310, 80, 65, 0, 190, 45, 0, 260, 70, 155, 0, 45, 0, 90, 120, 0, 0, 65];
  return <figure className="scene" aria-label="Minh họa: gõ cà phê 45k, Vioi ghi một khoản chi 45.000 đồng vào Cà phê">
    <div className="scene-win">
      <div className="scene-bar"><i /><i /><i /><span>Thu chi · Tháng 11</span></div>
      <div className="scene-body">
        <div className="typed" aria-hidden="true"><span className="typed-text">cà phê 45k</span><span className="caret" /></div>
        <div className="landed">
          <span className="cat-dot" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" /><path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2" /><path d="M8 3v3M12 3v3" /></svg></span>
          <div><strong>Cà phê</strong><small>Hôm nay · Ví tiền mặt</small></div>
          <b className="num">{vnd(-45_000)}</b>
        </div>
        <div className="scene-month">
          <div className="sm-head"><small>Chi tháng này</small><strong className="num">{vnd(8_420_000)}</strong><small className="sm-delta">ít hơn tháng trước {vnd(610_000)}</small></div>
          <div className="spark" aria-hidden="true">{days.map((d, i) => <span key={i} style={{ height: `${Math.max(d / 3.1, 3)}%` }} className={i === days.length - 1 ? 'now' : undefined} />)}</div>
          <div className="sm-cats">
            {[['Ăn uống', 62], ['Đi lại', 24], ['Cà phê', 14]].map(([n, p]) => <div key={n}><span>{n}</span><i style={{ width: `${p}%` }} /><small className="num">{p}%</small></div>)}
          </div>
        </div>
      </div>
    </div>
    <figcaption>Số liệu minh họa</figcaption>
  </figure>;
}

export function CalendarVignette() {
  const totals: Record<number, number> = { 2: 165, 3: 73, 5: 220, 6: 268, 8: 130, 10: 681, 12: 335, 13: 1091, 15: 45, 16: 78, 18: 156, 19: 64, 20: 371, 22: 65, 23: 70, 24: 184, 26: 181, 27: 198, 28: 199 };
  return <div className="vig cal" aria-hidden="true">
    <div className="vig-head"><strong>Tháng 11, 2026</strong><span className="muted">Chi {vnd(8_420_000)}</span></div>
    <div className="cal-grid">
      {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => <b key={d}>{d}</b>)}
      {Array.from({ length: 6 }, (_, i) => <span key={`e${i}`} />)}
      {Array.from({ length: 30 }, (_, i) => {
        const d = i + 1, t = totals[d];
        return <span key={d} className={`${d === 13 ? 'peak ' : ''}${d === 30 ? 'today' : ''}`}><em>{d}</em>{t ? <small className="num">{t >= 1000 ? `${(t / 1000).toFixed(1).replace('.', ',')}tr` : `${t}k`}</small> : null}</span>;
      })}
    </div>
  </div>;
}

export function FxVignette() {
  return <div className="vig fx" aria-hidden="true">
    <div className="fx-row">
      <span className="chip-cur">USD</span>
      <div className="grow"><strong>Ăn uống · Singapore</strong><small className="muted">Ví đô la</small></div>
      <div className="right"><b className="num">{money(-1250, 'USD')}</b><small className="muted num">× 25.400,5 = {vnd(-317_506)}</small></div>
    </div>
    <div className="recon-card">
      <div className="vig-head"><strong>Đối soát Vietcombank</strong><span className="muted">30/11</span></div>
      <dl>
        <div><dt>Theo sổ</dt><dd className="num">{vnd(24_310_000)}</dd></div>
        <div><dt>Theo sao kê</dt><dd className="num">{vnd(24_295_000)}</dd></div>
        <div><dt>Chênh lệch</dt><dd className="num diff">{vnd(-15_000)}</dd></div>
      </dl>
      <div className="recon-act"><span>Ghi điều chỉnh {vnd(-15_000)}</span></div>
    </div>
  </div>;
}

export function PlanVignette() {
  const rows: [string, number, number][] = [['Ăn uống', 3_000_000, 2_180_000], ['Đi lại', 1_200_000, 1_090_000], ['Mua sắm', 2_000_000, 2_240_000]];
  return <div className="vig plan-v" aria-hidden="true">
    <div className="vig-head"><strong>Ngân sách tháng 11</strong><span className="muted">còn 12 ngày</span></div>
    {rows.map(([n, lim, spent]) => {
      const over = spent > lim;
      return <div key={n} className="bud">
        <div className="bud-top"><span>{n}</span><span className={`num ${over ? 'over' : 'muted'}`}>{over ? `vượt ${vnd(spent - lim)}` : `còn ${vnd(lim - spent)}`}</span></div>
        <div className="bud-bar"><i style={{ width: `${Math.min(spent / lim, 1) * 100}%` }} className={over ? 'over' : undefined} /></div>
      </div>;
    })}
    <div className="goal"><div><strong>Quỹ du lịch Đà Lạt</strong><small className="muted num">{vnd(6_500_000)} / {vnd(10_000_000)}</small></div><span className="ring" style={{ ['--p' as string]: 65 }}><b className="num">65%</b></span></div>
  </div>;
}

export function SplitVignette() {
  return <div className="vig split-v" aria-hidden="true">
    <div className="vig-head"><strong>Đi Hội An · 4 người</strong><span className="muted num">{vnd(7_840_000)}</span></div>
    <ul className="people">{[['An', 1_250_000], ['Bình', -640_000], ['Chi', -310_000], ['Dũng', -300_000]].map(([n, b]) => <li key={n as string}><span className="av">{(n as string)[0]}</span><span className="grow">{n}</span><span className={`num ${(b as number) > 0 ? 'pos' : 'muted'}`}>{vnd(b as number, { sign: true })}</span></li>)}</ul>
    <div className="settle-h">Cách thanh toán đơn giản nhất</div>
    {[['Bình', 640_000], ['Chi', 310_000], ['Dũng', 300_000]].map(([n, a]) => <div key={n as string} className="settle"><span>{n} → An</span><b className="num">{vnd(a as number)}</b><span className="qr">VietQR</span></div>)}
  </div>;
}

export function AssetsVignette() {
  return <div className="vig assets-v" aria-hidden="true">
    <div className="vig-head"><strong>Tài sản ròng</strong><span className="muted">ước tính</span></div>
    <div className="nw num">{vnd(1_284_500_000)}</div>
    <div className="nw-bar"><i style={{ width: '78%' }} /><i style={{ width: '22%' }} /></div>
    <div className="nw-legend"><span><i className="a" />Tài sản {vnd(1_650_000_000)}</span><span><i className="d" />Nợ {vnd(365_500_000)}</span></div>
    <table className="sched"><thead><tr><th>Kỳ</th><th>Gốc</th><th>Lãi</th><th>Còn nợ</th></tr></thead>
      <tbody>{[[13, 5_000_000, 2_284_000, 360_500_000], [14, 5_000_000, 2_253_000, 355_500_000], [15, 5_000_000, 2_222_000, 350_500_000]].map(r => <tr key={r[0]}><td>{r[0]}</td>{r.slice(1).map((v, i) => <td key={i} className="num">{vnd(v).replace(' ₫', '')}</td>)}</tr>)}</tbody></table>
  </div>;
}
