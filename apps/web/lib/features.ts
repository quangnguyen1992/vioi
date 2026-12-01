// The Vioi feature family: one product name, one Vietnamese subtitle and one icon per feature, shared by
// the web console nav, the mobile tab bars (icon names mapped per platform) and brand/BRAND.md §7.
// Only `live` features may appear in navigation or marketing; `later` ones are roadmap and must not be
// presented as available.
export type FeatureStatus = 'live' | 'later';
export type IconName = 'overview' | 'wallet' | 'users' | 'target' | 'layers' | 'home' | 'car' | 'chart'
  | 'landmark' | 'inbox' | 'message' | 'lock' | 'link' | 'book' | 'settings';

export type Feature = {
  key: string; name: string; subtitle: string; icon: IconName; status: FeatureStatus;
  /** console route; undefined for features without a screen yet */
  href?: string;
  /** false when the feature lives inside another screen and gets no nav item of its own */
  nav?: false;
};

export const FEATURES: readonly Feature[] = [
  { key: 'money', name: 'Vioi Money', subtitle: 'Thu chi hằng ngày', icon: 'wallet', status: 'live', href: '/app/thu-chi' },
  { key: 'together', name: 'Vioi Together', subtitle: 'Chia tiền cùng bạn bè', icon: 'users', status: 'live', href: '/app/chia-tien' },
  { key: 'plan', name: 'Vioi Plan', subtitle: 'Ngân sách và mục tiêu', icon: 'target', status: 'live', href: '/app/ke-hoach' },
  { key: 'assets', name: 'Vioi Assets', subtitle: 'Tài sản cá nhân', icon: 'layers', status: 'live', href: '/app/tai-san' },
  { key: 'property', name: 'Vioi Property', subtitle: 'Phân tích nhà đất', icon: 'home', status: 'later' },
  { key: 'vehicles', name: 'Vioi Vehicles', subtitle: 'Ô tô và xe máy', icon: 'car', status: 'later' },
  { key: 'invest', name: 'Vioi Invest', subtitle: 'Danh mục đầu tư', icon: 'chart', status: 'later' },
  { key: 'loans', name: 'Vioi Loans', subtitle: 'Các khoản vay', icon: 'landmark', status: 'live', href: '/app/tai-san#khoan-vay', nav: false },
  { key: 'inbox', name: 'Vioi Inbox', subtitle: 'Hộp thư giao dịch', icon: 'inbox', status: 'later' },
  { key: 'ask', name: 'Ask Vioi', subtitle: 'Trợ lý tài chính AI', icon: 'message', status: 'later' },
  { key: 'vault', name: 'Vioi Vault', subtitle: 'Kho giấy tờ bảo mật', icon: 'lock', status: 'later' },
  { key: 'connect', name: 'Vioi Connect', subtitle: 'Kết nối ngân hàng', icon: 'link', status: 'later' },
];

/** Short label inside the product, where "Vioi" is already on screen. */
export const shortName = (f: Feature) => f.name.replace(/^Vioi\s+/, '');

export type NavItem = { href: string; label: string; hint?: string; icon: IconName; /** label in the narrow bottom tab bar */ short?: string };

/** Console navigation: overview, the live features in family order, then the books/members screen. */
export const NAV: readonly NavItem[] = [
  { href: '/app', label: 'Tổng quan', icon: 'overview' },
  ...FEATURES.filter(f => f.status === 'live' && f.href && f.nav !== false).map(f => ({ href: f.href!, label: shortName(f), hint: f.subtitle, icon: f.icon })),
  { href: '/app/gia-dinh', label: 'Sổ & thành viên', short: 'Sổ', icon: 'book' },
  { href: '/app/cai-dat', label: 'Cài đặt & dữ liệu', short: 'Cài đặt', icon: 'settings' },
];

/** Mobile apps keep five tabs; settings and books open from the profile button. */
export const MOBILE_TABS = ['overview', 'money', 'together', 'plan', 'assets'] as const;

/** Platform icon names (iOS SF Symbols, Android Material Symbols) for each IconName. */
export const PLATFORM_ICONS: Record<IconName, { sf: string; material: string }> = {
  overview: { sf: 'square.grid.2x2', material: 'dashboard' },
  wallet: { sf: 'wallet.bifold', material: 'account_balance_wallet' },
  users: { sf: 'person.2', material: 'group' },
  target: { sf: 'target', material: 'track_changes' },
  layers: { sf: 'square.stack.3d.up', material: 'layers' },
  home: { sf: 'house', material: 'home' },
  car: { sf: 'car', material: 'directions_car' },
  chart: { sf: 'chart.line.uptrend.xyaxis', material: 'show_chart' },
  landmark: { sf: 'building.columns', material: 'account_balance' },
  inbox: { sf: 'tray', material: 'inbox' },
  message: { sf: 'bubble.left', material: 'chat_bubble' },
  lock: { sf: 'lock', material: 'lock' },
  link: { sf: 'link', material: 'link' },
  book: { sf: 'book.closed', material: 'menu_book' },
  settings: { sf: 'slider.horizontal.3', material: 'tune' },
};

/** Which nav item is current: exact match for the overview, prefix match for the rest. */
export const isCurrent = (path: string, href: string) => href === '/app' ? path === '/app' : path === href || path.startsWith(href + '/');
