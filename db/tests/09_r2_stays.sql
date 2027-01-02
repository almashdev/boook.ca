-- dates in these stays are Toronto days, as the site counts them (current_date follows the session time zone)
set timezone to 'America/Toronto';
select test.suite('r2 stays');
-- the R2 rules on their own: the R3 guest ID rule is tested in 10_r3_operations.sql
update app.setting set value = 'false' where key = 'guest_id_required';
select test.mk_staff('Gus', 'guest_support');
select test.mk_staff('Fay', 'finance');
select test.mk_staff('Opal', 'operations');
insert into app.area (id, city_id, name) values ('r2-hood', 'toronto', 'R2 Hood') on conflict do nothing;
insert into app.city (id, name, region) values ('r2-town', 'R2 Town', 'Ontario');
insert into app.listing (slug, category, title, location_label, city_id, price_cents, weekend_price_cents, cleaning_fee_cents, weekly_discount_pct, monthly_discount_pct, price_unit, property_type, max_guests, exact_address, access_code, access_notes, deposit_cents, house_rules, min_nights)
values ('r2-loft', 'property', 'R2 Loft', 'R2 Hood', 'toronto', 20000, 25000, 8000, 10, 20, 'night', 'loft', 4, '12 Private Row Unit 3', '4471#', 'Lockbox on the left of the door', 30000, 'Quiet after 10 pm.', 2),
       ('r2-town-loft', 'property', 'R2 Town Loft', 'Main Street', 'r2-town', 10000, null, 0, 0, 0, 'night', 'loft', 2, '1 Town Road', '9999', null, null, null, 1);
create temp table L as select id, slug from app.listing where slug like 'r2-%';
create function pg_temp.lid(s text) returns uuid language sql as $$ select id from L where slug = s $$;
-- a Monday far ahead, so weekend nights are known: Monday to Thursday is 3 weekday nights; Thursday to Monday has Friday and Saturday
create temp table D as select (date_trunc('week', current_date + 60))::date as mon;

-- ---------------------------------------------------------------- acceptance 3: tax lines to the cent, per configured city
create temp table q1 as select app.price_quote(pg_temp.lid('r2-loft'), (select mon from D), (select mon + 3 from D), 2) as q;
select test.eq('3 weekday nights', (select (q ->> 'nights_cents')::integer from q1), 60000);
select test.eq('cleaning fee is its own line', (select (l ->> 'amount_cents')::integer from q1, jsonb_array_elements(q -> 'lines') l where l ->> 'code' = 'cleaning'), 8000);
select test.eq('Toronto accommodation tax: 6% of the nights only', (select (l ->> 'amount_cents')::integer from q1, jsonb_array_elements(q -> 'lines') l where l ->> 'code' = 'tax_mat'), 3600);
select test.eq('HST: 13% of nights and fees', (select (l ->> 'amount_cents')::integer from q1, jsonb_array_elements(q -> 'lines') l where l ->> 'code' = 'tax_hst'), 8840);
select test.eq('the total is the sum of the lines', (select (q ->> 'total_cents')::integer from q1), (select sum((l ->> 'amount_cents')::integer)::integer from q1, jsonb_array_elements(q -> 'lines') l));
select test.eq('the total to the cent', (select (q ->> 'total_cents')::integer from q1), 80440);
select test.eq('the deposit is the listing''s own', (select (q ->> 'deposit_cents')::integer from q1), 30000);
create temp table q2 as select app.price_quote(pg_temp.lid('r2-loft'), (select mon + 3 from D), (select mon + 7 from D), 2) as q;
select test.eq('Thursday to Monday: 2 weekday and 2 weekend nights', (select (q ->> 'nights_cents')::integer from q2), 2 * 20000 + 2 * 25000);
create temp table q3 as select app.price_quote(pg_temp.lid('r2-loft'), (select mon from D), (select mon + 7 from D), 2) as q;
select test.eq('a week takes the weekly discount, rounded to the cent', (select (l ->> 'amount_cents')::integer from q3, jsonb_array_elements(q -> 'lines') l where l ->> 'code' = 'length_discount'), -15000);
create temp table q4 as select app.price_quote(pg_temp.lid('r2-loft'), (select mon from D), (select mon + 28 from D), 2) as q;
select test.eq('28 nights: the monthly discount', (select (l ->> 'amount_cents')::integer from q4, jsonb_array_elements(q -> 'lines') l where l ->> 'code' = 'length_discount'), -round((20 * 20000 + 8 * 25000) * 0.20)::integer);
select test.ok('28 nights: no accommodation tax (it applies up to 27 nights)', not exists (select from q4, jsonb_array_elements(q -> 'lines') l where l ->> 'code' = 'tax_mat'));
create temp table q5 as select app.price_quote(pg_temp.lid('r2-town-loft'), (select mon from D), (select mon + 3 from D), 2) as q;
select test.eq('a city with no accommodation tax: HST only', (select (q ->> 'tax_cents')::integer from q5), 3900);
select test.eq('and its total to the cent', (select (q ->> 'total_cents')::integer from q5), 33900);
insert into app.tax_rule (city_id, code, label, rate_bps, base, sort) values ('r2-town', 'mat', 'Town accommodation tax', 450, 'nights', 10), ('r2-town', 'hst', 'HST', 1500, 'all', 20);
create temp table q6 as select app.price_quote(pg_temp.lid('r2-town-loft'), (select mon from D), (select mon + 3 from D), 2) as q;
select test.eq('a city rule replaces the general one with the same code', (select (l ->> 'amount_cents')::integer from q6, jsonb_array_elements(q -> 'lines') l where l ->> 'code' = 'tax_hst'), 4500);
select test.eq('the city''s own accommodation tax to the cent', (select (l ->> 'amount_cents')::integer from q6, jsonb_array_elements(q -> 'lines') l where l ->> 'code' = 'tax_mat'), 1350);
update app.setting set value = '[{"within_days":90,"pct":-10}]' where key = 'lead_time_rules';
select test.eq('a lead time rule changes the nightly charge', (select (l ->> 'amount_cents')::integer from jsonb_array_elements(app.price_quote(pg_temp.lid('r2-loft'), (select mon from D), (select mon + 3 from D), 2) -> 'lines') l where l ->> 'code' = 'lead_time'), -6000);
update app.setting set value = '[]' where key = 'lead_time_rules';
select test.throws('the public quote enforces the minimum stay', format($$select app.quote_public('r2-loft', %L, %L, 2)$$, (select mon from D), (select mon + 1 from D)), '2 nights or more');
select test.ok('the public quote has no private field', app.quote_public('r2-loft', (select mon from D), (select mon + 3 from D), 2)::text !~ 'Private Row|\m4471\M|Lockbox');

