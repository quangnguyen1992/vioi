// Public website facts in one place: the legal footer (owner confirmed, B11), contact address, the page list
// for the sitemap, and whether search engines may index the site. Indexing stays off until the owner approves
// launch (G10): robots.txt disallows everything and every page carries noindex unless VIOI_INDEXABLE=1.
export const SITE_URL = 'https://vioi.app';
export const CONTACT_EMAIL = 'hello@vioi.app';
export const FACEBOOK_URL = 'https://www.facebook.com/vioiapp';
export const LEGAL = {
  company: 'Công ty Cổ phần Học thuật Thông minh',
  brand: 'Clever Academy',
  group: 'VNIS Group',
  taxCode: '0106793422',
} as const;

export const indexable = () => process.env.VIOI_INDEXABLE === '1';

/** Public pages, in footer and sitemap order. */
export const PAGES = [
  { href: '/', label: 'Trang chủ' },
  { href: '/tinh-nang', label: 'Tính năng' },
  { href: '/pricing', label: 'Bảng giá' },
  { href: '/tools/loan', label: 'Tính lịch trả nợ' },
  { href: '/blog', label: 'Blog' },
  { href: '/gioi-thieu', label: 'Về Vioi' },
  { href: '/careers', label: 'Tuyển dụng' },
  { href: '/support', label: 'Hỗ trợ' },
  { href: '/privacy', label: 'Quyền riêng tư' },
  { href: '/terms', label: 'Điều khoản' },
] as const;

/** Versions of the legal drafts a user can record as accepted (the "Cập nhật ngày" stamp on each page). */
export const LEGAL_VERSIONS = { terms: '2026-12-01.1', privacy: '2026-11-30.1' } as const;   // terms 2026-12-01.1: price format, wording; .2: Plus price lock, coming plans; .1: Vioi Plus, AI processor, named hosts
