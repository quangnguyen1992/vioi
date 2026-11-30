// Careers reads content/jobs.json and shows only published roles. Every role is a draft today, so the page says
// no position is open rather than listing drafts (CLAUDE.md: do not auto-publish CMS content or seed jobs).
import type { Metadata } from 'next';
import Link from 'next/link';
import jobs from '../../../../../content/jobs.json';

export const metadata: Metadata = { title: 'Tuyển dụng', description: 'Các vị trí đang tuyển tại Vioi.' };

type Job = { slug: string; title: string; department: string; location: string; type: string; status: string; responsibilities: string[]; requirements: string[] };
const TYPE: Record<string, string> = { FULL_TIME: 'Toàn thời gian', PART_TIME: 'Bán thời gian', INTERN: 'Thực tập' };

const STEPS: [string, React.ReactNode][] = [
  ['Viết đôi dòng về bạn', 'Bạn đang làm gì, giỏi việc gì, và muốn cùng Vioi làm điều gì. Không cần hồ sơ dài.'],
  ['Gửi qua trang hỗ trợ', <>Mở <Link href="/support" className="textlink">trang hỗ trợ</Link> và chọn chủ đề Việc khác.</>],
  ['Vioi đọc hết', 'Mọi lời giới thiệu đều được đọc. Vioi chỉ liên hệ khi có vị trí phù hợp với bạn.'],
];

export default function Careers() {
  const open = (jobs as Job[]).filter(j => j.status === 'published');
  return (
    <>
      <header className="wrap page-hero">
        <p className="eyebrow rise"><span className="dot" aria-hidden="true" />Tuyển dụng</p>
        <h1 className="rise" style={{ ['--d' as string]: 1 }}>Cùng làm một cuốn sổ tiền cho người Việt</h1>
        <p className="lede rise" style={{ ['--d' as string]: 2 }}>Vioi là một nhóm nhỏ ở Hà Nội, làm ứng dụng tài chính cá nhân cho người Việt.</p>
      </header>

      {open.length === 0 ? (
        <section className="wrap careers-empty" aria-labelledby="cs-h">
          <div className="status-card rise" style={{ ['--d' as string]: 3 }}>
            <span className="status-dot" aria-hidden="true" />
            <div>
              <h2 id="cs-h">Hiện Vioi chưa mở vị trí nào</h2>
              <p>Vị trí mới sẽ được đăng trên trang này. Nếu bạn muốn làm cùng Vioi sau này, gửi trước đôi dòng giới thiệu.</p>
            </div>
          </div>
          <ol className="steps">
            {STEPS.map(([t, d], i) => <li key={t} className="rv" style={{ ['--i' as string]: i }}><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
        </section>
      ) : (
        <section className="wrap jobs" aria-label="Vị trí đang tuyển">
          {open.map(j => (
            <article key={j.slug} className="job rv">
              <header><h2>{j.title}</h2><p className="muted">{j.department} · {j.location} · {TYPE[j.type] ?? j.type}</p></header>
              <div className="job-cols">
                <div><h3>Công việc</h3><ul>{j.responsibilities.map(r => <li key={r}>{r}</li>)}</ul></div>
                <div><h3>Yêu cầu</h3><ul>{j.requirements.map(r => <li key={r}>{r}</li>)}</ul></div>
              </div>
            </article>
          ))}
        </section>
      )}

      <section className="cta-band">
        <div className="wrap cta-row">
          <h2>Vioi làm việc theo vài nguyên tắc</h2>
          <div className="actions"><Link href="/gioi-thieu" className="btn quiet">Đọc những điều Vioi giữ</Link></div>
        </div>
      </section>
    </>
  );
}
