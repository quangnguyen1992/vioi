// One published role with JobPosting data and the apply form. Salary is never invented: the file says "Thỏa thuận"
// and JobPosting carries no baseSalary.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { JOB_TYPE, jobBySlug, publishedJobs } from '../../../../lib/jobs.ts';
import { LEGAL, SITE_URL } from '../../../../lib/site.ts';
import { dateVi } from '../../blog/date.ts';
import { ApplyForm } from '../../forms.tsx';

export const dynamicParams = false;
export function generateStaticParams() { return publishedJobs().map(j => ({ slug: j.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const j = jobBySlug((await params).slug);
  if (!j) return {};
  return { title: `${j.title} | Tuyển dụng`, description: j.summary, alternates: { canonical: `/careers/${j.slug}` } };
}

const List = ({ title, items }: { title: string; items?: string[] }) => items?.length ? <><h2>{title}</h2><ul>{items.map(x => <li key={x}>{x}</li>)}</ul></> : null;

export default async function JobPage({ params }: { params: Promise<{ slug: string }> }) {
  const j = jobBySlug((await params).slug);
  if (!j) notFound();
  const ld = {
    '@context': 'https://schema.org', '@type': 'JobPosting', title: j.title,
    description: [j.summary, ...j.responsibilities, ...j.requirements].filter(Boolean).map(x => `<p>${x}</p>`).join(''),
    datePosted: j.posted, ...(j.validThrough ? { validThrough: `${j.validThrough}T23:59:59+07:00` } : {}),
    employmentType: j.type, directApply: true, identifier: { '@type': 'PropertyValue', name: 'Vioi', value: j.slug },
    hiringOrganization: { '@type': 'Organization', name: `Vioi (${LEGAL.company})`, sameAs: SITE_URL, logo: `${SITE_URL}/icon.svg` },
    jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: 'Hà Nội', addressRegion: 'Hà Nội', addressCountry: 'VN' } },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <header className="wrap page-hero">
        <p className="crumbs muted small"><Link href="/careers">Tuyển dụng</Link> / {j.department}</p>
        <h1>{j.title}</h1>
        <p className="lede">{j.summary}</p>
        <div className="tags"><span>{j.department}</span><span>{j.location}</span><span>{JOB_TYPE[j.type] ?? j.type}</span>{j.experience && <span>{j.experience} kinh nghiệm</span>}</div>
      </header>
      <div className="wrap jd">
        <div className="jd-body">
          <List title="Bạn sẽ làm gì" items={j.responsibilities} />
          <List title="Bạn cần có" items={j.requirements} />
          <List title="Có thì tốt hơn" items={j.niceToHave} />
          <List title="Vioi dành cho bạn" items={j.benefits} />
          <h2>Thông tin chung</h2>
          <dl className="jd-facts">
            <dt>Mức lương</dt><dd>{j.salary ?? 'Thỏa thuận'}</dd>
            <dt>Địa điểm</dt><dd>{j.location}</dd>
            <dt>Hình thức</dt><dd>{JOB_TYPE[j.type] ?? j.type}</dd>
            <dt>Ngày đăng</dt><dd><time dateTime={j.posted}>{dateVi(j.posted)}</time></dd>
            {j.validThrough && <><dt>Hạn nộp</dt><dd><time dateTime={j.validThrough}>{dateVi(j.validThrough)}</time></dd></>}
          </dl>
          <h2>Quy trình</h2>
          <ol><li>Vioi đọc hồ sơ và trả lời trong khoảng 7 ngày làm việc.</li><li>Một buổi trao đổi 30 phút qua video.</li><li>Một bài thực hành ngắn sát với công việc, hoặc buổi trao đổi chuyên môn.</li><li>Gặp nhóm và nhận thư mời.</li></ol>
        </div>
        <aside className="apply" aria-labelledby="apply-h">
          <h2 id="apply-h">Ứng tuyển</h2>
          <p className="muted small">Có câu hỏi? Viết cho <a className="textlink" href="mailto:hello@vioi.app">hello@vioi.app</a>.</p>
          <ApplyForm job={j.slug} title={j.title} />
        </aside>
      </div>
    </>
  );
}
