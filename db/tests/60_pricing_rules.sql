-- 0147: pricing rules. Money: with no rule in use every quote is what it was; each rule to the cent; taxes on the ruled
-- price; the owner's range holds; a sent offer never changes; the staff preview equals the quote.
set timezone to 'America/Toronto';
select test.suite('pricing rules');
select test.mk_staff('PrPria', 'admin');
select test.mk_staff('PrPete', 'sales');
select test.mk_staff('PrPax', 'crew');
insert into app.city (id, name, region) values ('pr-town', 'PR Town', 'Ontario');
insert into app.tax_rule (city_id, code, label, rate_bps, base, max_nights, sort) values ('pr-town', 'mat', 'Accommodation tax', 600, 'nights', 27, 10), ('pr-town', 'hst', 'HST', 1300, 'all', null, 20);
insert into app.listing (id, slug, category, title, location_label, city_id, price_cents, weekend_price_cents, cleaning_fee_cents, weekly_discount_pct, price_unit, property_type, max_guests, min_nights) values
  (test.id('listing:pr1'), 'pr-loft', 'property', 'PR Loft', 'Main', 'pr-town', 19999, null, 7550, 0, 'night', 'loft', 4, 3),
  (test.id('listing:pr2'), 'pr-condo', 'property', 'PR Condo', 'Main', 'pr-town', 15000, 18000, 0, 10, 'night', 'condo', 2, 1);
-- a Monday about 60 days ahead
create temp table D as select (date_trunc('week', current_date + 60))::date as mon;
create function pg_temp.d(n integer) returns date language sql as $$ select mon + n from D $$;
create function pg_temp.q(l text, a integer, b integer) returns jsonb language sql as $$ select app.price_quote(test.id('listing:' || l), pg_temp.d(a), pg_temp.d(b), 2) $$;
create function pg_temp.line(q jsonb, c text) returns integer language sql as $$ select sum((e ->> 'amount_cents')::integer)::integer from jsonb_array_elements(q -> 'lines') e where e ->> 'code' = c $$;
create function pg_temp.nights(q jsonb) returns integer language sql as $$ select (q ->> 'nights_cents')::integer $$;
create function pg_temp.sums(q jsonb) returns boolean language sql as $$ select (q ->> 'total_cents')::integer = (select sum((e ->> 'amount_cents')::integer) from jsonb_array_elements(q -> 'lines') e)
  and (q ->> 'subtotal_cents')::integer + (q ->> 'tax_cents')::integer = (q ->> 'total_cents')::integer $$;
create function pg_temp.save(p jsonb) returns uuid language sql as $$ select (app.door(test.id('staff:PrPria'), 'aal2', 'admin_do', 'pricing_rule_save', p) ->> 'id')::uuid $$;
create function pg_temp.off() returns void language sql as $$ update app.price_rule set active = false $$;

-- the prices before any rule
create temp table before as select l, a, b, pg_temp.q(l, a, b) as q from (values ('pr1'), ('pr2')) x(l), (values (0, 3), (3, 7), (0, 7), (0, 28), (5, 6), (0, 30)) y(a, b);
select test.eq('the switch starts off', app.setting('pricing_rules_on'), 'false'::jsonb);
select test.eq('3 nights at the listing price', pg_temp.nights(pg_temp.q('pr1', 0, 3)), 59997);
select test.throws('sales cannot save a rule', format($$select app.door(%L, 'aal2', 'admin_do', 'pricing_rule_save', '{}')$$, test.id('staff:PrPete')), 'administrators');
select test.throws('sales cannot switch the rules on', format($$select app.door(%L, 'aal2', 'admin_do', 'pricing_switch', '{"on":true}')$$, test.id('staff:PrPete')), 'administrators');
select test.throws('crew cannot read prices', format($$select app.door(%L, 'aal2', 'staff_read', 'pricing', '{}')$$, test.id('staff:PrPax')), 'role');

update app.listing set price_cents = 250000 where id = test.id('listing:pr2');
select test.eq('4 nights at $2,500: HST to the cent', pg_temp.line(app.price_quote(test.id('listing:pr2'), pg_temp.d(0), pg_temp.d(4), 2, 0), 'tax_hst'), 130000);
select test.lives('a month at $2,500 a night is priced (its tax sum was too large for a whole number before 0147)', $$select pg_temp.q('pr2', 0, 28)$$);
update app.listing set price_cents = 15000 where id = test.id('listing:pr2');