-- ---------------------------------------------------------------- acceptance 1: request, one offer, sign, pay, confirmed
create temp table r as select app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'r2-loft', 'check_in', (select mon from D), 'check_out', (select mon + 3 from D), 'guests', 2, 'name', 'Greta Guest', 'email', 'greta@example.test', 'phone', '+14165550111'), 'visitor-r2-0001', 'rk-r2') as j;
create function pg_temp.bid() returns uuid language sql as $$ select (j ->> 'booking_id')::uuid from r $$;
select test.throws('sales cannot record money', format($$select app.door(%L, 'aal2', 'staff_do', 'payment_manual', '{"id":"%s","amount":"10","method":"cash"}')$$, test.id('staff:Sol'), pg_temp.bid()), 'role does not allow');
create temp table o1 as select app.door(test.id('staff:Gus'), 'aal2', 'staff_do', 'offer_send', jsonb_build_object('id', pg_temp.bid(), 'message', 'Welcome')) as j;
select test.eq('the offer total is the quote', (select total_cents from app.offer where booking_id = pg_temp.bid() and status = 'sent'), 80440);
select test.eq('the request is now offered', (select status from app.booking where id = pg_temp.bid()), 'offered');
create temp table o2 as select app.door(test.id('staff:Gus'), 'aal2', 'staff_do', 'offer_send', jsonb_build_object('id', pg_temp.bid(), 'discount', '50', 'discount_label', 'Welcome back')) as j;
select test.eq('one open offer per request: the new one replaces the old', (select count(*) from app.offer where booking_id = pg_temp.bid() and status = 'sent'), 1::bigint);
select test.eq('the old offer is superseded', (select count(*) from app.offer where booking_id = pg_temp.bid() and status = 'superseded'), 1::bigint);
select test.eq('a discount lowers the nights before tax', (select total_cents from app.offer where booking_id = pg_temp.bid() and status = 'sent'), 55000 + 8000 + 3300 + 8190);
select test.ok('the old offer link is not open any more and leads to the newest offer', (select v ->> 'status' = 'superseded' and v ->> 'next_token' = (select token from app.offer n where n.booking_id = o.booking_id and n.status = 'sent') from o1, lateral (select app.offer_view(j ->> 'offer_token') as v) x join app.offer o on true where o.token = j ->> 'offer_token'));
create function pg_temp.tok() returns text language sql as $$ select j ->> 'offer_token' from o2 $$;
select test.ok('the guest sees the offer and the agreement with the house rules', app.offer_view(pg_temp.tok()) ->> 'agreement' like '%Quiet after 10 pm.%' and app.offer_view(pg_temp.tok()) ->> 'agreement' like '%Greta Guest%');
select test.ok('the offer shows no address and no access code', app.offer_view(pg_temp.tok())::text !~ 'Private Row|\m4471\M|Lockbox');
select test.throws('paying before signing is refused', format($$select app.payment_start(%L)$$, pg_temp.tok()), 'Sign the agreement first');
select test.throws('signing needs the box ticked', format($$select app.offer_sign(%L, 'Greta Guest', false)$$, pg_temp.tok()), 'Tick the box');
select test.throws('signing needs a name', format($$select app.offer_sign(%L, 'G', true)$$, pg_temp.tok()), 'full name');
select test.throws('a typed name alone does not sign (REQ-186)', format($$select app.offer_sign(%L, 'Greta Guest', true)$$, pg_temp.tok()), 'Draw your signature');
select app.offer_sign(pg_temp.tok(), 'Greta Guest', true, 'ipkey', 'data:image/png;base64,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
select test.eq('the drawn signature is kept (REQ-186)', (select method from app.signature s join app.offer o on o.id = s.offer_id where o.token = pg_temp.tok()), 'drawn');
select test.eq('signed: the stay is accepted', (select status from app.booking where id = pg_temp.bid()), 'accepted');
select test.eq('the signed text is stored with its hash', (select document_sha256 from app.signature where booking_id = pg_temp.bid()), (select app.token_hash(document) from app.signature where booking_id = pg_temp.bid()));
select test.throws('a signed agreement cannot be changed', format($$update app.signature set signer_name = 'X' where booking_id = %L$$, pg_temp.bid()), 'cannot be changed');
select test.eq('signing twice is harmless', (app.offer_sign(pg_temp.tok(), 'Greta Guest', true) ->> 'already')::boolean, true);
-- acceptance 5: before payment the guest cannot read the address or the code
select test.eq('signed but not paid: no check-in details', app.checkin_details(pg_temp.bid()), null::jsonb);
create temp table pay as select app.payment_start(pg_temp.tok()) as j;
select test.eq('the pay step asks for the offer total', (select (j ->> 'amount_cents')::integer from pay), 74490);
select test.eq('asking twice reuses the pending payment', (select app.payment_start(pg_temp.tok()) ->> 'payment_id'), (select j ->> 'payment_id' from pay));
select app.payment_ref_set((select (j ->> 'payment_id')::uuid from pay), 'cs_test_1', 'fake');
create temp table ev as select app.payment_event(jsonb_build_object('event_id', 'evt_1', 'type', 'paid', 'provider_ref', 'cs_test_1', 'payment_intent', 'pi_1', 'customer', 'cus_1')) as j;
select test.eq('paid and signed: confirmed', (select status from app.booking where id = pg_temp.bid()), 'confirmed');
select test.eq('the same event twice is handled once', (app.payment_event(jsonb_build_object('event_id', 'evt_1', 'type', 'paid', 'provider_ref', 'cs_test_1')) ->> 'seen')::boolean, true);
select test.eq('one payment row, succeeded', (select count(*) from app.payment where booking_id = pg_temp.bid() and status = 'succeeded'), 1::bigint);
select test.ok('the confirmed nights are on the public calendar', app.listing_page('r2-loft') -> 'taken' @> jsonb_build_array(jsonb_build_array((select mon from D), (select mon + 3 from D))));
select test.ok('and on the iCal export, with no name', (select app.ical_export(ical_token)::text like '%Reserved%' and app.ical_export(ical_token)::text not like '%Greta%' from app.listing where slug = 'r2-loft'));
select test.eq('paying again owes nothing', (app.payment_start(pg_temp.tok()) ->> 'paid')::boolean, true);
-- acceptance 5 again: paid and signed but outside the window, still nothing; inside the window, the details
select test.eq('paid and signed, 60 days ahead: still no details', app.checkin_details(pg_temp.bid()), null::jsonb);
select test.eq('the guest''s account shows no address yet', (select app.account_stay('nope', k.number) from app.booking k where k.id = pg_temp.bid()), null::jsonb);
update app.setting set value = '2400' where key = 'address_reveal_hours';
select test.eq('inside the window the signed, paid guest reads the address', app.checkin_details(pg_temp.bid()) ->> 'address', '12 Private Row Unit 3');
select test.eq('and the access code', app.checkin_details(pg_temp.bid()) ->> 'access_code', '4471#');
-- a second request on the same nights cannot be confirmed
create temp table r2 as select app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'r2-loft', 'check_in', (select mon + 1 from D), 'check_out', (select mon + 4 from D), 'guests', 1, 'name', 'Rival Guest', 'email', 'rival@example.test')) as j;
select test.throws('no offer on nights a confirmed stay holds', format($$select app.door(%L, 'aal2', 'staff_do', 'offer_send', '{"id":"%s"}')$$, test.id('staff:Gus'), (select j ->> 'booking_id' from r2)), 'clash');

