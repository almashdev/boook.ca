-- 0149: the turnover plan (days, same-day marks, time from past jobs, load), the stock list with its reorder To do, and the crew's door.
set timezone to 'America/Toronto';
select test.suite('crew plan and supplies');
select test.mk_staff('CsOpal', 'operations');
select test.mk_staff('CsCleo', 'crew');
select test.mk_staff('CsCole', 'crew');
select test.mk_staff('CsFred', 'finance');
create function pg_temp.door(who text, call text, name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
insert into app.listing (id, slug, category, title, location_label, price_cents, price_unit, property_type, max_guests, bedrooms, check_out_time, check_in_time) values
  (test.id('listing:cp1'), 'cp-one', 'property', 'CP One', 'Main', 20000, 'night', 'loft', 4, 19, '11:00', '16:00'), (test.id('listing:cp2'), 'cp-two', 'property', 'CP Two', 'Main', 20000, 'night', 'loft', 4, 20, '11:00', '16:00');
insert into app.customer (id, name, email) values (test.id('cust:cp'), 'Plan Guest', 'cs.plan.guest@example.test');
create function pg_temp.mk(p_id text, p_l text, a integer, b integer, p_status text default 'confirmed') returns uuid language plpgsql as $$
begin
  insert into app.booking (id, number, customer_id, listing_id, status, check_in, check_out, guests, estimate_cents, total_cents) values (test.id('bk:' || p_id), 'CP-' || p_id, test.id('cust:cp'), test.id('listing:' || p_l), p_status, current_date + a, current_date + b, 2, 40000, 40000);
  return test.id('bk:' || p_id);
end $$;
select pg_temp.mk('A', 'cp1', 1, 3);
select pg_temp.mk('B', 'cp1', 3, 5);
select pg_temp.mk('C', 'cp2', 1, 3);
select app.tick_operations();   -- the minute tick moves a job's time when the next guests book
create function pg_temp.job(p_plan jsonb, p_num text) returns jsonb language sql as $$ select j from jsonb_array_elements(p_plan -> 'days') d, jsonb_array_elements(d -> 'jobs') j where j ->> 'number' = p_num $$;
create function pg_temp.plan(who text default 'CsOpal') returns jsonb language sql as $$ select pg_temp.door(who, 'staff_read', 'crew_plan') $$;

select test.eq('seven days', jsonb_array_length(pg_temp.plan() -> 'days'), 7);
select test.eq('a guest in on the same day: marked', pg_temp.job(pg_temp.plan(), 'CP-A') ->> 'same_day', 'true');
select test.eq('nobody in that day: not marked', pg_temp.job(pg_temp.plan(), 'CP-C') ->> 'same_day', 'false');
select test.eq('never timed: the setting', app.turnover_minutes(test.id('listing:cp1')), '{"minutes": 150, "basis": "setting", "timed": 0}'::jsonb);
-- three timed jobs of 60, 90 and 200 minutes at the first place, one that nobody timed
select pg_temp.mk('P' || i, 'cp1', -10 * i - 4, -10 * i, 'completed') from generate_series(1, 4) i;
insert into app.turnover (booking_id, listing_id, due_at, status, started_at, done_at)
  select test.id('bk:P' || i), test.id('listing:cp1'), now() - make_interval(days => 10 * i), 'done', now() - make_interval(days => 10 * i), now() - make_interval(days => 10 * i) + make_interval(mins => (array[60, 90, 200, 1])[i]) from generate_series(1, 4) i
  on conflict (booking_id) do update set status = 'done', started_at = excluded.started_at, done_at = excluded.done_at;
select test.eq('the middle of its own jobs, the untimed one left out', app.turnover_minutes(test.id('listing:cp1')), '{"minutes": 90, "basis": "place", "timed": 3}'::jsonb);
select test.eq('a place with no jobs of its own takes every place''s', app.turnover_minutes(test.id('listing:cp2')) ->> 'basis', 'all');
update app.listing set bedrooms = 19 where id = test.id('listing:cp2');
select test.eq('or the places as large', app.turnover_minutes(test.id('listing:cp2')) ->> 'basis', 'size');
select test.eq('five hours for 90 minutes: enough time', pg_temp.job(pg_temp.plan(), 'CP-A') ->> 'tight', 'false');
update app.listing set check_out_time = '15:00' where id = test.id('listing:cp1');
select test.eq('one hour for 90 minutes: tight', pg_temp.job(pg_temp.plan(), 'CP-A') ->> 'tight', 'true');
update app.turnover set assignee_staff_id = test.id('staff:CsCleo') where booking_id in (test.id('bk:A'), test.id('bk:C'));
create function pg_temp.load(p_who text) returns jsonb language sql as $$ select w from jsonb_array_elements(pg_temp.plan() -> 'days') d, jsonb_array_elements(d -> 'load') w where w ->> 'name' = p_who and d ->> 'day' = (current_date + 3)::text $$;
select test.eq('the day''s load of one person', pg_temp.load('CsCleo') - 'name', '{"jobs": 2, "minutes": 180, "over": false}'::jsonb);
update app.setting set value = '120' where key = 'crew_day_minutes';
select test.eq('over the day''s limit: marked', pg_temp.load('CsCleo') ->> 'over', 'true');
select test.ok('a crew member does not see another''s job', pg_temp.job(pg_temp.plan('CsCole'), 'CP-A') is null and pg_temp.job(pg_temp.plan('CsCole'), 'CP-B') is not null);
select test.eq('and no list of colleagues', pg_temp.plan('CsCole') -> 'crew', '[]'::jsonb);
select test.mk_staff('CsBot', 'crew');
update app.agent_role set staff_id = test.id('staff:CsBot') where role = 'crew';
select test.ok('nobody can pick an agent account for a job', app.is_agent(test.id('staff:CsBot')) and not exists (select from jsonb_array_elements(pg_temp.plan() -> 'crew') w where app.is_agent((w ->> 'id')::uuid)));
update app.agent_role set staff_id = null where role = 'crew';
update app.staff set active = false where id = test.id('staff:CsBot');
select test.throws('finance has no plan', format($$select app.door(%L, 'aal2', 'staff_read', 'crew_plan', '{}')$$, test.id('staff:CsFred')), 'role');

-- ---------------------------------------------------------------- supplies
create temp table it as select (pg_temp.door('CsOpal', 'staff_do', 'stock_save', '{"name":"Hand soap","unit":"bottles","count":"5","low_at":"2"}') ->> 'id')::uuid as id;
create function pg_temp.open_todos() returns integer language sql as $$ select count(*)::integer from app.todo where kind = 'stock_low' and ref like 'supply:' || (select id from it) || ':%' and done_at is null $$;
create function pg_temp.cnt(who text, n text) returns jsonb language sql as $$ select pg_temp.door(who, 'staff_do', 'stock_count', jsonb_build_object('id', (select id from it), 'count', n)) $$;
select test.eq('enough: no To do', pg_temp.open_todos(), 0);
select pg_temp.cnt('CsCole', '2');
select test.eq('crew count it down to the low level: one To do', pg_temp.open_todos(), 1);
select pg_temp.cnt('CsCole', '1');
select test.eq('lower still: the same one', pg_temp.open_todos(), 1);
select test.ok('with the new count', exists (select from app.todo where kind = 'stock_low' and done_at is null and detail like '1 bottles left%'));
select test.ok('and in the summary for Operations', app.staff_day(test.id('staff:CsOpal'))::text like '%Hand soap, Store room: 1 bottles left%');
select pg_temp.cnt('CsOpal', '9');
select test.eq('filled up: it closes', pg_temp.open_todos(), 0);
select pg_temp.cnt('CsOpal', '0');
select test.eq('empty again: a new one', pg_temp.open_todos(), 1);
select test.throws('the same item twice in a place', format($$select app.door(%L, 'aal2', 'staff_do', 'stock_save', '{"name":"hand SOAP","count":"1","low_at":"1"}')$$, test.id('staff:CsOpal')), 'already has');
select test.throws('a count is a whole number', format($$select app.door(%L, 'aal2', 'staff_do', 'stock_count', '{"count":"-1"}')$$, test.id('staff:CsOpal')), 'whole number');
select test.throws('crew cannot add items', format($$select app.door(%L, 'aal2', 'staff_do', 'stock_save', '{"name":"Towels","count":"1","low_at":"1"}')$$, test.id('staff:CsCole')), 'role');
select test.throws('or remove them', format($$select app.door(%L, 'aal2', 'staff_do', 'stock_remove', '{}')$$, test.id('staff:CsCole')), 'role');
select pg_temp.door('CsOpal', 'staff_do', 'stock_remove', jsonb_build_object('id', (select id from it)));
select test.eq('removed: its To do closes', pg_temp.open_todos(), 0);

-- ---------------------------------------------------------------- the crew's own pages, refused by the door before 0149
select test.lives('crew open ' || n, format($$select app.door(%L, 'aal2', 'staff_read', %L, '{}')$$, test.id('staff:CsCole'), n)) from unnest(array['checkin_queue', 'my_pay', 'supplies', 'crew_plan']) n;
select test.throws('and still not ' || n, format($$select app.door(%L, 'aal2', 'staff_read', %L, '{}')$$, test.id('staff:CsCole'), n), 'role') from unnest(array['requests', 'request', 'leads', 'records', 'payroll', 'pricing', 'evidence_file']) n;
insert into app.stay_file (id, booking_id, kind, storage_key, content_type, bytes) values (test.id('file:arr'), test.id('bk:A'), 'arrival_photo', 'checkin/CP-A/x.jpg', 'image/jpeg', 10), (test.id('file:gid'), test.id('bk:A'), 'guest_id', 'guest-id/CP-A/x.jpg', 'image/jpeg', 10);
insert into app.stay_file (id, booking_id, turnover_id, kind, storage_key, content_type, bytes) select test.id('file:turn'), t.booking_id, t.id, 'checkout_photo', 'turnovers/x/x.jpg', 'image/jpeg', 10 from app.turnover t where t.booking_id = test.id('bk:A');
create function pg_temp.f(who text, f text) returns jsonb language sql as $$ select pg_temp.door(who, 'staff_read', 'file', jsonb_build_object('id', test.id('file:' || f))) $$;
select test.ok('the crew member on the job opens its photo', pg_temp.f('CsCleo', 'turn') ->> 'key' is not null);
select test.throws('another crew member does not', $$select pg_temp.f('CsCole', 'turn')$$, 'role');
select test.throws('crew do not open the guest''s arrival photos', $$select pg_temp.f('CsCleo', 'arr')$$, 'role');
select test.throws('or the guest''s ID', $$select pg_temp.f('CsCleo', 'gid')$$, 'role');
select test.ok('Operations do', pg_temp.f('CsOpal', 'arr') ->> 'key' is not null);
