-- 0055: monthly check-in visits for long stays and the owner step pipeline (kit checkins and steps, wired for BOOOK).
select test.suite('r4 check-ins and owner stages');
select test.mk_staff('R4Ops', 'operations'), test.mk_staff('R4Sales', 'sales'), test.mk_staff('R4Fin', 'finance'), test.mk_staff('R4Adm', 'admin');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;

-- a long stay at a place of its own
insert into app.customer (id, name, email) values (test.id('cust:r4g'), 'Gale Guest', 'r4-guest@example.test'), (test.id('cust:r4o'), 'Olive Owner', 'r4-owner@example.test');
insert into app.listing (id, slug, category, property_type, title, location_label, price_cents, price_unit, description) values
  (test.id('listing:r4'), 'r4-long-stay-loft', 'property', 'condo', 'Long stay loft', 'Queen West', 15000, 'night', repeat('A bright loft near the park. ', 4));
insert into app.booking (id, listing_id, customer_id, status, check_in, check_out) values (test.id('book:r4'), test.id('listing:r4'), test.id('cust:r4g'), 'confirmed', (now() at time zone 'America/Toronto')::date - 25, (now() at time zone 'America/Toronto')::date + 70);
select test.eq('the tick sends the first reminder', (app.checkins_tick() ->> 'notices')::int >= 1, true);
select test.eq('the long stay gets a visit a month', (select count(*)::int from app.checkin_visit where booking_id = test.id('book:r4') and status = 'due'), 3);
select test.eq('the guest is asked to pick a time, in a reminder notice', (select count(*)::int from app.notice where code = 'checkin_visit_due' and customer_id = test.id('cust:r4g')), 1);
select test.eq('a reminder is a reminder type (a guest may turn it off)', app.notify_type_of('checkin_visit_due'), 'reminders');
select id as v1 from app.checkin_visit where booking_id = test.id('book:r4') and seq = 1 \gset
select test.eq('the guest reads the free times', jsonb_array_length(app.checkin_read(test.id('book:r4')) -> 'next' -> 'slots') > 0, true);
select test.eq('Operations book a time for the guest', pg_temp.door('R4Ops', 'staff_do', 'checkin', jsonb_build_object('op', 'book', 'id', :'v1', 'at', (app.checkin_slots(:'v1'))[1])) ->> 'status', 'booked');
select test.eq('the guest is told', (select count(*)::int from app.notice where code = 'checkin_visit_booked'), 1);
select test.throws('Finance does not run visits', format($$select pg_temp.door('R4Fin', 'staff_read', 'checkin_visit', '{"id": "%s"}')$$, :'v1'), 'role does not allow');
select test.throws('a file not uploaded here is refused', format($$select pg_temp.door('R4Ops', 'staff_do', 'checkin', '{"op": "file", "id": "%s", "key": "elsewhere/x.jpg", "content_type": "image/jpeg", "bytes": 10}')$$, :'v1'), 'not uploaded here');
select pg_temp.door('R4Ops', 'staff_do', 'checkin', jsonb_build_object('op', 'file', 'id', :'v1', 'key', 'checkins/' || :'v1' || '/' || n || '.jpg', 'content_type', 'image/jpeg', 'bytes', 100)) from generate_series(1, 4) n;
select test.throws('every checklist line is answered', format($$select pg_temp.door('R4Ops', 'staff_do', 'checkin', '{"op": "complete", "id": "%s", "checklist": {"No new damage": true}}')$$, :'v1'), 'Answer every checklist item');
select test.eq('the visit is done with its photos', pg_temp.door('R4Ops', 'staff_do', 'checkin', jsonb_build_object('op', 'complete', 'id', :'v1', 'checklist',
  (select jsonb_object_agg(i, i <> 'No leaks, taps and drains are fine') from unnest((select checklist from app.checkin_setting)) i), 'notes', 'The kitchen tap drips')) ->> 'status', 'done');
select test.eq('a problem opens a To do for Operations', (select count(*)::int from app.todo where ref = 'checkin_problem:' || :'v1'), 1);
select test.ok('the list still shows the visit', jsonb_array_length(pg_temp.door('R4Ops', 'staff_read', 'checkin_queue', '{}') -> 'visits') > 0);
select test.ok('the check-in list keeps notes, photos and checklists on the visit page', not exists (select 1 from jsonb_array_elements(pg_temp.door('R4Ops', 'staff_read', 'checkin_queue', '{}') -> 'visits') v where v ?| array['notes', 'photos', 'checklist', 'done_by']));
update app.booking set status = 'cancelled' where id = test.id('book:r4');
select app.checkins_tick();
select test.eq('a cancelled stay cancels its open visits', (select count(*)::int from app.checkin_visit where booking_id = test.id('book:r4') and status in ('due', 'booked')), 0);

