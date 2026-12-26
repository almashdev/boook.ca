-- 0223: a typed discount never sends a guest a free stay by mistake (REQ-135).
set timezone to 'America/Toronto';
select test.suite('discount limit');
select test.mk_staff('Discsales', 'sales');
select test.mk_staff('Discadmin', 'admin');
create function pg_temp.door(who text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', 'staff_do', name, p) $$;
update app.setting set value = '30' where key = 'offer_discount_max_pct';
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('disc-1', 'property', 'Discount One', 'Downtown', 'toronto', 10000, 'night', 'condo', 2);
create temp table D as select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'disc-1', 'check_in', current_date + 40, 'check_out', current_date + 43, 'guests', 1, 'name', 'Disc Guest', 'email', 'disc@example.test')) ->> 'booking_id')::uuid as id;
create function pg_temp.send(who text, d text) returns text language sql as $$ select format('select pg_temp.door(%L, ''offer_send'', %L::jsonb)', who, jsonb_build_object('id', (select id from D), 'discount', d)) $$;
select test.throws('more than the nights is refused', pg_temp.send('Discsales', '5000'), 'more than the nights cost');
select test.throws('for an Admin too', pg_temp.send('Discadmin', '5000'), 'more than the nights cost');
select test.throws('above the limit needs an Admin', pg_temp.send('Discsales', '100'), 'needs an Admin');
select test.eq('nothing was sent', (select count(*) from app.offer where booking_id = (select id from D)), 0::bigint);
select pg_temp.door('Discsales', 'offer_send', jsonb_build_object('id', (select id from D), 'discount', '60'));
select test.eq('a usual discount goes out', (select count(*) from app.offer where booking_id = (select id from D) and status = 'sent'), 1::bigint);
select test.throws('one more on top counts with it', format('select pg_temp.door(''Discsales'', ''price_change'', %L::jsonb)', jsonb_build_object('id', (select id from D), 'op', 'add', 'less', 'true', 'label', 'More', 'amount', '60')), 'needs an Admin');
select pg_temp.door('Discadmin', 'price_change', jsonb_build_object('id', (select id from D), 'op', 'add', 'less', 'true', 'label', 'More', 'amount', '60'));
select test.eq('an Admin may', (select (quote ->> 'nights_cents')::integer from app.offer where booking_id = (select id from D) and status = 'sent'), 18000);
