select test.suite('full pages');
-- REQ-122: what an owner states, how full a page is, how a business answers, and a request that keeps to the page
insert into app.customer (kind, name, email) values ('guest', 'Page Owner', 'owner@pages.example.test');
create temp table s (k text);
create temp table own as select id from app.customer where email = 'owner@pages.example.test';
insert into app.supply_business (source, slug, name, style, kinds, region, town, town_slug, lat, lng, customer_id, claimed_at) select 'posted', 'page-cabins', 'Page Cabins', 'owner', '{stay}', 'ON', 'Kenora', 'kenora', 49.77, -94.49, id, now() from own;
insert into app.supply_business (source, slug, name, style, kinds, region, town, town_slug, lat, lng, website, offers, facts) values ('overture', 'map-boats', 'Map Boats', 'boat_rental', '{boat}', 'ON', 'Kenora', 'kenora', 49.77, -94.49, 'https://map.example.test/', '{pontoon}', '{"since":1990}');
insert into app.supply_item (business_id, kind, title, price_cents, price_unit, price_url, price_seen_at) select id, 'boat', 'Map Boats', 20000, 'day', 'https://map.example.test/rates', now() from app.supply_business where slug = 'map-boats';
do $$ declare t text := repeat('ab', 32); begin insert into app.customer_session (token_hash, customer_id, expires_at, via) select app.token_hash(t), id, now() + interval '1 day', 'web' from own; insert into s values (t); end $$;
create function pg_temp.save(p jsonb) returns uuid language sql as $$ select (app.supply_item_save((select k from s), p || jsonb_build_object('business_id', (select id from app.supply_business where slug = 'page-cabins'))) ->> 'id')::uuid $$;
-- details: the same keys a website gives
select test.eq('details become facts', app.supply_details('{"checkin":"15:00","checkout":"11:00","min":"2","season_from":"5","season_to":"10","rules":" No parties. "}', 'stay'), '{"checkin":"15:00","checkout":"11:00","min_nights":2,"season":{"from":5,"to":10},"rules":"No parties."}'::jsonb);
select test.eq('a boat has hours, no check-in; January to December is all year', app.supply_details('{"checkin":"15:00","min":"4","season_from":"1","season_to":"12"}', 'boat'), '{"min_hours":4,"year_round":true}'::jsonb);
select test.eq('nothing typed is nothing stated', app.supply_details('{"checkin":"","min":"","season_from":"","season_to":"","rules":"  "}', 'stay'), '{}'::jsonb);
select test.throws('half a season is asked again', $$select app.supply_details('{"season_from":"5","season_to":""}', 'stay')$$, 'first and the last month');
select test.throws('a time that is not one', $$select app.supply_details('{"checkin":"25:00"}', 'stay')$$, 'times from the list');
select test.throws('a shortest stay that is not a number', $$select app.supply_details('{"min":"two"}', 'stay')$$, 'number of nights');
select test.eq('May to October: a night in October is in, the first of November is out, over the new year works, no season is open',
  (select array_agg(app.supply_in_season(d::jsonb, f::date, l::date) order by n) from (values (1, '{"season":{"from":5,"to":10}}', '2027-10-28', '2027-10-31'), (2, '{"season":{"from":5,"to":10}}', '2027-10-30', '2027-11-01'), (3, '{"season":{"from":11,"to":3}}', '2027-12-30', '2028-01-02'), (4, '{"season":{"from":11,"to":3}}', '2027-03-31', '2027-04-01'), (5, '{}', '2027-01-01', '2027-02-01')) x (n, d, f, l)), array[true, false, true, false, true]);
