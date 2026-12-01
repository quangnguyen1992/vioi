// Design Kit v2 navigation (design/ui-kit-v2, CLAUDE-UI-IMPLEMENTATION-PROMPT.md "v2 navigation and layout").
// The desktop sidebar names all 21 modules by their Vietnamese label (`vi`); `label` is the Design Kit key name. A module gets a link only
// when its screen exists; the others are shown as "Sắp có" and are not clickable, so the nav never promises a
// screen that is not there (same rule as features.ts and the public roadmap).
import type { Glyph } from '../app/app/icons.tsx';

export type ModuleGroup = 'overview' | 'wealth' | 'life' | 'workspace';
export const MODULE_GROUPS: readonly { key: ModuleGroup; label: string }[] = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'wealth', label: 'Tài sản và khoản vay' },
  { key: 'life', label: 'Kế hoạch và cuộc sống' },
  { key: 'workspace', label: 'Khác' },
];

/** Pastel tile behind the icon: category colour, never the only carrier of meaning. */
export type Tile = 'lime' | 'sky' | 'butter' | 'peach' | 'lavender' | 'sage';

export type Module = {
  key: string; label: string; vi: string; group: ModuleGroup; icon: Glyph; tile: Tile;
  /** route of the shipped screen (a #hash opens a tab or section inside it); undefined = not built yet */
  href?: string;
};

export const MODULES: readonly Module[] = [
  { key: 'dashboard', label: 'Dashboard', vi: 'Tổng quan', group: 'overview', icon: 'overview', tile: 'lime', href: '/app' },
  { key: 'money', label: 'Money', vi: 'Thu chi', group: 'overview', icon: 'wallet', tile: 'lime', href: '/app/thu-chi' },
  { key: 'accounts', label: 'Accounts', vi: 'Ví và tài khoản', group: 'overview', icon: 'card', tile: 'sky', href: '/app/thu-chi#danh-muc' },
  { key: 'cashflow', label: 'Cash Flow', vi: 'Dòng tiền', group: 'overview', icon: 'cashflow', tile: 'butter', href: '/app/thu-chi#bao-cao' },
  { key: 'budgets', label: 'Budgets', vi: 'Ngân sách', group: 'overview', icon: 'pie', tile: 'peach', href: '/app/ke-hoach#ngan-sach' },
  { key: 'recurring', label: 'Recurring', vi: 'Khoản định kỳ', group: 'overview', icon: 'repeat', tile: 'lavender' },
  { key: 'assets', label: 'Assets', vi: 'Tài sản', group: 'wealth', icon: 'layers', tile: 'sage', href: '/app/tai-san' },
  { key: 'property', label: 'Property', vi: 'Phân tích nhà đất', group: 'wealth', icon: 'home', tile: 'sky' },
  { key: 'compare', label: 'Property Compare', vi: 'So sánh nhà đất', group: 'wealth', icon: 'compare', tile: 'sky' },
  { key: 'investments', label: 'Investments', vi: 'Đầu tư', group: 'wealth', icon: 'chart', tile: 'butter' },
  { key: 'vehicles', label: 'Vehicles', vi: 'Xe cộ', group: 'wealth', icon: 'car', tile: 'lavender' },
  { key: 'loans', label: 'Loans', vi: 'Khoản vay', group: 'wealth', icon: 'landmark', tile: 'peach', href: '/app/tai-san#khoan-vay' },
  { key: 'vault', label: 'Vault', vi: 'Kho giấy tờ', group: 'wealth', icon: 'lock', tile: 'sage' },
  { key: 'together', label: 'Together', vi: 'Chia tiền', group: 'life', icon: 'users', tile: 'lime', href: '/app/chia-tien' },
  { key: 'plan', label: 'Plan', vi: 'Kế hoạch tài chính', group: 'life', icon: 'target', tile: 'butter', href: '/app/ke-hoach' },
  { key: 'inbox', label: 'Inbox', vi: 'Hộp thư giao dịch', group: 'life', icon: 'inbox', tile: 'sky' },
  { key: 'digest', label: 'Digest', vi: 'Báo cáo định kỳ', group: 'life', icon: 'digest', tile: 'peach' },
  { key: 'ask', label: 'Ask Vioi', vi: 'Trợ lý tài chính AI', group: 'life', icon: 'message', tile: 'lavender' },
  { key: 'connect', label: 'Connect', vi: 'Kết nối ngân hàng', group: 'workspace', icon: 'link', tile: 'sky' },
  { key: 'rewards', label: 'Rewards', vi: 'Giới thiệu bạn bè', group: 'workspace', icon: 'gift', tile: 'butter' },
  { key: 'settings', label: 'Settings', vi: 'Cài đặt', group: 'workspace', icon: 'settings', tile: 'sage', href: '/app/cai-dat' },
];

export type Tab = { key: string; label: string; vi: string; icon: Glyph; href: string };
/** Phone: five tabs in a floating capsule, plus a separate round quick-add button. */
export const MOBILE_TABS: readonly Tab[] = [
  { key: 'dashboard', label: 'Home', vi: 'Tổng quan', icon: 'home', href: '/app' },
  { key: 'money', label: 'Money', vi: 'Thu chi', icon: 'wallet', href: '/app/thu-chi' },
  { key: 'assets', label: 'Assets', vi: 'Tài sản', icon: 'layers', href: '/app/tai-san' },
  { key: 'together', label: 'Together', vi: 'Chia tiền', icon: 'users', href: '/app/chia-tien' },
  { key: 'more', label: 'More', vi: 'Thêm', icon: 'grid', href: '/app/them' },
];
export const QUICK_ADD = { label: 'Ghi nhanh một khoản', href: '/app/thu-chi#ghi' } as const;

/** Modules listed on the More screen: everything that is not already a tab. */
export const moreModules = () => MODULES.filter(m => !MOBILE_TABS.some(t => t.key === m.key));

const split = (href: string) => { const i = href.indexOf('#'); return i < 0 ? [href, ''] as const : [href.slice(0, i), href.slice(i)] as const; };
const under = (path: string, base: string) => base === '/app' ? path === '/app' : path === base || path.startsWith(base + '/');

/** The one module the current URL belongs to. A module with a #hash wins over its screen's plain module. */
export function currentModule(path: string, hash: string): Module | undefined {
  const hits = MODULES.filter(m => m.href && under(path, split(m.href)[0]));
  return hits.find(m => hash && split(m.href!)[1] === hash) ?? hits.find(m => split(m.href!)[1] === '');
}

/** Which mobile tab is lit, by route: a tab stays lit inside its own screen (Money stays lit on #bao-cao),
 *  everything reached from More (other screens, books & members) lights More. */
export function currentTab(path: string): string | undefined {
  const tab = MOBILE_TABS.find(t => t.key !== 'more' && under(path, t.href));
  if (tab) return tab.key;
  if (under(path, '/app/them') || under(path, '/app/gia-dinh') || currentModule(path, '')) return 'more';
  return undefined;
}
