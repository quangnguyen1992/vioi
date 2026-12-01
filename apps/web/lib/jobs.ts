// Job openings from content/jobs.json. Only status "published" is ever shown, listed in the sitemap or accepted by
// the apply endpoint; drafts stay in the file for later. Salary is always the text in the file ("Thoả thuận").
import raw from '../../../content/jobs.json';

export interface Job {
  slug: string; title: string; department: string; location: string; type: string; status: string;
  responsibilities: string[]; requirements: string[];
  posted?: string; validThrough?: string; salary?: string; experience?: string; summary?: string;
  niceToHave?: string[]; benefits?: string[];
}
export const JOB_TYPE: Record<string, string> = { FULL_TIME: 'Toàn thời gian', PART_TIME: 'Bán thời gian', INTERN: 'Thực tập' };
export const publishedJobs = (): (Job & { posted: string })[] =>
  (raw as Job[]).filter((j): j is Job & { posted: string } => j.status === 'published' && !!j.posted);
export const jobBySlug = (slug: string) => publishedJobs().find(j => j.slug === slug);
