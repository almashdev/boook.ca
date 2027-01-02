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
select test.ok('the signed agreement has the schedule', (select document like '%Paying in parts%$3,000.00 when you sign this agreement%$3,000.01 by %' and document not like '%paid in full to confirm%' from app.signature, s where booking_id = a));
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

-- a first part that opens again on a confirmed stay is not forgotten
create temp table s2 as select pg_temp.stay(4, 10, 92, 900000) as d, pg_temp.stay(5, 10, 92, 900000) as e;
select pg_temp.does('Pia', 'pay_plan_set', jsonb_build_object('id', x, 'parts', 3)), pg_temp.sign(x) from s2, unnest(array[d, e]) x;
select test.eq('the email that confirms the stay gets what came in, not the price', (select (r ->> 'confirmed') || ' ' || (r ->> 'paid_cents') || ' ' || (r ->> 'total') from (select pg_temp.does('Fern', 'payment_manual', jsonb_build_object('id', d, 'amount', '3000', 'method', 'cash')) as r from s2) z), 'true 300000 $9,000.00');
select pg_temp.does('Pia', 'pay_plan_set', jsonb_build_object('id', d, 'parts', 2)) from s2;
select test.eq('split again: what is open of the first part is on Payments', (select string_agg(x.n || ' ' || x.open_cents, ', ') from s2, app.pay_plan_open(7) x where x.booking_id = d), '1 150000');
update app.pay_plan_part set due_on = current_date - 1 from s2 where booking_id = d and n = 1;
select app.pay_plan_rounds();
select test.ok('and when its day went by it is a To do', exists (select from app.todo, s2 where ref = 'planlate:' || d || ':1:' || (current_date - 1) and done_at is null));

