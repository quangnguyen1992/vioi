// Careers reads content/jobs.json and shows only published roles. Every role is a draft today, so the page says
// no position is open rather than listing drafts (CLAUDE.md: do not auto-publish CMS content or seed jobs).
import type { Metadata } from 'next';
import Link from 'next/link';
import jobs from '../../../../../content/jobs.json';

export const metadata: Metadata = { title: 'Tuyển dụng', description: 'Các vị trí đang tuyển tại Vioi.' };

type Job = { slug: string; title: string; department: string; location: string; type: string; status: string; responsibilities: string[]; requirements: string[] };
const TYPE: Record<string, string> = { FULL_TIME: 'Toàn thời gian', PART_TIME: 'Bán thời gian', INTERN: 'Thực tập' };

export default function Careers() {
  const open = (jobs as Job[]).filter(j => j.status === 'published');
  return (
    <div className="wrap doc">
      <h1>Tuyển dụng</h1>
      <p className="lede">Vioi là một nhóm nhỏ ở Hà Nội, làm ứng dụng tài chính cá nhân cho người Việt.</p>
      {open.length === 0 ? (
        <p>Hiện Vioi chưa mở vị trí nào. Nếu bạn muốn làm cùng Vioi sau này, gửi đôi dòng giới thiệu qua <Link href="/support" className="textlink">trang hỗ trợ</Link> (chọn chủ đề Việc khác). Vioi đọc hết và chỉ liên hệ khi có vị trí phù hợp.</p>
      ) : open.map(j => (
        <section key={j.slug}>
          <h2>{j.title}</h2>
          <p className="muted">{j.department} · {j.location} · {TYPE[j.type] ?? j.type}</p>
          <h3>Công việc</h3><ul>{j.responsibilities.map(r => <li key={r}>{r}</li>)}</ul>
          <h3>Yêu cầu</h3><ul>{j.requirements.map(r => <li key={r}>{r}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
