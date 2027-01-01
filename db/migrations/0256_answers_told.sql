-- 0256 (almash REQ-151, REQ-152): Bing hears of the new answer pages. The pages that waited for a key go out with them: the key now
-- comes from the site's address (src/app/indexnow.txt/route.ts), it was never filled in on the server.
insert into app.indexnow_queue (path)
select path from unnest(array['/answers', '/faq', '/find', '/owners', '/post-a-listing',
  '/answers/rent-boat-toronto',
  '/answers/rent-jet-ski-near-toronto',
  '/answers/wedding-chauffeur-toronto',
  '/answers/small-furnished-stay-toronto-week',
  '/answers/book-car-boat-and-stay-ontario',
  '/answers/rent-boat-muskoka',
  '/answers/chauffeur-pearson-to-downtown-toronto',
  '/answers/short-term-rental-management-toronto',
  '/answers/list-boat-for-rent-ontario',
  '/answers/licence-to-rent-boat-jet-ski-ontario']) as n(path)
where not exists (select 1 from app.indexnow_queue w where w.path = n.path and w.sent_at is null);

update app.schema_marker set version = 256, applied_at = now();
