// Careers lists only published roles from content/jobs.json (lib/jobs.ts); each links to its own page with the
// apply form. The owner approved publishing the three current roles on 2026-12-01; drafts never show.
import type { Metadata } from 'next';
import Link from 'next/link';
import { JOB_TYPE, publishedJobs } from '../../../lib/jobs.ts';

export const metadata: Metadata = { title: 'Tuyển dụng', description: 'Các vị trí đang tuyển tại Vioi: Software Developer, UI/UX Tester, Financial Supervisor. Ứng tuyển trực tiếp trên trang.', alternates: { canonical: '/careers' } };

const STEPS: [string, React.ReactNode][] = [
  ['Viết đôi dòng về bạn', 'Bạn đang làm gì, giỏi việc gì, và muốn cùng Vioi làm điều gì. Không cần hồ sơ dài.'],
  ['Gửi qua trang hỗ trợ', <>Mở <Link href="/support" className="textlink">trang hỗ trợ</Link> và chọn chủ đề Việc khác.</>],
  ['Chúng tôi đọc mọi thư', 'Mọi lời giới thiệu đều được đọc. Chúng tôi sẽ liên hệ khi có vị trí phù hợp với bạn.'],
];

export default function Careers() {
  const open = publishedJobs();
  return (
    <>
      <header className="wrap page-hero">
        <p className="eyebrow rise"><span className="dot" aria-hidden="true" />Tuyển dụng</p>
        <h1 className="rise" style={{ ['--d' as string]: 1 }}>Cùng chúng tôi xây dựng ứng dụng tài chính cho người Việt</h1>
        <p className="lede rise" style={{ ['--d' as string]: 2 }}>Vioi là một nhóm nhỏ ở Hà Nội, làm ứng dụng tài chính cá nhân cho người Việt.</p>
      </header>

      {open.length === 0 ? (
        <section className="wrap careers-empty" aria-labelledby="cs-h">
          <div className="status-card rise" style={{ ['--d' as string]: 3 }}>
            <span className="status-dot" aria-hidden="true" />
            <div>
              <h2 id="cs-h">Hiện Vioi chưa mở vị trí nào</h2>
              <p>Vị trí mới sẽ được đăng trên trang này. Nếu bạn muốn làm cùng chúng tôi sau này, hãy gửi trước đôi dòng giới thiệu.</p>
            </div>
          </div>
          <ol className="steps">
            {STEPS.map(([t, d], i) => <li key={t} className="rv" style={{ ['--i' as string]: i }}><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
        </section>
      ) : (
        <section className="wrap job-list" aria-label="Vị trí đang tuyển">
          {open.map(j => (
            <Link key={j.slug} href={`/careers/${j.slug}`} className="job-row">
              <div>
                <h2>{j.title}</h2>
                <p className="muted">{j.summary}</p>
                <div className="tags"><span>{j.department}</span><span>{j.location}</span><span>{JOB_TYPE[j.type] ?? j.type}</span><span>Lương thỏa thuận</span></div>
              </div>
              <span className="go">Xem và ứng tuyển <span aria-hidden="true">→</span></span>
            </Link>
          ))}
        </section>
      )}

      <section className="cta-band">
        <div className="wrap cta-row">
          <h2>Những nguyên tắc chúng tôi theo đuổi</h2>
          <div className="actions"><Link href="/gioi-thieu" className="btn quiet">Đọc các nguyên tắc của Vioi</Link></div>
        </div>
      </section>
    </>
  );
}
