// Picks a line icon and a colour tone for a category from its name. Names are free text in Vietnamese, so
// matching works on the name without diacritics. The tone is a stable identity for the category across the
// grid, the calendar and the lists; charts colour by rank instead (see rankTone).
export type CatGlyph = 'food' | 'coffee' | 'car' | 'home' | 'shopping' | 'bill' | 'health' | 'education' | 'fun'
  | 'gift' | 'kids' | 'beauty' | 'travel' | 'phone' | 'salary' | 'bonus' | 'tag' | 'wallet' | 'card' | 'transfer';
export type Tone = 1 | 2 | 3 | 4 | 5 | 6;

export const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const RULES: [RegExp, CatGlyph, Tone][] = [
  [/ca phe|cafe|coffee|tra sua|tra chanh/, 'coffee', 4],
  [/an uong|an sang|an trua|an toi|com|bun|pho|nha hang|do an|thuc pham|an vat|\ban\b|food/, 'food', 2],
  [/du lich|ve may bay|khach san|travel/, 'travel', 3],
  [/di lai|xang|grab|taxi|gui xe|xe buyt|\bxe\b|transport|ve tau/, 'car', 3],
  [/dien thoai|internet|wifi|4g|cuoc/, 'phone', 3],
  [/hoa don|dien|nuoc|gas|bill|phi dich vu|quan ly/, 'bill', 4],
  [/nha|thue nha|tien nha|sua nha|noi that|home|rent/, 'home', 1],
  [/mua sam|quan ao|giay|sieu thi|shopping|do dung/, 'shopping', 6],
  [/suc khoe|thuoc|benh vien|y te|kham|bao hiem/, 'health', 2],
  [/giao duc|hoc|sach|khoa hoc|truong/, 'education', 1],
  [/giai tri|phim|game|nhac|the thao|gym/, 'fun', 6],
  [/qua|bieu|hieu hi|cuoi|sinh nhat|tu thien/, 'gift', 2],
  [/con cai|tre em|em be|sua bot|\bcon\b/, 'kids', 4],
  [/lam dep|cat toc|spa|my pham/, 'beauty', 6],
  [/luong|salary/, 'salary', 5],
  [/thuong|bonus|lai|co tuc|dau tu|hoa hong/, 'bonus', 5],
];

export function categoryLook(name: string, type: string): { glyph: CatGlyph; tone: Tone } {
  if (type === 'asset') return { glyph: 'wallet', tone: 1 };
  if (type === 'liability') return { glyph: 'card', tone: 2 };
  const n = plain(name);
  for (const [re, glyph, tone] of RULES) if (re.test(n)) return { glyph, tone };
  return type === 'income' ? { glyph: 'bonus', tone: 5 } : { glyph: 'tag', tone: 5 };
}

/** Chart colour by rank: the five largest slices get distinct tones, the rest share the neutral "khác". */
export const rankTone = (i: number): Tone | 0 => (i < 5 ? ([1, 2, 3, 4, 6] as const)[i]! : 0);

/** Categories offered when a book has none yet; created only when the person asks. */
export const DEFAULT_CATEGORIES: { name: string; type: 'expense' | 'income' | 'asset' }[] = [
  ...['Ăn uống', 'Cà phê', 'Đi lại', 'Nhà cửa', 'Hoá đơn', 'Mua sắm', 'Sức khoẻ', 'Giáo dục', 'Giải trí', 'Quà tặng'].map(name => ({ name, type: 'expense' as const })),
  ...['Lương', 'Thưởng', 'Thu khác'].map(name => ({ name, type: 'income' as const })),
];
