-- 0100: one rule for taken nights, the next open dates, saved places on an account, and the "tell me when these dates open" alerts.
select test.suite('saved places and open dates');
create function pg_temp.d(n integer) returns date language sql as $$ select current_date + n $$;
create function pg_temp.w(l text, a integer, b integer, e text) returns jsonb language sql as $$ select jsonb_build_object('listing', l, 'check_in', pg_temp.d(a), 'check_out', pg_temp.d(b), 'email', e) $$;
select test.mk_staff('sv_adm', 'admin');
insert into app.customer (id, name, email) values (test.id('cust:sv1'), 'Sara Saves', 'sv-one@example.test'), (test.id('cust:sv2'), 'Tom Takes', 'sv-two@example.test');
insert into app.customer_session (customer_id, token_hash, expires_at) values (test.id('cust:sv1'), app.token_hash(repeat('a', 64)), now() + interval '1 day');
insert into app.listing (id, slug, category, property_type, title, location_label, price_cents, price_unit, description, min_nights) values
  (test.id('listing:sv'), 'sv-open-loft', 'property', 'condo', 'Open loft', 'Queen West', 15000, 'night', repeat('A bright loft near the park. ', 4), 1),
  (test.id('listing:sv2'), 'sv-long-loft', 'property', 'condo', 'Long loft', 'Queen West', 15000, 'night', repeat('A bright loft near the park. ', 4), 5);
insert into app.booking (id, listing_id, customer_id, status, check_in, check_out) values (test.id('book:sv'), test.id('listing:sv'), test.id('cust:sv2'), 'confirmed', pg_temp.d(10), pg_temp.d(13));
insert into app.calendar_block (id, listing_id, start_date, end_date) values (test.id('block:sv'), test.id('listing:sv'), pg_temp.d(13), pg_temp.d(15));
-- the date filter
select test.ok('a place with a taken night is out of the date filter', app.taken_slugs(pg_temp.d(12), pg_temp.d(14)) ? 'sv-open-loft');
select test.ok('the check-out day is free', not app.taken_slugs(pg_temp.d(15), pg_temp.d(17)) ? 'sv-open-loft');
select test.ok('a stay shorter than the minimum is out', app.taken_slugs(pg_temp.d(15), pg_temp.d(17)) ? 'sv-long-loft');
select test.throws('dates the wrong way round are refused', $$select app.taken_slugs(current_date + 5, current_date + 5)$$, 'pick your dates');
-- the next open dates
select test.eq('the nearest free stays of the same length, in date order', app.next_open_dates('sv-open-loft', pg_temp.d(10), pg_temp.d(13)),
  jsonb_build_array(jsonb_build_object('from', pg_temp.d(4), 'to', pg_temp.d(7)), jsonb_build_object('from', pg_temp.d(7), 'to', pg_temp.d(10)), jsonb_build_object('from', pg_temp.d(15), 'to', pg_temp.d(18))));
