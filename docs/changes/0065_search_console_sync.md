# 0065: Search Console sync (almash REQ-068)

Boook had the Search Console tables and the token vault (0005) and sent IndexNow, but nothing read Search Console. Migration 0065 adds the daily read, as CarmaCars and AdRunners have it.

- Database: `app.gsc_sync_begin` (one sync a day, one attempt an hour; the pages inspected are this site's own sitemap paths), `app.gsc_sync_finish` (page and query figures, URL inspection, pages worth writing again, an alert to the Admins when Google refuses), `app.gsc_connect` (Admin only, token to the vault), `app.gsc_view`, `app.gsc_disconnect`. The door gets `admin_read:gsc` and `admin_do:gsc_disconnect`. Two settings: `gsc_sync_on`, `gsc_inspect_max`; one alert rule: `gsc_reconnect`.
- Site: `src/integrations/search`, the `gsc` tick job (every 30 minutes; the database allows one sync a day), `/admin/seo` shows the figures, with `connect` and `callback` routes.
- Owner step: add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to the server, add `https://boook.ca/admin/seo/callback` as a redirect address, turn on the Search Console API, then press Connect on `/admin/seo`. The vault exists on the Almash server only.
- Tests: `db/tests/46_gsc_sync.sql`. The vault part is not testable on the local stack: the test checks the link stays unchanged without a vault.