-- the owner pipeline
insert into app.owner (id, customer_id) values (test.id('owner:r4'), test.id('cust:r4o'));
insert into app.listing (id, slug, category, property_type, status, review, title, location_label, price_cents, price_unit, owner_id) values
  (test.id('listing:r4o'), 'r4-owner-house', 'property', 'house', 'draft', 'draft', 'Maple house', 'Leslieville', 0, 'night', test.id('owner:r4'));
select app.owner_stages_tick();
select test.eq('the owner starts with the details', app.step_track('owner', test.id('listing:r4o')) ->> 'stage', 'details');
select test.eq('and is told it is their turn', (select count(*)::int from app.notice where code = 'owner_property_step' and customer_id = test.id('cust:r4o')), 1);
select test.eq('the owner notice is a Your property notice', app.notify_type_of('owner_property_step'), 'property');
update app.listing set exact_address = '1 Example Street', description = repeat('A quiet house with a garden. ', 4), price_cents = 20000 where id = test.id('listing:r4o');
insert into app.listing_photo (listing_id, storage_key, content_type, bytes) select test.id('listing:r4o'), 'listings/r4/' || n || '.jpg', 'image/jpeg', 100 from generate_series(1, 5) n;
select app.owner_stages_tick();
select test.eq('then Sales send the agreement: a To do for Sales', (select count(*)::int from app.todo where ref = 'owner_stage:' || test.id('listing:r4o') || ':agreement_sent' and role = 'sales'), 1);
select test.throws('a nudge only on the owner''s turn', format($$select pg_temp.door('R4Sales', 'staff_do', 'owner_nudge', '{"listing_id": "%s"}')$$, test.id('listing:r4o')), 'waits for us');
select test.eq('Sales see the board with the next action', (select r ->> 'next_action' from jsonb_array_elements(pg_temp.door('R4Sales', 'staff_read', 'owner_board', '{}') -> 'rows') r where r ->> 'subject_id' = test.id('listing:r4o')::text), 'Send the management agreement');
select test.throws('Finance does not see the board', $$select pg_temp.door('R4Fin', 'staff_read', 'owner_board', '{}')$$, 'role does not allow');
select test.throws('Sales cannot override a stage', format($$select pg_temp.door('R4Sales', 'admin_do', 'owner_stage_override', '{"listing_id": "%s", "code": "agreement_sent", "status": "done", "note": "Sent by hand"}')$$, test.id('listing:r4o')), null);
select test.eq('an Admin marks it done with a note', pg_temp.door('R4Adm', 'admin_do', 'owner_stage_override', jsonb_build_object('listing_id', test.id('listing:r4o'), 'code', 'agreement_sent', 'status', 'done', 'note', 'Sent by hand on paper')) ->> 'stage', 'agreement_signed');
select app.owner_stages_tick();
select test.eq('Sales nudge the owner to sign', pg_temp.door('R4Sales', 'staff_do', 'owner_nudge', jsonb_build_object('listing_id', test.id('listing:r4o'))) ->> 'nudges', '1');
select test.eq('the nudge is a branded notice', (select count(*)::int from app.notice where code = 'owner_property_nudge'), 1);
update app.step_pipeline set since = now() - interval '5 days' where subject_id = test.id('listing:r4o');
select app.owner_stages_tick();
select test.ok('a stalled stage alerts; the call waits for the last reminder (0221)', exists (select from app.alert where code = 'owner_stage_stalled' and ref = 'owner_stalled:' || test.id('listing:r4o') || ':agreement_signed')
  and not exists (select from app.todo where ref = 'owner_stalled:' || test.id('listing:r4o') || ':agreement_signed'));
select test.eq('the owner reads their own track', (select count(*)::int from jsonb_array_elements(app.step_track('owner', test.id('listing:r4o')) -> 'stages')), 6);
select test.eq('browser roles cannot run the pipeline', has_function_privilege('anon', 'app.owner_stages_tick()', 'execute') or has_function_privilege('authenticated', 'app.step_sweep()', 'execute'), false);