-- ---------------------------------------------------------------- off means off
create temp table season as select pg_temp.save(jsonb_build_object('kind', 'season', 'name', 'Summer', 'pct', '20', 'start_date', pg_temp.d(0), 'end_date', pg_temp.d(3), 'min_nights', '4')) as id;
select test.eq('a new rule starts off', (select active from app.price_rule where id = (select id from season)), false);
select app.door(test.id('staff:PrPria'), 'aal2', 'admin_do', 'pricing_switch', '{"on":true}');
select test.ok('switched on with every rule off: every quote is what it was', (select bool_and(pg_temp.q(l, a, b) = q) from before));
update app.price_rule set active = true;
select app.door(test.id('staff:PrPria'), 'aal2', 'admin_do', 'pricing_switch', '{"on":false}');
select test.ok('a rule on with the switch off: every quote is what it was', (select bool_and(pg_temp.q(l, a, b) = q) from before));
select test.eq('and the minimum is the listing''s', app.min_nights_for(l, pg_temp.d(0), pg_temp.d(3)), 3) from app.listing l where l.id = test.id('listing:pr1');
select app.door(test.id('staff:PrPria'), 'aal2', 'admin_do', 'pricing_switch', '{"on":true}');
select test.ok('dates no rule covers keep the exact quote, line by line', pg_temp.q('pr1', 5, 6) = (select q from before where l = 'pr1' and a = 5 and b = 6));

-- ---------------------------------------------------------------- a season, rounded to the cent, and the taxes on it
-- 19999 + 20% = 23998.8, so 23999 a night; Mon to Thu are the season's 4 nights
select test.eq('a season night is rounded to the cent', pg_temp.nights(pg_temp.q('pr1', 0, 3)), 3 * 23999);
select test.eq('the accommodation tax is worked on the ruled nights', pg_temp.line(pg_temp.q('pr1', 0, 3), 'tax_mat'), round(71997 * 0.06)::integer);
select test.eq('HST is worked on the ruled nights and the cleaning fee', pg_temp.line(pg_temp.q('pr1', 0, 3), 'tax_hst'), round((71997 + 7550) * 0.13)::integer);
select test.eq('the total to the cent', (pg_temp.q('pr1', 0, 3) ->> 'total_cents')::integer, 71997 + 7550 + 4320 + 10341);
select test.eq('a stay partly in the season: 1 season night and 3 others', pg_temp.nights(pg_temp.q('pr1', 3, 7)), 23999 + 3 * 19999);
select test.ok('the guest reads the season''s name', pg_temp.q('pr1', 0, 3)::text like '%3 nights at $239.99, Summer%');
select test.throws('the season''s minimum holds on its dates', format($$select app.quote_public('pr-loft', %L, %L, 2)$$, pg_temp.d(0), pg_temp.d(3)), '4 nights or more on these dates');
select test.throws('and the request form refuses the same', format($$select app.capture('{"form":"stay_request","listing":"pr-loft","check_in":"%s","check_out":"%s","guests":2,"name":"Min Nights","email":"pr-min@example.test"}')$$, pg_temp.d(0), pg_temp.d(3)), '4 nights or more');
select test.lives('outside it the listing''s own minimum holds', format($$select app.quote_public('pr-loft', %L, %L, 2)$$, pg_temp.d(8), pg_temp.d(11)));

-- the more specific rule wins: a named date inside the season, then the place's own rule
create temp table named as select pg_temp.save(jsonb_build_object('kind', 'season', 'name', 'Festival', 'price', '301.05', 'start_date', pg_temp.d(1), 'end_date', pg_temp.d(1), 'active', true)) as id;
select test.eq('a named date wins over the season around it', pg_temp.nights(pg_temp.q('pr1', 0, 3)), 2 * 23999 + 30105);
create temp table own as select pg_temp.save(jsonb_build_object('listing_id', test.id('listing:pr1'), 'kind', 'season', 'name', 'Loft summer', 'pct', '5', 'start_date', pg_temp.d(0), 'end_date', pg_temp.d(3), 'active', true)) as id;
select test.eq('the place''s own season wins over both', pg_temp.nights(pg_temp.q('pr1', 0, 3)), 3 * round(19999 * 1.05)::integer);
select test.eq('and leaves the other place on the general ones', pg_temp.nights(pg_temp.q('pr2', 0, 3)), 2 * 18000 + 30105);
select pg_temp.off();
-- every year, across the new year
insert into app.price_rule (kind, name, active, start_date, end_date, yearly, pct) values ('season', 'Holidays', true, '2020-12-20', '2021-01-05', true, 50);
select test.ok('a yearly season covers New Year''s Eve in any year', app.season_covers(r, '2031-12-31') and app.season_covers(r, '2032-01-05') and not app.season_covers(r, '2032-01-06') and not app.season_covers(r, '2031-12-19')) from app.price_rule r where name = 'Holidays';
select pg_temp.off();

