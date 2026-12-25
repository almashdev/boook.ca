select test.suite('one list');
insert into app.supply_business (id, slug, name, source, source_id, kinds, style, status, region, town, town_slug, lat, lng, offers, facts) values
  ('00000000-0000-4000-8000-000000006901', 'bw-motel', 'Browse Motel', 'overture', 'bw-1', '{stay}', 'motel', 'listed', 'NU', 'Iqaluit', 'iqaluit', 63.75, -68.52, '{wifi}', '{"min_nights": 2}'),
  ('00000000-0000-4000-8000-000000006902', 'bw-cottages', 'Browse Cottages', 'overture', 'bw-2', '{stay}', 'vacation_rental', 'listed', 'NU', 'Iqaluit', 'iqaluit', 63.75, -68.52, '{wifi,hot_tub}', '{"homes": ["cottage", "condo"], "bedrooms": {"from": 1, "to": 3}, "season": {"from": 6, "to": 8}}'),
  ('00000000-0000-4000-8000-000000006903', 'bw-boats', 'Browse Boats', 'overture', 'bw-3', '{boat}', 'boat_rental', 'listed', 'NU', 'Arviat', 'arviat', 61.1, -94.06, '{pontoon}', '{"max_people": 8}'),
  ('00000000-0000-4000-8000-000000006904', 'bw-hidden', 'Browse Hidden', 'overture', 'bw-4', '{stay}', 'motel', 'held', 'NU', 'Arviat', 'arviat', null, null, '{}', '{}');
insert into app.supply_item (id, business_id, kind, title, price_cents, price_unit) values
  ('00000000-0000-4000-8000-000000006911', '00000000-0000-4000-8000-000000006901', 'stay', 'Browse Motel', 9000, 'night'),
  ('00000000-0000-4000-8000-000000006912', '00000000-0000-4000-8000-000000006902', 'stay', 'Browse Cottages', null, null),
  ('00000000-0000-4000-8000-000000006913', '00000000-0000-4000-8000-000000006903', 'boat', 'Browse Boats', 5000, 'hour'),
  ('00000000-0000-4000-8000-000000006914', '00000000-0000-4000-8000-000000006904', 'stay', 'Browse Hidden', 100, 'night');
create temp table bw (k text primary key, extra jsonb);
insert into bw values ('x', '[{"id":"bw-car","kind":"car","title":"Browse Sedan","region":"NU","town":"Iqaluit","price_cents":8000,"homes":["sedan"],"guests":5,"has":["automatic"],"photo":true},
  {"id":"bw-own","kind":"stay","title":"Browse Loft","region":"NU","town":"Iqaluit","price_cents":20000,"homes":["loft"],"beds":2,"guests":4,"has":["wifi"],"photo":true,"first":true}]');
