// Dev-only preview: writes every template, rendered with synthetic data, to static files under apps/api/.email-preview/
// (gitignored): <template>.html, <template>.txt and index.html. Sends nothing, needs no network and no secrets.
// Usage: pnpm --filter @vioi/api email:preview   (then open apps/api/.email-preview/index.html)
// Refuses to run when NODE_ENV=production.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SYNTHETIC, PREVIEW_RECIPIENT, PREVIEW_UNSUBSCRIBE_SECRET } from '../src/email/fixtures.ts';
import { esc } from '../src/email/layout.ts';
import { renderEmail, unsubscribeLink } from '../src/email/render.ts';
import { TEMPLATE_IDS } from '../src/email/templates.ts';

if (process.env.NODE_ENV === 'production') { console.error('email preview is a development tool; refusing to run in production'); process.exit(1); }
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.email-preview');
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const rows: string[] = [];
for (const id of TEMPLATE_IDS) {
  const r = renderEmail(id, SYNTHETIC[id], { marketingConsent: true, unsubscribeUrl: unsubscribeLink(PREVIEW_UNSUBSCRIBE_SECRET, PREVIEW_RECIPIENT) });
  await writeFile(path.join(out, `${id}.html`), r.html);
  await writeFile(path.join(out, `${id}.txt`), `Subject: ${r.subject}\nFrom: ${r.from}\nReply-To: ${r.replyTo}\n\n${r.text}\n`);
  rows.push(`<tr><td><a href="${id}.html">${id}</a></td><td>${esc(r.category)}</td><td>${esc(r.subject)}</td><td>${esc(r.from)}</td><td><a href="${id}.txt">text</a></td></tr>`);
}
await writeFile(path.join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Email preview (synthetic data)</title>
<body style="font:14px system-ui;margin:24px"><h1>Email preview</h1><p>Synthetic data only. Nothing was sent. Toggle your OS dark mode to check the dark variant.</p>
<table cellpadding="6" border="1" style="border-collapse:collapse"><tr><th>Template</th><th>Category</th><th>Subject</th><th>From</th><th>Plain</th></tr>${rows.join('')}</table></body>`);
console.log(`wrote ${TEMPLATE_IDS.length} templates to ${out}`);
