-- 0182: a yes that ends, short-stay tax on a stay that grew long, the refund limit for the whole stay, an instant offer for
-- a known address, the signature words, and To dos only Admins see.
set timezone to 'America/Toronto';
select test.suite('last gaps');
create temp table keep as select key, value from app.setting;
update app.setting set value = value || '{"auto": false}' where key = 'stay_asks'; -- the path where a person answers
update app.setting set value = 'false' where key = 'guest_id_required';
select test.mk_staff('LgAdmin', 'admin');
select test.mk_staff('LgFina', 'finance');
select test.mk_staff('LgGuest', 'guest_support');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, instant_book)
  select 'lg-' || n, 'property', 'Last Gap ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, n = 2 from generate_series(1, 2) n;
create function pg_temp.stay(p_in date, p_nights integer) returns uuid language plpgsql as $$
declare v uuid; o uuid; v_total integer;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'lg-1', 'check_in', p_in, 'check_out', p_in + p_nights, 'guests', 1, 'name', 'Gap Guest', 'email', 'lg-' || (p_in - current_date) || '@example.test'), 'visitor-lg-0001', 'rk-lg-' || (p_in - current_date)) ->> 'booking_id')::uuid;
  o := (app.offer_make(v, test.id('staff:LgFina')) ->> 'offer_id')::uuid;
  update app.offer set status = 'accepted', accepted_at = now() where id = o returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now(), total_cents = v_total where id = v;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) values (v, 'stay', 'etransfer', v_total, 'succeeded', 'manual', now());
  perform app.booking_settle(v);
  return v;
end $$;
create temp table B as select pg_temp.stay(current_date + 4, 20) as id;
create temp table A as select k.id, k.number, k.check_in, k.check_out, k.total_cents, pg_temp.session(k.customer_id) as s from app.booking k where id = (select id from B);
create function pg_temp.answer(p_ask uuid, p_action text) returns jsonb language sql as $$ select pg_temp.door('LgGuest', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', p_ask, 'action', p_action)) $$;

-- 1. a yes ends
create temp table R as select (app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out + 2)) ->> 'id')::uuid as id from A;
select test.ok('a request has no end before we answer', (select app.account_stay_plan(s, number) -> 'asks' -> 0 ->> 'ends_at' is null from A));
select pg_temp.answer(id, 'approve') from R;
select test.eq('a yes shows when it ends, 48 hours on, to the guest', (select (app.account_stay_plan(s, number) -> 'asks' -> 0 ->> 'ends_at')::timestamptz from A), (select decided_at + interval '48 hours' from app.stay_ask where id = (select id from R)));
select test.eq('and to staff', (select pg_temp.door('LgGuest', 'staff_read', 'stay_asks', jsonb_build_object('id', id)) -> 'asks' -> 0 ->> 'ends_at' is not null from A), true);
select test.ok('the message names the day and time', (select body like 'Accept it on your stay page by %. It is then on your stay, and you pay it on the next page.%' from app.notice where once_key like 'stay_ask_answer:' || (select id from R) || ':approve'));
select test.eq('nothing closes early', app.stay_asks_close(), 0);
update app.stay_ask set decided_at = now() - interval '49 hours' where id = (select id from R);
select test.throws('after its end it cannot be accepted', $$select app.account_ask_accept(s, number, (select id from R)) from A$$, 'has ended');
select app.stay_asks_close();
select test.eq('it closes, and the stay is as booked', (select a.status || ':' || (k.check_out = (select check_out from A)) || ':' || app.booking_balance_cents(k.id) from app.stay_ask a join app.booking k on k.id = a.booking_id where a.id = (select id from R)), 'declined:true:0');
select test.eq('the guest is told once', (select count(*) from app.notice where title = 'The change to your stay has ended' and customer_id = (select customer_id from app.booking where id = (select id from A))), 1::bigint);
select test.eq('a second run does nothing', app.stay_asks_close(), 0);
select test.ok('the minute job runs it', (select pg_get_functiondef('app.tick_operations()'::regprocedure) like '%stay_asks_close()%'));

-- 2. tax for short stays
create temp table R2 as select (app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out + 3)) ->> 'id')::uuid as id from A;
select pg_temp.answer(id, 'approve') from R2;
select app.account_ask_accept(s, number, (select id from R2)) from A;
select test.eq('a stay still inside the limit asks nothing', (select count(*) from app.todo where kind = 'tax_check' and url = '/staff/requests/' || (select id from A)), 0::bigint);
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'stay', 'etransfer', app.booking_balance_cents(id), 'succeeded', 'manual', now() from A;
create temp table R3 as select (app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out + 13)) ->> 'id')::uuid as id from A;
select pg_temp.answer(id, 'approve') from R3;
select app.account_ask_accept(s, number, (select id from R3)) from A;
select test.ok('past the limit Finance is asked, with the amount charged', (select role = 'finance' and done_at is null and detail like '%33 nights%27 nights%' || app.money((select sum((l ->> 'amount_cents')::integer)::integer from app.offer o, jsonb_array_elements(o.quote -> 'lines') l where o.booking_id = (select id from A) and o.status = 'accepted' and l ->> 'code' = 'tax_mat')) || '%'
  from app.todo where ref = 'taxcheck:' || (select id from R3)));
