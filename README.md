# Vioi | Local Alpha + Production Build Kit
**Hiểu tiền, vui sống.** / Know your money. Enjoy your life.
Developed by Clever Academy (Công ty Cổ phần Học thuật Thông minh), MST 0106793422, a member of VNIS Group. Corporate details supplied by project owner; verify before publication.

## Start locally
Node.js 22+ (no npm dependencies). Extract ZIP, open terminal in this directory:
```sh
npm test
npm start
```
Open http://127.0.0.1:4173/ ; `/app`, `/app?tab=property`, `/admin`, `/careers`, `/pricing`, `/privacy`. Stop with Ctrl-C. No Internet, accounts or credentials required. **Only synthetic data.** Demo state lives in page memory and resets on reload. No uploads to server, live AI, market data, authentication, real payments or integrations. Admin demo is not authenticated. Do not expose the loopback server via tunnel, proxy, shared hosting or public deployment. Browser exports deliberately create files on the user's device; use synthetic data only.

## Production handoff
Read CLAUDE.md, AGENTS.md, docs/PRODUCT.md, docs/SECURITY.md, docs/ARCHITECTURE.md, docs/PROPERTY.md and docs/RELEASE-GATES.md before coding. Alpha is a reference UI and testable arithmetic prototype, not a production foundation to publish. Rebuild production with typed validation, identity, database isolation, proper encrypted storage and native apps. Implement and test vertical slices, do not relabel demos as working integrations.

## Verification
`npm test` runs Node tests. `tests/browser_check.py` needs Python Playwright and Chromium. Browser navigation in the authoring environment was blocked by administrator policy, so interactive browser and responsive QA remain unverified. See `docs/QA-RESULTS.md`. No external security audit or penetration test has been performed.