-- ---------------------------------------------------------------- acceptance 4: the deposit hold is never revenue; Finance releases it
select test.eq('60 days ahead no hold is due', jsonb_array_length(app.deposits_due()), 0);
update app.setting set value = '2400' where key = 'deposit_hold_hours';
select test.eq('inside the hold window one hold is due, for the offer''s deposit', (select (app.deposits_due() -> 0 ->> 'amount_cents')::integer), 30000);
select app.deposit_result(jsonb_build_object('booking_id', pg_temp.bid(), 'ok', true, 'ref', 'pi_hold_1', 'amount_cents', 30000, 'provider', 'fake'));
select test.eq('a placed hold is not asked for again', jsonb_array_length(app.deposits_due()), 0);
select test.eq('money received does not include the hold', app.booking_paid_cents(pg_temp.bid()), 74490);
select test.eq('the hub''s money summary does not include the hold', (app.api_money_summary(current_date - 1, current_date + 1) ->> 'gross_cents')::integer, 74490);
select test.eq('by method: card', (app.api_money_summary(current_date - 1, current_date + 1) -> 'by_method' ->> 'card')::integer, 74490);
select test.throws('guest support cannot release a hold', format($$select app.door(%L, 'aal2', 'staff_do', 'deposit_release', '{"payment_id":"%s"}')$$, test.id('staff:Gus'), (select id from app.payment where kind = 'deposit_hold')), 'role does not allow');
select test.throws('too early to check in is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'check_in', '{"id":"%s"}')$$, test.id('staff:Opal'), pg_temp.bid()), 'too early');
update app.booking set check_in = current_date, check_out = current_date + 3 where id = pg_temp.bid();
select app.door(test.id('staff:Opal'), 'aal2', 'staff_do', 'check_in', jsonb_build_object('id', pg_temp.bid()));
select app.door(test.id('staff:Opal'), 'aal2', 'staff_do', 'check_out', jsonb_build_object('id', pg_temp.bid()));
select test.eq('check-out opens a Finance to-do for the hold', (select count(*) from app.todo where ref = 'deposit:' || pg_temp.bid() and role = 'finance' and done_at is null), 1::bigint);
select test.ok('the Now page lists the hold to release', jsonb_array_length(app.door(test.id('staff:Opal'), 'aal2', 'staff_read', 'now') -> 'holds') = 1);
select test.throws('the hold waits for the turnover', format($$select app.door(%L, 'aal2', 'staff_do', 'deposit_release', '{"payment_id":"%s"}')$$, test.id('staff:Fay'), (select id from app.payment where kind = 'deposit_hold')), 'turnover is not done');
update app.turnover set status = 'done' where booking_id = pg_temp.bid();
select app.door(test.id('staff:Fay'), 'aal2', 'staff_do', 'deposit_release', jsonb_build_object('payment_id', (select id from app.payment where kind = 'deposit_hold')));
select test.eq('Finance released the hold', (select status from app.payment where kind = 'deposit_hold'), 'released');
select test.eq('nothing of the hold was kept', (select captured_cents from app.payment where kind = 'deposit_hold'), 0);
select test.eq('the to-do closed', (select count(*) from app.todo where ref = 'deposit:' || pg_temp.bid() and done_at is null), 0::bigint);
select test.eq('after check-out the details are closed again', app.checkin_details(pg_temp.bid()), null::jsonb);

-- ---------------------------------------------------------------- refunds and cancelling
select test.throws('a refund cannot be more than was received', format($$select app.door(%L, 'aal2', 'staff_do', 'refund', '{"id":"%s","amount":"9999"}')$$, test.id('staff:Fay'), pg_temp.bid()), 'cannot be more');
create temp table rf as select app.door(test.id('staff:Fay'), 'aal2', 'staff_do', 'refund', jsonb_build_object('id', pg_temp.bid(), 'amount', '100.00', 'note', 'Late hot water')) as j;
select test.eq('a refund on a provider payment is settled at once here (fake provider)', (select status from app.payment where kind = 'refund'), 'succeeded');
select test.eq('money received drops by the refund', app.booking_paid_cents(pg_temp.bid()), 64490);
select test.eq('the hub sees the refund', (app.api_money_summary(current_date - 1, current_date + 1) ->> 'refunds_cents')::integer, 10000);
-- cancellation tiers
create temp table r3 as select app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'r2-town-loft', 'check_in', current_date + 10, 'check_out', current_date + 12, 'guests', 1, 'name', 'Cara Cancel', 'email', 'cara@example.test')) as j;
create temp table o3 as select app.door(test.id('staff:Gus'), 'aal2', 'staff_do', 'offer_send', jsonb_build_object('id', (select j ->> 'booking_id' from r3))) as j;
select app.door(test.id('staff:Gus'), 'aal2', 'staff_do', 'sign_paper', jsonb_build_object('id', (select j ->> 'booking_id' from r3), 'name', 'Cara Cancel'));
select test.eq('a paper signature accepts the offer', (select method from app.signature where booking_id = (select (j ->> 'booking_id')::uuid from r3)), 'paper');
select app.door(test.id('staff:Fay'), 'aal2', 'staff_do', 'payment_manual', jsonb_build_object('id', (select j ->> 'booking_id' from r3), 'amount', ((select total_cents from app.offer where booking_id = (select (j ->> 'booking_id')::uuid from r3)) / 100.0)::text, 'method', 'etransfer'));
select test.eq('money recorded by Finance confirms a signed stay', (select status from app.booking where id = (select (j ->> 'booking_id')::uuid from r3)), 'confirmed');
select test.eq('10 days before check-in: the 50% tier', (app.cancel_quote((select (j ->> 'booking_id')::uuid from r3)) ->> 'refund_pct')::integer, 50);
select test.throws('cancelling needs a reason', format($$select app.door(%L, 'aal2', 'staff_do', 'stay_cancel', '{"id":"%s"}')$$, test.id('staff:Gus'), (select j ->> 'booking_id' from r3)), 'reason');
select app.door(test.id('staff:Gus'), 'aal2', 'staff_do', 'stay_cancel', jsonb_build_object('id', (select j ->> 'booking_id' from r3), 'reason', 'Guest changed plans'));
select test.eq('cancelled', (select status from app.booking where id = (select (j ->> 'booking_id')::uuid from r3)), 'cancelled');
select test.eq('a refund to-do for Finance with the rule''s amount', (select count(*) from app.todo where ref = 'refund:' || (select j ->> 'booking_id' from r3) and detail like '%By the cancellation rule%'), 1::bigint);
select test.ok('the cancelled nights are free again', app.quote_public('r2-town-loft', current_date + 10, current_date + 12, 1) ->> 'free' = 'true');

