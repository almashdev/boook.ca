select test.suite('tasks desk');
select test.mk_staff('Tess', 'operations');
select app.todo_open('t1', 'Call the cleaner', 'Before Friday', 'operations', '/staff/turnovers', 'tasks-test:1', 2);
select test.ok('an open task is on the Tasks desk with its role', app.door(test.id('staff:Tess'), 'aal2', 'staff_read', 'tasks') -> 'open' @> '[{"title":"Call the cleaner","role":"operations"}]'::jsonb);
select app.door(test.id('staff:Tess'), 'aal2', 'staff_do', 'todo_close', jsonb_build_object('id', (select id from app.todo where ref = 'tasks-test:1'), 'note', 'done'));
select test.ok('a closed task leaves the open list', not (app.door(test.id('staff:Tess'), 'aal2', 'staff_read', 'tasks') -> 'open' @> '[{"title":"Call the cleaner"}]'::jsonb));
select test.ok('a closed task shows under done for a week', app.door(test.id('staff:Tess'), 'aal2', 'staff_read', 'tasks') -> 'done' @> '[{"title":"Call the cleaner"}]'::jsonb);
select test.throws('a stranger cannot read the desk', $$select app.door('00000000-0000-0000-0000-00000000dead', 'aal2', 'staff_read', 'tasks')$$);
select test.eq('the hub can open the desk', (select count(*) from app.hub_door_allow where call = 'staff_read' and name = 'tasks'), 1::bigint);
-- the Deposits desk
select test.suite('deposits desk');
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('dep-flat', 'property', 'Deposit Flat', 'Downtown', 'toronto', 10000, 'night', 'condo', 2);
create temp table db1 as select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'dep-flat', 'check_in', current_date + 600, 'check_out', current_date + 602, 'guests', 1, 'name', 'Dee Posit', 'email', 'dee.posit@example.test')) ->> 'booking_id')::uuid as id;
insert into app.payment (booking_id, kind, method, amount_cents, status, provider) select id, 'deposit_hold', 'card', 50000, 'held', 'fake' from db1;
select test.ok('a held deposit is on the desk with its stay', app.door(test.id('staff:Tess'), 'aal2', 'staff_read', 'deposits')::text like '%Deposit Flat%');
select test.eq('it shows no open charge and a not-yet check-out', (select (j ->> 'open_charges')::integer || ':' || (j ->> 'past_check_out') from jsonb_array_elements(app.door(test.id('staff:Tess'), 'aal2', 'staff_read', 'deposits')) j where j ->> 'listing' = 'Deposit Flat'), '0:false');
update app.payment set status = 'released', settled_at = now() where booking_id = (select id from db1) and kind = 'deposit_hold';
select test.ok('a released deposit leaves the desk', app.door(test.id('staff:Tess'), 'aal2', 'staff_read', 'deposits')::text not like '%Deposit Flat%');
select test.eq('the hub can open the deposits desk', (select count(*) from app.hub_door_allow where call = 'staff_read' and name = 'deposits'), 1::bigint);
