-- dates in these stays are Toronto days, as the site counts them (current_date follows the session time zone)
set timezone to 'America/Toronto';
select test.suite('r3 operations');
select test.mk_staff('Crewe', 'crew');
select test.mk_staff('Cass', 'crew');
select test.mk_staff('Orla', 'operations');
select test.mk_staff('Fern', 'finance');
select test.mk_staff('Gail', 'guest_support');
select test.mk_staff('Adam', 'admin');
update app.setting set value = 'true' where key = 'guest_id_required';
update app.setting set value = '2400' where key = 'address_reveal_hours';
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, exact_address, access_code, deposit_cents, check_in_time, check_out_time)
values ('r3-cottage', 'property', 'R3 Cottage', 'Lakeside', 'toronto', 15000, 'night', 'cottage', 4, '5 Quiet Lane', '2468#', 40000, '16:00', '11:00'),
       ('r3-late', 'property', 'R3 Late Flat', 'Downtown', 'toronto', 12000, 'night', 'condo', 2, '9 Late Street', '1357#', 30000, '16:00', '11:00');
create function pg_temp.lid(s text) returns uuid language sql as $$ select id from app.listing where slug = s $$;
-- a stay request made the usual way, then moved to the given dates and status (signed and paid)
create function pg_temp.stay(p_slug text, p_email text, p_in date, p_out date, p_status text) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', p_slug, 'check_in', current_date + 200 + (random() * 100)::integer, 'check_out', current_date + 400, 'guests', 1, 'name', 'Test ' || split_part(p_email, '@', 1), 'email', p_email)) ->> 'booking_id')::uuid;
  update app.booking set check_in = p_in, check_out = p_out, signed_at = now(), paid_at = now(), total_cents = 50000 where id = v;
  update app.booking set status = p_status where id = v;
  insert into app.payment (booking_id, kind, amount_cents, status, provider, payment_intent, settled_at) values (v, 'stay', 50000, 'succeeded', 'fake', 'pi_' || v, now());
  return v;
end $$;
create temp table b as select
  pg_temp.stay('r3-cottage', 'olive.out@example.test', current_date - 2, current_date, 'checked_in') as leaving,
  pg_temp.stay('r3-cottage', 'nina.next@example.test', current_date + 1, current_date + 3, 'confirmed') as next_one;
insert into app.payment (booking_id, kind, amount_cents, status, provider, payment_intent, settled_at) select leaving, 'deposit_hold', 40000, 'held', 'fake', 'pi_hold_r3', now() from b;
create function pg_temp.t(p uuid) returns uuid language sql as $$ select id from app.turnover where booking_id = p $$;

-- ---------------------------------------------------------------- acceptance 1: one turnover per check-out, due before the next check-in
select test.eq('a stay that is in the house has one turnover', (select count(*) from app.turnover where booking_id = (select leaving from b)), 1::bigint);
select test.eq('it is due at the next guests'' check-in', (select due_at from app.turnover where booking_id = (select leaving from b)), ((current_date + 1) + time '16:00') at time zone 'America/Toronto');
select test.eq('the last stay at a place is due the day after', (select due_at from app.turnover where booking_id = (select next_one from b)), ((current_date + 4) + time '16:00') at time zone 'America/Toronto');
select app.turnover_make((select leaving from b));
select test.eq('making it again changes nothing', (select count(*) from app.turnover where booking_id = (select leaving from b)), 1::bigint);
select test.eq('the checklist comes from the settings (the lines and the evidence checks)', (select jsonb_array_length(checklist) from app.turnover where booking_id = (select leaving from b)), jsonb_array_length(app.setting('turnover_checklist')) + jsonb_array_length(app.setting('turnover_checks')));
create temp table cancelled as select pg_temp.stay('r3-cottage', 'carl.cancel@example.test', current_date + 20, current_date + 22, 'confirmed') as id;
update app.booking set status = 'cancelled' where id = (select id from cancelled);
select test.eq('a cancelled stay drops its unstarted turnover', (select count(*) from app.turnover where booking_id = (select id from cancelled)), 0::bigint);

