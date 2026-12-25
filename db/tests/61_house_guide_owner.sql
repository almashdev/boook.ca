-- 0145: the house guide opens with the check-in details and nowhere else; the owner's calendar, own nights, performance,
-- year summary and data checks in the owner's own words.
set timezone to 'America/Toronto';
select test.suite('house guide and owner');
create temp table keep as select key, value from app.setting;
update app.setting set value = 'false' where key = 'guest_id_required';
update app.setting set value = '48' where key = 'address_reveal_hours';
select test.mk_staff('Mona', 'finance');
select test.mk_staff('Oscar', 'operations');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
create temp table W as with c as (insert into app.customer (name, email) values ('Hana', 'hg-owner@example.test'), ('Other Owner', 'hg-other@example.test') returning id, email), o as (insert into app.owner (customer_id, status) select id, 'active' from c returning id, customer_id)
  select o.id, o.customer_id, c.email, null::text as s from o join c on c.id = o.customer_id;
update W set s = pg_temp.session(customer_id);
create function pg_temp.o(e text) returns text language sql as $$ select s from W where email = 'hg-' || e || '@example.test' $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, owner_id, status, created_at)
  select 'hg-1', 'property', 'Guide House', 'Downtown', 'toronto', 10000, 'night', 'condo', 2, id, 'live', date_trunc('month', now()) - interval '3 months' from W where email = 'hg-owner@example.test';
create function pg_temp.lid() returns uuid language sql as $$ select id from app.listing where slug = 'hg-1' $$;
create temp table B as select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'hg-1', 'check_in', current_date + 10, 'check_out', current_date + 13, 'guests', 1, 'name', 'Guide Guest', 'email', 'hg-guest@example.test'), 'visitor-hg-0001', 'rk-hg-1') ->> 'booking_id')::uuid as id;
create temp table G as select pg_temp.session(customer_id) as s, number from app.booking where id = (select id from B);

-- ---------------------------------------------------------------- writing it
select app.owner_house_guide_save(pg_temp.o('owner'), jsonb_build_object('listing_id', pg_temp.lid(), 'wifi_name', 'GuideNet', 'wifi_password', 'hunter-secret-99', 'shutoffs', 'Water: valve-secret under the sink'));
select test.eq('the owner reads back what they saved', (select app.owner_house_guide(pg_temp.o('owner'), jsonb_build_object('listing_id', pg_temp.lid())) -> 'guide' ->> 'wifi_password'), 'hunter-secret-99');
select test.throws('another owner cannot read it', $$select app.owner_house_guide(pg_temp.o('other'), jsonb_build_object('listing_id', pg_temp.lid()))$$, 'not in your account');
select test.throws('or change it', $$select app.owner_house_guide_save(pg_temp.o('other'), jsonb_build_object('listing_id', pg_temp.lid(), 'wifi_name', 'x'))$$, 'not in your account');
select test.throws('Finance has no use for it', $$select pg_temp.door('Mona', 'staff_read', 'house_guide', jsonb_build_object('listing_id', pg_temp.lid()))$$, 'role does not allow');
select pg_temp.door('Oscar', 'staff_do', 'house_guide', jsonb_build_object('listing_id', pg_temp.lid(), 'wifi_name', 'GuideNet', 'wifi_password', 'hunter-secret-99', 'parking', 'Spot 12', 'shutoffs', 'Water: valve-secret under the sink'));
select test.eq('staff can write it too', (select parking || ':' || updated_by from app.house_guide where listing_id = pg_temp.lid()), 'Spot 12:staff');
select test.throws('too long is refused in words', $$select app.owner_house_guide_save(pg_temp.o('owner'), jsonb_build_object('listing_id', pg_temp.lid(), 'wifi_name', repeat('x', 101)))$$, 'wifi name can be up to');
select test.ok('the wifi password is not in any log', not exists (select from app.audit_log where detail::text like '%hunter-secret%') and not exists (select from app.activity where summary like '%hunter-secret%'));

