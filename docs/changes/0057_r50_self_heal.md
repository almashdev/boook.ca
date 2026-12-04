# 0057: site errors, self-healing and the Admin's quiet inbox

Ported from CarmaCars release 50 (`4701_r50_site_errors`, `4800_r50_self_heal`, `4801_r50_self_heal_guides`, `5051_r50_admin_email_quiet`, `5052_r50_crash_todo_groups`, `5063_r50_admin_now_cap`) through the kit 0.2.0 templates `sql/site-errors.sql.tmpl`, `sql/self-heal.sql.tmpl` and `sql/admin-email-quiet.sql.tmpl` (vendored, `packages/kit/VENDORED_FROM`), as the reference brand did it. Owner rule (Nov 25): the site fixes its own problems from a database of fixes; the Admin's inbox is not spammed.

## What it does

- **Site errors**: the server's own request errors (`src/instrumentation.ts`, kit `serverErrorRow`; not-found and redirect signals left out) and real browser crashes (kit `clientErrorKind` = crash, from the beacon's `client_error` in `/api/track`) are kept 30 days in `app.site_error`, at most 300 an hour. Each error signature has one open To do at priority 2, so it never emails anyone. It closes by itself after 24 hours with no new report (`crash_sweep`, hourly).
- **Self-healing**: every minute the tick (`/api/tick`, kit `tickWithHeal`) reports each job's result (`app.heal_tick_report`), runs again once a job a fix asked for, then runs the engine (`app.job_heal`). What nothing fixes is escalated once: one urgent alert to each Admin, one top To do and one bug report. Money is never fixed automatically. Server fixes are queued for `almash heal` on the Almash server (role `heal_agent`, two functions only).
- **Admin > Self-healing** (`/admin/self-healing`, in the Admin menu): what needs you, what is being fixed, what was fixed this week, the fix library and the server's last report. Admins only.
- **The Admin's quiet inbox**: the outbox now keeps each email's template code (`app.outbox_queue` and `app.outbox_queue_once` take `p_template`; `src/server/mail.ts` passes it). A staff email to an Admin goes at once only for the kinds set to "at once" (seeded: `staff_note`, `staff_calendar_conflict`), at most 3 an hour per Admin; the rest is one line in a daily email at 07:00 Toronto (`admin_digest`, BOOOK's own email layout, job `admin_digest` every 15 minutes through `app.admin_digests` and `app.admin_digest_done`). Each Admin chooses at once, daily email or off per kind under Admin > Settings, **Emails to you**. Mail to guests, owners, partners and other staff is unchanged.

## Not ported, and why

- The Helcim confirm route change: done before here. `src/app/api/payments/helcim/confirm/route.ts` already keys its limit on the front door's address, salted (`rateIp`, kit `addressKey`).
- The site_errors, site_health and search_console_issues connector tools: this build has no Admin connector.
- A tsconfig path for `@almash/kit/heal/ui`: BOOOK resolves the kit through its package exports, so no path is needed.

## Security

New tables in `app` with row-level security, select only for the server role; every function `security definer` with a fixed `search_path`, execute revoked from `public, anon, authenticated` and granted to `service_role`; the gate is a plain trigger that calls a definer function; every change in `app.audit_log`.

## Tests

`db/tests/44_self_heal.sql` (the wiring here), the kit's `sql/tests/16_site_errors.sql`, `17_self_heal.sql` and `18_admin_email_quiet.sql`, and `packages/kit/src/heal/heal.test.ts`, `client-error/server.test.ts`, `email/admin-digest.test.ts`.
