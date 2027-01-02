-- 0174 (REQ-120): a phone belongs to the person signed in on it; the facts are references, times, counts and states; a card is
-- given once; a change is looked at on the next minute; access that ended leaves an empty view.
select test.suite('glance');
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Toronto')::date + n $$;
create function pg_temp.at(n integer, t text) returns timestamptz language sql as $$ select (pg_temp.d(n) + t::time) at time zone 'America/Toronto' $$;
create function pg_temp.sess(who text) returns text language sql as $$ select encode(sha256(convert_to('gl-' || who, 'UTF8')), 'hex') $$;
create function pg_temp.guest(who text, p jsonb default '{}') returns jsonb language sql as $$ select app.glance_open(pg_temp.sess(who), null, p) $$;
create function pg_temp.phone(c text) returns jsonb language sql as $$ select jsonb_build_object('token', repeat(c, 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32), 'draws', true) $$;
create function pg_temp.crew(s text, p jsonb default '{}') returns jsonb language sql as $$ select app.glance_open(null, test.id('staff:' || s), p || jsonb_build_object('session', 'gl-app-' || s)) $$;
create function pg_temp.due() returns text language sql as $$ select coalesce(string_agg(x ->> 'who', ',' order by x ->> 'who'), 'none') from jsonb_array_elements(app.glance_look(50)) x $$;
select test.mk_staff('gl_crew', 'crew'); select test.mk_staff('gl_crew2', 'crew'); select test.mk_staff('gl_sales', 'sales');
insert into app.customer (id, name, email) values (test.id('cust:gl1'), 'Gina Glance', 'gl-guest@example.test'), (test.id('cust:gl2'), 'Olga Owner', 'gl-owner@example.test'), (test.id('cust:gl3'), 'Zed Other', 'gl-other@example.test');
insert into app.customer_session (token_hash, customer_id, expires_at, via) select app.token_hash(pg_temp.sess(w)), test.id('cust:' || w), now() + interval '1 day', 'app' from unnest(array['gl1', 'gl2', 'gl3']) w;
insert into app.staff_app_session (token_hash, staff_id, sid, role, aal, sfa, mv, expires_at) select 'gl-app-' || w, test.id('staff:' || w), 'gl-sid-' || w, 'crew', 'aal2', 0, 1, now() + interval '1 hour' from unnest(array['gl_crew', 'gl_crew2', 'gl_sales']) w;
insert into app.owner (id, customer_id, status) values (test.id('owner:gl'), test.id('cust:gl2'), 'active');
insert into app.listing (id, slug, category, property_type, title, location_label, price_cents, price_unit, description, owner_id, exact_address, check_in_time) values
  (test.id('listing:gl'), 'gl-loft', 'property', 'condo', 'Glance loft', 'Queen West', 15000, 'night', repeat('A bright loft near the park. ', 4), test.id('owner:gl'), '12 Example Street', '15:00');
insert into app.booking (id, number, listing_id, customer_id, status, check_in, check_out, total_cents) values
  (test.id('book:gl1'), 'BK-970001', test.id('listing:gl'), test.id('cust:gl1'), 'confirmed', pg_temp.d(0), pg_temp.d(2), 34567),
  (test.id('book:gl2'), 'BK-970002', test.id('listing:gl'), test.id('cust:gl1'), 'offered', pg_temp.d(20), pg_temp.d(22), 34567);
insert into app.offer (booking_id, status, quote, total_cents, deposit_cents, token, expires_at, sent_at) values (test.id('book:gl2'), 'sent', '{}', 34567, 0, 'gl-offer-token', now() + interval '1 day', now());

