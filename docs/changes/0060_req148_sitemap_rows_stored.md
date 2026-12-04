# 0060: the sitemap reads stored rows (REQ-148, REQ-167)

Ported from CarmaCars `5321_r50h2_sitemap_rows_stored.sql` and `5430_h65s_sitemap_index_stored.sql` (commits 460da11c, 256286a7, 41509923, 82b2e135), with the 503 that names its file (ee7f4cfc).

- `app.sitemap_pages()` builds every gated place page on each call. The minute tick now stores its rows every 10 minutes (`app.sitemap_rows_refresh`, job `sitemap-rows`) and `/sitemap.xml` reads them (`app.sitemap_list_stored`, `src/server/public.ts`). Before the first refresh, or when the last one is over an hour old, it reads them live.
- A failing refresh job is a self-healing incident (0057), so CarmaCars' separate "Sitemap rows not refreshed" To do is not needed here.
- A sitemap that cannot be made still answers 503 with Retry-After and `x-boook-reason`, and now also keeps the file and the reason in the site's errors (`app.site_error_log`, kind server, `src/lib/sitemap-guard.ts`).
- Only live pages, as before: a live real listing, and place pages that pass the quality gate (enough live properties and place facts). Place pages with no text never pass the gate, so the CarmaCars "skip empty landing pages" change (5390) has nothing to change here. BOOOK has one sitemap file, so the per-file 404 for unlisted place files (460da11c) does not apply.
- New tables `app.sitemap_row` and `app.sitemap_row_state`: row-level security, no grant to browser roles. Functions `security definer`, `search_path` ending in `pg_temp`, service role only.
- Tests: `db/tests/45_sitemap_rows.sql`, `src/lib/sitemap-guard.test.ts`.
