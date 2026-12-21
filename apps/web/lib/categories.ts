// Picks a line icon and a colour tone for a category from its name. Names are free text in Vietnamese, so
// matching works on the name without diacritics. The tone is a stable identity for the category across the
// grid, the calendar and the lists; charts colour by rank instead (see rankTone).
export type CatGlyph = 'food' | 'coffee' | 'car' | 'home' | 'shopping' | 'bill' | 'health' | 'education' | 'fun'
  | 'gift' | 'kids' | 'beauty' | 'travel' | 'phone' | 'salary' | 'bonus' | 'tag' | 'wallet' | 'card' | 'transfer';
export type Tone = 1 | 2 | 3 | 4 | 5 | 6;

// One vocabulary for names everywhere (web, API, iPhone): finance-core's NAME_RULES.
import { nameConcept, plain, type Concept } from '@vioi/finance-core';
export { plain };

const TONE: Record<Concept, Tone> = {
  coffee: 4, food: 2, travel: 3, car: 3, phone: 3, bill: 4, home: 1, shopping: 6, health: 2, education: 1, fun: 6,
  gift: 2, kids: 4, beauty: 6, salary: 5, bonus: 5,
};

export function categoryLook(name: string, type: string): { glyph: CatGlyph; tone: Tone } {
  if (type === 'asset') return { glyph: 'wallet', tone: 1 };
  if (type === 'liability') return { glyph: 'card', tone: 2 };
  const c = nameConcept(name);
  if (c) return { glyph: c, tone: TONE[c] };
  return type === 'income' ? { glyph: 'bonus', tone: 5 } : { glyph: 'tag', tone: 5 };
}

/** Chart colour by rank: the five largest slices get distinct tones, the rest share the neutral "khác". */
export const rankTone = (i: number): Tone | 0 => (i < 5 ? ([1, 2, 3, 4, 6] as const)[i]! : 0);

/** Categories offered when a book has none yet; created only when the person asks. */
export const DEFAULT_CATEGORIES: { name: string; type: 'expense' | 'income' | 'asset' }[] = [
  ...['Ăn uống', 'Cà phê', 'Đi lại', 'Nhà cửa', 'Hoá đơn', 'Mua sắm', 'Sức khoẻ', 'Giáo dục', 'Giải trí', 'Quà tặng'].map(name => ({ name, type: 'expense' as const })),
  ...['Lương', 'Thưởng', 'Thu khác'].map(name => ({ name, type: 'income' as const })),
];