-- the owner is paid for the stay once the guest paid all of it
create temp table ow as select gen_random_uuid() as id, gen_random_uuid() as cust, date_trunc('month', current_date)::date as m;
insert into app.customer (id, email, name) select cust, 'pp-owner@example.test', 'Parts Owner' from ow;
insert into app.owner (id, customer_id, status) select id, cust, 'active' from ow;
update app.listing set owner_id = ow.id from ow where slug = 'pp-4';
update app.booking k set status = 'checked_out', checked_out_at = now(), check_in = m - 62, check_out = m - 2 from s2, ow where k.id = d;
insert into app.owner_expense (listing_id, owner_id, spent_on, amount_cents, category, note, charge_owner, paid_with) select l.id, ow.id, m - 3, 100, 'other', 'A key', true, 'company' from app.listing l, ow where slug = 'pp-4';
create temp table st as select app.statement_build(id, (m - 1)) as id from ow;
select test.eq('a part is open: the stay is not on the statement, and the statement says so', (select jsonb_array_length(v -> 'lines') || ' ' || (v ->> 'net_cents') || ' ' || (v ->> 'waiting') from (select app.statement_view(id) as v from st) z), (select '0 -100 ["' || k.number || ', Long Place 4"]' from app.booking k, s2 where k.id = d));
select app.owner_notice_stay(d, 'completed') from s2;
select test.ok('the owner reads when it comes', exists (select from app.notice n, ow where n.customer_id = ow.cust and n.code = 'owner_stay_completed' and n.body like '%goes on the next statement once the guest has paid every part.'));
select test.throws('the parts cannot be taken away to get round it', format($$ select pg_temp.does('Pia', 'pay_plan_remove', '{"id": "%s"}') $$, d), 'The guest has checked out, so the parts stay. Record each payment here.') from s2;
select pg_temp.does('Fern', 'statement_send', jsonb_build_object('id', id)) from st;
select test.ok('no payout while a part is open', (select payout_id is null and status = 'sent' from app.owner_statement where id = (select id from st)));
select pg_temp.does('Fern', 'payment_manual', jsonb_build_object('id', d, 'amount', '6000', 'method', 'cash')) from s2;
create temp table st2 as select app.statement_build(id, m) as id from ow;
select test.eq('all is paid: it is on the next statement, whole', (select (v #>> '{lines,0,base_cents}') || ' ' || jsonb_array_length(v -> 'lines') || ' ' || (v ->> 'waiting') from (select app.statement_view(id) as v from st2) z), '900000 1 []');
select pg_temp.does('Fern', 'statement_send', jsonb_build_object('id', id)) from st2;
select test.ok('and once only', (select app.statement_build(ow.id, (m + interval '1 month')::date) is null from ow));

-- extra nights on a stay paid in parts are in the last part
select pg_temp.does('Fern', 'payment_manual', jsonb_build_object('id', e, 'amount', '3000', 'method', 'cash')) from s2;
create temp table ss as select md5(random()::text) || md5(random()::text) as s;
insert into app.customer_session (token_hash, customer_id, expires_at) select app.token_hash(s), k.customer_id, now() + interval '1 day' from ss, s2 join app.booking k on k.id = s2.e;
create function pg_temp.more(k uuid, p_cents integer) returns uuid language sql as $$
  insert into app.stay_ask (booking_id, kind, want_date, quote, amount_cents, status, auto, decided_at) select b.id, 'extend', b.check_out + 2, jsonb_build_object('lines', '[]'::jsonb, 'nights', 2, 'nights_cents', p_cents, 'total_cents', p_cents), p_cents, 'approved', true, now() from app.booking b where b.id = k returning id $$;
create temp table a1 as select pg_temp.more(e, 50000) as id from s2;
create function pg_temp.seen(p_id uuid) returns jsonb language sql as $$ select x from ss, s2 join app.booking k on k.id = s2.e, jsonb_array_elements(app.account_stay_plan(s, k.number) -> 'asks') x where x ->> 'id' = p_id::text $$;
select test.eq('the guest reads that before they say yes', (select pg_temp.seen(id) ->> 'last_part' from a1), 'true');
select test.ok('yes: no page to pay now', (select app.account_ask_accept(s, k.number, a1.id) -> 'offer_token' = 'null'::jsonb from ss, a1, s2 join app.booking k on k.id = s2.e));
select test.eq('the last part has them, they have no day to come off', (select (select string_agg(x.cents::text, ' ' order by x.n) from app.pay_plan(e) x) || ' ' || app.pay_now_cents(e) || ' ' || (select (pay_by is null) || ' ' || (owner_at is not null) from app.stay_ask join a1 using (id)) || ' ' || (select pg_temp.seen(id) ->> 'last_part' from a1) from s2), '300000 300000 350000 300000 true true true');
select pg_temp.does('Fern', 'payment_manual', jsonb_build_object('id', e, 'amount', '6000', 'method', 'cash')) from s2;
select app.stay_asks_close();
select test.eq('only they are open: they still stay on', (select k.check_out = k.check_in + 94 and app.booking_balance_cents(k.id) = 50000 from app.booking k, s2 where k.id = e), true);
select pg_temp.does('Fern', 'payment_manual', jsonb_build_object('id', e, 'amount', '500', 'method', 'cash')) from s2;
select test.ok('paid with the last part', (select paid_at is not null from app.stay_ask join a1 using (id)));
create temp table a2 as select pg_temp.more(e, 20000) as id from s2;
select test.ok('every part is paid: more nights are paid at once', (select (pg_temp.seen(a2.id) ->> 'last_part') = 'false' and app.account_ask_accept(s, k.number, a2.id) ->> 'offer_token' is not null from ss, a2, s2 join app.booking k on k.id = s2.e));
select test.eq('just that amount, by its own day', (select app.pay_now_cents(e) || ' ' || (select pay_by is not null from app.stay_ask join a2 using (id)) || ' ' || (select count(*) from app.pay_plan(e) x where x.open_cents > 0 and x.due_on < current_date) from s2), '20000 true 0');
update app.setting s set value = k.value from keep_pp k where k.key = s.key and s.value is distinct from k.value;
