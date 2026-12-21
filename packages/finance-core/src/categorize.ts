// Category concepts shared by the web, the API and the iPhone app. A concept is what a category is about
// (coffee, food, bills…), independent of what the person named it, so "Cà phê", "Cafe" and "Trà sữa & cà phê"
// all land on the same icon and receive the same quick-input suggestions.
//
// Two separate vocabularies:
//  - NAME_RULES read a category's name (short, chosen by the person) and decide its concept and icon.
//  - TEXT_RULES read what someone typed for one transaction ("grab đi làm 45k") and guess its concept.
// Text matching is deliberately conservative: accented words are matched as whole words, and words typed without
// diacritics are matched only where the folded form is not also a common unrelated word ("qua" is also "via",
// "toi" is also "I", "thuong" is also "love"). Unknown stays unknown; the person picks.

export type Concept = 'food' | 'coffee' | 'car' | 'home' | 'shopping' | 'bill' | 'health' | 'education' | 'fun'
  | 'gift' | 'kids' | 'beauty' | 'travel' | 'phone' | 'salary' | 'bonus';

/** Lower case, no diacritics, đ → d. */
export const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Concept of a category from its name (matched without diacritics; first rule wins). */
export const NAME_RULES: readonly [RegExp, Concept][] = [
  [/ca phe|cafe|coffee|tra sua|tra chanh/, 'coffee'],
  [/an uong|an sang|an trua|an toi|com|bun|pho|nha hang|do an|thuc pham|an vat|\ban\b|food/, 'food'],
  [/du lich|ve may bay|khach san|travel/, 'travel'],
  [/di lai|xang|grab|taxi|gui xe|xe buyt|\bxe\b|transport|ve tau/, 'car'],
  [/dien thoai|internet|wifi|4g|cuoc/, 'phone'],
  [/hoa don|dien|nuoc|gas|bill|phi dich vu|quan ly/, 'bill'],
  [/nha|thue nha|tien nha|sua nha|noi that|home|rent/, 'home'],
  [/mua sam|quan ao|giay|sieu thi|shopping|do dung/, 'shopping'],
  [/suc khoe|thuoc|benh vien|y te|kham|bao hiem/, 'health'],
  [/giao duc|hoc|sach|khoa hoc|truong/, 'education'],
  [/giai tri|phim|game|nhac|the thao|gym/, 'fun'],
  [/qua|bieu|hieu hi|cuoi|sinh nhat|tu thien/, 'gift'],
  [/con cai|tre em|em be|sua bot|\bcon\b/, 'kids'],
  [/lam dep|cat toc|spa|my pham/, 'beauty'],
  [/luong|salary/, 'salary'],
  [/thuong|bonus|lai|co tuc|dau tu|hoa hong/, 'bonus'],
];

export function nameConcept(name: string): Concept | null {
  const n = plain(name);
  for (const [re, c] of NAME_RULES) if (re.test(n)) return c;
  return null;
}

// [concept, accented whole words/phrases, folded whole words/phrases]. Order is priority: income first, then the
// more specific spending concepts before the broad ones (so "grabfood" is food, "cà phê" is not just "ăn").
const TEXT_RULES: readonly [Concept, readonly string[], readonly string[]][] = [
  ['salary', ['lương', 'thu nhập'], ['luong', 'thu nhap']],
  ['bonus', ['thưởng', 'hoa hồng', 'cổ tức', 'lãi tiết kiệm'], ['tien thuong', 'thuong tet', 'hoa hong', 'co tuc', 'lai tiet kiem']],
  ['coffee', ['cà phê', 'cafe', 'cafê', 'cf', 'trà sữa', 'trà chanh', 'highlands', 'phúc long', 'starbucks', 'katinat'],
    ['ca phe', 'caphe', 'cafe', 'cf', 'coffee', 'tra sua', 'tra chanh', 'highlands', 'phuc long', 'starbucks', 'katinat']],
  ['gift', ['quà', 'mừng cưới', 'đám cưới', 'sinh nhật', 'biếu', 'từ thiện', 'lì xì', 'phúng viếng'],
    ['mung cuoi', 'dam cuoi', 'sinh nhat', 'tu thien', 'li xi', 'phung vieng']],
  ['travel', ['du lịch', 'khách sạn', 'vé máy bay', 'homestay', 'resort', 'airbnb', 'agoda'],
    ['du lich', 'khach san', 've may bay', 'homestay', 'resort', 'airbnb', 'agoda']],
  ['beauty', ['cắt tóc', 'gội đầu', 'spa', 'làm nail', 'mỹ phẩm'], ['cat toc', 'goi dau', 'spa', 'lam nail', 'my pham']],
  ['kids', ['sữa bột', 'bỉm', 'tã', 'đồ chơi'], ['sua bot', 'bim', 'do choi']],
  ['health', ['thuốc', 'khám', 'bệnh viện', 'nha khoa', 'bảo hiểm', 'xét nghiệm', 'vitamin', 'nhà thuốc'],
    ['mua thuoc', 'tien thuoc', 'kham benh', 'benh vien', 'nha khoa', 'bao hiem', 'xet nghiem', 'vitamin', 'nha thuoc']],
  ['education', ['học phí', 'sách', 'khoá học', 'khóa học', 'gia sư', 'học thêm', 'tiếng anh'],
    ['hoc phi', 'mua sach', 'khoa hoc', 'gia su', 'hoc them', 'tieng anh']],
  ['fun', ['xem phim', 'phim', 'cgv', 'lotte cinema', 'netflix', 'spotify', 'youtube', 'game', 'karaoke', 'gym', 'bida', 'concert'],
    ['xem phim', 'cgv', 'netflix', 'spotify', 'youtube', 'game', 'karaoke', 'gym', 'bida', 'concert']],
  ['phone', ['điện thoại', 'nạp thẻ', 'cước', '4g', '5g'], ['dien thoai', 'nap the', '4g', '5g']],
  ['bill', ['tiền điện', 'tiền nước', 'hoá đơn', 'hóa đơn', 'internet', 'wifi', 'phí quản lý', 'gas', 'truyền hình'],
    ['tien dien', 'tien nuoc', 'hoa don', 'internet', 'wifi', 'phi quan ly', 'truyen hinh']],
  ['home', ['tiền nhà', 'thuê nhà', 'tiền phòng', 'sửa nhà', 'nội thất', 'đồ gia dụng'],
    ['tien nha', 'thue nha', 'tien phong', 'sua nha', 'noi that', 'do gia dung']],
  ['shopping', ['mua sắm', 'áo', 'quần', 'giày', 'dép', 'túi xách', 'shopee', 'lazada', 'tiki', 'siêu thị', 'winmart', 'bách hoá xanh'],
    ['mua sam', 'quan ao', 'giay dep', 'tui xach', 'shopee', 'lazada', 'tiki', 'sieu thi', 'winmart']],
  ['food', ['ăn', 'cơm', 'phở', 'bún', 'bánh mì', 'bữa', 'nhà hàng', 'đi chợ', 'đồ ăn', 'ăn vặt', 'lẩu', 'trưa', 'grabfood', 'shopeefood', 'baemin'],
    ['an', 'com', 'bun', 'banh mi', 'an trua', 'an toi', 'an sang', 'nha hang', 'di cho', 'do an', 'an vat', 'trua', 'grabfood', 'shopeefood', 'baemin']],
  ['car', ['grab', 'be', 'xăng', 'taxi', 'gửi xe', 'vé xe', 'xe ôm', 'gojek', 'xanh sm', 'rửa xe', 'sửa xe', 'vé tàu', 'cầu đường'],
    ['grab', 'be', 'xang', 'taxi', 'gui xe', 'xe om', 'gojek', 'xanh sm', 'rua xe', 'sua xe', 've tau']],
];

