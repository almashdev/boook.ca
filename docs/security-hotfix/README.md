## boook.ca

Patches: `boook.ca/0001-Security-switch-off-the-admin-API-and-remove-the-pub.patch`, `boook.ca/0002-Hosting-build-as-a-standalone-Node-server-for-the-co.patch`

- **0001** `/api/admin/*` (listings, inquiries and their `[id]` routes) answer 410 to every method and read no env var, so no `undefined === undefined` check is left. `/admin` is a static, noindex "offline" page; no `NEXT_PUBLIC_ADMIN_*` value is referenced anywhere.
- **0002** standalone build, `infra/Dockerfile`, `/healthz`, `/api/health`, `@vercel/*` removed. `/api/listings` reads the bundled JSON. `/api/inquiries` answers 503 and stores nothing (see storage).
- Type errors: 0 after the listings typing fix / 2. Build: pass. Probes: all 16 admin method and route combinations 410; `/admin` 200; no admin key name in the client bundle.
- Env: none.
- Server needs: no cron. **Storage: inquiries were written to `data/inquiries.json`, which no host ever kept. They need a table in the Boook database (new platform). Until then the three forms show their WhatsApp fallback, which is what they already did whenever the write failed.**

