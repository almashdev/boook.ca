-- 0279 (almash REQ-150): a long stay paid in parts on one schedule.
set timezone to 'America/Toronto';
select test.suite('pay in parts');
create temp table keep_pp as select key, value from app.setting;
select test.mk_staff('Pia', 'guest_support');
select test.mk_staff('Fern', 'finance');
select test.mk_staff('Olek', 'operations');
create function pg_temp.stay(n integer, p_in integer, p_nights integer, p_cents integer) returns uuid language plpgsql as $$
declare v uuid; l uuid;
begin
  insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, exact_address, access_code) values ('pp-' || n, 'property', 'Long Place ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, '1 Example Way', '0000') returning id into l;
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'pp-' || n, 'check_in', current_date + greatest(p_in, 2), 'check_out', current_date + greatest(p_in, 2) + p_nights, 'guests', 1, 'name', 'Long Guest ' || n, 'email', 'pp' || n || '@example.test'), 'visitor-pp-000' || n, 'rk-pp-' || n) ->> 'booking_id')::uuid;
  insert into app.offer (booking_id, quote, total_cents, deposit_cents, expires_at) values (v, jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('code', 'nights', 'label', 'Nights', 'amount_cents', p_cents)), 'nights', p_nights, 'nights_cents', p_cents, 'subtotal_cents', p_cents, 'tax_cents', 0, 'total_cents', p_cents), p_cents, 0, now() + interval '2 days');
  update app.booking set status = 'offered', total_cents = p_cents, check_in = current_date + p_in, check_out = current_date + p_in + p_nights where id = v;
  return v;
end $$;
create function pg_temp.sign(k uuid) returns void language sql as $$
  select app.offer_sign((select token from app.offer where booking_id = k and status = 'sent'), 'Long Guest', true, 'ip', 'data:image/png;base64,' || repeat('A', 300)) $$;