-- ---------------------------------------------------------------- acceptance 2: iCal feeds
create temp table f as select app.door(test.id('staff:Opal'), 'aal2', 'staff_do', 'feed_add', jsonb_build_object('listing_id', pg_temp.lid('r2-town-loft'), 'name', 'Airbnb', 'url', 'https://calendar.example.test/ical/abc.ics')) as j;
select test.throws('a feed address must be https', format($$select app.door(%L, 'aal2', 'staff_do', 'feed_add', '{"listing_id":"%s","url":"http://x.example.test/a.ics"}')$$, test.id('staff:Opal'), pg_temp.lid('r2-town-loft')), 'https');
select test.eq('a new feed is due', jsonb_array_length(app.feeds_due()), 1);
select app.feed_result(jsonb_build_object('id', (select j ->> 'id' from f), 'ok', true, 'events', jsonb_build_array(jsonb_build_object('uid', 'abc-1', 'from', current_date + 20, 'to', current_date + 23, 'summary', 'Reserved'))));
select test.ok('a booking from the feed blocks the nights', app.quote_public('r2-town-loft', current_date + 21, current_date + 22, 1) ->> 'free' = 'false');
select test.ok('the public page shows the nights as taken', app.listing_page('r2-town-loft') -> 'taken' @> jsonb_build_array(jsonb_build_array(current_date + 20, current_date + 23)));
select test.ok('a feed block is not echoed in our own export', (select app.ical_export(ical_token)::text not like '%abc-1%' and jsonb_array_length(app.ical_export(ical_token) -> 'events') = 0 from app.listing where slug = 'r2-town-loft'));
select app.feed_result(jsonb_build_object('id', (select j ->> 'id' from f), 'ok', true, 'events', '[]'::jsonb));
select test.ok('an event gone from the feed frees the nights', app.quote_public('r2-town-loft', current_date + 21, current_date + 22, 1) ->> 'free' = 'true');
select app.feed_result(jsonb_build_object('id', (select j ->> 'id' from f), 'ok', false, 'error', 'HTTP 500')) from generate_series(1, 2);
select test.eq('two failures: no alert yet', (select count(*) from app.alert where code = 'feed_failing'), 0::bigint);
create temp table ff as select app.feed_result(jsonb_build_object('id', (select j ->> 'id' from f), 'ok', false, 'error', 'HTTP 500')) as j;
select test.ok('the third failure alerts and names who to email', (select count(*) from app.alert where code = 'feed_failing') >= 1 and (select jsonb_array_length(j -> 'notify') >= 1 from ff));
select test.eq('it opens a page that Operations and Guest support may see (0271)', (select string_agg(distinct split_part(url, '=', 1), ',') from app.alert where code = 'feed_failing'), '/staff/calendar?listing');
select test.eq('and the calendar names the one that fails', (select x ->> 'name' || ': ' || (x ->> 'error') from jsonb_path_query(app.s_calendar(jsonb_build_object('listing', pg_temp.lid('r2-town-loft'))), '$.listings[*].late[*]') x), (select name || ': HTTP 500' from app.calendar_feed where id = (select (j ->> 'id')::uuid from f)));
-- a feed booking over a confirmed stay is a double booking
update app.booking set status = 'confirmed', cancelled_at = null where id = (select (j ->> 'booking_id')::uuid from r3);
select app.feed_result(jsonb_build_object('id', (select j ->> 'id' from f), 'ok', true, 'events', jsonb_build_array(jsonb_build_object('uid', 'abc-2', 'from', current_date + 11, 'to', current_date + 13, 'summary', 'Reserved'))));
select test.ok('a feed booking over a confirmed stay raises a double booking alert', (select count(*) from app.alert where ref like 'double:%') >= 1);