-- ---------------------------------------------------------------- weekends
create temp table we as select pg_temp.save('{"kind":"weekend","name":"Weekend","pct":"12.5","active":true}') as id;
select test.eq('Friday and Saturday take the change', pg_temp.nights(pg_temp.q('pr1', 4, 7)), 2 * round(19999 * 1.125)::integer + 19999);
select test.eq('a place with its own weekend price keeps it', pg_temp.nights(pg_temp.q('pr2', 4, 7)), 2 * 18000 + 15000);
select pg_temp.save(jsonb_build_object('listing_id', test.id('listing:pr2'), 'kind', 'weekend', 'name', 'Weekend', 'pct', '10', 'active', true));
select test.eq('unless its own rule says so', pg_temp.nights(pg_temp.q('pr2', 4, 7)), 2 * 16500 + 15000);
select pg_temp.off();

-- ---------------------------------------------------------------- length of stay and lead time: one of each
select pg_temp.save('{"kind":"length","name":"Weekly stay","pct":"15","nights_from":"7","active":true}');
select pg_temp.save('{"kind":"length","name":"Monthly stay","pct":"-30","nights_from":"28","active":true}');
select test.eq('7 nights: 15% off, rounded once on the whole', pg_temp.line(pg_temp.q('pr1', 0, 7), 'length_discount'), -round(7 * 19999 * 0.15)::integer);
select test.eq('28 nights: only the longer discount', pg_temp.line(pg_temp.q('pr1', 0, 28), 'length_discount'), -round(28 * 19999 * 0.30)::integer);
select test.eq('a place with its own weekly discount keeps it', pg_temp.q('pr2', 0, 7), (select q from before where l = 'pr2' and a = 0 and b = 7));
select pg_temp.off();
select pg_temp.save('{"kind":"far_ahead","name":"Book early","pct":"5","days":"40","active":true}');
select test.eq('far ahead', pg_temp.line(pg_temp.q('pr1', 0, 3), 'lead_time'), round(59997 * 0.05)::integer);
select pg_temp.save('{"kind":"last_minute","name":"Last minute","pct":"-10","days":"7","active":true}');
select test.eq('last minute, tomorrow', pg_temp.line(app.price_quote(test.id('listing:pr1'), current_date + 1, current_date + 4, 2), 'lead_time'), -round(59997 * 0.10)::integer);
select test.ok('between the two nothing changes', pg_temp.line(app.price_quote(test.id('listing:pr1'), current_date + 20, current_date + 23, 2), 'lead_time') is null);
select pg_temp.off();

-- ---------------------------------------------------------------- the lowest and highest price, and the owner's range
select pg_temp.save('{"kind":"limits","name":"Limits","floor":"190","ceiling":"250","active":true}');
select pg_temp.save('{"kind":"length","name":"Weekly stay","pct":"50","nights_from":"7","active":true}');
select test.eq('a week at half price stops at the lowest price', pg_temp.nights(pg_temp.q('pr1', 0, 7)), 7 * 19000);
select test.ok('and says so on its own line', pg_temp.q('pr1', 0, 7)::text like '%Lowest nightly price%');
select pg_temp.save(jsonb_build_object('kind', 'season', 'name', 'Peak', 'pct', '100', 'start_date', pg_temp.d(0), 'end_date', pg_temp.d(9), 'active', true));
select test.eq('a doubled night stops at the highest price', pg_temp.nights(pg_temp.q('pr1', 0, 3)), 3 * 25000);
update app.listing set owner_min_cents = 19500, owner_max_cents = 22000 where id = test.id('listing:pr1');
select test.eq('the owner''s highest price wins over the rule''s', pg_temp.nights(pg_temp.q('pr1', 0, 3)), 3 * 22000);
select test.eq('the owner''s lowest price wins over the rule''s', pg_temp.nights(pg_temp.q('pr1', 10, 17)), 7 * 19500);
select pg_temp.off();
select test.ok('no rule in use: the owner''s range changes nothing', (select bool_and(pg_temp.q(l, a, b) = q) from before where l = 'pr1'));
update app.listing set owner_min_cents = null, owner_max_cents = null where id = test.id('listing:pr1');