select test.eq('no money moves by itself', (select count(*) from app.payment where booking_id = (select id from A) and kind = 'refund'), 0::bigint);
select pg_temp.answer(id, 'undo') from R3;
select test.ok('the change taken back closes the question', (select done_at is not null from app.todo where ref = 'taxcheck:' || (select id from R3)));

create temp table R4 as select (app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out + 12)) ->> 'id')::uuid as id from A;
select pg_temp.answer(id, 'approve') from R4;
select app.account_ask_accept(s, number, (select id from R4)) from A;
select test.ok('past the limit again: asked again', (select done_at is null from app.todo where ref = 'taxcheck:' || (select id from R4)));
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'stay', 'etransfer', app.booking_balance_cents(id), 'succeeded', 'manual', now() from A;
create temp table R5 as select (app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out + 14)) ->> 'id')::uuid as id from A;
select pg_temp.answer(id, 'approve') from R5;
select app.account_ask_accept(s, number, (select id from R5)) from A;
select pg_temp.answer(id, 'undo') from R5;
select test.eq('a later change asks no second time, and taking it back leaves the question open', (select count(*) filter (where done_at is null) || ':' || count(*) from app.todo where kind = 'tax_check' and url = '/staff/requests/' || (select id from A)), '1:2');

-- 3. the refund limit is for the stay
create function pg_temp.back(who text, a text) returns jsonb language sql as $$ select pg_temp.door(who, 'staff_do', 'refund', jsonb_build_object('id', (select id from A), 'amount', a)) $$;
update app.setting set value = '20000' where key = 'refund_finance_limit_cents';
select pg_temp.back('LgFina', '150');
select test.eq('under the limit Finance refunds', (select count(*) from app.payment where booking_id = (select id from A) and kind = 'refund'), 1::bigint);
create temp table W as select pg_temp.back('LgFina', '60') as j;
select test.eq('a second part that passes it waits for an Admin', (select count(*) from app.payment where booking_id = (select id from A) and kind = 'refund'), 1::bigint);
select pg_temp.back('LgFina', '50');
select test.eq('exactly up to it is still Finance', (select sum(amount_cents) from app.payment where booking_id = (select id from A) and kind = 'refund'), 20000::bigint);

-- 4. a known address
create function pg_temp.book(p_name text, p_off integer) returns jsonb language sql as $$ select app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'lg-2', 'check_in', current_date + p_off, 'check_out', current_date + p_off + 2, 'guests', 1, 'name', p_name, 'email', 'lg-known@example.test'), 'visitor-lg-0002', 'rk-lg-b' || p_off) $$;
create temp table K as select pg_temp.book('Known Person', 10) as mine, pg_temp.book('known person', 20) as again, pg_temp.book('Someone Else', 30) as other;
select test.eq('a new guest gets the offer on the screen', (select (mine ->> 'by_email') || ':' || (mine ->> 'offer_token' is not null) from K), 'false:true');
select test.eq('so does the same guest again, however the name is typed', (select again ->> 'by_email' from K), 'false');
select test.eq('another name on that address: by email only', (select other ->> 'by_email' from K), 'true');

-- 5. the signature words
select test.eq('new management agreements ask for a drawn signature', (select version || ':' || (body like '%Typing a full name, drawing a signature and pressing Sign is the owner''s signature.%') from app.agreement_template where kind = (select kind from app.agreement_template where version = 'mgmt-2026-11') order by created_at desc limit 1), 'mgmt-2026-12:true');
select test.ok('a signed one keeps its own words', (select body not like '%drawing%' from app.agreement_template where version = 'mgmt-2026-11'));

-- 6. To dos for Admins
insert into app.todo (kind, title, ref, source) values ('bug', 'Lg crash', 'lg:crash', 'crash:lg'), ('task', 'Lg shared', 'lg:shared', 'system');
select test.eq('a To do from the site itself is for Admins', (select role from app.todo where ref = 'lg:crash'), 'admin');
create function pg_temp.sees(who text) returns text language sql as $$ select string_agg(t ->> 'title', ',' order by t ->> 'title') from jsonb_array_elements(pg_temp.door(who, 'staff_read', 'tasks', '{}') -> 'open') t where t ->> 'title' like 'Lg %' $$;
select test.eq('an Admin sees both', pg_temp.sees('LgAdmin'), 'Lg crash,Lg shared');
select test.eq('Finance sees the shared one only', pg_temp.sees('LgFina'), 'Lg shared');
select test.throws('nor can Finance close the other one', $$select pg_temp.door('LgFina', 'staff_do', 'todo_close', (select jsonb_build_object('id', id) from app.todo where ref = 'lg:crash'))$$, 'not found');
update app.todo set assignee_staff_id = test.id('staff:LgFina') where ref = 'lg:crash';
select test.eq('unless an Admin gave it to them', pg_temp.sees('LgFina'), 'Lg crash,Lg shared');
select test.eq('no browser role may call these', (select count(*) from pg_proc p where p.proname in ('stay_asks_close', 'stay_ask_ends', 'todo_seen', 'todo_admin_role') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);
update app.setting s set value = keep.value from keep where keep.key = s.key and s.value is distinct from keep.value;
