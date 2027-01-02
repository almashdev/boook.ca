-- 0145: a guest asks to stay longer, come in earlier or leave later. Nights are checked, priced by the one quote function,
-- answered by staff, and added only by the guest's own yes; the added price becomes a balance to pay, never a charge.
set timezone to 'America/Toronto';
select test.suite('stay asks');
create temp table keep as select key, value from app.setting;
update app.setting set value = value || '{"auto": false}' where key = 'stay_asks'; -- the path where a person answers
update app.setting set value = 'false' where key = 'guest_id_required';
select test.mk_staff('Mona', 'finance');
select test.mk_staff('Gina', 'guest_support');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, cleaning_fee_cents)
  select 'sa-' || n, 'property', 'Stay Ask ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 8000 from generate_series(1, 2) n;
create function pg_temp.stay(n integer, p_in date, p_nights integer) returns uuid language plpgsql as $$
declare v uuid; o uuid; v_total integer;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'sa-' || n, 'check_in', p_in, 'check_out', p_in + p_nights, 'guests', 1, 'name', 'Ask Guest', 'email', 'sa' || n || '-' || (p_in - current_date) || '@example.test'), 'visitor-sa-000' || n || (p_in - current_date), 'rk-sa-' || n || '-' || (p_in - current_date)) ->> 'booking_id')::uuid;
  o := (app.offer_make(v, test.id('staff:Mona')) ->> 'offer_id')::uuid;
  update app.offer set status = 'accepted', accepted_at = now() where id = o returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now(), total_cents = v_total where id = v;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) values (v, 'stay', 'etransfer', v_total, 'succeeded', 'manual', now());
  perform app.booking_settle(v);
  return v;
end $$;
create temp table B as select pg_temp.stay(1, current_date + 4, 3) as id;
create temp table A as select k.id, k.number, k.check_in, k.check_out, k.total_cents, pg_temp.session(k.customer_id) as s from app.booking k where id = (select id from B);
create temp table B2 as select pg_temp.stay(1, current_date + 12, 2) as id;
create temp table O as select pg_temp.session(customer_id) as s, number from app.booking where id = (select id from B2);
select test.eq('the stay is confirmed and paid', (select status || ':' || app.booking_balance_cents(id) from app.booking where id = (select id from A)), 'confirmed:0');

-- the quote
create temp table Q as select app.account_extend_quote(s, number, check_out + 2) as j from A;
select test.eq('two more nights at the nightly price', (select (j ->> 'nights_cents')::integer from Q), 20000);
select test.ok('no second cleaning fee, and tax on the nights alone', (select not exists (select from jsonb_array_elements(j -> 'lines') l where l ->> 'code' = 'cleaning') and (j ->> 'total_cents')::integer = 20000 + (j ->> 'tax_cents')::integer
  and (j ->> 'tax_cents')::integer = (select sum(round(20000 * rate_bps / 10000.0))::integer from app.tax_rule t where active and (city_id = 'toronto' or city_id is null and not exists (select from app.tax_rule y where y.active and y.city_id = 'toronto' and y.code = t.code)) and (max_nights is null or max_nights >= 2)) from Q));
select test.eq('the lines add up to the total', (select sum((l ->> 'amount_cents')::integer)::integer from Q, jsonb_array_elements(j -> 'lines') l), (select (j ->> 'total_cents')::integer from Q));
select test.throws('taken nights are refused', $$select app.account_extend_quote(s, number, check_out + 7) from A$$, 'taken');
select test.throws('another guest cannot price or ask on this stay', $$select app.account_extend_quote((select s from O), number, check_out + 1) from A$$, 'not found');
select test.throws('no session, no answer', $$select app.account_ask('nobody', number, '{"kind":"extend"}') from A$$, 'not found');
select test.throws('the day must be after check-out', $$select app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out)) from A$$, 'after your check-out');

-- a tax for short stays only (27 nights here) is not taken on nights that make the whole stay longer than that
create temp table LT as select app.extension_quote(k, k.check_in + 30) as long, app.extension_quote(k, k.check_in + 27) as short from app.booking k where id = (select id from A);
select test.ok('short stay tax: not once the whole stay is past its limit', (select not exists (select from jsonb_array_elements(long -> 'lines') l where l ->> 'code' = 'tax_mat') and (long ->> 'total_cents')::integer = (select sum((l ->> 'amount_cents')::integer) from jsonb_array_elements(long -> 'lines') l) from LT));
select test.ok('and still taken up to it', (select exists (select from jsonb_array_elements(short -> 'lines') l where l ->> 'code' = 'tax_mat') from LT));

-- asking
create temp table R as select app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out + 2, 'note', 'Our flight moved')) as j from A;
select test.eq('staff get one To do for it', (select count(*) from app.todo where ref = 'stayask:' || (select j ->> 'id' from R) and role = 'guest_support' and done_at is null), 1::bigint);
select test.throws('one open ask of a kind at a time', $$select app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out + 1)) from A$$, 'already asked');
select test.eq('asking changes nothing on the stay', (select check_out from app.booking where id = (select id from A)), (select check_out from A));
select test.throws('the guest cannot accept before staff answer', $$select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R)) from A$$, 'not waiting');
select test.throws('Finance does not answer it', $$select pg_temp.door('Mona', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select j ->> 'id' from R), 'action', 'approve'))$$, 'role does not allow');
select pg_temp.door('Gina', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select j ->> 'id' from R), 'action', 'approve'));
select test.eq('approved: still not on the stay, nothing owed', (select a.status || ':' || app.booking_balance_cents(a.booking_id) || ':' || (k.check_out = (select check_out from A)) from app.stay_ask a join app.booking k on k.id = a.booking_id where a.id = (select (j ->> 'id')::uuid from R)), 'approved:0:true');
select test.eq('the guest is told, and the To do closes', (select (select count(*) from app.notice where code = 'stay_ask_answer' and customer_id = (select customer_id from app.booking where id = (select id from A))) || ':' || (select count(*) from app.todo where ref like 'stayask:%' and done_at is null)), '1:0');

