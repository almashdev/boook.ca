# Hosting

Owner rule (2026-11-13, final): no Vercel and no Cloudflare Workers. Boook runs on the Almash server.

| Part | Where |
|---|---|
| App | Next.js `output: 'standalone'` (Node 22) in the `boook` container on the Almash server, behind Caddy. Image from `infra/Dockerfile`; `almash deploy boook <commit>` swaps it in. Compose and Caddy files are the Almash infra templates (`infra/compose/biz`, `infra/caddy/sites/biz.caddy.tmpl` in the Almash repo); nothing is copied here but the Dockerfile. |
| Cloudflare | DNS and proxy only. No Workers, no Cloudflare Email, no R2. |
| Database | Self-hosted Postgres with the slim Supabase set on the same server. Numbered migrations in `db/migrations`, schema marker, RLS on every table. The app connects with `DATABASE_URL` as a role in `service_role` (`DATA_BACKEND=postgres`). A second backend, PostgREST with the service key (`DATA_BACKEND=supabase`), exists for a host with no direct database connection; it needs schema `app` in PostgREST's exposed schemas. |
| Files | The server's storage through the kit `storage` module when uploads arrive (photo studio release). R1 stores photo addresses only. |
| Jobs | The server's scheduler calls `POST /api/tick` every minute with `Authorization: Bearer $TICK_SECRET` (systemd timer or the hub tick). Jobs: alerts, the email outbox, IndexNow. |
| Email | Amazon SES for transactional and staff mail, Resend as the fallback. Every email is rendered in BOOOK's theme (`emails/`) and queued in `app.notification_outbox`; the tick sends. |
| Analytics | The site's own beacon (`/api/track`). No Vercel Analytics, no third-party scripts. |
| CI and deploy | `.github/workflows/ci.yml`: one check job (text, gitleaks, lint, types, migration guard, unit, emails, database suite, build, smoke with the hub contract and the SEO audit, npm audit), then the deploy job over SSH with the deploy key. GitHub is the source of truth. |

## Health

- `GET /healthz`: the process answers (container health).
- `GET /api/health`: `{ok, biz, version, schema, db_schema}`. `schema` below `db_schema` means the site is older than the database and is still served. `schema` above `db_schema`, or no database, answers 503 and fails the deploy.

## Headers

`src/proxy.ts` (Node) sets the per-request nonce content security policy, refuses cross-site writes, keeps crawlers out of the portals and adds `x-almash-schema`. `next.config.ts` sets HSTS, nosniff, frame and referrer rules on every answer and `X-Robots-Tag: noindex` on private paths.

## Removed when the existing site was imported

`@vercel/analytics`, `@vercel/speed-insights`, the v0 starter components, the JSON file store and the browser-side admin password.
