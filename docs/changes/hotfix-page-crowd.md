# Change record: a scraper no longer slows the site (hotfix, 2026-12-24)

Seen: every page, even `/healthz`, took up to 26 seconds. The server's own count for 15 minutes: 22,337 requests, 20,097 of them `/boats` pages, 20,567 from visitors that say they are a browser, none from Google or Bing. The web container ran at 138% of one processor and 485 of 512 MB.

Change: `src/lib/crowd-local/crowd.ts`, asked in `src/proxy.ts` before a search page is built. Visitors that say they are a browser but send no `Sec-Fetch-Dest` header and no cookie share 4 pages a second; one address opens at most 300 search pages a minute. Above that the answer is a small 429 page. An old browser that meets it gets a cookie and opens the page again by itself two seconds later. Search and AI crawlers that say who they are, the phone app, accounts, bookings and forms are never slowed.

No migration. Check on the live site: the server's `app-stats` job and the site probe, before and after.