-- the crew role reaches only turnovers
select test.throws('a crew member cannot read leads', format($$select app.door(%L, 'aal2', 'staff_read', 'leads')$$, test.id('staff:Crewe')), 'role does not allow');
select test.throws('or stays', format($$select app.door(%L, 'aal2', 'staff_read', 'stay', '{"id":"%s"}')$$, test.id('staff:Crewe'), (select leaving from b)), 'role does not allow');
select test.ok('a crew member sees open jobs', jsonb_array_length(app.door(test.id('staff:Cass'), 'aal2', 'staff_read', 'turnovers')) >= 2);
select test.throws('only Operations gives out jobs', format($$select app.door(%L, 'aal2', 'staff_do', 'turnover_assign', '{"id":"%s","staff_id":"%s"}')$$, test.id('staff:Crewe'), pg_temp.t((select leaving from b)), test.id('staff:Crewe')), 'role does not allow');
select test.eq('Operations gives the job to Crewe and gets the address to email', app.door(test.id('staff:Orla'), 'aal2', 'staff_do', 'turnover_assign', jsonb_build_object('id', pg_temp.t((select leaving from b)), 'staff_id', test.id('staff:Crewe'))) ->> 'email', 'crewe@example.test');
select test.eq('another crew member no longer sees it', app.door(test.id('staff:Cass'), 'aal2', 'staff_read', 'turnover', jsonb_build_object('id', pg_temp.t((select leaving from b)))), null::jsonb);
select test.throws('nor starts it', format($$select app.door(%L, 'aal2', 'staff_do', 'turnover_start', '{"id":"%s"}')$$, test.id('staff:Cass'), pg_temp.t((select leaving from b))), 'not yours');
select test.ok('the crew on the job reads the address and the code', (select j ->> 'address' = '5 Quiet Lane' and j ->> 'access_code' = '2468#' from (select app.door(test.id('staff:Crewe'), 'aal2', 'staff_read', 'turnover', jsonb_build_object('id', pg_temp.t((select leaving from b)))) as j) x));
select test.throws('a turnover starts on the check-out day, not before', format($$select app.door(%L, 'aal2', 'staff_do', 'turnover_start', '{"id":"%s"}')$$, test.id('staff:Cass'), pg_temp.t((select next_one from b))), 'Start the turnover on that day');
select test.throws('ticking before starting is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'turnover_check', '{"id":"%s","i":0}')$$, test.id('staff:Crewe'), pg_temp.t((select leaving from b))), 'Start the turnover first');
select app.door(test.id('staff:Crewe'), 'aal2', 'staff_do', 'turnover_start', jsonb_build_object('id', pg_temp.t((select leaving from b))));
select test.eq('starting checks the guest out', (select status from app.booking where id = (select leaving from b)), 'checked_out');
select test.eq('and opens the Finance to-do for the hold', (select count(*) from app.todo where ref = 'deposit:' || (select leaving from b) and done_at is null), 1::bigint);
select test.throws('done needs every checklist line', format($$select app.door(%L, 'aal2', 'staff_do', 'turnover_done', '{"id":"%s"}')$$, test.id('staff:Crewe'), pg_temp.t((select leaving from b))), 'Tick every line');
select app.door(test.id('staff:Crewe'), 'aal2', 'staff_do', 'turnover_check', jsonb_build_object('id', pg_temp.t((select leaving from b)), 'i', i, 'done', true))
from generate_series(0, jsonb_array_length(app.setting('turnover_checklist')) + jsonb_array_length(app.setting('turnover_checks')) - 1) i;
select test.throws('done needs the photos', format($$select app.door(%L, 'aal2', 'staff_do', 'turnover_done', '{"id":"%s"}')$$, test.id('staff:Crewe'), pg_temp.t((select leaving from b))), 'at least 4 photos');
select app.door(test.id('staff:Crewe'), 'aal2', 'staff_do', 'turnover_file', jsonb_build_object('turnover_id', pg_temp.t((select leaving from b)), 'key', 'turnovers/r3/photo-' || i || '.jpg', 'content_type', 'image/jpeg', 'bytes', 1000))
from generate_series(1, 4) i;
select test.throws('damage needs a note', format($$select app.door(%L, 'aal2', 'staff_do', 'turnover_done', '{"id":"%s","damage":true}')$$, test.id('staff:Crewe'), pg_temp.t((select leaving from b))), 'what is damaged');
select test.throws('and a photo of it', format($$select app.door(%L, 'aal2', 'staff_do', 'turnover_done', '{"id":"%s","damage":true,"notes":"Wine stain on the sofa"}')$$, test.id('staff:Crewe'), pg_temp.t((select leaving from b))), 'photo of the damage');
select app.door(test.id('staff:Crewe'), 'aal2', 'staff_do', 'turnover_file', jsonb_build_object('turnover_id', pg_temp.t((select leaving from b)), 'key', 'turnovers/r3/damage-1.jpg', 'content_type', 'image/jpeg', 'bytes', 1000, 'kind', 'damage_photo'));
select app.door(test.id('staff:Crewe'), 'aal2', 'staff_do', 'turnover_done', jsonb_build_object('id', pg_temp.t((select leaving from b)), 'damage', true, 'notes', 'Wine stain on the sofa'));
select test.eq('the turnover is done', (select status from app.turnover where booking_id = (select leaving from b)), 'done');
select test.eq('damage becomes a charge for Finance to decide', (select status || ':' || kind from app.stay_charge where booking_id = (select leaving from b)), 'proposed:damage');
select test.ok('with a Finance to-do and an alert', exists (select from app.todo where ref = 'damage:' || (select leaving from b) and role = 'finance') and exists (select from app.alert where code = 'damage_found'));

-- ---------------------------------------------------------------- acceptance 2: damage is taken from the hold after review, within limits
create function pg_temp.charge() returns uuid language sql as $$ select id from app.stay_charge where booking_id = (select leaving from b) and kind = 'damage' $$;
create function pg_temp.hold() returns uuid language sql as $$ select id from app.payment where booking_id = (select leaving from b) and kind = 'deposit_hold' $$;
select test.throws('the hold is not released while a charge is open', format($$select app.door(%L, 'aal2', 'staff_do', 'deposit_release', '{"payment_id":"%s"}')$$, test.id('staff:Fern'), pg_temp.hold()), 'open charges');
select test.throws('Operations cannot take money', format($$select app.door(%L, 'aal2', 'staff_do', 'charge_decide', '{"charge_id":"%s","decision":"capture","amount":"100"}')$$, test.id('staff:Orla'), pg_temp.charge()), 'role does not allow');
select test.throws('above the limit only an Admin decides', format($$select app.door(%L, 'aal2', 'staff_do', 'charge_decide', '{"charge_id":"%s","decision":"capture","amount":"600"}')$$, test.id('staff:Fern'), pg_temp.charge()), 'decided by an Admin');
select test.throws('the guest has the answer days first (0041)', format($$select app.door(%L, 'aal2', 'staff_do', 'charge_decide', '{"charge_id":"%s","decision":"capture","amount":"150"}')$$, test.id('staff:Fern'), pg_temp.charge()), 'can answer until');
update app.stay_charge set answer_by = now() - interval '1 minute' where id = pg_temp.charge();
create temp table cap as select app.door(test.id('staff:Fern'), 'aal2', 'staff_do', 'charge_decide', jsonb_build_object('charge_id', pg_temp.charge(), 'decision', 'capture', 'amount', '150')) as j;
select test.eq('the server is told to capture part of the hold', (select (j ->> 'capture_cents')::integer from cap), 15000);
select test.eq('the hold is captured for that part only', (select status || ':' || captured_cents from app.payment where id = pg_temp.hold()), 'captured:15000');
select test.eq('the part kept is money received', app.booking_paid_cents((select leaving from b)), 65000);
select test.eq('the charge is decided', (select status || ':' || amount_cents from app.stay_charge where id = pg_temp.charge()), 'captured:15000');
select test.eq('the to-dos closed', (select count(*) from app.todo where ref in ('damage:' || (select leaving from b), 'deposit:' || (select leaving from b)) and done_at is null), 0::bigint);
select test.throws('a charge is decided once', format($$select app.door(%L, 'aal2', 'staff_do', 'charge_decide', '{"charge_id":"%s","decision":"waive"}')$$, test.id('staff:Fern'), pg_temp.charge()), 'already decided');
create temp table own as select app.door(test.id('staff:Fern'), 'aal2', 'staff_do', 'charge_add', jsonb_build_object('id', (select leaving from b), 'kind', 'cleaning', 'amount', '40', 'reason', 'Extra cleaning')) as j;
select test.throws('nobody decides a charge they proposed', format($$select app.door(%L, 'aal2', 'staff_do', 'charge_decide', '{"charge_id":"%s","decision":"waive"}')$$, test.id('staff:Fern'), (select j ->> 'id' from own)), 'Someone else');
select app.door(test.id('staff:Adam'), 'aal2', 'staff_do', 'charge_decide', jsonb_build_object('charge_id', (select j ->> 'id' from own), 'decision', 'waive', 'note', 'Goodwill'));
select test.eq('an Admin waives it', (select status from app.stay_charge where id = (select (j ->> 'id')::uuid from own)), 'waived');
select test.throws('a charge before the stay starts is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'charge_add', '{"id":"%s","kind":"other","reason":"Test"}')$$, test.id('staff:Gail'), (select next_one from b)), 'stay that has started');

-- ---------------------------------------------------------------- acceptance 3: a late check-out sends the notices and adds the fee
create temp table late as select pg_temp.stay('r3-late', 'lars.late@example.test', current_date - 3, current_date - 1, 'checked_in') as id;
create temp table tk as select app.tick_operations() as j;
select test.ok('the guest gets the late check-out notice', (select j -> 'mails' @> jsonb_build_array(jsonb_build_object('mail', 'late_check_out_notice', 'booking_id', (select id from late))) from tk));
select test.ok('and the fee notice', (select j -> 'mails' @> jsonb_build_array(jsonb_build_object('mail', 'late_check_out_fee', 'booking_id', (select id from late), 'amount', '$50.00')) from tk));
select test.eq('the fee from the setting is a charge for Finance', (select kind || ':' || amount_cents || ':' || status from app.stay_charge where booking_id = (select id from late)), 'late_check_out:5000:proposed');
select test.ok('staff are alerted', exists (select from app.alert where ref = 'late:' || (select id from late)));
select test.eq('each notice once', (select count(*) from jsonb_array_elements(app.tick_operations() -> 'mails') m where (m ->> 'booking_id')::uuid = (select id from late)), 0::bigint);
select test.eq('and the fee once', (select count(*) from app.stay_charge where booking_id = (select id from late)), 1::bigint);

-- ---------------------------------------------------------------- guest ID before the check-in details
create temp table g as select pg_temp.stay('r3-cottage', 'ivy.id@example.test', current_date + 5, current_date + 7, 'confirmed') as id;
select test.eq('a signed, paid stay in the window without an approved ID: no details', app.checkin_details((select id from g)), null::jsonb);
select test.ok('the tick reminds the guest to send their ID', (select app.tick_operations() -> 'mails' @> jsonb_build_array(jsonb_build_object('mail', 'guest_id_needed', 'booking_id', (select id from g)))));
create temp table ses as select app.account_link_use((select app.account_link_start('ivy.id@example.test') ->> 'token')) ->> 'session' as s;
create function pg_temp.num() returns text language sql as $$ select number from app.booking where id = (select id from g) $$;
select test.throws('another person''s session cannot send it', format($$select app.account_id_submit('nope', %L, '[]')$$, pg_temp.num()), 'Sign in again');
select test.throws('one or two files', format($$select app.account_id_submit(%L, %L, '[]')$$, (select s from ses), pg_temp.num()), 'front of your ID');
select app.account_id_submit((select s from ses), pg_temp.num(), '[{"key":"guest-id/r3/a-front.jpg","content_type":"image/jpeg","bytes":2000}]');
select test.eq('sent: waiting for review', (select status from app.guest_id where booking_id = (select id from g)), 'submitted');
select test.ok('the review queue lists it', app.door(test.id('staff:Gail'), 'aal2', 'staff_read', 'id_queue') @> jsonb_build_array(jsonb_build_object('booking_id', (select id from g))));
select test.eq('still no details before review', app.checkin_details((select id from g)), null::jsonb);
select test.throws('a refusal needs a reason', format($$select app.door(%L, 'aal2', 'staff_do', 'id_review', '{"id":"%s","approve":false}')$$, test.id('staff:Gail'), (select id from g)), 'why the ID');
select test.throws('a crew member cannot review IDs', format($$select app.door(%L, 'aal2', 'staff_do', 'id_review', '{"id":"%s","approve":true}')$$, test.id('staff:Crewe'), (select id from g)), 'role does not allow');
select test.throws('a crew member cannot open an ID photo', format($$select app.door(%L, 'aal2', 'staff_read', 'file', '{"id":"%s"}')$$, test.id('staff:Crewe'), (select id from app.stay_file where storage_key = 'guest-id/r3/a-front.jpg')), 'role does not allow');
select test.eq('guest support can', app.door(test.id('staff:Gail'), 'aal2', 'staff_read', 'file', jsonb_build_object('id', (select id from app.stay_file where storage_key = 'guest-id/r3/a-front.jpg'))) ->> 'key', 'guest-id/r3/a-front.jpg');
select app.door(test.id('staff:Gail'), 'aal2', 'staff_do', 'id_review', '{"approve":false,"reason":"The photo is blurred"}'::jsonb || jsonb_build_object('id', (select id from g)));
select test.eq('refused with the reason for the guest', (select app.account_stay_ops((select s from ses), pg_temp.num()) ->> 'id_reason'), 'The photo is blurred');
create temp table again as select app.account_id_submit((select s from ses), pg_temp.num(), '[{"key":"guest-id/r3/b-front.jpg","content_type":"image/jpeg","bytes":2000},{"key":"guest-id/r3/b-back.jpg","content_type":"image/jpeg","bytes":2000}]') as j;
select test.ok('sending again hands back the old file to delete', (select j -> 'old_keys' @> '["guest-id/r3/a-front.jpg"]' from again));
select app.door(test.id('staff:Gail'), 'aal2', 'staff_do', 'id_review', jsonb_build_object('id', (select id from g), 'approve', true));
select test.eq('approved: the details open', app.checkin_details((select id from g)) ->> 'access_code', '2468#');
select test.eq('the guest''s account says so', (select app.account_stay_ops((select s from ses), pg_temp.num()) ->> 'id_status'), 'approved');

-- ---------------------------------------------------------------- acceptance 4: ID photos go 90 days after check-out, unless a claim is open
select test.eq('nothing to purge while the stay is ahead', (select count(*) from jsonb_array_elements(app.id_purge_due()) x where x ->> 'key' like 'guest-id/r3/b-%'), 0::bigint);
update app.booking set check_in = current_date - 95, check_out = current_date - 91 where id = (select id from g);
update app.booking set status = 'checked_out' where id = (select id from g);
create temp table claim as select app.door(test.id('staff:Gail'), 'aal2', 'staff_do', 'charge_add', jsonb_build_object('id', (select id from g), 'kind', 'damage', 'amount', '80', 'reason', 'Broken lamp')) as j;
select test.eq('an open claim keeps the ID', (select count(*) from jsonb_array_elements(app.id_purge_due()) x where x ->> 'key' like 'guest-id/r3/b-%'), 0::bigint);
select app.door(test.id('staff:Fern'), 'aal2', 'staff_do', 'charge_decide', jsonb_build_object('charge_id', (select j ->> 'id' from claim), 'decision', 'waive'));
select test.eq('claim closed, 91 days after check-out: both photos are due', (select count(*) from jsonb_array_elements(app.id_purge_due()) x where x ->> 'key' like 'guest-id/r3/b-%'), 2::bigint);
select app.files_purged(array(select (x ->> 'id')::uuid from jsonb_array_elements(app.id_purge_due()) x));
select test.eq('purged', (select count(*) from app.stay_file where storage_key like 'guest-id/r3/b-%' and purged_at is not null), 2::bigint);
select test.eq('a purged file cannot be opened', app.door(test.id('staff:Gail'), 'aal2', 'staff_read', 'file', jsonb_build_object('id', (select id from app.stay_file where storage_key = 'guest-id/r3/b-front.jpg'))), null::jsonb);

-- the hub can give the crew role
select app.api_staff_sync(jsonb_build_object('staff_id', gen_random_uuid(), 'email', 'newcrew@example.test', 'name', 'New Crew', 'role', 'crew', 'status', 'active'));
select test.eq('the hub gives the crew role', (select role from app.staff where email = 'newcrew@example.test'), 'crew');
