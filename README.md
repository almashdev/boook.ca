# Boook (boook.ca)

Stays and experiences in Toronto and the GTA, and rental management for owners. One Next.js app: the public site, the staff portal (`/staff`), Admin (`/admin`) and the hub contract (`/internal/v1`).

Read `CLAUDE.md` first, then `docs/KNOWLEDGE_BASE.md` (what exists, what is next) and `docs/handoff/BUILD_PLAN.md`.

## Run it locally

```
cp .env.example .env            # fill DATABASE_URL (a local Postgres) and the secrets you need
npm ci
npm run db:reset                # a fresh database from db/migrations
npm run dev                     # http://localhost:3106
```

## Checks (all must pass before a push to main)

```
npm run check                   # text, migrations, lint, types, unit, emails, database suite, build, smoke
```

`npm run test:smoke` starts the built server against a fresh database and the kit's fake hub, then checks every release acceptance item over HTTP: forms, emails queued, hub sign-in, the calendar clash, the hub contract, the SEO audit and the old admin routes being gone.

## Where things are

- `db/migrations/` numbered SQL, never edited once on main. `db/tests/` the database suite.
- `src/app/(site)` public pages, `src/app/staff` and `src/app/admin` the portal, `src/app/internal/v1` the hub contract.
- `src/features/` UI by area, `src/server/` server-only code, `src/lib/db/repo.ts` the one module that talks to the database.
- `emails/` the catalogue, the brand theme and the templates.
- `packages/kit` the shared Almash kit, vendored (see `packages/kit/VENDORED_FROM`).
- `docs/hosting/README.md` where it runs. `docs/handoff/OWNER_STEPS.md` what only the owner can do.