create function pg_temp.bw(p jsonb) returns jsonb language sql as $$ select app.browse(jsonb_build_object('extra', (select extra from bw), 'region', 'NU') || p) $$;
-- the titles found, in order
create function pg_temp.bt(p jsonb) returns text language sql as $$ select string_agg(coalesce(e ->> 'x', e #>> '{c,title}'), ', ' order by n) from jsonb_array_elements(pg_temp.bw(p) -> 'items') with ordinality t(e, n) $$;

select test.eq('everything is in one list, mixed by kind, and a held business is not', pg_temp.bt('{}'), 'bw-car, bw-own, Browse Boats, Browse Cottages, Browse Motel');
select test.eq('the total and the count of each category', jsonb_build_array(pg_temp.bw('{}') -> 'total', pg_temp.bw('{}') -> 'type'), '[5, {"car": 1, "boat": 1, "stay": 3}]'::jsonb);
select test.eq('a category', pg_temp.bt('{"type":"boat"}'), 'Browse Boats');
select test.eq('a category still counts the others', pg_temp.bw('{"type":"boat"}') #> '{type,stay}', '3'::jsonb);
select test.eq('a town', pg_temp.bt('{"town":"arviat"}'), 'Browse Boats');
select test.eq('towns are offered with their counts', (select jsonb_agg(jsonb_build_array(t ->> 'slug', t -> 'n')) from jsonb_array_elements(pg_temp.bw('{}') -> 'towns') t), '[["arviat", 1], ["iqaluit", 4]]'::jsonb);
select test.eq('a type of place comes from its own site or from the map', pg_temp.bt('{"home":["condo","motel"]}'), 'Browse Cottages, Browse Motel');
select test.eq('two bedrooms or more', pg_temp.bt('{"beds":2}'), 'bw-own, Browse Cottages');
select test.eq('the motel never said its bedrooms: it is counted, not guessed', pg_temp.bw('{"beds":2}') #> '{untold,beds}', '1'::jsonb);
select test.eq('and shown only when asked', pg_temp.bt('{"beds":2,"open":["beds"]}'), 'bw-own, Browse Cottages, Browse Motel');
select test.eq('people', pg_temp.bt('{"guests":5}'), 'bw-car, Browse Boats');
select test.eq('a price range leaves out the ones without a price', pg_temp.bt('{"min":60,"max":90}'), 'bw-car, Browse Motel');
select test.eq('they are counted', pg_temp.bw('{"min":60,"max":90}') #> '{untold,price}', '1'::jsonb);
select test.eq('what it has: every choice must fit', pg_temp.bt('{"has":["wifi","hot_tub"]}'), 'Browse Cottages');
select test.eq('words in a name or a town', pg_temp.bt('{"q":"Arviat"}'), 'Browse Boats');
select test.eq('a photo', pg_temp.bt('{"photo":true}'), 'bw-car, bw-own');
select test.eq('low to high, no price last', pg_temp.bt('{"sort":"low"}'), 'Browse Boats, bw-car, Browse Motel, bw-own, Browse Cottages');
select test.eq('high to low, no price last', pg_temp.bt('{"sort":"high"}'), 'bw-own, Browse Motel, bw-car, Browse Boats, Browse Cottages');
select test.eq('pages do not overlap', pg_temp.bt('{"size":2,"page":1}') || ' | ' || pg_temp.bt('{"size":2,"page":2}') || ' | ' || pg_temp.bt('{"size":2,"page":3}'), 'bw-car, bw-own | Browse Boats, Browse Cottages | Browse Motel');
-- dates: closed months, the shortest stay and taken days leave the list
select test.eq('January: the cottages are closed', pg_temp.bt(jsonb_build_object('type', 'stay', 'from', (extract(year from current_date) + 1) || '-01-10', 'to', (extract(year from current_date) + 1) || '-01-13')), 'bw-own, Browse Motel');
select test.eq('one night is too short for the motel', pg_temp.bt(jsonb_build_object('type', 'stay', 'from', (extract(year from current_date) + 1) || '-07-10', 'to', (extract(year from current_date) + 1) || '-07-11')), 'bw-own, Browse Cottages');
insert into app.supply_hold (item_id, during) values ('00000000-0000-4000-8000-000000006913', daterange(current_date + 30, current_date + 33));
select test.eq('taken days', pg_temp.bw(jsonb_build_object('type', 'boat', 'from', current_date + 32, 'to', current_date + 32)) -> 'total', '0'::jsonb);
select test.eq('and says how many were left out', pg_temp.bw(jsonb_build_object('type', 'boat', 'from', current_date + 32, 'to', current_date + 32)) -> 'taken', '1'::jsonb);
select test.ok('no private field in a card', pg_temp.bw('{}')::text !~ 'contact_|source_id|customer_id');
select test.ok('only the server may call it', not has_function_privilege('anon', 'app.browse(jsonb)', 'execute') and not has_function_privilege('authenticated', 'app.browse(jsonb)', 'execute') and has_function_privilege('service_role', 'app.browse(jsonb)', 'execute'));
delete from app.supply_business where source_id like 'bw-%';