-- ---------------------------------------------------------------- who sees it, and when
create function pg_temp.sees() returns boolean language sql as $$ select app.account_house_guide(s, jsonb_build_object('number', number)) is not null and app.account_house_guide(s, jsonb_build_object('listing_id', pg_temp.lid())) is not null from G $$;
select test.eq('a request does not open it', pg_temp.sees(), false);
update app.booking set status = 'confirmed', signed_at = now(), paid_at = now() where id = (select id from B);
select test.eq('nor a paid stay ten days ahead', pg_temp.sees(), false);
select test.eq('and the plan does not say there is one', (select (app.account_stay_plan(s, number) ->> 'guide')::boolean from G), false);
update app.booking set check_in = current_date, check_out = current_date + 3 where id = (select id from B);
select test.eq('it opens with the check-in details', pg_temp.sees(), true);
select test.eq('with the wifi password in it', (select app.account_house_guide(s, jsonb_build_object('number', number)) -> 'guide' ->> 'wifi_password' from G), 'hunter-secret-99');
select test.ok('the property''s code opens nothing for anyone else', app.account_house_guide(pg_temp.o('other'), jsonb_build_object('listing_id', pg_temp.lid())) is null and app.account_house_guide('nobody', jsonb_build_object('listing_id', pg_temp.lid())) is null);
update app.booking set paid_at = null where id = (select id from B);
select test.eq('unpaid, it stays shut', pg_temp.sees(), false);
update app.booking set paid_at = now(), check_in = current_date - 5, check_out = current_date - 2 where id = (select id from B);
select test.eq('after the stay it shuts again', pg_temp.sees(), false);
update app.booking set check_in = current_date, check_out = current_date + 3 where id = (select id from B);
-- nothing a visitor can read holds it: every function that shows a listing, a quote, a request or an offer to the public
select test.ok('the listing row and its public view hold no guide', not (select row_to_json(l)::text like '%secret%' from app.listing l where id = pg_temp.lid()));
do $$ declare f record; v text; n integer := 0;
begin
  for f in select p.oid::regprocedure as sig, p.proname, p.pronargs, pg_get_function_identity_arguments(p.oid) as args from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'app' and p.prokind = 'f' and pg_get_functiondef(p.oid) ~ 'house_guide' loop
    if f.proname not in ('house_guide_json', 'house_guide_put', 'owner_house_guide', 'owner_house_guide_save', 's_house_guide', 'd_house_guide', 'account_house_guide', 'account_stay_plan', 'door') then perform test.ok('unexpected reader of the guide: ' || f.sig, false); n := n + 1; end if;
  end loop;
  perform test.ok('only the owner, staff and the staying guest''s functions touch the guide', n = 0);
