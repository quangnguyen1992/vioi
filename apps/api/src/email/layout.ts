// Block model -> table-based HTML and plain text. Every dynamic string goes through esc() exactly once, here.
// Layout: 600px centred card in presentational tables (Outlook-safe), inline styles as the base, a <style> block
// only for dark mode (prefers-color-scheme for Apple Mail / iOS, [data-ogsc]/[data-ogsb] for Outlook.com) and
// the mobile breakpoint. Gmail ignores <style> in some contexts and then shows the light design, which is intended.
import { BRAND as B, DISPLAY, FONT, ORIGIN } from './brand.ts';

export type Block =
  | { t: 'p'; text: string; muted?: boolean }
  | { t: 'code'; value: string }
  | { t: 'button'; label: string; url: string }
  | { t: 'facts'; rows: readonly (readonly [string, string])[] }
  | { t: 'note'; text: string }
  | { t: 'quote'; text: string };

export const esc = (s: string) => s.replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[c]!);
const nl2br = (s: string) => esc(s).replace(/\n/g, '<br>');

export interface LayoutInput { lang: 'vi'; title: string; heading: string; preheader: string; blocks: readonly Block[]; reason: string; unsubscribeUrl?: string }

const F = `font-family:${FONT};`;
const DARK_CSS = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (max-width:620px){.wrap{width:100%!important}.pad{padding-left:20px!important;padding-right:20px!important}.code{font-size:30px!important;letter-spacing:6px!important}}
@media (prefers-color-scheme:dark){
 .bg-page{background-color:${B.nightBg}!important}.bg-card{background-color:${B.nightCard}!important}
 .tx{color:${B.nightText}!important}.tx-muted{color:${B.nightMuted}!important}
 .bd{border-color:${B.nightBorder}!important}.bg-callout{background-color:${B.nightCallout}!important}
 .tx-link{color:${B.limeSoft}!important}.hdr{background-color:${B.forestNight}!important}}
[data-ogsc] .tx{color:${B.nightText}!important}[data-ogsc] .tx-muted{color:${B.nightMuted}!important}[data-ogsc] .tx-link{color:${B.limeSoft}!important}
[data-ogsb] .bg-page{background-color:${B.nightBg}!important}[data-ogsb] .bg-card{background-color:${B.nightCard}!important}
[data-ogsb] .bg-callout{background-color:${B.nightCallout}!important}`;

function blockHtml(b: Block): string {
  switch (b.t) {
    case 'p':
      return `<tr><td class="${b.muted ? 'tx-muted' : 'tx'}" style="${F}font-size:${b.muted ? 14 : 16}px;line-height:1.65;color:${b.muted ? B.muted : B.ink};padding:0 0 16px 0">${nl2br(b.text)}</td></tr>`;
    case 'code':
      return `<tr><td align="center" style="padding:4px 0 20px 0"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td class="bg-callout code" align="center" bgcolor="${B.limeSoft}" style="${F}background-color:${B.limeSoft};border-radius:8px;padding:16px 28px;font-size:36px;line-height:1.2;font-weight:700;letter-spacing:8px;color:${B.forest}">${esc(b.value)}</td></tr></table></td></tr>`;
    case 'button':
      return `<tr><td style="padding:4px 0 24px 0"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" bgcolor="${B.lime}" style="background-color:${B.lime};border-radius:6px;padding:14px 26px"><a href="${esc(b.url)}" target="_blank" rel="noopener" style="${F}font-size:16px;line-height:1.2;font-weight:600;color:${B.forest};text-decoration:none;display:inline-block">${esc(b.label)}</a></td></tr></table></td></tr>`;
    case 'facts':
      return `<tr><td style="padding:0 0 20px 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="bd" style="border:1px solid ${B.border};border-radius:12px">${b.rows.map(([k, v], i) =>
        `<tr><td class="tx-muted${i ? ' bd' : ''}" width="38%" valign="top" style="${F}font-size:14px;line-height:1.5;color:${B.muted};padding:10px 14px;${i ? `border-top:1px solid ${B.border};` : ''}">${esc(k)}</td><td class="tx${i ? ' bd' : ''}" valign="top" style="${F}font-size:14px;line-height:1.5;color:${B.ink};font-weight:600;padding:10px 14px;${i ? `border-top:1px solid ${B.border};` : ''}">${esc(v)}</td></tr>`).join('')}</table></td></tr>`;
    case 'note':
      return `<tr><td style="padding:0 0 20px 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="bg-callout tx" bgcolor="${B.limeSoft}" style="${F}background-color:${B.limeSoft};border-radius:8px;padding:14px 16px;font-size:14px;line-height:1.6;color:${B.forest}">${nl2br(b.text)}</td></tr></table></td></tr>`;
    case 'quote':
      return `<tr><td style="padding:0 0 20px 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="bd tx" style="${F}border-left:4px solid ${B.lime};padding:4px 0 4px 16px;font-size:15px;line-height:1.65;color:${B.ink}">${nl2br(b.text)}</td></tr></table></td></tr>`;
  }
}

