import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const t = JSON.parse(await readFile(new URL('../brand/tokens.json', import.meta.url), 'utf8'));
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const textPairs = [['text','bg'],['text','surface'],['textMuted','bg'],['textMuted','surface'],['textStrong','bg'],['onPrimary','primary'],['onAccent','accent'],['positive','positiveBg'],['negative','negativeBg'],['warning','warningBg'],['info','infoBg'],['positive','surface'],['negative','surface'],['onDemoBanner','demoBanner']];
for (const mode of ['light', 'dark']) test(`WCAG AA text contrast (${mode})`, () => {
  const s = t.semantic[mode];
  for (const [fg, bg] of textPairs) { const r = contrast(s[fg], s[bg]); assert.ok(r >= 4.5, `${mode} ${fg} on ${bg} = ${r.toFixed(2)}`); }
});
test('semantic light and dark define identical keys', () => assert.deepEqual(Object.keys(t.semantic.light).sort(), Object.keys(t.semantic.dark).sort()));
test('focus ring meets 3:1 non-text contrast', () => { for (const m of ['light','dark']) assert.ok(contrast(t.semantic[m].focus, t.semantic[m].bg) >= 3, m); });
test('all colors are 6-digit hex', () => { const walk = o => Object.values(o).flatMap(v => typeof v === 'object' ? walk(v) : [v]); for (const v of [...walk(t.color), ...walk(t.semantic)]) assert.match(v, /^#[0-9A-F]{6}$/i); });
test('owner-approved core palette unchanged', () => { assert.equal(t.color.forest['800'], '#193C32'); assert.equal(t.color.neutral['100'], '#F5F3EA'); assert.equal(t.color.lime['200'], '#DDF4A7'); assert.equal(t.meta.tagline.vi, 'Hiểu tiền, vui sống.'); });
