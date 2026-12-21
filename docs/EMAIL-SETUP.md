# Email setup: what the owner must do by hand

Status as of 2026-11-30. The code (templates, sender map, queue, unsubscribe, preview) is in the repo.
Nothing below has been done by the engineering agent: no DNS, Resend, Workspace or Vercel setting was changed, and no mail was sent.

Design in one paragraph: sign-in codes keep flowing through the existing `mail_outbox` queue and the Vercel mail cron.
Every other template is queued with `enqueueEmail` (migration `0011_email_queue.sql`), sent by the same cron, retried with backoff
(15 s, 1 min, 4 min, 16 min, capped at 1 h), and dead-lettered after 5 attempts or on a permanent provider error (the payload is erased, the recipient, template and a coarse reason stay).
Sender, reply-to and which template uses which address live in one place: `apps/api/src/email/senders.ts` (`SENDER_MAP`).
Preview every template with synthetic data: `pnpm --filter @vioi/api email:preview`, then open `apps/api/.email-preview/index.html` (gitignored; refuses to run in production).

## 1. Owner to-do list

1. Google Workspace: create the six addresses as aliases of one mailbox, or as groups. Replies must reach a human.
   | Address | Used for | Needs to receive replies |
   |---|---|---|
   | hello@vioi.app | welcome, goal reached; also the default reply-to | yes |
   | accounts@vioi.app | group invites, budget warnings, recurring bills, repayment reminders, settlements | rarely |
   | security@vioi.app | sign-in codes, new sign-in, revoked session, recovery; reply-to is security@ | yes, watch it |
   | digest@vioi.app | weekly digest | rarely (unsubscribe is the answer) |
   | support@vioi.app | ticket received, support reply; reply-to is support@ | yes |
   | billing@vioi.app | reserved, no template uses it yet | optional |
   Group addresses must allow external senders to post, or customer replies bounce.
2. Resend: add and verify the domain `vioi.app` (see section 2 for the records already seen). Then confirm in the Resend dashboard that the domain shows as verified, and that `no-reply`, `hello`, `accounts`, `security`, `digest`, `support` and `billing` are acceptable From addresses on it (Resend allows any local part on a verified domain; there is no per-sender step, but check your plan).
3. DMARC: add the `_dmarc.vioi.app` TXT record (missing today). Suggested start: `v=DMARC1; p=none; rua=mailto:security@vioi.app; adkim=r; aspf=r`. Move to `p=quarantine` after about two weeks of clean reports. Not applied by the agent.
4. SPF: the root record only lists Google (fine, because Resend mails use the `send.vioi.app` return path, which already has its own SPF). Do not add a second `v=spf1` record. Add `include:` entries only if you send from another provider on the bare domain.
5. Inbound (only when you want to receive customer mail in Resend): add the MX for `inbox.vioi.app` that Resend shows in its inbound/receiving settings (missing today). Do not point the root domain MX at Resend; the root stays on Google.
6. Vercel environment variables (Production and Preview as needed; never commit values):
   - `VIOI_UNSUBSCRIBE_SECRET`: at least 32 random characters. Required for marketing mail (weekly digest) and for the `/v1/email/unsubscribe` route. Without it the route does not exist and the digest is refused. Changing it invalidates old unsubscribe links, so keep it stable.
   - `VIOI_MAIL_LEGACY_SENDER=1` (optional kill switch): ignores the sender map and sends everything from `VIOI_MAIL_FROM` with `VIOI_MAIL_REPLY_TO`, exactly as before this change.
   - Existing: `RESEND_API_KEY`, `VIOI_MAIL_FROM`, `VIOI_MAIL_REPLY_TO`, `CRON_SECRET` stay as they are.
7. Apply migration `0011_email_queue.sql` to Neon through the normal migration path, then check the cron route still drains (sign in once with a real address you own).
8. Check Google Workspace sending limits if the weekly digest grows large. The digest goes through Resend, not Workspace, so this only matters for human replies.
9. Decide on a bounce and complaint webhook from Resend (not built, see section 4).

## 2. Current DNS (read-only `dig`, 2026-11-30)

| Check | Result | Verdict |
|---|---|---|
| `vioi.app` MX | `1 smtp.google.com.` | present (Google Workspace) |
| `vioi.app` TXT (SPF) | `v=spf1 include:_spf.google.com ~all` plus a Google site verification | present, Google only |
| `_dmarc.vioi.app` TXT | empty | MISSING |
| `google._domainkey.vioi.app` TXT | `v=DKIM1; k=rsa; p=...` (2048-bit style key) | present |
| `resend._domainkey.vioi.app` TXT | `p=MIGf...` public key | present (1024-bit key; verify status in Resend) |
| `send.vioi.app` MX and TXT | MX to the Resend/SES return-path host, SPF with provider IPs | present |
| `inbox.vioi.app` MX | empty | MISSING (inbound is out of scope here) |
| `vioi.app` NS | `ns1.vercel-dns.com`, `ns2.vercel-dns.com` | DNS is hosted at Vercel; edit records there |

Note: DNS records being present does not prove Resend has marked the domain verified; check the dashboard.

## 3. Behaviour the owner should know

- Subjects are fixed text. No amount, name, note or document text can reach a subject, preheader or heading. Amounts appear in the body only when the caller passes `showAmounts=1`.
- Marketing (the weekly digest) is only queued for an address whose latest `marketing_email` consent is granted, is checked again when the row is claimed, carries `List-Unsubscribe` and one-click `List-Unsubscribe-Post`, and has an unsubscribe link in the body. The GET page only shows a confirmation; only POST withdraws consent.
- Sign-in codes, admin codes and recovery can only be queued by the database functions that create them, never through `mail_enqueue`.
- At most 10 messages per recipient per hour and 5000 pending overall can be queued through `mail_enqueue`.

## 4. Out of scope and follow-ups

- Inbound receipt and parsing (Resend inbound to `inbox.vioi.app`, ticket threading): not built.
- No product event calls `enqueueEmail` yet. Today only the sign-in code is sent in production flows. Welcome, new sign-in, budget, bill, goal, repayment, settlement, digest and support events must be wired by the feature owners. Some templates (recovery, support) have no producer at all yet.
- The weekly digest reuses the existing `marketing_email` consent. A separate digest consent is a follow-up.
- Resend `Idempotency-Key` and custom header support is implemented from the documented behaviour but has not been verified against a live send; verify against current Resend documentation before relying on it for dedupe.
- Bounce, complaint and suppression handling (Resend webhooks) is not built.
- Be Vietnam Pro is declared with system fallbacks; it is not loaded remotely, so most clients show the fallback.
- Rendering was checked structurally and in unit tests, not in real Gmail, Apple Mail or Outlook clients. Send yourself a test from the preview HTML before launch.
