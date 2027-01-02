-- 0242 REQ-135: when a stay ends, extra nights that were agreed, never paid and never used come off; used nights stay owed.
set timezone to 'America/Toronto';
select test.suite('stay over');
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
  select 'so-' || n, 'property', 'Stay Over ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 8000 from generate_series(1, 2) n;
create function pg_temp.stay(n integer, p_in date, p_nights integer) returns uuid language plpgsql as $$
declare v uuid; o uuid; v_total integer;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'so-' || n, 'check_in', p_in, 'check_out', p_in + p_nights, 'guests', 1, 'name', 'Ask Guest', 'email', 'so' || n || '-' || (p_in - current_date) || '@example.test'), 'visitor-so-000' || n || (p_in - current_date), 'rk-so-' || n || '-' || (p_in - current_date)) ->> 'booking_id')::uuid;
  o := (app.offer_make(v, test.id('staff:Mona')) ->> 'offer_id')::uuid;
  update app.offer set status = 'accepted', accepted_at = now() where id = o returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now(), total_cents = v_total where id = v;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) values (v, 'stay', 'etransfer', v_total, 'succeeded', 'manual', now());
  perform app.booking_settle(v);
  return v;
end $$;
select test.mk_staff('Oksana', 'operations');
create function pg_temp.k(p uuid) returns app.booking language sql as $$ select k from app.booking k where id = p $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
-- a stay that ends today, with two more nights approved and accepted by the guest
create function pg_temp.longer(n integer, p_accept boolean default true) returns uuid language plpgsql as $$
declare v uuid := pg_temp.stay(n, pg_temp.today() + 2, 3); s text; a uuid;
begin
  s := pg_temp.session((pg_temp.k(v)).customer_id);
  a := (app.account_ask(s, (pg_temp.k(v)).number, jsonb_build_object('kind', 'extend', 'check_out', (pg_temp.k(v)).check_out + 2)) ->> 'id')::uuid;
  perform pg_temp.door('Gina', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', a, 'action', 'approve'));
  if p_accept then perform app.account_ask_accept(s, (pg_temp.k(v)).number, a); end if;
  return v;
end $$;
-- p_day is the first of the extra nights, seen from today
create function pg_temp.at_the_end(p uuid, p_day integer) returns void language plpgsql as $$
declare d integer := (select (before ->> 'check_out')::date from app.stay_ask where booking_id = p and status = 'accepted') - pg_temp.today() - p_day;
begin
  update app.stay_ask set before = before || jsonb_build_object('check_out', (before ->> 'check_out')::date - d), want_date = want_date - d where booking_id = p;
  update app.booking set check_in = check_in - d, check_out = check_out - d, status = 'checked_in', checked_in_at = now() where id = p;
end $$;

-- left on the day the stay first ended: nothing is owed for nights nobody used
create temp table A as select pg_temp.longer(1) as id;
select pg_temp.at_the_end((select id from A), 0);
select test.ok('accepted and not paid: the nights are owed while the stay runs', (select app.booking_balance_cents(id) > 0 from A));
select token as tok from app.offer where booking_id = (select id from A) and status = 'accepted' \gset
select pg_temp.door('Oksana', 'staff_do', 'check_out', jsonb_build_object('id', id)) as mail from A \gset
select test.eq('checked out: the nights came off and nothing is owed', (select (pg_temp.k(id)).status || ':' || app.booking_balance_cents(id) || ':' || ((pg_temp.k(id)).check_out = pg_temp.today()) from A), 'checked_out:0:true');
select test.eq('the change is marked as taken back', (select status from app.stay_ask where booking_id = (select id from A)), 'undone');
select test.eq('the offer is what was signed', (select o.total_cents = (pg_temp.k(A.id)).total_cents and o.total_cents = (o.quote ->> 'total_cents')::integer from app.offer o join A on A.id = o.booking_id where o.status = 'accepted'), true);
select test.ok('the pay link asks for nothing', (app.payment_start(:'tok') ->> 'paid')::boolean);
select test.eq('the guest is told once that nothing is owed for them', (select count(*) from app.notice where customer_id = (select (pg_temp.k(id)).customer_id from A) and title like 'Your extra nights to % came off'), 1::bigint);
select test.eq('no reminder goes out for it', (select count(*) from jsonb_array_elements(app.balance_reminders()) m where m ->> 'number' = (select (pg_temp.k(id)).number from A)), 0::bigint);

-- the guest checks out on their own: the same rule
create temp table S as select pg_temp.longer(2) as id;
select pg_temp.at_the_end((select id from S), 0);
select app.account_self_check(pg_temp.session((pg_temp.k(id)).customer_id), (pg_temp.k(id)).number, 'out') from S;
select test.eq('a guest who checks out alone owes nothing for them either', (select (pg_temp.k(id)).status || ':' || app.booking_balance_cents(id) from S), 'checked_out:0');

-- the guest slept there: it stays owed
update app.booking set status = 'completed' where id in ((select id from A), (select id from S));
create temp table U as select pg_temp.longer(1) as id;
select pg_temp.at_the_end((select id from U), -1);
select pg_temp.door('Oksana', 'staff_do', 'check_out', jsonb_build_object('id', id)) from U;
select test.ok('nights that were used stay owed', (select app.booking_balance_cents(id) > 0 and (select status from app.stay_ask where booking_id = U.id) = 'accepted' from U));

-- paid: nothing is taken back
create temp table P as select pg_temp.longer(2) as id;
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'stay', 'etransfer', app.booking_balance_cents(id), 'succeeded', 'manual', now() from P;
select pg_temp.at_the_end((select id from P), 0);
select pg_temp.door('Oksana', 'staff_do', 'check_out', jsonb_build_object('id', id)) from P;
select test.eq('nights that were paid stay on the stay', (select status from app.stay_ask where booking_id = (select id from P)), 'accepted');

-- a card payment that was on its way when the guest left reaches Finance
update app.booking set status = 'completed' where id in ((select id from U), (select id from P));
create temp table C as select pg_temp.longer(1) as id;
select pg_temp.at_the_end((select id from C), 0);
insert into app.payment (booking_id, kind, method, amount_cents, provider, provider_ref) select id, 'stay', 'card', app.booking_balance_cents(id), 'fake', 'so_flight' from C;
select pg_temp.door('Oksana', 'staff_do', 'check_out', jsonb_build_object('id', id)) from C;
select app.payment_event('{"event_id": "so_ev1", "type": "paid", "provider_ref": "so_flight"}');
select test.eq('money that came too late is a To do for Finance', (select count(*) from app.todo where ref like 'overpaid:%' and done_at is null and url = '/staff/requests/' || (select id from C)), 1::bigint);

-- asks without an answer end with the stay
create temp table N as select pg_temp.stay(2, pg_temp.today() + 20, 2) as id;
select app.account_ask(pg_temp.session((pg_temp.k(id)).customer_id), (pg_temp.k(id)).number, '{"kind": "late_check_out", "time": "15:00"}') ->> 'id' as ask from N \gset
select pg_temp.door('Gina', 'staff_do', 'stay_cancel', jsonb_build_object('id', id, 'reason', 'The guest cannot come')) from N;
select test.eq('cancelled: the open ask and its To do close', (select status from app.stay_ask where id = :'ask') || ':' || (select count(*) from app.todo where ref = 'stayask:' || :'ask' and done_at is null), 'withdrawn:0');
select test.eq('only the server calls these', (select count(*) from pg_proc p where p.proname in ('stay_asks_end', 'stay_ask_take_back') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);

-- mail that was tried and is not out
select (app.tick_housekeeping() ->> 'stale')::integer as stale \gset
insert into app.notification_outbox (to_address, subject, html, body_text, category, attempts, created_at, send_after) values ('tried@example.test', 's', 'h', 't', 'transactional', 1, now() - interval '1 hour', now() + interval '1 hour'),
  ('planned@example.test', 's', 'h', 't', 'transactional', 0, now() - interval '1 hour', now() + interval '1 hour');
select test.eq('mail that was refused counts as waiting, mail planned for later does not', (app.tick_housekeeping() ->> 'stale')::integer, :stale + 1);
delete from app.notification_outbox where to_address in ('tried@example.test', 'planned@example.test');
-- texts say when they were made, and one that is kept back is no wrong number
insert into app.text_outbox (to_e164, body, created_at) values ('+15555550177', 'Your room is ready', now() - interval '10 minutes');
select test.ok('the hub hears when a text was made', (select (e ->> 'written_at')::timestamptz between now() - interval '15 minutes' and now() - interval '9 minutes' from jsonb_array_elements(app.texts_take(50)) e where e ->> 'to' = '+15555550177'));
delete from app.text_outbox where to_e164 = '+15555550177';

-- To dos: each role sees its own on Today, and Done is not offered where it is refused
create function pg_temp.todo(who text, p_ref text, p_read text, p_list text) returns jsonb language sql as $$
  select e from jsonb_array_elements(pg_temp.door(who, 'staff_read', p_read, '{}') -> p_list) e where e ->> 'id' = (select id::text from app.todo where ref = p_ref) $$;
select 'booking:' || (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'so-2', 'check_in', pg_temp.today() + 60, 'check_out', pg_temp.today() + 62, 'guests', 1, 'name', 'Todo Guest', 'email', 'so-todo@example.test'), 'visitor-so-todo1', 'rk-so-todo1') ->> 'booking_id') as ref \gset
update app.todo set priority = 1, created_at = now() + interval '1 day' where ref = :'ref';
select test.eq('Guest support sees the new request on Today, with what closes it', pg_temp.todo('Gina', :'ref', 'today', 'todos') ->> 'waits_for', 'the stay request is answered');
select test.ok('Finance does not get it on Today, and still finds it under Everyone', pg_temp.todo('Mona', :'ref', 'today', 'todos') is null and pg_temp.todo('Mona', :'ref', 'tasks', 'open') ->> 'waits_for' = 'the stay request is answered');
select test.throws('closing it by hand is refused with the same words', format($$select pg_temp.door('Gina', 'staff_do', 'todo_close', jsonb_build_object('id', (select id from app.todo where ref = %L)))$$, :'ref'), 'when the stay request is answered');
update app.booking set status = 'declined' where 'booking:' || id = :'ref';
select test.ok('answered: nothing waits any more', (select app.todo_waits_for(t) is null from app.todo t where ref = :'ref'));
update app.setting s set value = keep.value from keep where keep.key = s.key and s.value is distinct from keep.value;
