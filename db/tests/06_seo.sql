select test.suite('seo');
-- so far Toronto has 2 real lofts (sec-test-loft, t-loft-1): below the gate of 3
select test.eq('below the gate the page exists but is not indexable', (app.seo_page('loft', null, 'toronto') ->> 'indexable')::boolean, false);
select test.eq('below the gate it is not in the sitemap', (select count(*) from app.sitemap_pages() where path like '/rentals/%'), 0::bigint);
select test.eq('unknown type is no page', app.seo_page('castle', null, 'toronto'), null::jsonb);
select test.eq('unknown place is no page', app.seo_page('loft', null, 'atlantis'), null::jsonb);
select test.eq('a type with no real property is no page', app.seo_page('villa', null, 'toronto'), null::jsonb);
select test.eq('sample listings never make a place page', (select count(*) from app.seo_gated_pages()), 0::bigint);
insert into app.listing (slug, category, title, location_label, city_id, area_id, price_cents, monthly_price_cents, price_unit, property_type, max_guests, bedrooms, amenities)
values ('t-loft-2', 'property', 'Test Loft Two', 'King West', 'toronto', 'king-west', 26000, 510000, 'night', 'loft', 5, 3, '{wifi,gym}'),
       ('t-loft-3', 'property', 'Test Loft Three', 'King West', 'toronto', 'king-west', 18000, 380000, 'night', 'loft', 2, 1, '{wifi}');
update app.place set population = null, lat = null, lng = null where slug = 'toronto';   -- migration 0064 loaded the census facts; take them away for the gate test
select test.eq('enough properties, but the city has no facts from a named source: still not indexable', (app.seo_page('loft', null, 'toronto') ->> 'indexable')::boolean, false);
select test.eq('and not in the sitemap', (select count(*) from app.sitemap_pages() where path like '/rentals/%'), 0::bigint);
-- test figures, entered the way an Admin would with a source
select test.mk_staff('Sia', 'admin');
select test.throws('place facts need a named source', format($$select app.door(%L, 'aal2', 'admin_do', 'place_facts', '{"slug":"toronto","population":"1000","lat":"43.65","lng":"-79.38"}')$$, test.id('staff:Sia')), 'Name the source');
select app.door(test.id('staff:Sia'), 'aal2', 'admin_do', 'place_facts', '{"slug":"toronto","population":"1000","lat":"43.65","lng":"-79.38","source":"test figures"}');
select test.eq('with enough real properties and the city facts the page is indexable', (app.seo_page('loft', null, 'toronto') ->> 'indexable')::boolean, true);
select test.eq('all 444 Ontario municipalities are loaded', (select count(*) from app.place), 444::bigint);
select test.ok('a listing can be placed in any municipality', exists (select from app.city where id = 'wasaga-beach'));
select test.ok('the page carries at least 8 facts of its own', jsonb_array_length(app.seo_page('loft', null, 'toronto') -> 'facts') >= 8);
select test.eq('from price is the real minimum', app.seo_page('loft', null, 'toronto') -> 'facts' -> 1 ->> 1, '$180');
select test.ok('city, area and monthly pages are gated in', (select count(*) from app.seo_gated_pages() where path in ('/rentals/loft/toronto', '/rentals/loft/king-west', '/rentals/loft/monthly/toronto', '/rentals/loft/monthly/king-west')) = 4);
select test.ok('real listings are in the sitemap, samples are not', (select count(*) filter (where path = '/book/t-loft-2') = 1 and count(*) filter (where path like '/book/luxury-king-west-loft%') = 0 from app.sitemap_pages()));
select test.ok('a listing change queues IndexNow', (select count(*) from app.indexnow_queue where path = '/book/t-loft-3') >= 1);
select test.eq('no sample is ever queued', (select count(*) from app.indexnow_queue q join app.listing l on '/book/' || l.slug = q.path where l.is_sample), 0::bigint);
-- acceptance 3: turning a city off removes its pages without deleting data
select app.door(test.id('staff:Ada'), 'aal2', 'admin_do', 'city_set', '{"id":"toronto","active":false}');
select test.eq('city off: no place pages in the sitemap', (select count(*) from app.sitemap_pages() where path like '/rentals/%'), 0::bigint);
select test.eq('city off: the page is gone', app.seo_page('loft', null, 'toronto'), null::jsonb);
select test.ok('city off: the listings stay', (select count(*) from app.listing where city_id = 'toronto' and not is_sample) >= 4);
select app.door(test.id('staff:Ada'), 'aal2', 'admin_do', 'city_set', '{"id":"toronto","active":true}');
select test.ok('city on again: pages return', (select count(*) from app.sitemap_pages() where path like '/rentals/%') >= 4);
create temp table sig as select app.catalogue_signature() as a;
select app.door(test.id('staff:Ada'), 'aal2', 'admin_do', 'setting_set', '{"key":"samples_visible","value":true}');
select test.ok('the catalogue signature moves when the catalogue changes', (select a <> app.catalogue_signature() from sig));
select app.door(test.id('staff:Ada'), 'aal2', 'admin_do', 'setting_set', '{"key":"samples_visible","value":false}');
select test.eq('samples hidden by the setting', (select count(*) from jsonb_array_elements(app.catalogue()) e where (e ->> 'is_sample')::boolean), 0::bigint);
update app.setting set value = 'true' where key = 'samples_visible';
