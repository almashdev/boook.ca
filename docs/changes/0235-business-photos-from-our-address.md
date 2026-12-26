# Change record: business website photos are served from our address (0235, REQ-140, 2026-12-26)

Before, a page loaded a business's photos from the business's own website, so the picture's address named it.

Now the page, the app and the feed give `/media/site/<item>/<n>`. The server reads the file once from the address the database holds, makes it smaller and keeps it on disk (400 MB at most). The photo stops at once when it may no longer be shown. A partner item shows only photos the partner serves itself.

Tests: `db/tests/74_supplier_leads.sql`.
