-- REQ-112 the Live map (0125): Admin, Sales and Guest support read it, leads and stays stand at a town, nothing personal is in the
-- answer, a visit tells the Visitors page and no other, and old visits go.
select test.suite('live map');
insert into app.staff (id, email, name, role) values
  ('00000000-0000-4000-8000-000001110001', 'lm-sales@example.test', 'Lou Sales', 'sales'),
  ('00000000-0000-4000-8000-000001110002', 'lm-guest@example.test', 'Gia Guest', 'guest_support'),
  ('00000000-0000-4000-8000-000001110003', 'lm-finance@example.test', 'Fin Ance', 'finance');
create function pg_temp.map(p_staff text, p_aal text default 'aal2') returns jsonb language sql as $$ select app.live_map(jsonb_build_object('by', '00000000-0000-4000-8000-00000111000' || p_staff, 'aal', p_aal)) $$;
create function pg_temp.pin(p_id text) returns jsonb language sql as $$ select x from jsonb_array_elements(pg_temp.map('1') -> 'pins') x where x ->> 'id' = p_id $$;
create temp table lm as select app.live_state() as state, app.live_visitors() as visits;

select test.eq('a visit is kept', app.visit_seen('{"event":"page","session":"lm-session-0001","visitor":"lm-day-key-0001","path":"/book?x=1","source":"google","device":"phone","country":"CA","region":"QC","city":"Montréal","lat":"45.5088","lng":"-73.5878"}'), true);
select test.eq('its place is rounded and its page has no query', (select path || ' ' || lat || ' ' || lng || ' ' || city from app.visit_live where visitor = 'lm-day-key-0001'), '/book 45.51 -73.59 Montréal');
select test.ok('the Visitors page is told', app.live_visitors() > (select visits from lm));
select test.eq('the other pages are not', app.live_state(), (select state from lm));
select test.eq('a visit with no place counts', app.visit_seen('{"event":"page","session":"lm-session-0002","visitor":"lm-day-key-0002","path":"/"}'), true);
select test.ok('it is one of the unplaced', (pg_temp.map('1') ->> 'unplaced')::integer >= 1);

insert into app.customer (id, email, name, kind) values ('00000000-0000-4000-8000-000001110011', 'lm-mona@example.test', 'Mona Mapp', 'guest');
insert into app.listing (id, slug, category, title, location_label, market, price_cents, price_unit, property_type, exact_address, max_guests) values
  ('00000000-0000-4000-8000-000001110021', 'lm-loft', 'property', 'Lake Loft', 'Port Credit Marina, Mississauga', 'GTA', 20000, 'night', 'loft', '1 Test Street', 4),
  ('00000000-0000-4000-8000-000001110022', 'lm-far', 'property', 'Far Loft', 'Test Beach', 'USA', 20000, 'night', 'loft', '2 Test Street', 4);
insert into app.booking (id, listing_id, customer_id, check_in, check_out, status) values
  ('00000000-0000-4000-8000-000001110031', '00000000-0000-4000-8000-000001110021', '00000000-0000-4000-8000-000001110011', '2031-03-01', '2031-03-04', 'requested'),
  ('00000000-0000-4000-8000-000001110032', '00000000-0000-4000-8000-000001110021', '00000000-0000-4000-8000-000001110011', '2031-04-01', '2031-04-04', 'confirmed'),
  ('00000000-0000-4000-8000-000001110033', '00000000-0000-4000-8000-000001110022', '00000000-0000-4000-8000-000001110011', '2031-04-01', '2031-04-04', 'requested'),
  ('00000000-0000-4000-8000-000001110034', '00000000-0000-4000-8000-000001110021', '00000000-0000-4000-8000-000001110011', '2031-05-01', '2031-05-04', 'declined');
insert into app.lead (id, name, email, form, visitor, booking_id) values
  ('00000000-0000-4000-8000-000001110041', 'Mona Mapp', 'lm-mona@example.test', 'contact', 'lm-day-key-0001', null),
  ('00000000-0000-4000-8000-000001110042', 'Mona Mapp', 'lm-mona@example.test', 'stay_request', 'lm-day-key-0002', '00000000-0000-4000-8000-000001110031');
