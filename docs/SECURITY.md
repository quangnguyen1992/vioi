# Security & privacy: mandatory production baseline
**Alpha is local synthetic only. No production security claims.** No real accounts, uploads, financial data or provider credentials. Never tunnel alpha server. Threat model: external attackers, malicious authenticated users/household members, compromised support/admin, poisoned email/docs/listings, compromised vendors/dependencies, device loss, replay and duplicate processing, malicious model output. Review at every change.

## Controls and negative tests
| Boundary | Required control | Test gate |
|---|---|---|
| identity | standards-based passkey, verified OAuth nonce/state/PKCE, token audience/issuer, short-lived access, rotated refresh, revocation, safe recovery | session fixation/replay, account linking takeover, recovery bypass, stolen device |
| authorization | deny by default, tenant scoped queries AND RLS, least privilege, separate admin audience, audited time-limited support access | cross-user IDOR on every endpoint, household private vs shared, admin escalation, MCP scope |
| API | TLS, allowlist CORS, CSRF, strict JSON schemas/size, rate limit, safe errors, idempotency and database unique constraints | malformed/overflow payloads, CSRF, brute force, duplicate replay, concurrent mutations |
| web | CSP nonce/hash, no arbitrary CMS JS, output escape/sanitize, secure cookies, HSTS after verified HTTPS rollout, clickjack protection | reflected/stored XSS, script injection, frame, malicious redirects |
| files | private storage, envelope encryption via KMS, type sniffing, scan, size/pixel/page caps, quarantine, no public URLs, short scoped signed URLs, redacted thumbnails | malware test fixture, SVG/HTML masquerade, PDF payload, zip bomb, EXIF, unauthorized download |
| URLs | strict approved host/paths, DNS/IP recheck on redirects, no private/link-local targets, no arbitrary fetch from user or model | SSRF, DNS rebinding, redirect, cloud metadata, URL credentials |
| webhook | provider signature on raw body, freshness, event ID dedup, async queue, replay protection | bad signature, repeated delivery, out-of-order events, partial failure |
| AI | treat every document/email/listing as untrusted data, tool allowlist, typed schema, scoped retrieval, no secrets in prompts, no direct writes | embedded prompt injection, jailbreak, cross-tenant retrieval, false legal/market assertions, malicious tool args |
| payments | store billing provider identifiers not card secrets, verified webhook, reconcile, no custody or payment initiation | spoofed purchase, duplicate revenue, refund, subscription mismatch |
| storage | encryption in transit/at rest, KMS per environment, encrypted offline SQLite, OS secure key storage, no raw secrets in logs, retention and deletion | restore drill, key rotation, revoke/deletion, telemetry redaction, offline device loss |
| supply chain | pinned lockfiles, provenance/SBOM, secret scanning, SAST/SCA, dependency review, minimal CI privileges | leaked test secret detection, high severity dependency blocks, artifact integrity |

## Accepted residual risks (v1)
- **Shared-side lines of mixed postings.** When a member moves money between their private account and a shared
  account, co-members see the shared account's balance change (amount and date) but never the private account,
  memo or creator. Shared balances must stay correct, so this is accepted (M2 review #2).
- **Proxy trust.** Behind the console's same-origin rewrite set `VIOI_TRUST_PROXY_HOPS=1` so rate limits key on
  the real client IP, and keep the API unreachable except through that proxy. Sign-in starts are also limited
  per address (M2 review #3).
- **VietQR details** in Chia tiền are display-only (Vioi never initiates payments). A participant linked to a user
  can only have their bank details set by that user; details of unlinked participants are entered by the group
  and the console labels who entered them (M3).

## Document and AI privacy
Collect minimum data. Certificate names, IDs, location, bank statements, vehicle IDs and financial histories sensitive; local OCR first, explicit per-purpose cloud processing opt-in, provider region/retention/contract assessment, redacted data only where feasible. No raw vault docs in external MCP. Do not share financial data with marketing, recruiters or creators. No support staff default access to financial data. User export and deletion across caches, vendors, backups per approved policy. Separate consent for household sharing, AI external access, marketing, email forwarding and bank connection. No unverified E2EE claim. Obtain qualified Vietnam legal review for current data protection, cross-border processing, finance and valuation rules, consumer law, tax, recruiting. Not legal advice.

## Incident response and verification loop
Detect and alert anomalies; revoke keys/sessions, isolate affected workload, preserve redacted forensic audit, identify impacted tenants, restore known-good backup, notify according to counsel and legal requirements, postmortem with corrective actions. Run restore, breach tabletop and red-team before real data. Critical/high findings stop release; independent reviewer, regression tests, rerun suite after each fix, record evidence. Medium/low require explicit risk acceptance and remediation deadline. No absolute security promises. Production needs independent penetration test, code review, privacy impact assessment and owner approval.