create function pg_temp.does(p_who text, p_name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_do', p_name, p) $$;
create function pg_temp.tok(k uuid) returns text language sql as $$ select token from app.offer where booking_id = k order by sent_at desc limit 1 $$;
create temp table s as select pg_temp.stay(1, 10, 92, 900001) as a, pg_temp.stay(2, 10, 7, 70000) as b, pg_temp.stay(3, 10, 40, 400000) as c;

select test.eq('a whole price stays one amount', app.pay_now_cents(a) || ' ' || app.confirm_cents(a), '0 900001') from s;
select test.throws('a short stay is not split', format($$ select app.door(test.id('staff:Pia'), 'aal2', 'staff_do', 'pay_plan_set', '{"id": "%s", "parts": 2}') $$, b), 'Parts are for stays of 28 nights or more.') from s;
select test.throws('Operations does not', format($$ select app.door(test.id('staff:Olek'), 'aal2', 'staff_do', 'pay_plan_set', '{"id": "%s", "parts": 3}') $$, a), 'Your role does not allow this.') from s;
select pg_temp.does('Pia', 'pay_plan_set', jsonb_build_object('id', a, 'parts', 3)) from s;
select test.eq('every cent is in a part', (select string_agg(x.cents::text, ' ' order by x.n) || ' ' || sum(x.cents) from s, app.pay_plan(a) x), '300000 300000 300001 900001');
select test.ok('the others are a month apart from check-in', (select bool_and(x.due_on = (current_date + 10 + make_interval(months => x.n - 1))::date) from s, app.pay_plan(a) x where x.n > 1));
select test.ok('the offer asks for the first part', (select (app.offer_view(pg_temp.tok(a)) ->> 'pay_now_cents')::int = 300000 and jsonb_array_length(app.offer_view(pg_temp.tok(a)) -> 'plan') = 3 from s));
select pg_temp.sign(a) from s;
select test.ok('the signed agreement has the schedule', (select document like '%Paying in parts%$3,000.00 when you sign this agreement%$3,000.01 by %' from app.signature, s where booking_id = a));
select test.eq('the next payment is the first part', app.pay_now_cents(a), 300000) from s;
update app.setting set value = 'true' where key = 'payments_enabled';
select test.eq('a card form asks for that part', (app.payment_start(pg_temp.tok(a)) ->> 'amount_cents')::int, 300000) from s;
select pg_temp.does('Fern', 'payment_manual', jsonb_build_object('id', a, 'amount', '3000', 'method', 'etransfer')) from s;
select test.eq('the first part confirms the stay, the rest stays open', (select k.status || ' ' || (k.paid_at is not null) || ' ' || app.booking_balance_cents(k.id) || ' ' || app.pay_due_cents(k.id) || ' ' || app.pay_now_cents(k.id) from app.booking k, s where k.id = a), 'confirmed true 600001 0 300000');
select test.ok('a part that is not due holds nothing up', (select (x ->> 'done')::boolean and x ->> 'label' = 'Parts due so far are paid' from s, jsonb_array_elements(app.stay_ready(a)) x where x ->> 'key' = 'pay'));
select test.eq('an e-Transfer of one part fits', (select owed_cents || ' ' || parts::text from app._bank_owed(), s where item = 'stay:' || a), '600001 {300000,300001}');
select test.ok('the price goes up: the last part takes it', (select (select string_agg(x.cents::text, ' ' order by x.n) from app.pay_plan(a) x) = '300000 300000 310001' from s, lateral (select pg_temp.does('Pia', 'price_change', jsonb_build_object('id', a, 'op', 'add', 'label', 'Parking', 'amount', '100', 'tell', 'false'))) z) is not null);
select test.eq('and no cent is lost', (select string_agg(x.cents::text, ' ' order by x.n) from s, app.pay_plan(a) x), '300000 300000 310001');

-- a late part
update app.booking set check_in = current_date - 40, check_out = current_date + 52, status = 'checked_in' from s where id = a;
update app.pay_plan_part set due_on = current_date + case n when 2 then -1 else 20 end from s where booking_id = a and n > 1;
select test.eq('reminders are off at first', (app.setting('pay_plan_reminders') ->> 'on')::boolean, false);
select test.eq('so nobody is written to', app.pay_plan_rounds(), 0);
select test.ok('a late part is a To do of Guest support on that stay', exists (select from app.todo, s where ref = 'planlate:' || a || ':2:' || (current_date - 1) and role = 'guest_support' and url = '/staff/requests/' || a and done_at is null));
select test.ok('Finance sees it on Payments', (select x ->> 'late' = 'true' and (x ->> 'open_cents')::int = 300000 from s, jsonb_array_elements(app.door(test.id('staff:Fern'), 'aal2', 'staff_read', 'money', '{}') #> '{parts,rows}') x where x ->> 'booking_id' = a::text));
update app.setting set value = '{"on": true, "days_before": 3}' where key = 'pay_plan_reminders';
select app.pay_plan_rounds(); select app.pay_plan_rounds();
select test.ok('while they are on, one reminder in the daytime and no second one', (select count(*) = case when extract(hour from now()) between 9 and 19 then 1 else 0 end from app.notice, s where once_key like 'stay_payment_late:' || a || '%'));
select test.throws('a part keeps its order', format($$ select app.door(test.id('staff:Pia'), 'aal2', 'staff_do', 'pay_plan_move', '{"id": "%s", "n": 2, "due_on": "%s"}') $$, a, current_date + 30), 'The parts stay in order: pick a day between the part before and the part after.') from s;
select pg_temp.does('Pia', 'pay_plan_move', jsonb_build_object('id', a, 'n', 2, 'due_on', current_date + 2)) from s;
select test.ok('another day: its To do closes', (select done_at is not null from app.todo, s where ref = 'planlate:' || a || ':2:' || (current_date - 1)));
select test.ok('and the guest is told', exists (select from app.notice n join app.booking k on k.customer_id = n.customer_id join s on s.a = k.id where n.code = 'stay_payment_plan'));
select pg_temp.does('Fern', 'payment_manual', jsonb_build_object('id', a, 'amount', '6100.01', 'method', 'cash')) from s;
select test.eq('all of it at once is fine', (select app.pay_now_cents(a) || ' ' || app.booking_balance_cents(a) from s), '0 0');

-- the plan taken away before the guest paid, and money taken back
select pg_temp.does('Pia', 'pay_plan_set', jsonb_build_object('id', c, 'parts', 2)) from s;
select pg_temp.sign(c) from s;
select pg_temp.does('Fern', 'payment_manual', jsonb_build_object('id', c, 'amount', '2000', 'method', 'cash')) from s;
select pg_temp.does('Fern', 'payment_fix', jsonb_build_object('id', c, 'payment_id', (select id from app.payment where booking_id = c), 'reason', 'Typed on the wrong stay')) from s;
select test.ok('the first part taken back: not paid any more', (select k.paid_at is null and app.pay_now_cents(k.id) = 200000 from app.booking k, s where k.id = c));
select pg_temp.does('Pia', 'pay_plan_remove', jsonb_build_object('id', c)) from s;
select test.eq('without parts the whole price is open', app.pay_now_cents(c), 400000) from s;
update app.setting s set value = k.value from keep_pp k where k.key = s.key and s.value is distinct from k.value;