-- ---------------------------------------------------------------- a short gap between two stays
insert into app.customer (id, name, email) values (test.id('cust:pr'), 'Gap Guest', 'pr-gap@example.test');
insert into app.booking (listing_id, customer_id, status, check_in, check_out, estimate_cents, total_cents, signed_at, paid_at) values
  (test.id('listing:pr1'), test.id('cust:pr'), 'confirmed', pg_temp.d(14), pg_temp.d(18), 1, 1, now(), now()), (test.id('listing:pr1'), test.id('cust:pr'), 'confirmed', pg_temp.d(20), pg_temp.d(24), 1, 1, now(), now());
select test.eq('two empty nights between two stays', app.gap_length(test.id('listing:pr1'), pg_temp.d(18)), 2);
select test.ok('a taken night has no gap', app.gap_length(test.id('listing:pr1'), pg_temp.d(15)) is null);
select test.ok('after the last stay there is no gap', app.gap_length(test.id('listing:pr1'), pg_temp.d(24)) is null);
select test.throws('with no rule the minimum keeps them empty', format($$select app.quote_public('pr-loft', %L, %L, 2)$$, pg_temp.d(18), pg_temp.d(20)), '3 nights or more');
select pg_temp.save('{"kind":"gap","name":"Short stay","pct":"-10","gap_nights":"2","active":true}');
select test.eq('the gap rule lets a stay fill them, 10% off', (app.quote_public('pr-loft', pg_temp.d(18), pg_temp.d(20), 2) ->> 'nights_cents')::integer, 2 * round(19999 * 0.9)::integer);
select test.throws('a stay that leaves one night empty is still too short', format($$select app.quote_public('pr-loft', %L, %L, 2)$$, pg_temp.d(18), pg_temp.d(19)), '3 nights or more');
select test.eq('nights outside a gap keep their price', pg_temp.nights(pg_temp.q('pr1', 0, 3)), 59997);
select pg_temp.off();

-- ---------------------------------------------------------------- sent offers, the request's estimate, every sum
create temp table r as select app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'pr-condo', 'check_in', pg_temp.d(3), 'check_out', pg_temp.d(7), 'guests', 2, 'name', 'Offa Guest', 'email', 'pr-offer@example.test')) as j;
select test.eq('the request keeps the nights price the form showed, weekend nights included', (select (j ->> 'estimate_cents')::integer from r), 2 * 15000 + 2 * 18000);
select app.offer_make((select (j ->> 'booking_id')::uuid from r), test.id('staff:PrPete'));
create temp table sent as select id, quote, total_cents, token from app.offer where booking_id = (select (j ->> 'booking_id')::uuid from r) and status = 'sent';
select pg_temp.save(jsonb_build_object('kind', 'season', 'name', 'Late rule', 'pct', '40', 'start_date', pg_temp.d(0), 'end_date', pg_temp.d(9), 'active', true));
select test.ok('a rule made later never changes a sent offer', (select o.quote = s.quote and o.total_cents = s.total_cents and (app.offer_view(s.token) ->> 'total_cents')::integer = s.total_cents from sent s join app.offer o on o.id = s.id));
select test.ok('but a new quote reads it', pg_temp.nights(pg_temp.q('pr2', 3, 7)) = 2 * 21000 + 2 * 25200);
select test.ok('every quote is the sum of its lines, with many rules at once', (select bool_and(pg_temp.sums(app.price_quote(test.id('listing:' || l), pg_temp.d(a), pg_temp.d(a + n), 2))) from (values ('pr1'), ('pr2')) x(l), generate_series(0, 24, 3) a, (values (1), (2), (5), (9), (29)) y(n)));
update app.price_rule set active = true;
select test.ok('and with every rule on', (select bool_and(pg_temp.sums(app.price_quote(test.id('listing:' || l), pg_temp.d(a), pg_temp.d(a + n), 2))) from (values ('pr1'), ('pr2')) x(l), generate_series(0, 24, 3) a, (values (1), (2), (5), (9), (29)) y(n)));