update app.setting set value = 'true' where key = 'guest_id_required';
create temp table o as select pg_temp.guest('gl1', pg_temp.phone('g')) v;
select test.eq('a guest sees their own stays, the next first', (select string_agg(x ->> 'number', ',') from o, jsonb_array_elements(v -> 'facts' -> 'stays') x), 'BK-970001,BK-970002');
select test.eq('with the time of that place, in Toronto', (select (v -> 'facts' -> 'stays' -> 0 ->> 'in_at')::timestamptz from o), pg_temp.at(0, '15:00'));
select test.eq('the card of the day starts 7 hours before', (select (v -> 'facts' -> 'stays' -> 0 ->> 'in_from')::timestamptz from o), pg_temp.at(0, '08:00'));
select test.eq('and never before 08:00', app.glance_from(pg_temp.at(0, '11:00')), pg_temp.at(0, '08:00'));
select test.eq('the photo ID and the payment are open', (select (v -> 'facts' -> 'stays' -> 0 ->> 'photo_id') || (v -> 'facts' -> 'stays' -> 0 ->> 'pay') from o), 'truetrue');
select test.eq('a place with no photo of its own has none', (select v -> 'facts' -> 'stays' -> 0 -> 'pic' from o), 'null'::jsonb);
update app.listing set images = '["/api/photos/00000000-0000-4000-8000-000000000001"]' where id = test.id('listing:gl');
select test.eq('its public photo stands beside the stay', pg_temp.guest('gl1') -> 'facts' -> 'stays' -> 0 ->> 'pic', '/api/photos/00000000-0000-4000-8000-000000000001');
update app.listing set status = 'hidden' where id = test.id('listing:gl');
select test.eq('a place that is not on the site shows none', pg_temp.guest('gl1') -> 'facts' -> 'stays' -> 0 -> 'pic', 'null'::jsonb);
update app.listing set status = 'live', images = '["https://elsewhere.example/a.jpg"]' where id = test.id('listing:gl');
select test.eq('a picture from another site is not used', pg_temp.guest('gl1') -> 'facts' -> 'stays' -> 0 -> 'pic', 'null'::jsonb);
update app.listing set images = '["/api/photos/00000000-0000-4000-8000-000000000001"]' where id = test.id('listing:gl');
select test.ok('the offer has its end', (select v -> 'facts' -> 'stays' -> 1 ->> 'answer_by' is not null from o));
select test.ok('no name, place, address or amount is in the facts', (select (v -> 'facts')::text !~* 'gina|loft|street|queen|34567|example' from o));
insert into app.guest_id (booking_id, customer_id, status) values (test.id('book:gl1'), test.id('cust:gl1'), 'submitted');
select test.eq('an ID that was sent is not asked for again', pg_temp.guest('gl1') -> 'facts' -> 'stays' -> 0 ->> 'photo_id', 'false');
select test.eq('the phone is kept as the guest''s', (select who from app.glance_phone where token = repeat('g', 40)), 'guest:' || test.id('cust:gl1'));
select test.eq('another guest sees nothing of it, whoever the body names', app.glance_open(pg_temp.sess('gl3'), null, jsonb_build_object('who', 'guest:' || test.id('cust:gl1'))) -> 'facts' -> 'stays', '[]'::jsonb);
select test.throws('no session is nobody', $$select app.glance_open('nope', null, '{}')$$, 'Sign in');

create temp table w as select pg_temp.guest('gl2') -> 'facts' -> 'owner' v;
select test.eq('an owner sees the arrival, then the departure at their place', (select string_agg((x ->> 'kind') || ':' || (x ->> 'number'), ',') from w, jsonb_array_elements(v -> 'moves') x), 'in:BK-970001,out:BK-970001');
select test.eq('and that a bank account is needed', (select v ->> 'bank' from w), 'true');
select test.ok('with no name or amount', (select v::text !~* 'gina|loft|34567' from w));
select test.eq('an owner sees the photo of their own place', (select v -> 'moves' -> 0 ->> 'pic' from w), '/api/photos/00000000-0000-4000-8000-000000000001');
select test.eq('a guest who owns nothing has no owner part', pg_temp.guest('gl1') -> 'facts' -> 'owner', 'null'::jsonb);

-- the tick
select test.ok('the tick is handed the phone', pg_temp.due() like '%guest:' || test.id('cust:gl1') || '%');
select test.eq('and not again at once', pg_temp.due(), 'none');
update app.booking set status = 'checked_in', checked_in_at = now() where id = test.id('book:gl1');
select test.eq('checked in: that phone is looked at on the next minute', pg_temp.due(), 'guest:' || test.id('cust:gl1'));
select app.glance_result(jsonb_build_array(jsonb_build_object('token', repeat('g', 40), 'event', 'start', 'key', 'check_in:' || test.id('book:gl1'), 'hash', 'h', 'outcome', 'sent')));
select test.eq('the card is one the phone was given', pg_temp.guest('gl1', pg_temp.phone('g')) -> 'seen' ->> 0, 'check_in:' || test.id('book:gl1'));
select test.eq('another person cannot speak for this phone', app.glance_card_save(pg_temp.sess('gl3'), null, jsonb_build_object('token', repeat('g', 40), 'over', 'done')) ->> 'ok', 'false');
select app.glance_card_save(pg_temp.sess('gl1'), null, jsonb_build_object('token', repeat('g', 40), 'over', 'swiped'));
select test.eq('swiped away, it is over and stays on the list', (select ended from app.glance_card where token = repeat('g', 40)), 'swiped');