select test.eq('a message stands where its visit came from, live, on its page', (select concat_ws('|', x ->> 'kind', x ->> 'title', x ->> 'city', x ->> 'live', x ->> 'path', x ->> 'href') from pg_temp.pin('lead:00000000-0000-4000-8000-000001110041') x), 'lead|A message|Montréal|true|/book|/staff/leads/00000000-0000-4000-8000-000001110041');
select test.eq('its visit is not drawn a second time', (select count(*) from jsonb_array_elements(pg_temp.map('1') -> 'pins') x where x ->> 'id' = 'visit:' || (select id from app.visit_live where visitor = 'lm-day-key-0001')), 0::bigint);
select test.eq('a request stands at the town of the place, with its visit', (select concat_ws('|', x ->> 'title', x ->> 'city', x ->> 'region', x ->> 'live') from pg_temp.pin('lead:00000000-0000-4000-8000-000001110031') x), 'Stay request: Lake Loft|Mississauga|ON|true');
select test.ok('its lead is the same pin, not a second one', pg_temp.pin('lead:00000000-0000-4000-8000-000001110042') is null);
select test.eq('a confirmed stay is a stay', (select concat_ws('|', x ->> 'title', x ->> 'href') from pg_temp.pin('order:00000000-0000-4000-8000-000001110032') x), 'Lake Loft|/staff/requests/00000000-0000-4000-8000-000001110032');
select test.eq('a place we cannot find is listed without a point', (select jsonb_typeof(pg_temp.pin('lead:00000000-0000-4000-8000-000001110033') -> 'lat')), 'null');
select test.ok('a declined request is not on the map', not pg_temp.map('1')::text ~ '000001110034');
select test.ok('no name, email, phone, address or key is in the map', pg_temp.map('1')::text !~* 'mona|example\.test|test street|lm-day-key|lm-session');

select test.eq('Guest support reads it', jsonb_typeof(pg_temp.map('2') -> 'pins'), 'array');
select test.throws('Finance does not', $$select pg_temp.map('3')$$, 'do not have access');
select test.throws('the map needs the second step', $$select pg_temp.map('1', 'aal1')$$, 'second step');
select test.eq('the hub reads the same map', jsonb_typeof(app.live_map_data() -> 'pins'), 'array');
-- who is here now (0200): the same people as the whole map, under the same ids, to the same staff only
create function pg_temp.now(p_staff text, p_aal text default 'aal2') returns jsonb language sql as $$ select app.live_map(jsonb_build_object('by', '00000000-0000-4000-8000-00000111000' || p_staff, 'aal', p_aal, 'part', 'now')) $$;
select test.eq('the small answer has the people and no lists', (select string_agg(k, ',' order by k) from jsonb_object_keys(pg_temp.now('1')) k), 'at,live_now,mark,now');
select test.eq('a person with a message stands under the pin of that message', (select x ->> 'path' from jsonb_array_elements(pg_temp.now('1') -> 'now') x where x ->> 'id' = 'lead:00000000-0000-4000-8000-000001110041'), '/book');
select test.ok('every person of it is on the whole map', not exists (select from jsonb_array_elements(pg_temp.now('1') -> 'now') x where x ->> 'lat' is not null and not exists (select from jsonb_array_elements(pg_temp.map('1') -> 'pins') y where y ->> 'id' = x ->> 'id')));
select test.eq('it counts the same people', pg_temp.now('1') -> 'live_now', pg_temp.map('1') -> 'live_now');
select test.ok('no name, email, phone, address or key is in it', pg_temp.now('1')::text !~* 'mona|example\.test|test street|lm-day-key|lm-session');
select test.eq('Guest support reads it too', jsonb_typeof(pg_temp.now('2') -> 'now'), 'array');
select test.throws('Finance does not read it', $$select pg_temp.now('3')$$, 'do not have access');
select test.throws('it needs the second step', $$select pg_temp.now('1', 'aal1')$$, 'second step');
create temp table lm_mark as select pg_temp.now('1') ->> 'mark' as mark;
select test.eq('the mark stands still while nothing came in', pg_temp.now('1') ->> 'mark', (select mark from lm_mark));
insert into app.lead (id, name, email, form) values ('00000000-0000-4000-8000-000001110043', 'Mona Mapp', 'lm-mona@example.test', 'contact');
select test.ok('a new lead moves the mark', pg_temp.now('1') ->> 'mark' <> (select mark from lm_mark));
select test.eq('a closed page leaves the map', app.visit_seen('{"event":"end","session":"lm-session-0001","visitor":"lm-day-key-0001"}'), true);
select test.eq('and the people who are here now', (select count(*) from jsonb_array_elements(pg_temp.now('1') -> 'now') x where x ->> 'id' = 'lead:00000000-0000-4000-8000-000001110041'), 0::bigint);
update app.visit_live set last_seen = now() - interval '9 days' where visitor = 'lm-day-key-0002';
select app.visit_live_purge();
select test.ok('the daily job takes visits older than 8 days', not exists (select 1 from app.visit_live where visitor = 'lm-day-key-0002') and exists (select 1 from app.visit_live where visitor = 'lm-day-key-0001'));

delete from app.visit_live where visitor like 'lm-day-key-%';
delete from app.lead where email = 'lm-mona@example.test';
delete from app.booking where customer_id = '00000000-0000-4000-8000-000001110011';
delete from app.listing where slug in ('lm-loft', 'lm-far');
delete from app.customer where email = 'lm-mona@example.test';
update app.staff set active = false where email like 'lm-%';