const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COMPILED = TEXT_RULES.map(([c, acc, fold]) => [
  c,
  acc.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${acc.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'u') : null,
  fold.length ? new RegExp(` (?:${fold.map(esc).join('|')}) `) : null,
] as const);

/** Concept of what someone typed for a transaction, or null when nothing is clear. */
export function textConcept(text: string): Concept | null {
  const s = text.toLowerCase().normalize('NFC');
  const f = ` ${plain(s).replace(/[^a-z0-9]+/g, ' ')} `;
  for (const [c, acc, fold] of COMPILED) if (acc?.test(s) || fold?.test(f)) return c;
  return null;
}

export const isIncomeConcept = (c: Concept | null) => c === 'salary' || c === 'bonus';

/** The name Vioi offers for each concept when a book uses the default categories. */
export const DEFAULT_NAME: Partial<Record<Concept, string>> = {
  food: 'Ăn uống', coffee: 'Cà phê', car: 'Đi lại', home: 'Nhà cửa', bill: 'Hoá đơn', phone: 'Hoá đơn', shopping: 'Mua sắm',
  health: 'Sức khoẻ', education: 'Giáo dục', fun: 'Giải trí', travel: 'Giải trí', gift: 'Quà tặng', kids: 'Mua sắm',
  beauty: 'Mua sắm', salary: 'Lương', bonus: 'Thưởng',
};

// When a book has no category for a concept, the nearest broader one is suggested instead.
const FALLBACK: Partial<Record<Concept, Concept[]>> = {
  coffee: ['food'], phone: ['bill'], bill: ['home'], travel: ['fun'], kids: ['shopping'], beauty: ['shopping'], bonus: ['salary'],
};

export interface CategoryAccount { id: string; name: string; type: string }
/**
 * Picks one of the book's own categories for a typed transaction, or null. Only categories of the right type
 * (expense or income) are considered; an exact default name wins over another category with the same concept.
 */
export function suggestCategory(text: string, kind: 'income' | 'expense', accounts: readonly CategoryAccount[]): { account: CategoryAccount; concept: Concept } | null {
  const concept = textConcept(text);
  if (!concept || isIncomeConcept(concept) !== (kind === 'income')) return null;
  const pool = accounts.filter(a => a.type === kind);
  for (const c of [concept, ...(FALLBACK[concept] ?? [])]) {
    const same = pool.filter(a => nameConcept(a.name) === c);
    const exact = same.find(a => plain(a.name) === plain(DEFAULT_NAME[c] ?? '\u0000'));
    if (exact ?? same[0]) return { account: (exact ?? same[0])!, concept };
  }
  return null;
}

/**
 * Words that identify a transaction regardless of amount and accents, used to match it with the person's own
 * history: "Cà phê sáng 45k" and "ca phe sang 50.000đ" share the key "ca phe sang".
 */
export function memoKey(text: string): string {
  return plain(text.normalize('NFC'))
    .replace(/\d+(?:[.,]\d+)*\s*(?:trieu|cu|tr|nghin|ngan|k|canh|dong|vnd|d)?(?![a-z])/g, ' ')
    .replace(/\b(?:ruoi)\b/g, ' ')
    // day words ("hom qua", "toi hom qua", "sang nay") say when, not what; the web draft drops them from the memo too
    .replace(/\b(?:(?:sang|trua|chieu|toi|dem)\s+)?(?:hom|bua)\s+(?:qua|nay|kia)\b|\b(?:sang|trua|chieu|toi|dem)\s+(?:qua|nay)\b/g, ' ')
    .replace(/[^a-z]+/g, ' ').trim().replace(/\s+/g, ' ');
}