-- the crew
select test.ok('the stay has its turnover', exists (select from app.turnover where booking_id = test.id('book:gl1')));
update app.turnover set assignee_staff_id = test.id('staff:gl_crew') where booking_id = test.id('book:gl1');
create function pg_temp.jobs(s text) returns text language sql as $$ select coalesce(string_agg((x ->> 'number') || ':' || (x ->> 'status'), ','), 'none') from jsonb_array_elements(pg_temp.crew(s, pg_temp.phone(case s when 'gl_crew' then 'c' else 'd' end)) -> 'facts' -> 'turnovers') x where x ->> 'number' like 'BK-97%' $$;
select test.eq('a crew member sees their turnover', pg_temp.jobs('gl_crew'), 'BK-970001:open');
select test.eq('another crew member does not', pg_temp.jobs('gl_crew2'), 'none');
select test.eq('with the photo of the place', pg_temp.crew('gl_crew') -> 'facts' -> 'turnovers' -> 0 ->> 'pic', '/api/photos/00000000-0000-4000-8000-000000000001');
select pg_temp.due();
update app.turnover set status = 'started', started_at = now() where booking_id = test.id('book:gl1');
select test.eq('started: the crew phone is looked at', pg_temp.due(), 'staff:' || test.id('staff:gl_crew'));
select test.eq('and says so', pg_temp.jobs('gl_crew'), 'BK-970001:started');

-- the other staff: counts, no card
create temp table s as select pg_temp.crew('gl_sales', pg_temp.phone('s')) v;
select test.eq('sales see their day', (select v -> 'facts' ->> 'kind' from s), 'staff');
select test.ok('as titles and counts only', (select not exists (select from s, jsonb_array_elements(v -> 'facts' -> 'parts') p, jsonb_object_keys(p) k where k not in ('title', 'url', 'count')) ));
select test.ok('and their phone is never given a card', (select start_token is null from app.glance_phone where token = repeat('s', 40)));
-- a new part of the day needs its words in DAY_PARTS (src/features/mobile/glance-view.ts), or the widget leaves it out
select test.eq('the parts of the day are the ones the widget has words for', (select string_agg(m[1], '|' order by m[1]) from pg_proc p, regexp_matches(p.prosrc, 'select \d+(?: as n)?, ''([^'']+)''', 'g') m where p.oid = 'app.staff_day(uuid)'::regprocedure),
  (select string_agg(x, '|' order by x) from unnest(array['Arriving today', 'Leaving today', 'Turnovers today', 'Requests waiting for an answer', 'Offers that end today', 'Hottest leads', 'Tasks past their day', 'Money to collect', 'Deposit holds to settle', 'Repairs due', 'Supplies to reorder', 'Meetings today']) x));

select test.eq('an early time still has its card 2 hours before', app.glance_from(pg_temp.at(0, '07:00')), pg_temp.at(0, '05:00'));

-- a sign-in that ended: the phone is nobody's on the next minute, so its card goes, even when the app is never opened again
select pg_temp.guest('gl3', pg_temp.phone('e')); select pg_temp.due();
update app.customer_session set ended_at = now() where token_hash = app.token_hash(pg_temp.sess('gl3'));
select test.eq('signed out: the phone is looked at as nobody', pg_temp.due(), 'over:' || test.id('cust:gl3'));
select test.eq('and shows nothing', app.glance_facts('over:' || test.id('cust:gl3')) ->> 'kind', 'none');
update app.customer_session set ended_at = null where token_hash = app.token_hash(pg_temp.sess('gl3'));
select pg_temp.guest('gl3', pg_temp.phone('e'));
select test.eq('signed in again it is theirs', (select who from app.glance_phone where token = repeat('e', 40)), 'guest:' || test.id('cust:gl3'));
update app.staff_app_session set expires_at = now() - interval '1 minute' where token_hash = 'gl-app-gl_crew';
select test.ok('a staff sign-in that ran out: the same', pg_temp.due() like '%over:' || test.id('staff:gl_crew') || '%');

-- access that ended
update app.staff set active = false where id = test.id('staff:gl_crew');
select test.eq('a crew member who left has an empty view, so the card ends', app.glance_facts('staff:' || test.id('staff:gl_crew')) ->> 'kind', 'none');
select test.throws('and cannot open it again', $$select app.glance_open(null, test.id('staff:gl_crew'), '{}')$$, 'Sign in');
select pg_temp.guest('gl3', pg_temp.phone('z'));
select app.account_delete(pg_temp.sess('gl3'));
select test.eq('a deleted account takes its phone along', (select count(*) from app.glance_phone where token = repeat('z', 40)), 0::bigint);
select app.glance_phone_drop(null, repeat('g', 40));
select test.eq('a phone nobody is signed in on is forgotten, with its cards and sends', (select count(*) from app.glance_phone where token = repeat('g', 40)) + (select count(*) from app.glance_card where token = repeat('g', 40)) + (select count(*) from app.glance_send where token = repeat('g', 40)), 0::bigint);
