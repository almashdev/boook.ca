# 0087 city off leaves the sitemap at once

The sitemap reads stored rows refreshed every 10 minutes (0060). A city switched off just after a refresh stayed in the sitemap until the next one. A trigger on `app.city` now marks the stored rows stale when `active` changes, so the sitemap reads live until the next refresh. Test: db/tests/45_sitemap_rows.sql.