function blockText(b: Block): string {
  switch (b.t) {
    case 'p': return b.text;
    case 'code': return b.value;
    case 'button': return `${b.label}: ${b.url}`;
    case 'facts': return b.rows.map(([k, v]) => `${k}: ${v}`).join('\n');
    case 'note': return b.text;
    case 'quote': return b.text.split('\n').map(l => `> ${l}`).join('\n');
  }
}

export function layout(i: LayoutInput): { html: string; text: string } {
  const unsub = i.unsubscribeUrl
    ? `<br><a class="tx-link" href="${esc(i.unsubscribeUrl)}" style="color:${B.muted};text-decoration:underline">Hủy đăng ký thư này</a>` : '';
  const html = `<!doctype html>
<html lang="${i.lang}" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">
<title>${esc(i.title)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><style>td,th,div,p,a,h1{font-family:'Segoe UI',Arial,sans-serif!important}</style><![endif]-->
<style>${DARK_CSS}</style>
</head>
<body class="bg-page" style="margin:0;padding:0;background-color:${B.paper};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${B.paper}">${esc(i.preheader)}${'&#847;&zwnj;&nbsp;'.repeat(40)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="bg-page" bgcolor="${B.paper}" style="background-color:${B.paper}"><tr><td align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="wrap" style="max-width:600px;width:100%">
<tr><td class="hdr" bgcolor="${B.forest}" style="background-color:${B.forest};border-radius:12px 12px 0 0;padding:22px 32px"><span style="font-family:${DISPLAY};font-size:32px;line-height:1;font-weight:500;letter-spacing:-0.5px;color:#FFFFFF">vioi<span style="color:${B.lime300}">.</span></span></td></tr>
<tr><td class="bg-card pad" bgcolor="${B.white}" style="background-color:${B.white};padding:32px 32px 12px 32px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
<tr><td class="tx" style="font-family:${DISPLAY};font-size:26px;line-height:1.25;font-weight:500;color:${B.forest};padding:0 0 16px 0"><h1 style="margin:0;font-size:26px;line-height:1.25;font-weight:500;color:inherit;font-family:inherit">${esc(i.heading)}</h1></td></tr>
${i.blocks.map(blockHtml).join('\n')}
</table></td></tr>
<tr><td class="bg-card bd pad" bgcolor="${B.white}" style="background-color:${B.white};border-radius:0 0 12px 12px;padding:8px 32px 28px 32px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="bd tx-muted" style="${F}border-top:1px solid ${B.border};padding-top:16px;font-size:12px;line-height:1.6;color:${B.muted}">Hiểu tiền, vui sống.<br>${esc(i.reason)}${unsub}<br><a class="tx-link" href="${ORIGIN}" style="color:${B.muted}">vioi.app</a></td></tr></table></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
  const text = [i.heading, ...i.blocks.map(blockText), '--', 'Hiểu tiền, vui sống.', i.reason,
    ...(i.unsubscribeUrl ? [`Hủy đăng ký thư này: ${i.unsubscribeUrl}`] : []), 'vioi.app'].join('\n\n').replace(/\n\n--\n\n/, '\n\n--\n');
  return { html, text };
}
