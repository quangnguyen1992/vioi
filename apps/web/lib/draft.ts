// Turning a spoken or typed sentence ("65k Highlands sáng nay") into a draft the person reviews before saving.
// The amount and kind always come from the server's deterministic parser (/quick-parse); this file only finds
// the day words and tidies the note. Nothing here is posted without the person confirming.
import { shiftDay } from './format.ts';

const fold = (s: string) => s.normalize('NFC').toLowerCase();
// "hôm qua", "tối qua", "tối hôm qua"... A part of day before "hôm" belongs to the phrase, so the note keeps no "tối".
const PART = '(?:sáng|trưa|chiều|tối|đêm)';
const END = '(?=\\s|$|[.,!?])';
const DAY_WORDS: [RegExp, number][] = [
  [new RegExp(`(?:^|\\s)(?:${PART}\\s+)?(?:hôm|bữa) kia${END}`, 'u'), -2],
  [new RegExp(`(?:^|\\s)(?:(?:${PART}\\s+)?(?:hôm|bữa) qua|${PART} qua)${END}`, 'u'), -1],
  [new RegExp(`(?:^|\\s)(?:(?:${PART}\\s+)?(?:hôm|bữa) nay|${PART} nay)${END}`, 'u'), 0],
];

/** The day a sentence talks about, relative to `today` (YYYY-MM-DD). Undefined when it names none. */
export function dayFromText(text: string, today: string): string | undefined {
  const s = fold(text);
  for (const [re, d] of DAY_WORDS) if (re.test(s)) return shiftDay(today, d);
  return undefined;
}

// The amount token in the forms the parser accepts: 65k, 1,5 triệu, 5tr5, 1 triệu rưỡi, 60.000đ, 200 nghìn đồng.
const AMOUNT = /\d+(?:[.,]\d+)*\s*(?:(?:triệu|củ|tr)(?![\p{L}])(?:\s*(?:rưỡi|\d{1,3})(?!\d))?|(?:nghìn|ngàn|k|cành)(?:\s*(?:đồng|đ))?(?![\p{L}\d])|(?:đồng|vnđ|vnd|đ)(?![\p{L}\d]))/giu;

/** The note without the amount and the day words, first letter capitalised. "65k Highlands sáng nay" → "Highlands". */
export function noteFromText(text: string): string {
  let s = text.normalize('NFC').replace(AMOUNT, ' ');
  for (const [re] of DAY_WORDS) s = s.replace(new RegExp(re.source, 'giu'), ' ');
  s = s.replace(/\s+/g, ' ').replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, '').trim();
  return s ? s[0]!.toLocaleUpperCase('vi') + s.slice(1) : '';
}