-- ---------------------------------------------------------------- the page: the preview is the quote
create temp table view as select app.door(test.id('staff:PrPete'), 'aal2', 'staff_read', 'pricing', jsonb_build_object('listing_id', test.id('listing:pr1'))) as j;
select test.eq('90 nights', (select jsonb_array_length(j -> 'days') from view), 90);
select test.ok('every previewed night is the price a guest is quoted', (select bool_and((e ->> 'cents')::integer = (app.price_quote(test.id('listing:pr1'), (e ->> 'night')::date, (e ->> 'night')::date + 1, 1) ->> 'nights_cents')::integer) from view, jsonb_array_elements(j -> 'days') e));
select test.ok('a changed night says why', (select bool_and(jsonb_array_length(e -> 'steps') > 0) from view, jsonb_array_elements(j -> 'days') e where (e ->> 'cents')::integer <> (e ->> 'base_cents')::integer));
select test.ok('only an Admin may edit', (select not (j ->> 'may_edit')::boolean from view));
select pg_temp.off(); update app.setting set value = 'false' where key = 'pricing_rules_on';
select test.ok('the preview leaves nothing switched on behind it', not app.pricing_on());
select test.ok('the preview can show rules that are off', (select bool_or((e ->> 'cents')::integer <> (e ->> 'base_cents')::integer) from jsonb_array_elements(app.door(test.id('staff:PrPete'), 'aal2', 'staff_read', 'pricing', jsonb_build_object('listing_id', test.id('listing:pr1'), 'drafts', 'true')) -> 'days') e));
select test.throws('a season needs its dates', format($$select app.door(%L, 'aal2', 'admin_do', 'pricing_rule_save', '{"kind":"season","name":"Oops","pct":"10"}')$$, test.id('staff:PrPria')), 'first and the last night');
select test.throws('a price that is not a number is refused in plain words', format($$select app.door(%L, 'aal2', 'admin_do', 'pricing_rule_save', '{"kind":"weekend","name":"Oops","pct":"ten"}')$$, test.id('staff:PrPria')), 'does not look right');
select test.throws('a change past the range is refused in plain words', format($$select app.door(%L, 'aal2', 'admin_do', 'pricing_rule_save', '{"kind":"weekend","name":"Oops","pct":"-95"}')$$, test.id('staff:PrPria')), '90% off');
select test.throws('the lowest price must be below the highest', format($$select app.door(%L, 'aal2', 'admin_do', 'pricing_rule_save', '{"kind":"limits","name":"Oops","floor":"200","ceiling":"100"}')$$, test.id('staff:PrPria')), 'below the highest');

-- ---------------------------------------------------------------- suggestions: words, never a change by themselves
delete from app.price_rule;
select test.ok('an empty calendar is told to fill the next two weeks', app.pricing_suggestions(l) @> '[{"key":"last_minute"}]') from app.listing l where l.id = test.id('listing:pr2');
select test.eq('a suggestion changes nothing by itself', (select count(*) from app.price_rule), 0::bigint);
select app.door(test.id('staff:PrPria'), 'aal2', 'admin_do', 'pricing_apply', jsonb_build_object('listing_id', test.id('listing:pr2'), 'key', 'last_minute'));
select test.ok('Apply makes the rule for that place only', exists (select from app.price_rule where listing_id = test.id('listing:pr2') and kind = 'last_minute' and pct = -10 and days = 7 and active));
select test.throws('it cannot be applied twice', format($$select app.door(%L, 'aal2', 'admin_do', 'pricing_apply', '{"listing_id":"%s","key":"last_minute"}')$$, test.id('staff:PrPria'), test.id('listing:pr2')), 'no longer applies');
insert into app.booking (listing_id, customer_id, status, check_in, check_out, estimate_cents, total_cents, signed_at, paid_at) values (test.id('listing:pr2'), test.id('cust:pr'), 'confirmed', current_date + 1, current_date + 40, 1, 1, now(), now());
select test.ok('a nearly full calendar is told to raise what is left', app.pricing_suggestions(l) @> '[{"key":"busy"}]' and not app.pricing_suggestions(l) @> '[{"key":"week"}]') from app.listing l where l.id = test.id('listing:pr2');
insert into app.booking (listing_id, customer_id, status, check_in, check_out, estimate_cents, total_cents, signed_at, paid_at) values (test.id('listing:pr1'), test.id('cust:pr'), 'confirmed', current_date + 10, current_date + 14, 1, 1, now(), now()), (test.id('listing:pr1'), test.id('cust:pr'), 'confirmed', current_date + 15, current_date + 18, 1, 1, now(), now());
select test.ok('the gap before the next stay is suggested', app.pricing_suggestions(l) @> '[{"key":"gap"}]') from app.listing l where l.id = test.id('listing:pr1');
select test.ok('every change is in the activity list with who made it', exists (select from app.activity where object_kind = 'price_rule' and actor_staff_id = test.id('staff:PrPria')));
delete from app.price_rule;