-- ---------------------------------------------------------------- instant book, phone bookings, the tick
update app.listing set instant_book = true where slug = 'r2-town-loft';
create temp table ib as select app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'r2-town-loft', 'check_in', current_date + 40, 'check_out', current_date + 42, 'guests', 1, 'name', 'Ina Instant', 'email', 'ina@example.test')) as j;
select test.ok('instant book: the offer is there at once', (select j ->> 'offer_token' from ib) is not null and (select source from app.booking where id = (select (j ->> 'booking_id')::uuid from ib)) = 'instant');
create temp table ib2 as select app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'r2-town-loft', 'check_in', current_date + 41, 'check_out', current_date + 43, 'guests', 1, 'name', 'Otto Other', 'email', 'otto@example.test')) as j;
select test.eq('instant book: nights another request holds get no instant offer', (select j ->> 'offer_token' from ib2), null);
create temp table pb as select app.door(test.id('staff:Gus'), 'aal2', 'staff_do', 'booking_create', jsonb_build_object('listing_id', pg_temp.lid('r2-loft'), 'name', 'Paula Phone', 'email', 'paula@example.test', 'phone', '+14165550133', 'check_in', (select mon + 14 from D), 'check_out', (select mon + 17 from D), 'guests', 2)) as j;
select test.eq('a phone booking is marked and owned by who took it', (select source || ':' || (assignee_staff_id = test.id('staff:Gus'))::text from app.booking where id = (select (j ->> 'booking_id')::uuid from pb)), 'phone:true');
update app.offer set expires_at = now() - interval '1 minute' where booking_id = (select (j ->> 'booking_id')::uuid from ib);
select app.tick_stays();
select test.eq('an offer past its time ends and the request waits again', (select status from app.booking where id = (select (j ->> 'booking_id')::uuid from ib)), 'requested');
select test.throws('an ended offer cannot be signed', format($$select app.offer_sign(%L, 'Ina Instant', true)$$, (select j ->> 'offer_token' from ib)), 'no longer open');
update app.offer set expires_at = now() - interval '9 days' where booking_id = (select (j ->> 'booking_id')::uuid from ib);
select app.tick_stays();
select test.eq('seven days later the request is closed', (select status from app.booking where id = (select (j ->> 'booking_id')::uuid from ib)), 'cancelled');
select test.eq('and its lead stays for Sales', (select status from app.lead where booking_id = (select (j ->> 'booking_id')::uuid from ib)), 'contacted');
-- reminders: each moment once
update app.booking set check_in = current_date + 1, check_out = current_date + 3, status = 'confirmed', signed_at = now(), paid_at = now() where id = (select (j ->> 'booking_id')::uuid from pb);
-- 0300: no address on the property: the details wait, one To do asks for it, and both end when it is saved
create temp table ad as select id, exact_address from app.listing where id = pg_temp.lid('r2-loft');
update app.listing set exact_address = ' ' where id = pg_temp.lid('r2-loft');
begin;
create temp table tk0 as select app.tick_stays() as j; select app.tick_stays();
select (j -> 'mails' @> '[{"mail":"check_in_details"}]')::text || ' ' || (select count(*) from app.todo where kind = 'address_missing' and done_at is null and ref = 'address:' || (select j ->> 'booking_id' from pb)) as no_address from tk0 \gset
update app.todo set done_at = now() where ref = 'address:' || (select j ->> 'booking_id' from pb); select app.tick_stays();
select count(*) as asked_again from app.todo where kind = 'address_missing' and done_at is null \gset
update app.booking set status = 'checked_in', checked_in_at = now() where id = (select (j ->> 'booking_id')::uuid from pb);
update app.listing set exact_address = (select exact_address from ad) where id = pg_temp.lid('r2-loft');
select (app.tick_stays() -> 'mails' @> '[{"mail":"check_in_details"}]')::text as then_out \gset
select count(*) as left_open from app.todo where kind = 'address_missing' and done_at is null \gset
rollback;
update app.listing set exact_address = (select exact_address from ad) where id = pg_temp.lid('r2-loft');
select test.eq('no address: no check-in details and one To do', :'no_address', 'false 1');
select test.eq('ticked off without an address, it is asked again', :'asked_again', '1');
select test.eq('once it is saved they go out, also to a guest who is there already, and the To do closes', :'then_out' || ' ' || :'left_open', 'true 0');
create temp table tk as select app.tick_stays() as j;
select test.ok('the day before: check-in details and the reminder go out', (select j -> 'mails' @> '[{"mail":"check_in_details"}]' and j -> 'mails' @> '[{"mail":"check_in_soon"}]' from tk));
select test.eq('each moment is sent once', (select jsonb_array_length(app.tick_stays() -> 'mails')), 0);

