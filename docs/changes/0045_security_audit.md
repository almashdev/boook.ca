# 0045 Security audit

Migration `db/migrations/0045_security_audit.sql`, DB test `db/tests/21_security_audit.sql`, code test `src/lib/security-audit.test.ts`. The database part of the audit in `docs/security/audit-2026-11.md` (checklist `docs/almash-port/security-checklist-reel.md`). New, not in the reference inventory.

**What.** `app.email_norm` (NFKC, trim, lower case, ASCII only, 254 at most) with a guard trigger on `customer`, `lead`, `partner`, `chat_thread` and `contact_consent`; `app.account_link_start` looks the customer up by it. Every security definer function that names a schema on its search path names `pg_temp` last. The private bucket `boook-private` is made private.

In code, same release: the bot check is asked for when each form is sent (`bot-check.ts`, the implicit widget removed), the client address comes only from the front door's headers (`clientIpFrom`, new `infra/site.caddy`), rate limits never fail open on the live site (`rateIp`), one email reader (`foldEmail`), stale SES notices are refused, and customer uploads are limited per hour.
