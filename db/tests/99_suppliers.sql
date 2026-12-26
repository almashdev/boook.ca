-- 0221: reminders for an owner's step, supplier prices, the first choice for turnovers and the owner's money (REQ-112).
set timezone to 'America/Toronto';
select test.suite('suppliers and crews');
select test.mk_staff('SuAdm', 'admin'), test.mk_staff('SuOps', 'operations'), test.mk_staff('SuSal', 'sales'), test.mk_staff('SuFin', 'finance'), test.mk_staff('SuSup', 'guest_support'), test.mk_staff('SuCleo', 'crew'), test.mk_staff('SuCole', 'crew');
create function pg_temp.door(who text, call text, name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
insert into app.customer (id, name, email, kind) values (test.id('cust:suo'), 'Olive Suowner', 'su.owner@example.test', 'property_owner');
insert into app.customer (id, name, email) values (test.id('cust:sug'), 'Gil Suguest', 'su.guest@example.test');
insert into app.owner (id, customer_id) values (test.id('owner:su'), test.id('cust:suo'));

-- ---------------------------------------------------------------- 1. reminders
insert into app.listing (id, slug, category, property_type, status, review, title, location_label, price_cents, price_unit, owner_id) values (test.id('listing:su'), 'su-house', 'property', 'house', 'draft', 'draft', 'Cedar house', 'Leslieville', 0, 'night', test.id('owner:su'));
select app.owner_stages_tick();
create function pg_temp.nudged() returns bigint language sql as $$ select count(*) from app.notice where code = 'owner_property_nudge' and customer_id = test.id('cust:suo') $$;
create function pg_temp.wait(d integer) returns void language sql as $$ update app.step_pipeline set since = now() - make_interval(days => d, mins => 5), last_reminder_at = last_reminder_at - interval '2 days' where subject_id = test.id('listing:su') $$;
create function pg_temp.call_todo() returns bigint language sql as $$ select count(*) from app.todo where ref = 'owner_stalled:' || test.id('listing:su') || ':details' and done_at is null $$;
-- the tick looks at the clock (9:00 to 18:00): the reminders are asked for at noon here
create function pg_temp.due(d integer) returns jsonb language plpgsql as $$ begin perform pg_temp.wait(d); return (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements(app.step_reminders('owner', '{2,5,10}', (current_date + time '12:00') at time zone 'America/Toronto' + interval '1 day')) x where (x ->> 'subject')::uuid = test.id('listing:su')); end $$;
select test.eq('nothing on the first days', pg_temp.due(0), '[]'::jsonb);
select test.ok('the first reminder carries the reason', (select r -> 0 ->> 'n' = '1' and r -> 0 ->> 'why' like 'Guests search by place%' and not (r -> 0 ->> 'last')::boolean from pg_temp.due(3) r));
select test.eq('each once', app.step_reminders('owner', '{2,5,10}', (current_date + time '12:00') at time zone 'America/Toronto' + interval '1 day'), '[]'::jsonb);
select test.eq('the third is the last', pg_temp.due(11) -> 0 ->> 'last', 'true');
select test.ok('the owner and staff read the reason with the step', app.step_track('owner', test.id('listing:su'))::text like '%Guests search by place%');
update app.step_pipeline set since = now() - interval '4 days', stalled_stage = null where subject_id = test.id('listing:su');
select app.owner_stages_tick();
select test.eq('nobody has to call while reminders go out', pg_temp.call_todo(), 0::bigint);
select test.ok('the alert after three days stays', exists (select from app.alert where code = 'owner_stage_stalled' and title like '%Cedar house'));
select test.throws('a nudge waits a day after a reminder', format($$update app.step_pipeline set last_reminder_at = now() where subject_id = %L; select app.step_nudge('owner', %L, null)$$, test.id('listing:su'), test.id('listing:su')), 'A reminder went out in the last day');
-- the last reminder opens the call, the step done closes it, and a step that comes back can open it again
do $$ declare f text := pg_get_functiondef('app.owner_stages_tick()'::regprocedure); begin
  execute replace(replace(f, 'app.owner_stages_tick()', 'pg_temp.tick_noon()'), $q$app.step_reminders('owner')$q$, $q$app.step_reminders('owner', '{2,5,10}', (current_date + time '12:00') at time zone 'America/Toronto' + interval '3 days')$q$); end $$;
update app.owner set status = 'paused' where id = test.id('owner:su');
select test.ok('a paused owner is left alone', test.id('listing:su') not in (select s from app.step_subjects('owner') s));
update app.owner set status = 'active' where id = test.id('owner:su');
-- a call made and closed earlier for the same step does not stand in the way of the new one
insert into app.todo (kind, title, role, ref, done_at, closed_note) values ('owner_stage_stalled', 'An older call', 'sales', 'owner_stalled:' || test.id('listing:su') || ':details', now() - interval '6 days', 'Called');
update app.step_pipeline set reminders = 2, reminded_since = now() - interval '12 days', since = now() - interval '12 days', last_reminder_at = now() - interval '5 days' where subject_id = test.id('listing:su');
select pg_temp.tick_noon();
select test.eq('the last reminder goes out with its reason', (select count(*) from app.notice where code = 'owner_property_nudge' and customer_id = test.id('cust:suo') and body like '%Guests search by place%Reply to this email%'), 1::bigint);
select test.ok('then Sales call, with the step in words', (select role = 'sales' and detail like 'The reminders did not help. The step that waits: Property details.%' from app.todo where ref = 'owner_stalled:' || test.id('listing:su') || ':details'));
select pg_temp.tick_noon();
select test.eq('once', pg_temp.nudged(), 1::bigint);
update app.listing set exact_address = '1 Example Street', description = repeat('A quiet house with a garden. ', 4), price_cents = 20000 where id = test.id('listing:su');
select app.owner_stages_tick();
select test.eq('the step is done: the To do is closed', (select string_agg(closed_note, ',') from app.todo where ref like 'owner_stalled:' || test.id('listing:su') || ':details%' and title <> 'An older call'), 'The step is done');
select test.ok('and its ref is free again', not exists (select from app.todo where ref = 'owner_stalled:' || test.id('listing:su') || ':details'));

-- ---------------------------------------------------------------- 2. supplier prices
insert into app.maintenance_item (id, listing_id, title, detail) values (test.id('mt:su'), test.id('listing:su'), 'Fix the kitchen tap', 'It drips');
insert into app.stock_item (id, name, unit, count, low_at) values (test.id('st:su'), 'Hand soap', 'bottles', 1, 4);
select test.ok('a repair fills in the form', (select f ->> 'title' = 'Fix the kitchen tap, Cedar house' and f ->> 'spec' = 'It drips' and (f ->> 'work')::boolean from pg_temp.door('SuOps', 'staff_read', 'sourcing_from', jsonb_build_object('kind', 'repair', 'id', test.id('mt:su'))) f));
select test.eq('so does an item of the store room', pg_temp.door('SuOps', 'staff_read', 'sourcing_from', jsonb_build_object('kind', 'stock', 'id', test.id('st:su'))) ->> 'title', 'Hand soap, Store room');
select test.ok('a repair is not found as an item', pg_temp.door('SuOps', 'staff_read', 'sourcing_from', jsonb_build_object('kind', 'stock', 'id', test.id('mt:su'))) is null);
create temp table it as select (pg_temp.door('SuOps', 'staff_do', 'sourcing_item_save', jsonb_build_object('title', 'Fix the kitchen tap, Cedar house', 'work', true, 'about_kind', 'repair', 'about_ref', test.id('mt:su'))) ->> 'id')::uuid as id;
select pg_temp.door('SuOps', 'staff_do', 'sourcing_quote_save', jsonb_build_object('item_id', id, 'supplier', 'Example Plumbing', 'kind', 'trade', 'unit_price', '240', 'currency', 'CAD')) from it;
create function pg_temp.item() returns jsonb language sql as $$ select x from jsonb_array_elements(pg_temp.door('SuAdm', 'staff_read', 'sourcing') -> 'items') x where x ->> 'id' = (select id::text from it) $$;
select test.eq('the list leads back to the repair', pg_temp.item() -> 'about', jsonb_build_object('label', 'Fix the kitchen tap, Cedar house', 'href', '/staff/maintenance?id=' || test.id('mt:su')));
select test.eq('a price nobody confirmed is not the lowest', pg_temp.item() -> 'quotes' -> 0 ->> 'best', 'false');
select test.ok('it is in the activity list', exists (select from app.activity where summary like 'Supplier prices:%' and actor_staff_id = test.id('staff:SuOps')));
select test.throws('Sales have no supplier prices', $$select pg_temp.door('SuSal', 'staff_read', 'sourcing')$$, 'do not have access');
select test.throws('nor Guest support', $$select pg_temp.door('SuSup', 'staff_read', 'sourcing')$$, 'do not have access');
select test.throws('nor a crew', $$select pg_temp.door('SuCleo', 'staff_do', 'sourcing_item_save', '{"title": "Mops"}')$$, 'role does not allow');
select test.throws('nor the form of a repair', $$select pg_temp.door('SuCleo', 'staff_read', 'sourcing_from', '{}')$$, 'role does not allow');

-- ---------------------------------------------------------------- 3. the first choice
insert into app.listing (id, slug, category, title, location_label, price_cents, price_unit, property_type, max_guests) values (test.id('listing:suf'), 'su-loft', 'property', 'Su Loft', 'Main', 20000, 'night', 'loft', 4);
create function pg_temp.mk(p_id text, a integer, b integer) returns uuid language plpgsql as $$ begin
  insert into app.booking (id, number, customer_id, listing_id, status, check_in, check_out, guests, estimate_cents, total_cents) values (test.id('bk:' || p_id), p_id, test.id('cust:sug'), test.id('listing:suf'), 'confirmed', current_date + a, current_date + b, 2, 1000, 1000);
  return (select id from app.turnover where booking_id = test.id('bk:' || p_id)); end $$;
create function pg_temp.has(p_id text) returns text language sql as $$ select coalesce(s.name, 'nobody') from app.turnover t left join app.staff s on s.id = t.assignee_staff_id where t.booking_id = test.id('bk:' || p_id) $$;
create function pg_temp.run(p interval default '20 minutes') returns integer language sql as $$ select count(*)::integer from jsonb_array_elements(app.first_crew_run(now() + p) -> 'jobs') j where j ->> 'listing' = 'Su Loft' $$;
update app.turnover set status = 'done' where status <> 'done';   -- what other files left open
select pg_temp.mk('SU-A', 1, 3); select pg_temp.mk('SU-B', 3, 5); select pg_temp.mk('SU-C', 16, 20); select pg_temp.mk('SU-D', 5, 7);
select test.eq('no first choice: nothing is given', pg_temp.run(), 0);
select test.throws('Operations cannot pick the first choice', format($$select pg_temp.door('SuOps', 'admin_do', 'crew_first', '{"staff_id": "%s"}')$$, test.id('staff:SuCleo')), 'administrators');
select test.throws('Sales cannot be it', format($$select pg_temp.door('SuAdm', 'admin_do', 'crew_first', '{"staff_id": "%s"}')$$, test.id('staff:SuSal')), 'crew member who is active');
select pg_temp.door('SuAdm', 'admin_do', 'crew_first', jsonb_build_object('staff_id', test.id('staff:SuCole')));
select pg_temp.door('SuAdm', 'admin_do', 'crew_first', jsonb_build_object('staff_id', test.id('staff:SuCleo')));
select test.eq('one person at most', (select string_agg(name, ',') from app.staff where first_crew), (select name from app.staff where id = test.id('staff:SuCleo')));
select test.eq('Operations read it on the crew plan', pg_temp.door('SuOps', 'staff_read', 'crew_plan') -> 'first' ->> 'ok', 'true');
select test.ok('a crew does not', pg_temp.door('SuCole', 'staff_read', 'crew_plan') -> 'first' = 'null'::jsonb);
select pg_temp.door('SuOps', 'staff_do', 'turnover_assign', jsonb_build_object('id', (select id from app.turnover where booking_id = test.id('bk:SU-D')), 'staff_id', test.id('staff:SuCole')));
select test.eq('Operations have 15 minutes', pg_temp.run('10 minutes'), 0);
select test.eq('then the two that nobody has are given', pg_temp.run(), 2);
select test.ok('one far ahead waits, and the person Operations chose stays', pg_temp.has('SU-C') = 'nobody' and pg_temp.has('SU-D') = (select name from app.staff where id = test.id('staff:SuCole')));
select test.eq('again: nothing twice', pg_temp.run(), 0);
select pg_temp.door('SuOps', 'staff_do', 'turnover_assign', jsonb_build_object('id', (select id from app.turnover where booking_id = test.id('bk:SU-A')), 'staff_id', ''));
select test.eq('one taken away does not come back', pg_temp.run() || pg_temp.has('SU-A'), '0nobody');
update app.booking set check_out = check_out - 1, check_in = check_in - 1 where id = test.id('bk:SU-A');
select pg_temp.mk('SU-F', 9, 11); select pg_temp.mk('SU-G', 11, 13);
select pg_temp.door('SuOps', 'staff_do', 'turnover_assign', jsonb_build_object('id', (select id from app.turnover where booking_id = test.id('bk:SU-F')), 'staff_id', test.id('staff:SuCole')));
select pg_temp.door('SuOps', 'staff_do', 'turnover_assign', jsonb_build_object('id', (select id from app.turnover where booking_id = test.id('bk:' || x)), 'staff_id', '')) from unnest('{SU-F,SU-G}'::text[]) x;
select test.eq('nobody yet, chosen by a person, stays nobody', pg_temp.has('SU-F') || pg_temp.has('SU-G'), 'nobodynobody');
select test.eq('another day is another question', pg_temp.run(), 1);
select test.eq('and still nobody after the run', pg_temp.has('SU-F') || pg_temp.has('SU-G'), 'nobodynobody');
update app.booking set status = 'cancelled' where id = test.id('bk:SU-B');
update app.staff set active = false where id = test.id('staff:SuCleo');
select pg_temp.mk('SU-E', 7, 9);
select test.eq('somebody who left gets none', pg_temp.run(), 0);
select test.eq('and the crew plan says so', pg_temp.door('SuOps', 'staff_read', 'crew_plan') -> 'first' ->> 'ok', 'false');
select pg_temp.door('SuAdm', 'admin_do', 'crew_first', '{"staff_id": ""}');
select test.ok('nobody again', not exists (select from app.staff where first_crew));

-- ---------------------------------------------------------------- 4. the owner's money
insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(repeat('5', 64)), test.id('cust:suo'), now() + interval '1 day');
insert into app.payout (party_id, reference, amount_cents, reversed_cents, eligible_at, status, sent_at, transfer_id) values
  (test.id('owner:su'), 'su1', 10000, 0, now(), 'pending', null, null), (test.id('owner:su'), 'su2', 5000, 0, now(), 'held', null, null), (test.id('owner:su'), 'su3', 700, 0, now(), 'failed', null, null),
  (test.id('owner:su'), 'su4', 30000, 1000, now(), 'sent', now(), 'su-t4'), (test.id('owner:su'), 'su5', 9900, 0, now(), 'sent', now() - interval '1 year', 'su-t5'), (test.id('owner:su'), 'su6', 4400, 0, now(), 'canceled', null, null), (gen_random_uuid(), 'su7', 8800, 0, now(), 'pending', null, null);
select test.eq('on its way: waiting, held and failed, and nobody else''s', app.owner_home(repeat('5', 64)) ->> 'coming_cents', '15700');
select test.eq('paid this year, less what came back', app.owner_home(repeat('5', 64)) ->> 'paid_year_cents', '29000');
