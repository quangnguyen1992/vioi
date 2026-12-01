// Generates platform token files from brand/tokens.json. Zero dependencies.
// Usage: node brand/build-tokens.mjs   (outputs into brand/dist/)
import {readFile, writeFile, mkdir, copyFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const t = JSON.parse(await readFile(path.join(dir, 'tokens.json'), 'utf8'));
const out = path.join(dir, 'dist');
await mkdir(out, {recursive: true});
const kebab = s => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const header = '/* GENERATED from brand/tokens.json — do not edit. */\n';

// ---- CSS
const css = [];
const root = [];
for (const [fam, scale] of Object.entries(t.color)) for (const [k, v] of Object.entries(scale)) root.push(`--vi-${kebab(fam)}-${k}:${v}`);
for (const [k, v] of Object.entries(t.space)) root.push(`--vi-space-${k}:${v}px`);
for (const [k, v] of Object.entries(t.radius)) root.push(`--vi-radius-${k}:${v}px`);
for (const [k, v] of Object.entries(t.shadow)) root.push(`--vi-shadow-${k}:${v}`);
for (const [k, v] of Object.entries(t.motion.duration)) root.push(`--vi-duration-${k}:${v}ms`);
for (const [k, v] of Object.entries(t.motion.easing)) root.push(`--vi-ease-${k}:${v}`);
root.push(`--vi-font-sans:${t.font.family.sans}`, `--vi-font-display:${t.font.family.display}`, `--vi-font-mono:${t.font.family.mono}`);
for (const [k, s] of Object.entries(t.font.scale)) root.push(`--vi-text-${kebab(k)}:${s.weight} ${s.size / 16}rem/${s.line} var(--vi-font-sans)`, `--vi-tracking-${kebab(k)}:${s.tracking}em`);
t.dataviz.categorical.forEach((c, i) => root.push(`--vi-viz-${i + 1}:${c}`));
const sem = m => Object.entries(t.semantic[m]).map(([k, v]) => `--vi-${kebab(k)}:${v}`).join(';');
const vizDark = t.dataviz.categoricalDark.map((c, i) => `--vi-viz-${i + 1}:${c}`).join(';');
css.push(`:root{${root.join(';')};${sem('light')};color-scheme:light}`);
css.push(`@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${sem('dark')};${vizDark};color-scheme:dark}}`);
css.push(`:root[data-theme="dark"]{${sem('dark')};${vizDark};color-scheme:dark}`);
await writeFile(path.join(out, 'tokens.css'), header + css.join('\n') + '\n');

// ---- TS
await writeFile(path.join(out, 'tokens.ts'), header + `export const tokens = ${JSON.stringify(t, null, 2)} as const;\nexport type VioiTokens = typeof tokens;\nexport default tokens;\n`);

// ---- Swift
const hex = h => { const n = parseInt(h.slice(1), 16); return `Color(red: ${((n >> 16) & 255) / 255}, green: ${((n >> 8) & 255) / 255}, blue: ${(n & 255) / 255})`; };
const sw = [`// GENERATED from brand/tokens.json — do not edit.\nimport SwiftUI\n\npublic enum VioiColor {`];
for (const [fam, scale] of Object.entries(t.color)) for (const [k, v] of Object.entries(scale)) sw.push(`  public static let ${fam}${k} = ${hex(v)}`);
sw.push('}\n\npublic struct VioiSemantic {');
for (const k of Object.keys(t.semantic.light)) sw.push(`  public let ${k}: Color`);
for (const m of ['light', 'dark']) sw.push(`  public static let ${m} = VioiSemantic(${Object.entries(t.semantic[m]).map(([k, v]) => `${k}: ${hex(v)}`).join(', ')})`);
sw.push('}\n\npublic enum VioiSpace {');
for (const [k, v] of Object.entries(t.space)) sw.push(`  public static let s${k}: CGFloat = ${v}`);
sw.push('}\n\npublic enum VioiRadius {');
for (const [k, v] of Object.entries(t.radius)) sw.push(`  public static let r${k.replace(/^(\d)/, '_$1')}: CGFloat = ${v}`);
sw.push(`}\n\npublic enum VioiMotion {\n  public static let spring = Animation.spring(response: ${t.motion.spring.response}, dampingFraction: ${t.motion.spring.dampingFraction})\n}\n`);
await writeFile(path.join(out, 'Tokens.swift'), sw.join('\n'));

// ---- Android (Compose Kotlin)
const kt = [`// GENERATED from brand/tokens.json — do not edit.\npackage app.vioi.design\n\nimport androidx.compose.ui.graphics.Color\n\nobject VioiColor {`];
for (const [fam, scale] of Object.entries(t.color)) for (const [k, v] of Object.entries(scale)) kt.push(`    val ${fam}${k} = Color(0xFF${v.slice(1)})`);
kt.push('}\n');
for (const m of ['light', 'dark']) { kt.push(`object VioiSemantic${m[0].toUpperCase() + m.slice(1)} {`); for (const [k, v] of Object.entries(t.semantic[m])) kt.push(`    val ${k} = Color(0xFF${v.slice(1)})`); kt.push('}\n'); }
await writeFile(path.join(out, 'VioiTokens.kt'), kt.join('\n'));

// ---- workspace package copy: package exports must point inside the package (Node rejects ../ targets)
const pkgDist = path.join(dir, '..', 'packages', 'tokens', 'dist');
await mkdir(pkgDist, { recursive: true });
for (const f of ['tokens.css', 'tokens.ts']) await copyFile(path.join(out, f), path.join(pkgDist, f));

console.log('Generated brand/dist/{tokens.css,tokens.ts,Tokens.swift,VioiTokens.kt} and packages/tokens/dist/');