end $$;
select test.eq('and no browser role may call any of them', (select count(*) from pg_proc p where p.proname in ('house_guide_json', 'house_guide_put', 'owner_house_guide', 'owner_house_guide_save', 's_house_guide', 'd_house_guide', 'account_house_guide', 'owner_calendar', 'owner_performance', 'owner_year', 'data_issues_told') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);

-- ---------------------------------------------------------------- own nights and the calendar
select test.lives('the owner blocks nights with a reason', $$select app.owner_own_stay(pg_temp.o('owner'), jsonb_build_object('listing_id', pg_temp.lid(), 'check_in', current_date + 20, 'check_out', current_date + 23, 'reason', 'Family visit'))$$);
select test.throws('not over a booked stay', $$select app.owner_own_stay(pg_temp.o('owner'), jsonb_build_object('listing_id', pg_temp.lid(), 'check_in', current_date + 1, 'check_out', current_date + 2))$$, 'already booked');
select test.ok('staff see it with the reason', exists (select from app.activity where summary like '%Guide House: Family visit'));
update app.setting set value = '{"on": true, "max_nights": 5, "max_per_year": 6}' where key = 'owner_own_stay';
select test.throws('the longest block is a setting', $$select app.owner_own_stay(pg_temp.o('owner'), jsonb_build_object('listing_id', pg_temp.lid(), 'check_in', current_date + 30, 'check_out', current_date + 36))$$, 'up to 5 nights');
insert into app.booking (listing_id, customer_id, check_in, check_out, guests, purpose, estimate_cents, total_cents, status, source) select pg_temp.lid(), customer_id, make_date(extract(year from current_date)::integer + 1, 6, 1), make_date(extract(year from current_date)::integer + 1, 6, 5), 1, 'Owner stay', 0, 0, 'confirmed', 'owner' from W where email = 'hg-owner@example.test';
select test.throws('and so is the most in a year', $$select app.owner_own_stay(pg_temp.o('owner'), jsonb_build_object('listing_id', pg_temp.lid(), 'check_in', make_date(extract(year from current_date)::integer + 1, 7, 1), 'check_out', make_date(extract(year from current_date)::integer + 1, 7, 4)))$$, '6 own nights a year');
create temp table C as select app.owner_calendar(pg_temp.o('owner'), jsonb_build_object('listing_id', pg_temp.lid(), 'month', to_char(current_date + 20, 'YYYY-MM'))) as j;
select test.ok('the month shows the own nights by their reason', (select exists (select from jsonb_array_elements(j -> 'spans') x where x ->> 'kind' = 'own' and x ->> 'label' = 'Family visit' and (x ->> 'can_remove')::boolean) from C));
select test.ok('a guest''s name is never on it', (select app.owner_calendar(pg_temp.o('owner'), jsonb_build_object('listing_id', pg_temp.lid()))::text not like '%Guide Guest%'));
select test.throws('another owner''s calendar is shut', $$select app.owner_calendar(pg_temp.o('other'), jsonb_build_object('listing_id', pg_temp.lid()))$$, 'not in your account');

-- ---------------------------------------------------------------- performance: a month with 10 of its nights sold at $100, 2 blocked
create temp table M as select (date_trunc('month', current_date) - interval '2 months')::date as d;
insert into app.booking (listing_id, customer_id, check_in, check_out, guests, estimate_cents, total_cents, status, source, signed_at, paid_at)
  select pg_temp.lid(), (select customer_id from app.booking where id = (select id from B)), d + 4, d + 14, 1, 100000, 100000, 'completed', 'site', now(), now() from M;
insert into app.calendar_block (listing_id, start_date, end_date, reason) select pg_temp.lid(), d + 20, d + 22, 'Repairs' from M;
create temp table P as select app.owner_performance(pg_temp.o('owner'), '{}') as j;
create temp table PM as select x as j from P, jsonb_array_elements(P.j -> 'months') x where x ->> 'month' = (select to_char(d, 'YYYY-MM') from M);
select test.eq('ten nights booked for $1,000', (select (j ->> 'booked') || ':' || (j ->> 'revenue_cents') from PM), '10:100000');
select test.eq('blocked nights are not counted as open', (select (j ->> 'nights')::integer - (j ->> 'available')::integer from PM), 2);
select test.eq('the next 90 days leave out the owner''s own nights', (select (j -> 'next90' ->> 'booked')::integer from P), 3);
select test.eq('an owner with nothing live gets an empty page, not an error', (select jsonb_array_length(app.owner_performance(pg_temp.o('other'), '{}') -> 'months')), 0);

-- ---------------------------------------------------------------- the year, for taxes
insert into app.owner_statement (owner_id, period, status, lines, expenses, stays_cents, fee_cents, damage_cents, expense_cents, net_cents, sent_at)
  select id, '2025-03-01', 'sent', '[{"listing":"Guide House","nights":10,"base_cents":100000,"fee_cents":20000,"damage_cents":0}]', '[{"listing":"Guide House","category":"Repairs","amount_cents":5000}]', 100000, 20000, 0, 5000, 75000, now() from W where email = 'hg-owner@example.test';
insert into app.owner_statement (owner_id, period, status, stays_cents, net_cents) select id, '2025-04-01', 'draft', 999, 999 from W where email = 'hg-owner@example.test';
create temp table Z as select app.owner_year(pg_temp.o('owner'), 2025) as j;
select test.eq('the year adds sent statements only', (select jsonb_array_length(j -> 'months') || ':' || (j -> 'months' -> 0 ->> 'net_cents') || ':' || (j -> 'properties' -> 0 ->> 'expense_cents') || ':' || (j -> 'years')::text from Z), '1:75000:5000:[2025]');
select test.eq('another owner sees none of it', (select jsonb_array_length(app.owner_year(pg_temp.o('other'), 2025) -> 'months')), 0);

-- ---------------------------------------------------------------- data checks in the person's own words
select test.ok('every check has words for the person it is about', not exists (select from app.data_check c where c.subject in ('owner', 'guest') and app.data_issue_told(c.key) is null));
select test.ok('the owner reads no staff wording', (select app.owner_home(pg_temp.o('owner')) ->> 'data_checks' not like '%The owner%' and app.owner_home(pg_temp.o('owner')) ->> 'data_checks' not like '%Finance%'));
update app.setting s set value = keep.value from keep where keep.key = s.key and s.value is distinct from keep.value;
