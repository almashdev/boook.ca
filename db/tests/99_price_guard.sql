-- 0225: no other way to give a stay away by a typing mistake, and nothing refused that is not a cut (REQ-135).
set timezone to 'America/Toronto';
select test.suite('price guard');
select test.mk_staff('Pgsales', 'sales');
select test.mk_staff('Pgcare', 'guest_support');
select test.mk_staff('Pgadmin', 'admin');
create function pg_temp.door(who text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', 'staff_do', name, p) $$;
update app.setting set value = '30' where key = 'offer_discount_max_pct';
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, cleaning_fee_cents) values ('pg-1', 'property', 'Guard One', 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 8000);
create function pg_temp.ask(d integer) returns uuid language sql as $$ select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'pg-1', 'check_in', current_date + d, 'check_out', current_date + d + 3, 'guests', 1, 'name', 'Guard Guest', 'email', 'guard' || d || '@example.test')) ->> 'booking_id')::uuid $$;
create function pg_temp.line(k uuid, p_label text) returns text language sql as $$ select (n - 1) || ':' || (l ->> 'amount_cents') from app.offer o, jsonb_array_elements(o.quote -> 'lines') with ordinality z(l, n) where o.booking_id = k and o.status in ('sent', 'accepted') and l ->> 'label' like p_label || '%' order by n desc limit 1 $$;
create function pg_temp.nights(k uuid) returns integer language sql as $$ select (quote ->> 'nights_cents')::integer from app.offer where booking_id = k and status in ('sent', 'accepted') $$;
create function pg_temp.amount(who text, k uuid, p_label text, v text) returns text language sql as $$ select format('select pg_temp.door(%L, ''price_change'', %L::jsonb)', who, jsonb_build_object('id', k, 'op', 'amount', 'line', pg_temp.line(k, p_label), 'amount', v)) $$;
create function pg_temp.add(who text, k uuid, p_label text, v text, p_less boolean) returns text language sql as $$ select format('select pg_temp.door(%L, ''price_change'', %L::jsonb)', who, jsonb_build_object('id', k, 'op', 'add', 'label', p_label, 'amount', v, 'less', p_less)) $$;

-- an open offer: three nights at 100, a cleaning fee of 80
create temp table G as select pg_temp.ask(50) as id;
select pg_temp.door('Pgsales', 'offer_send', jsonb_build_object('id', (select id from G)));
select test.throws('a line typed at 3 instead of 300 needs an Admin', pg_temp.amount('Pgsales', (select id from G), '3 nights', '3'), 'needs an Admin');
do $$ begin execute pg_temp.amount('Pgsales', (select id from G), '3 nights', '250'); end $$;
select test.eq('a smaller cut on the line is fine', pg_temp.nights((select id from G)), 25000);
select test.throws('a discount on top counts with it', pg_temp.add('Pgsales', (select id from G), 'Friend', '45', true), 'needs an Admin');
do $$ begin execute pg_temp.add('Pgsales', (select id from G), 'Friend', '20', true); execute pg_temp.add('Pgsales', (select id from G), 'Friend', '20', true); end $$;
select test.eq('two lines with one name are two lines', pg_temp.nights((select id from G)), 21000);
select test.throws('small ones add up to the same limit', pg_temp.add('Pgsales', (select id from G), 'Friend', '1', true), 'needs an Admin');
do $$ begin execute pg_temp.add('Pgsales', (select id from G), 'Late arrival', '500', false); end $$;
select test.throws('an added charge gives no more room', pg_temp.add('Pgsales', (select id from G), 'Friend', '1', true), 'needs an Admin');
select pg_temp.door('Pgsales', 'price_change', jsonb_build_object('id', (select id from G), 'op', 'remove', 'line', pg_temp.line((select id from G), 'Late arrival')));
select test.eq('the charge comes off again, it is no cut', pg_temp.nights((select id from G)), 21000);
select pg_temp.door('Pgsales', 'price_change', jsonb_build_object('id', (select id from G), 'op', 'remove', 'line', pg_temp.line((select id from G), 'Friend')));
select test.eq('so does a discount', pg_temp.nights((select id from G)), 23000);
do $$ begin execute pg_temp.amount('Pgadmin', (select id from G), '3 nights', '150'); end $$;
select test.eq('an Admin may', pg_temp.nights((select id from G)), 13000);
do $$ begin execute pg_temp.amount('Pgsales', (select id from G), '3 nights', '200'); end $$;
select test.eq('making it dearer again needs nobody', pg_temp.nights((select id from G)), 18000);

-- amounts as people type them
create temp table H as select pg_temp.ask(60) as id;
select test.throws('words are not an amount', format('select pg_temp.door(''Pgsales'', ''offer_send'', %L::jsonb)', jsonb_build_object('id', (select id from H), 'discount', 'fifty')), 'Type the amount in dollars');
select test.throws('12,50 could be two amounts', format('select pg_temp.door(''Pgsales'', ''offer_send'', %L::jsonb)', jsonb_build_object('id', (select id from H), 'discount', '12,50')), 'Type the amount in dollars');
select test.throws('1,200 is read as 1200', format('select pg_temp.door(''Pgsales'', ''offer_send'', %L::jsonb)', jsonb_build_object('id', (select id from H), 'discount', '1,200')), 'more than the nights cost');
select test.eq('typed amounts', (select array_agg(app.typed_cents(x)) from unnest(array['$1,200.50', '50', '0.5', '', '-5']) x), array[120050, 5000, 50, null, -500]);

-- signed and not paid: a price of zero would confirm the stay at once
select pg_temp.door('Pgsales', 'offer_send', jsonb_build_object('id', (select id from H), 'discount', '$10'));
update app.offer set status = 'accepted', accepted_at = now() where booking_id = (select id from H) and status = 'sent';
update app.booking set status = 'accepted', signed_at = now() where id = (select id from H);
select test.throws('a signed stay that is not paid is checked too', pg_temp.amount('Pgcare', (select id from H), '3 nights', '10'), 'needs an Admin');
select test.eq('and is not confirmed', (select status from app.booking where id = (select id from H)), 'accepted');

-- extra nights: 5000 typed for 50 gave them for free
update app.booking set status = 'confirmed' where id = (select id from H);
create temp table X as select null::uuid as id;
update X set id = (select gen_random_uuid());
insert into app.stay_ask (id, booking_id, kind, want_date, status) select (select id from X), k.id, 'extend', k.check_out + 2, 'asked' from app.booking k where k.id = (select id from H);
create function pg_temp.yes(who text, v text) returns text language sql as $$ select format('select pg_temp.door(%L, ''stay_ask'', %L::jsonb)', who, jsonb_build_object('ask_id', (select id from X), 'action', 'approve', 'amount', v)) $$;
select test.throws('more than the extra nights is refused', pg_temp.yes('Pgcare', '5000'), 'more than the nights cost');
select test.throws('a large cut needs an Admin', pg_temp.yes('Pgcare', '150'), 'needs an Admin');
do $$ begin execute pg_temp.yes('Pgcare', '50'); end $$;
select test.eq('a usual one goes out', (select status || ':' || (quote ->> 'nights_cents') from app.stay_ask where id = (select id from X)), 'approved:15000');