-- a page from empty to full
create temp table it as select pg_temp.save('{"title":"Lake cabin","kind":"stay","single":true}') id;
create function pg_temp.full() returns jsonb language sql as $$ select app.supply_complete(i, b) from app.supply_item i join app.supply_business b on b.id = i.business_id where i.id = (select id from it) $$;
select test.eq('an empty listing says all that is missing, photos first', pg_temp.full(), '{"pct":0,"missing":["photos","price","description","capacity","times","rules","about"]}'::jsonb);
select pg_temp.save(jsonb_build_object('id', (select id from it), 'title', 'Lake cabin', 'description', repeat('A cabin by the lake. ', 4), 'price_cents', 18000, 'price_unit', 'night', 'capacity', 4, 'single', true, 'details', '{"checkin":"15:00","checkout":"11:00","min":"2","rules":"No parties."}'::jsonb));
select test.eq('its owner filled most of it', pg_temp.full(), '{"pct":71,"missing":["photos","about"]}'::jsonb);
select pg_temp.save(jsonb_build_object('id', (select id from it), 'title', 'Lake cabin two', 'description', repeat('A cabin by the lake. ', 4), 'price_cents', 18000, 'price_unit', 'night', 'capacity', 4, 'single', true));
select test.eq('a save that does not send the details keeps them', (select details ->> 'rules' from app.supply_item where id = (select id from it)), 'No parties.');
select app.supply_photo_add((select k from s), jsonb_build_object('item_id', (select id from it), 'key', 'supply/p/' || n || '.jpg', 'content_type', 'image/jpeg', 'bytes', 10)) from generate_series(1, 3) n;
update app.supply_business set about = 'We are two people who rent a cabin by the lake.' where slug = 'page-cabins';
select test.eq('three photos and a few words make it full', pg_temp.full(), '{"pct":100,"missing":[]}'::jsonb);
select test.eq('the owner reads it on the desk', (select x #>> '{complete,pct}' from jsonb_path_query(app.supply_mine((select k from s)), '$.businesses[*].items[*]') x where x ->> 'id' = (select id::text from it)), '100');
-- the public page
update app.supply_item set status = 'live' where id = (select id from it);
select test.ok('it shows the owner''s price with its day, the rules and a calendar that is kept', app.supply_page('page-cabins') @> '{"claimed":true,"answers":null,"items":[{"calendar":true,"from_site":false,"details":{"rules":"No parties.","min_nights":2}}]}' and app.supply_page('page-cabins') #>> '{items,0,price_seen_at}' is not null and app.supply_page('page-cabins') ->> 'since' is not null);
select test.ok('of a business from the map we do not know the free days', app.supply_page('map-boats') @> '{"claimed":false,"claimed_at":null,"items":[{"calendar":false,"from_site":true,"taken":[]}]}');
select test.ok('no name, email or phone of the owner', app.supply_page('page-cabins')::text !~ 'Page Owner|owner@pages');
-- a request keeps to what the page says
create function pg_temp.ask(p_from integer, p_to integer, p_guests integer) returns uuid language sql as $$ select (app.supply_request_new(jsonb_build_object('item_id', (select id from it), 'from', current_date + p_from, 'to', current_date + p_to, 'guests', p_guests, 'phone', '+15555550177', 'name', 'Vera Visitor', 'email', 'vera@pages.example.test'), 'pages') ->> 'ask_id')::uuid $$;
select test.throws('one night is too short', $$select pg_temp.ask(30, 31, 2)$$, 'shortest stay here is 2 nights');
update app.supply_item set details = details || jsonb_build_object('season', jsonb_build_object('from', extract(month from current_date + 120), 'to', extract(month from current_date + 120))) where id = (select id from it);
select test.throws('a month they are closed', $$select pg_temp.ask(30, 33, 2)$$, 'closed on some of these days');
update app.supply_item set details = details - 'season' where id = (select id from it);
select test.throws('five people are too many', $$select pg_temp.ask(30, 32, 5)$$, 'up to 4 people');
update app.supply_item set single = false where id = (select id from it);
select test.ok('one of several, with no day closed: we do not know its free days', app.supply_page('page-cabins') @> '{"items":[{"calendar":false}]}');
select app.supply_hold_add((select k from s), (select id from it), current_date + 40, current_date + 41);
select test.ok('once its owner closes days, the calendar is kept', app.supply_page('page-cabins') @> '{"items":[{"calendar":true}]}');
select test.throws('and a closed day cannot be asked for', $$select pg_temp.ask(39, 42, 2)$$, 'dates are taken');
-- how it answers
create temp table a as select pg_temp.ask(50 + 3 * n, 52 + 3 * n, 2) id, n from generate_series(1, 3) n;
update app.supply_ask set asked_at = now() - interval '1 hour' * (select 2 * n from a where a.id = supply_ask.id) where id in (select id from a);
select app.supply_answer((select k from s), id, false, null) from a where n < 3;
select test.eq('two answers say nothing yet', app.supply_page('page-cabins') -> 'answers', 'null'::jsonb);
select app.supply_answer((select k from s), id, true, null) from a where n = 3;
select test.eq('three give the middle time', app.supply_page('page-cabins') -> 'answers', '{"n":3,"hours":4}'::jsonb);
select test.ok('our own listing says since when, and if it has an owner, never who', (select app.listing_page(slug) ?& array['since', 'has_owner', 'taken'] from app.listing where status = 'live' and not is_sample limit 1) is not false);