-- ---------------------------------------------------------------- guest accounts
select test.eq('an unknown address gets no link (and no hint)', app.account_link_start('nobody@example.test'), null::jsonb);
create temp table lk as select app.account_link_start('greta@example.test') as j;
create temp table ss as select app.account_link_use((select j ->> 'token' from lk)) as j;
select test.throws('a sign-in link works once', format($$select app.account_link_use(%L)$$, (select j ->> 'token' from lk)), 'already used');
select test.eq('the session knows the guest', app.account_me((select j ->> 'session' from ss)) ->> 'email', 'greta@example.test');
select test.eq('a guest sees only their own stays', jsonb_array_length(app.account_stays((select j ->> 'session' from ss))), 1);
select test.eq('another guest''s stay is not readable', app.account_stay((select j ->> 'session' from ss), (select number from app.booking where id = (select (j ->> 'booking_id')::uuid from pb))), null::jsonb);
select test.eq('a guest gets the signature they drew on their own stay (0303)', app.account_stay((select j ->> 'session' from ss), (select number from app.booking where id = pg_temp.bid())) -> 'agreement' ->> 'drawn_png', (select drawn_png from app.signature where booking_id = pg_temp.bid() and drawn_png is not null));
select test.ok('the tokens are stored as hashes only', not exists (select from app.customer_session where token_hash = (select j ->> 'session' from ss)) and not exists (select from app.customer_login where token_hash = (select j ->> 'token' from lk)));
create temp table lk2 as select app.account_link_start('paula@example.test') as j;
create temp table s2 as select app.account_link_use((select j ->> 'token' from lk2)) as j;
select test.eq('another guest gets nothing of that stay, and no signature (0279)', app.account_stay((select j ->> 'session' from s2), (select number from app.booking where id = pg_temp.bid())), null::jsonb);
select test.ok('a signed, paid guest inside the window reads the address in the account', app.account_stay((select j ->> 'session' from s2), (select number from app.booking where id = (select (j ->> 'booking_id')::uuid from pb))) -> 'checkin' ->> 'address' = '12 Private Row Unit 3');
select test.throws('an account with a stay in progress cannot be deleted', format($$select app.account_delete(%L)$$, (select j ->> 'session' from s2)), 'stay in progress');
select app.account_cancel_ask((select j ->> 'session' from s2), (select number from app.booking where id = (select (j ->> 'booking_id')::uuid from pb)), 'Plans changed');
select test.eq('asking to cancel alerts guest support', (select count(*) from app.todo where ref = 'cancelask:' || (select j ->> 'booking_id' from pb)), 1::bigint);
select app.account_delete((select j ->> 'session' from ss));
select test.eq('a deleted account keeps no name, email or phone', (select name || '|' || (email like 'deleted+%') || '|' || coalesce(phone, 'none') from app.customer where id = (select (j ->> 'customer_id')::uuid from ss)), 'Deleted account|true|none');
select test.eq('its session has ended', app.account_me((select j ->> 'session' from ss)), null::jsonb);
select test.eq('the signed agreement is kept as the legal record', (select count(*) from app.signature where booking_id = pg_temp.bid()), 1::bigint);
select test.eq('the lead no longer names the person', (select count(*) from app.lead where customer_id = (select (j ->> 'customer_id')::uuid from ss) and (name is not null or email is not null or phone is not null)), 0::bigint);