select test.ok('no suggestion touches a taken night', not exists (select from jsonb_array_elements(app.next_open_dates('sv-open-loft', pg_temp.d(11), pg_temp.d(12))) o, app.listing_taken(test.id('listing:sv')) t where t.f < (o ->> 'to')::date and (o ->> 'from')::date < t.t));
select test.ok('a suggestion is never shorter than the minimum stay', (select bool_and((o ->> 'to')::date - (o ->> 'from')::date = 5) from jsonb_array_elements(app.next_open_dates('sv-long-loft', pg_temp.d(3), pg_temp.d(4))) o));
select test.eq('an unknown place has none', app.next_open_dates('nope', pg_temp.d(3), pg_temp.d(4)), '[]'::jsonb);
-- saved places
select test.eq('two places saved', jsonb_array_length(app.account_saved_set(repeat('a', 64), '{"add":["sv-open-loft","sv-long-loft","not-a-place"]}')), 2);
select test.eq('saving again changes nothing', jsonb_array_length(app.account_saved_set(repeat('a', 64), '{"add":["sv-open-loft"]}')), 2);
select test.eq('one removed', app.account_saved_set(repeat('a', 64), '{"remove":["sv-long-loft"]}'), '["sv-open-loft"]'::jsonb);
select test.throws('a visitor has no account list', $$select app.account_saved_set(repeat('b', 64), '{"add":["sv-open-loft"]}')$$, 'Sign in');
select test.eq('and reads an empty one', app.account_saved(repeat('b', 64)), '[]'::jsonb);
-- the alerts
select test.throws('open dates need no alert', format('select app.date_watch_add(%L, %L)', pg_temp.w('sv-open-loft', 20, 22, 'ana@example.test'), 'k1'), 'open now');
select test.throws('a bad address is refused', format('select app.date_watch_add(%L, %L)', pg_temp.w('sv-open-loft', 11, 14, 'nope'), 'k1'), 'does not look right');
select test.lives('a visitor waits for taken dates', format('select app.date_watch_add(%L, %L)', pg_temp.w('sv-open-loft', 11, 14, 'Ana@example.test'), 'k1'));
select test.lives('asking twice keeps one wait', format('select app.date_watch_add(%L, %L)', pg_temp.w('sv-open-loft', 11, 14, 'ana@example.test'), 'k1'));
select test.lives('a guest with an account waits too', format('select app.date_watch_add(%L, %L, %L)', pg_temp.w('sv-open-loft', 11, 12, 'sv-one@example.test'), 'k1', repeat('a', 64)));
select test.eq('staff see how many wait', (select (r ->> 'waiting')::integer from jsonb_array_elements(app.door(test.id('staff:sv_adm'), 'aal2', 'staff_read', 'listings', '{}')) r where r ->> 'slug' = 'sv-open-loft'), 2);
select test.eq('and which dates, with no address', app.door(test.id('staff:sv_adm'), 'aal2', 'admin_read', 'listing', jsonb_build_object('id', test.id('listing:sv'))) -> 'waits' -> 1, jsonb_build_object('check_in', pg_temp.d(11), 'check_out', pg_temp.d(14), 'people', 1));
select test.eq('nothing goes out while the nights are taken', app.date_watch_due(), '[]'::jsonb);
update app.booking set status = 'cancelled' where id = test.id('book:sv');
create temp table due as select app.date_watch_due() as r;
select test.eq('a cancelled stay frees one wait; the block still holds the other', (select jsonb_agg(x ->> 'email') from due, jsonb_array_elements(r) x), '["sv-one@example.test"]'::jsonb);
select test.eq('the account gets the update as well', (select count(*) from app.notice where customer_id = test.id('cust:sv1') and code = 'dates_open' and emailed), 1::bigint);
delete from app.calendar_block where id = test.id('block:sv');
select test.eq('the block removed: the visitor is told', (select jsonb_agg(x ->> 'email') from jsonb_array_elements(app.date_watch_due()) x), '["ana@example.test"]'::jsonb);
select test.eq('and only once', app.date_watch_due(), '[]'::jsonb);
-- one click stops every wait of that address
insert into app.calendar_block (listing_id, start_date, end_date) values (test.id('listing:sv'), pg_temp.d(30), pg_temp.d(40));
select app.date_watch_add(pg_temp.w('sv-open-loft', 31, 33, 'ana@example.test'), 'k2'), app.date_watch_add(pg_temp.w('sv-open-loft', 34, 36, 'ana@example.test'), 'k2');
select test.ok('the link works', app.date_watch_stop((select token from app.date_watch where email = 'ana@example.test' and status = 'sent')));
select test.eq('every wait of that address stops', (select count(*) from app.date_watch where email = 'ana@example.test' and status = 'waiting'), 0::bigint);
select test.eq('an unknown link does nothing', app.date_watch_stop('nope'), false);
-- the limit
select test.throws('many alerts from one address are refused', $$select app.date_watch_add(pg_temp.w('sv-open-loft', 31, 33, 'x' || n || '@example.test'), 'k3') from generate_series(1, 11) n$$, 'many alerts');
-- a wait whose check-in passed closes
insert into app.date_watch (listing_id, email, check_in, check_out) values (test.id('listing:sv'), 'past@example.test', pg_temp.d(-2), pg_temp.d(2));
select app.date_watch_due();
select test.eq('a passed wait closes', (select status from app.date_watch where email = 'past@example.test'), 'past');
-- the tax lines of a price read as a person writes them
select test.eq('a tax rate has no stray marks', (select string_agg(l ->> 'label', '|') from jsonb_array_elements(app.quote_public('sv-open-loft', pg_temp.d(60), pg_temp.d(62), 1) -> 'lines') l where l ->> 'label' ~ '[#]|\.0+%'), null);