-- accepting
create temp table Y as select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R)) as j from A;
select test.eq('accepted: the stay is longer', (select check_out from app.booking where id = (select id from A)), (select check_out + 2 from A));
select test.eq('the price is a balance to pay, not a charge', (select app.booking_balance_cents(id) from A), (select (j ->> 'total_cents')::integer from Q));
select test.eq('no payment was made by it', (select count(*) from app.payment where booking_id = (select id from A)), 1::bigint);
select test.eq('the pay page asks for the balance only', (select (app.offer_view(j ->> 'offer_token') ->> 'due_cents')::integer from Y), (select (j ->> 'total_cents')::integer from Q));
select test.eq('offer, booking and lines agree', (select (o.total_cents = k.total_cents and o.total_cents = (o.quote ->> 'total_cents')::integer and o.total_cents = (select sum((l ->> 'amount_cents')::integer) from jsonb_array_elements(o.quote -> 'lines') l) and (o.quote ->> 'nights')::integer = 5)::text from app.offer o join app.booking k on k.id = o.booking_id where k.id = (select id from A) and o.status = 'accepted'), 'true');
select test.throws('it cannot be accepted twice', $$select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R)) from A$$, 'not waiting');
select test.throws('and only so many nights at once', $$select app.account_extend_quote((select s from O), (select number from O), current_date + 14 + 70)$$, 'up to');
-- not paid: staff take it back
select pg_temp.door('Gina', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select j ->> 'id' from R), 'action', 'undo'));
select test.eq('taken back: dates, total and balance as signed', (select (k.check_out = a.check_out and k.total_cents = a.total_cents)::text || ':' || app.booking_balance_cents(k.id) from app.booking k join A a on a.id = k.id), 'true:0');
-- paid: it stays
create temp table R2 as select app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out + 1)) as j from A;
select pg_temp.door('Gina', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select j ->> 'id' from R2), 'action', 'approve', 'amount', '20'));
select test.eq('staff may take an amount off the nights', (select (quote ->> 'nights_cents')::integer from app.stay_ask where id = (select (j ->> 'id')::uuid from R2)), 8000);
select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R2)) from A;
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'stay', 'etransfer', app.booking_balance_cents(id), 'succeeded', 'manual', now() from A;
select test.eq('paid: nothing owed', (select app.booking_balance_cents(id) from A), 0);
select test.throws('a paid change cannot be taken back here', $$select pg_temp.door('Gina', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select j ->> 'id' from R2), 'action', 'undo'))$$, 'has paid');

-- times
select test.throws('earlier means earlier', $$select app.account_ask(s, number, '{"kind":"early_check_in","time":"23:00"}') from A$$, 'before the check-in');
create temp table T as select app.account_ask(s, number, '{"kind":"early_check_in","time":"13:00"}') as j from A;
select test.throws('a no needs a reason', $$select pg_temp.door('Gina', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select j ->> 'id' from T), 'action', 'decline'))$$, 'Say why');
select pg_temp.door('Gina', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select j ->> 'id' from T), 'action', 'approve'));
select test.eq('a free earlier check-in is on the stay at once', (select app.stay_time(k, true) || ':' || (app.booking_mail(k) ->> 'check_in_time') from app.booking k where id = (select id from A)), '13:00:13:00');
create temp table L as select app.account_ask(s, number, '{"kind":"late_check_out","time":"15:00"}') as j from A;
select pg_temp.door('Gina', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select j ->> 'id' from L), 'action', 'approve', 'amount', '30'));
select test.eq('a paid later check-out waits for the guest', (select a.status || ':' || a.amount_cents || ':' || app.stay_time(k, false) from app.stay_ask a join app.booking k on k.id = a.booking_id where a.id = (select (j ->> 'id')::uuid from L)), 'approved:3000:' || (select app.setting_text('check_out_time')));
select app.account_ask_withdraw(s, number, (select (j ->> 'id')::uuid from L)) from A;
select test.eq('the guest can change their mind', (select status from app.stay_ask where id = (select (j ->> 'id')::uuid from L)), 'withdrawn');
select test.eq('the plan lists them with what is owed', (select (p ->> 'balance_cents') || ':' || jsonb_array_length(p -> 'asks') || ':' || (p ->> 'in_time') from (select app.account_stay_plan(s, number) p from A) x), '0:3:13:00');
update app.setting set value = '{"on": false}' where key = 'stay_asks';
select test.throws('switched off, the guest is sent to a message', $$select app.account_ask(s, number, '{"kind":"late_check_out","time":"15:00"}') from A$$, 'Send us a message');
select test.eq('no browser role may call these', (select count(*) from pg_proc p where p.proname in ('account_ask', 'account_ask_accept', 'account_extend_quote', 'account_stay_plan', 'd_stay_ask', 's_stay_asks', 'stay_ask_apply') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);
update app.setting s set value = keep.value from keep where keep.key = s.key and s.value is distinct from keep.value;