-- ---------------------------------------------------------------- the hub sees the new statuses and money
select test.eq('status group of offered', app.booking_status_group('offered'), 'waiting');
select test.eq('status group of checked in', app.booking_status_group('checked_in'), 'active');
select test.ok('an order carries what was paid', (app.api_order(pg_temp.bid()::text) ->> 'paid_cents')::integer = 64490 and jsonb_array_length(app.api_order(pg_temp.bid()::text) -> 'payments') = 2);
select test.ok('Finance reads the payments view; others cannot', app.door(test.id('staff:Fay'), 'aal2', 'staff_read', 'money') ? 'payments');
select test.throws('the payments view is for Finance', format($$select app.door(%L, 'aal2', 'staff_read', 'money')$$, test.id('staff:Gus')), 'role does not allow');
select test.lives('an Admin saves a tax rule', format($$select app.door(%L, 'aal2', 'admin_do', 'tax_save', '{"code":"levy","label":"Test levy","rate":"1.5","city_id":"r2-town","base":"nights"}')$$, test.id('staff:Hana')));

-- ---------------------------------------------------------------- store apps: alerts per person and moment
select test.eq('a token with nobody signed in is not kept', app.push_register('tok-aaaaaaaaaaaaaaaaaaaaaaaa', 'ios', 'no-such-session'), false);
select test.eq('a signed-in guest registers a phone', app.push_register('tok-bbbbbbbbbbbbbbbbbbbbbbbb', 'ios', (select j ->> 'session' from s2)), true);
select test.eq('a staff member registers a phone', app.push_register('tok-cccccccccccccccccccccccc', 'android', null, test.id('staff:Opal')), true);
select test.eq('an alert is queued for the guest''s phone', app.push_queue((select (j ->> 'customer_id')::uuid from s2), 'Your stay is confirmed', 'R2 Loft is yours.', '/account', 'confirmed:x'), 1);
select test.eq('the same moment is not queued twice', app.push_queue((select (j ->> 'customer_id')::uuid from s2), 'Your stay is confirmed', 'R2 Loft is yours.', '/account', 'confirmed:x'), 0);
select test.eq('one alert is due', jsonb_array_length(app.push_due()), 1);
select app.push_result(jsonb_build_array(jsonb_build_object('id', (app.push_due() -> 0 ->> 'id')::bigint, 'outcome', 'gone')));
select test.eq('a phone that removed the app is forgotten', (select count(*) from app.push_device where token = 'tok-bbbbbbbbbbbbbbbbbbbbbbbb'), 0::bigint);
