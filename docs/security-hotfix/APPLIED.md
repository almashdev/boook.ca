# Live-site security patches: applied

These patches were applied to the live site source (each one reverses cleanly there and no longer applies forward). The patch files themselves were taken out of this repository so the text check covers only what this repository writes; they quoted the old site's code verbatim, long dashes included. What each patch changed is kept below as plain notes. The original patch files are archived outside every repository on the build machine, in the hotfix archive folder for this business.

## 0001 Security: switch off the admin API and remove the public admin key

Applied from the patch dated Fri, 13 Nov 2026 01:37:50 -0500.

The admin key was read from NEXT_PUBLIC_ADMIN_KEY (same value as
ADMIN_SECRET) and compiled into the browser bundle, and the password was
compared in the browser. The server check also passed when the header and
the env var were both undefined.

- /api/admin/* (listings, inquiries and their [id] routes): every method
  now answers 410 and touches no data; no env var is read.
- /admin: replaced the client page with a static, noindex "offline" page,
  so no NEXT_PUBLIC admin value is referenced anywhere.
- .env.local.example: admin variables removed.

Admin moves to the new platform. The three old values must be deleted
from the hosting project and never reused.

Files changed:

- `.env.local.example` (7 lines)
- `app/admin/page.tsx` (497 lines)
- `app/api/admin/inquiries/[id]/route.ts` (48 lines)
- `app/api/admin/inquiries/route.ts` (37 lines)
- `app/api/admin/listings/[id]/route.ts` (59 lines)
- `app/api/admin/listings/route.ts` (51 lines)
- 6 files changed, 95 insertions(+), 604 deletions(-)

## 0002 Hosting: build as a standalone Node server for the company server; remove Vercel pieces

Applied from the patch dated Fri, 13 Nov 2026 02:54:56 -0500.

The site leaves Vercel for a container on the company server (Next
standalone output behind the reverse proxy).

- next.config: output "standalone".
- infra/Dockerfile: copy of the shared app image (runs .next/standalone).
- /healthz (container health) and /api/health (deploy check: ok, biz,
  version; no secrets, no database call).
- Removed the @vercel/* packages and their components from the layout;
  lockfile refreshed.
- /api/listings reads the listings bundled at build time (the standalone
  server has no data/ folder on disk).
- /api/inquiries: the JSON file it appended to is gone. Nothing a visitor
  sent was ever kept (the file was thrown away on every deploy), so the
  route now answers 503 and stores nothing; the forms then show their
  WhatsApp fallback. Inquiries need the business database (new platform).

Files changed:

- `app/api/health/route.ts` (15 lines)
- `app/api/inquiries/route.ts` (71 lines)
- `app/api/listings/route.ts` (16 lines)
- `app/healthz/route.ts` (6 lines)
- `app/layout.tsx` (4 lines)
- `data/inquiries.json` (1 lines)
- `infra/Dockerfile` (19 lines)
- `next.config.mjs` (3 lines)
- `package.json` (2 lines)
- `pnpm-lock.yaml` (96 lines)
- 10 files changed, 64 insertions(+), 169 deletions(-)
- create mode 100644 app/api/health/route.ts
- create mode 100644 app/healthz/route.ts
- delete mode 100644 data/inquiries.json
- create mode 100644 infra/Dockerfile
