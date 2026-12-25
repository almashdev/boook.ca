-- The stay set (0041): property charges with evidence, the cleaner checklist, the guest's answer, the dispute kit,
-- holds kept and renewed, owner shares, cleaner tips and the photo standard. Dates are Toronto days.
set timezone to 'America/Toronto';
select test.suite('stay set');
select test.mk_staff('Kit', 'crew');
select test.mk_staff('Opie', 'operations');
select test.mk_staff('Fay', 'finance');
select test.mk_staff('Gus', 'guest_support');
select test.mk_staff('Sid', 'sales');
select test.mk_staff('Ada2', 'admin');
update app.setting set value = 'false' where key = 'guest_id_required';
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, exact_address, access_code, deposit_cents, check_in_time, check_out_time, house_rules)
values ('ss-loft', 'property', 'Stay Set Loft', 'Harbourfront', 'toronto', 20000, 'night', 'loft', 2, '7 Test Quay', '1111#', 40000, '16:00', '11:00', 'No smoking. No parties.');
create function pg_temp.stay(p_email text, p_in date, p_out date, p_status text) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'ss-loft', 'check_in', current_date + 300 + (random() * 200)::integer, 'check_out', current_date + 600, 'guests', 1, 'name', 'Test ' || split_part(p_email, '@', 1), 'email', p_email)) ->> 'booking_id')::uuid;
  update app.booking set check_in = p_in, check_out = p_out, signed_at = now(), paid_at = now(), total_cents = 50000 where id = v;
  update app.booking set status = p_status where id = v;
  insert into app.payment (booking_id, kind, amount_cents, status, provider, payment_intent, provider_customer, settled_at) values (v, 'stay', 50000, 'succeeded', 'fake', 'pi_' || v, 'cus_test', now());
  return v;
end $$;
create function pg_temp.t(p uuid) returns uuid language sql as $$ select id from app.turnover where booking_id = p $$;
create function pg_temp.ch(p uuid, k text) returns uuid language sql as $$ select id from app.stay_charge where booking_id = p and kind = k order by created_at desc limit 1 $$;

-- the stay before: its turnover photos are the check-in evidence of the next one
create temp table before as select pg_temp.stay('pia.prior@example.test', current_date - 6, current_date - 3, 'completed') as id;
insert into app.turnover (booking_id, listing_id, status, due_at, checklist, done_at, done_by) select id, (select id from app.listing where slug = 'ss-loft'), 'done', now() - interval '3 days', '[]', now() - interval '3 days', test.id('staff:Kit') from before;
insert into app.stay_file (booking_id, turnover_id, kind, storage_key, content_type, bytes, by_staff) select id, pg_temp.t(id), 'checkout_photo', 'turnovers/ss/ready-1.jpg', 'image/jpeg', 100, test.id('staff:Kit') from before;

create temp table b as select pg_temp.stay('sam.smoke@example.test', current_date - 2, current_date, 'checked_in') as leaving;
update app.booking set sales_staff_id = test.id('staff:Sid') where id = (select leaving from b);
insert into app.payment (booking_id, kind, amount_cents, status, provider, payment_intent, provider_customer, settled_at) select leaving, 'deposit_hold', 40000, 'held', 'fake', 'pi_hold_ss', 'cus_test', now() from b;
create temp table g as select pg_temp.session(customer_id) as s from app.booking where id = (select leaving from b);

-- ---------------------------------------------------------------- the cleaner checklist carries the evidence lines
select test.ok('every new turnover has the evidence lines', (select checklist @> '[{"charge": "smoking"}, {"charge": "keys"}, {"charge": "party"}, {"charge": "cleaning"}]' from app.turnover where booking_id = (select leaving from b)));
select pg_temp.door('Kit', 'staff_do', 'turnover_start', jsonb_build_object('id', pg_temp.t((select leaving from b))));
create function pg_temp.line(p_charge text) returns integer language sql as $$
  select (i - 1)::integer from app.turnover t, jsonb_array_elements(t.checklist) with ordinality e(x, i) where t.booking_id = (select leaving from b) and x ->> 'charge' = p_charge $$;
select test.throws('a plain line cannot be a problem', format($$select pg_temp.door('Kit', 'staff_do', 'turnover_check', '{"id":"%s","i":0,"problem":true,"note":"Something"}')$$, pg_temp.t((select leaving from b))), 'cannot be marked a problem');
select test.throws('a problem needs a note', format($$select pg_temp.door('Kit', 'staff_do', 'turnover_check', '{"id":"%s","i":%s,"problem":true}')$$, pg_temp.t((select leaving from b)), pg_temp.line('smoking')), 'what you found');
select pg_temp.door('Kit', 'staff_do', 'turnover_check', jsonb_build_object('id', pg_temp.t((select leaving from b)), 'i', i, 'done', true)) from generate_series(0, (select jsonb_array_length(checklist) - 1 from app.turnover where booking_id = (select leaving from b))) i;
select pg_temp.door('Kit', 'staff_do', 'turnover_check', jsonb_build_object('id', pg_temp.t((select leaving from b)), 'i', pg_temp.line('smoking'), 'problem', true, 'note', 'Strong smoke smell in the bedroom, ash on the balcony'));
select pg_temp.door('Kit', 'staff_do', 'turnover_check', jsonb_build_object('id', pg_temp.t((select leaving from b)), 'i', pg_temp.line('keys'), 'problem', true, 'note', 'Only one of the two keys was left'));
select pg_temp.door('Kit', 'staff_do', 'turnover_file', jsonb_build_object('turnover_id', pg_temp.t((select leaving from b)), 'key', 'turnovers/ss/out-' || i || '.jpg', 'content_type', 'image/jpeg', 'bytes', 100)) from generate_series(1, 4) i;
select pg_temp.door('Kit', 'staff_do', 'turnover_done', jsonb_build_object('id', pg_temp.t((select leaving from b))));
select test.eq('problem lines propose their charges', (select string_agg(kind || ':' || status, ',' order by kind) from app.stay_charge where booking_id = (select leaving from b)), 'keys:proposed,smoking:proposed');
select test.eq('at the standard amount', (select amount_cents from app.stay_charge where id = pg_temp.ch((select leaving from b), 'smoking')), 25000);
select test.ok('numbered', (select number ~ '^BKC-[0-9]{4,}$' from app.stay_charge where id = pg_temp.ch((select leaving from b), 'smoking')));
select test.eq('the evidence was gathered by itself', (select string_agg(distinct kind, ',' order by kind) from app.charge_evidence where charge_id = pg_temp.ch((select leaving from b), 'smoking')), 'checkin_photo,checklist,checkout_photo,timeline');
select test.ok('the check-in photo is the crew photo from the turnover before', exists (select from app.charge_evidence where charge_id = pg_temp.ch((select leaving from b), 'smoking') and kind = 'checkin_photo' and storage_key = 'turnovers/ss/ready-1.jpg'));
select test.ok('the checklist evidence has the cleaner''s note', (select detail::text like '%Strong smoke smell%' from app.charge_evidence where charge_id = pg_temp.ch((select leaving from b), 'smoking') and kind = 'checklist'));
select test.eq('nothing is missing for smoking', cardinality(app.charge_evidence_missing(pg_temp.ch((select leaving from b), 'smoking'))), 0);
select test.ok('the guest is told with a notice (email, in the account, texted as money)', exists (select from app.notice where code = 'stay_charge_proposed' and once_key = 'charge-proposed:' || pg_temp.ch((select leaving from b), 'smoking') and urgent));
select test.ok('Finance has the To do', exists (select from app.todo where ref = 'charge:' || pg_temp.ch((select leaving from b), 'smoking') and role = 'finance' and done_at is null));
select test.ok('the guest is invited to tip once the turnover is done', exists (select from app.notice where once_key = 'tip-invite:' || (select leaving from b)));
select test.throws('evidence is never changed', format($$update app.charge_evidence set label = 'x' where charge_id = '%s'$$, pg_temp.ch((select leaving from b), 'smoking')), 'cannot be changed');

-- ---------------------------------------------------------------- staff charges: types, units, evidence that cannot be automatic
select test.throws('an unknown type is refused', format($$select pg_temp.door('Gus', 'staff_do', 'charge_add', '{"id":"%s","kind":"speeding","reason":"Ticket"}')$$, (select leaving from b)), 'Pick what');
create temp table gc as select pg_temp.door('Gus', 'staff_do', 'charge_add', jsonb_build_object('id', (select leaving from b), 'kind', 'guests', 'units', '3', 'reason', 'Four people stayed on a booking for two (the neighbour sent photos)')) as j;
select test.eq('extra guests: the rate times the guest nights', (select amount_cents from app.stay_charge where id = (select (j ->> 'id')::uuid from gc)), 15000);
select test.ok('it needs an upload that cannot be automatic', (select j -> 'missing' ? 'upload' from gc));
select test.throws('one open charge of a kind a stay', format($$select pg_temp.door('Gus', 'staff_do', 'charge_add', '{"id":"%s","kind":"guests","reason":"Again"}')$$, (select leaving from b)), 'already open');
select test.throws('a note does not stand in for the upload', format($$select pg_temp.door('Gus', 'staff_do', 'charge_evidence', '{"charge_id":"%s","kind":"note","label":"short"}')$$, (select j ->> 'id' from gc)), 'at least 10 characters');
select pg_temp.door('Gus', 'staff_do', 'charge_evidence', jsonb_build_object('charge_id', (select j ->> 'id' from gc), 'kind', 'note', 'label', 'The neighbour called about the noise at 1 am.'));
update app.stay_charge set answer_by = now() - interval '1 minute' where id = (select (j ->> 'id')::uuid from gc);
select test.throws('without the evidence it cannot be taken', format($$select pg_temp.door('Fay', 'staff_do', 'charge_decide', '{"charge_id":"%s","decision":"capture"}')$$, (select j ->> 'id' from gc)), 'Evidence is missing');
select test.throws('a bad file key is refused', format($$select pg_temp.door('Gus', 'staff_do', 'charge_evidence', '{"charge_id":"%s","key":"../etc/passwd","content_type":"image/jpeg","bytes":10}')$$, (select j ->> 'id' from gc)), 'did not arrive');
select pg_temp.door('Gus', 'staff_do', 'charge_evidence', jsonb_build_object('charge_id', (select j ->> 'id' from gc), 'key', 'charges/' || (select number from app.stay_charge where id = (select (j ->> 'id')::uuid from gc)) || '/' || gen_random_uuid() || '.jpg', 'content_type', 'image/jpeg', 'bytes', 10, 'label', 'Neighbour photo'));
select test.eq('with it, nothing is missing', cardinality(app.charge_evidence_missing((select (j ->> 'id')::uuid from gc))), 0);
select test.ok('and its To do closed', not exists (select from app.todo where ref = 'charge-evidence:' || (select j ->> 'id' from gc) and done_at is null));

-- ---------------------------------------------------------------- the guest answers, then Finance decides
select test.throws('Finance waits for the answer days', format($$select pg_temp.door('Fay', 'staff_do', 'charge_decide', '{"charge_id":"%s","decision":"capture"}')$$, pg_temp.ch((select leaving from b), 'smoking')), 'can answer until');
select test.throws('a no needs a reason', format($$select app.account_charge_answer('%s', '{"charge":"%s","agree":false,"answer":"No"}')$$, (select s from g), (select number from app.stay_charge where id = pg_temp.ch((select leaving from b), 'smoking'))), 'at least 20 characters');
select app.account_charge_answer((select s from g), jsonb_build_object('charge', (select number from app.stay_charge where id = pg_temp.ch((select leaving from b), 'smoking')), 'agree', false, 'answer', 'We did not smoke inside. The smell came from the hallway.'));
select test.ok('the answer is kept and staff are alerted', (select guest_agrees = false and answered_at is not null from app.stay_charge where id = pg_temp.ch((select leaving from b), 'smoking')) and exists (select from app.alert where ref = 'charge-answer:' || pg_temp.ch((select leaving from b), 'smoking')));
select test.throws('one answer', format($$select app.account_charge_answer('%s', '{"charge":"%s","agree":true}')$$, (select s from g), (select number from app.stay_charge where id = pg_temp.ch((select leaving from b), 'smoking'))), 'answer is in');
select test.ok('the guest reads every charge with its evidence', (select jsonb_array_length(app.account_stay_ops((select s from g), (select number from app.booking where id = (select leaving from b))) -> 'charges') = 3));
select test.ok('another guest cannot answer', (select count(*) = 0 from app.stay_charge c join app.booking k on k.id = c.booking_id where c.number = (select number from app.stay_charge where id = pg_temp.ch((select leaving from b), 'smoking')) and k.customer_id <> (select customer_id from app.booking where id = (select leaving from b)) ));
create temp table cap as select pg_temp.door('Fay', 'staff_do', 'charge_decide', jsonb_build_object('charge_id', pg_temp.ch((select leaving from b), 'smoking'), 'decision', 'capture')) as j;
select test.eq('the hold pays first', (select (j ->> 'capture_cents')::integer from cap), 25000);
select test.eq('the hold is captured for that part', (select status || ':' || captured_cents from app.payment where booking_id = (select leaving from b) and kind = 'deposit_hold'), 'captured:25000');
select test.ok('the guest is told', exists (select from app.notice where once_key = 'charge-decided:' || pg_temp.ch((select leaving from b), 'smoking')));
update app.stay_charge set answer_by = now() - interval '1 minute' where id = pg_temp.ch((select leaving from b), 'keys');
create temp table cap2 as select pg_temp.door('Fay', 'staff_do', 'charge_decide', jsonb_build_object('charge_id', pg_temp.ch((select leaving from b), 'keys'), 'decision', 'capture')) as j;
select test.eq('with the hold used, the rest becomes a claim', (select (j ->> 'rest_cents')::integer from cap2), 15000);
select test.eq('a claim draft for Finance to send', (select status || ':' || amount_cents from app.stay_claim where id = (select (j ->> 'claim_id')::uuid from cap2)), 'draft:15000');
select test.eq('nothing was taken for it from a hold', (select collected_cents from app.stay_charge where id = pg_temp.ch((select leaving from b), 'keys')), 0);

-- ---------------------------------------------------------------- the dispute kit
select test.ok('the guest copy has the evidence and no team facts', (select k -> 'charge' -> 'evidence' is not null and k -> 'team_facts' = 'null'::jsonb from (select app.account_charge_kit((select s from g), (select number from app.stay_charge where id = pg_temp.ch((select leaving from b), 'smoking'))) as k) x));
select test.ok('the team copy has the payments and the guest email', (select k -> 'team_facts' ->> 'guest_email' = 'sam.smoke@example.test' and jsonb_array_length(k -> 'team_facts' -> 'payments') >= 2 from (select pg_temp.door('Fay', 'staff_read', 'charge_kit', jsonb_build_object('id', pg_temp.ch((select leaving from b), 'smoking'))) as k) x));
select test.throws('sales cannot read a kit', format($$select pg_temp.door('Sid', 'staff_read', 'charge_kit', '{"id":"%s"}')$$, pg_temp.ch((select leaving from b), 'smoking')), 'role');
select test.ok('a guest opens the evidence of their own stay only', app.account_evidence_file(pg_temp.session((select customer_id from app.booking where id = (select id from before))), (select id from app.charge_evidence where charge_id = pg_temp.ch((select leaving from b), 'smoking') and storage_key is not null limit 1)) is null);
select test.ok('and their own', app.account_evidence_file((select s from g), (select id from app.charge_evidence where charge_id = pg_temp.ch((select leaving from b), 'smoking') and storage_key is not null limit 1)) is not null);

-- ---------------------------------------------------------------- owners: the charge shared at the type's split
insert into app.customer (kind, name, email) values ('property_owner', 'Ola Owner', 'ola.owner.ss@example.test');
insert into app.owner (customer_id, fee_pct) select id, 20 from app.customer where email = 'ola.owner.ss@example.test';
update app.listing set owner_id = (select o.id from app.owner o join app.customer c on c.id = o.customer_id where c.email = 'ola.owner.ss@example.test') where slug = 'ss-loft';
select test.eq('smoking: half of what the hold paid goes to the owner; keys wait for the claim', (app.stay_split((select leaving from b)) ->> 'damage_cents')::integer, 12500);

-- ---------------------------------------------------------------- holds: let go by themselves, renewed before they lapse
create temp table clean as select pg_temp.stay('cleo.clean@example.test', current_date - 5, current_date - 2, 'checked_out') as id;
update app.booking set checked_out_at = now() - interval '2 days' where id = (select id from clean);
insert into app.payment (booking_id, kind, amount_cents, status, provider, payment_intent, settled_at) select id, 'deposit_hold', 40000, 'held', 'fake', 'pi_hold_clean', now() - interval '8 days' from clean;
select test.ok('not let go before the turnover', not (app.deposits_to_release() @> jsonb_build_array(jsonb_build_object('booking_id', (select id from clean)))));
update app.turnover set status = 'done', done_at = now() - interval '30 hours', done_by = test.id('staff:Kit') where booking_id = (select id from clean);
select test.ok('a clean turnover a day old lets the hold go', app.deposits_to_release() @> jsonb_build_array(jsonb_build_object('booking_id', (select id from clean))));
select test.ok('a hold eight days old is renewed', app.deposits_reauth_due() @> jsonb_build_array(jsonb_build_object('booking_id', (select id from clean))));
create temp table rn as select app.deposit_renewed(jsonb_build_object('payment_id', (select id from app.payment where booking_id = (select id from clean) and kind = 'deposit_hold'), 'ok', true, 'ref', 'pi_hold_clean_2')) as j;
select test.eq('the new hold replaces the old', (select string_agg(status || ':' || payment_intent, ',' order by created_at) from app.payment where booking_id = (select id from clean) and kind = 'deposit_hold'), 'released:pi_hold_clean,held:pi_hold_clean_2');
select test.eq('and the server is told which to cancel', (select j ->> 'old_intent' from rn), 'pi_hold_clean');
select app.deposit_auto_release((select id from app.payment where booking_id = (select id from clean) and status = 'held'));
select test.eq('let go, with its To do closed', (select count(*) from app.payment where booking_id = (select id from clean) and status = 'held'), 0::bigint);
create temp table old as select pg_temp.stay('otto.old@example.test', current_date - 40, current_date - 35, 'checked_out') as id;
update app.booking set checked_out_at = now() - interval '35 days' where id = (select id from old);
insert into app.payment (booking_id, kind, amount_cents, status, provider, payment_intent, settled_at) select id, 'deposit_hold', 40000, 'held', 'fake', 'pi_hold_old', now() from old;
select test.ok('after the hold days it is let go even without a turnover', app.deposits_to_release() @> jsonb_build_array(jsonb_build_object('booking_id', (select id from old))));
select test.throws('and a charge can no longer be opened', format($$select pg_temp.door('Gus', 'staff_do', 'charge_add', '{"id":"%s","kind":"damage","reason":"Late find"}')$$, (select id from old)), 'up to 30 days');

-- ---------------------------------------------------------------- cleaner tips
create temp table tip_b as select pg_temp.stay('tia.tip@example.test', current_date - 3, current_date - 1, 'checked_out') as id;
update app.booking set sales_staff_id = test.id('staff:Sid'), checked_out_at = now() - interval '1 day' where id = (select id from tip_b);
create temp table tg as select pg_temp.session(customer_id) as s from app.booking where id = (select id from tip_b);
select test.throws('no tip before the place is cleaned', format($$select app.account_tip_start('%s', '{"number":"%s","pct":15}')$$, (select s from tg), (select number from app.booking where id = (select id from tip_b))), 'once the place is cleaned');
update app.turnover set status = 'done', done_at = now(), done_by = test.id('staff:Kit') where booking_id = (select id from tip_b);
select test.ok('the tip box opens with the cleaner''s first name', (select (j ->> 'open')::boolean and j ->> 'cleaner' = 'Kit' from (select app.tip_state(k) as j from app.booking k where k.id = (select id from tip_b)) x));
select test.throws('only the percent buttons shown', format($$select app.account_tip_start('%s', '{"number":"%s","pct":12}')$$, (select s from tg), (select number from app.booking where id = (select id from tip_b))), 'Pick one');
select test.throws('a custom tip has a ceiling', format($$select app.account_tip_start('%s', '{"number":"%s","amount":"9000"}')$$, (select s from tg), (select number from app.booking where id = (select id from tip_b))), 'largest tip');
create temp table tp as select app.account_tip_start((select s from tg), jsonb_build_object('number', (select number from app.booking where id = (select id from tip_b)), 'pct', 15)) as j;
select test.eq('15 percent of the stay', (select (j ->> 'amount_cents')::integer from tp), 7500);
select test.eq('a pending tip payment', (select kind || ':' || status from app.payment where id = (select (j ->> 'payment_id')::uuid from tp)), 'tip:pending');
create temp table pe as select app.payment_event(jsonb_build_object('event_id', 'evt_tip_1', 'type', 'paid', 'payment_id', (select j ->> 'payment_id' from tp))) as j;
select test.ok('the provider event marks the tip paid', (select (j ->> 'tip')::boolean from pe) and (select status = 'paid' from app.tip where payment_id = (select (j ->> 'payment_id')::uuid from tp)));
select test.eq('split half and half between the salesperson and the cleaner', (select string_agg(role || ':' || cents, ',' order by role) from app.tip_share ts join app.tip x on x.id = ts.tip_id where x.payment_id = (select (j ->> 'payment_id')::uuid from tp)), 'cleaner:3750,sales:3750');
select test.ok('both are told', (select count(*) = 2 from app.staff_mail where once_key like 'tip:%' and staff_id in (test.id('staff:Kit'), test.id('staff:Sid'))));
select test.eq('a tip is not money for the stay', app.booking_paid_cents((select id from tip_b)), 50000);
select test.throws('one tip a stay', format($$select app.account_tip_start('%s', '{"number":"%s","pct":10}')$$, (select s from tg), (select number from app.booking where id = (select id from tip_b))), 'once the place is cleaned');
insert into app.payroll_run (period_start, period_end) values (current_date - 13, current_date);
select app.payroll_refresh((select id from app.payroll_run order by created_at desc limit 1));
select test.eq('the cleaner''s share joins the next pay run on a CAD line', (select tip_cents || ':' || currency from app.payroll_line where staff_id = test.id('staff:Kit') and run_id = (select id from app.payroll_run order by created_at desc limit 1)), '3750:CAD');
select test.ok('the team reads the tips; a cleaner reads only their own', jsonb_array_length(pg_temp.door('Fay', 'staff_read', 'tips', '{}') -> 'shares') >= 2 and (select bool_and(x ->> 'staff' = 'Kit') and count(*) = 1 from jsonb_array_elements(pg_temp.door('Kit', 'staff_read', 'tips', '{}') -> 'shares') x));
-- 0192: a tip payment at the card processor is kept when another tip starts, and a second paid tip is recorded for a refund
create temp table late_b as select pg_temp.stay('lee.late@example.test', current_date - 3, current_date - 1, 'checked_out') as id;
update app.booking set checked_out_at = now() - interval '1 day' where id = (select id from late_b);
update app.turnover set status = 'done', done_at = now(), done_by = test.id('staff:Kit') where booking_id = (select id from late_b);
create function pg_temp.late_tip(p_amount text) returns uuid language sql as $$ select (app.account_tip_start(pg_temp.session(k.customer_id), jsonb_build_object('number', k.number, 'amount', p_amount)) ->> 'payment_id')::uuid from app.booking k where k.id = (select id from late_b) $$;
create temp table lt as select pg_temp.late_tip('11') as sent, pg_temp.late_tip('12') as never;
select app.payment_ref_set((select sent from lt), 'int_tip_late', 'airwallex');
update app.payment set created_at = now() - interval '2 hours' where id in (select sent from lt union select never from lt);
update app.tip set created_at = now() - interval '2 hours' where payment_id in (select sent from lt union select never from lt);
create temp table lt2 as select pg_temp.late_tip('13') as id;
select test.ok('a tip payment at the processor is kept, one never sent there goes', exists (select from app.payment where id = (select sent from lt)) and not exists (select from app.payment where id = (select never from lt)));
select app.payment_event(jsonb_build_object('event_id', 'evt_tip_new', 'type', 'paid', 'payment_id', (select id from lt2), 'provider', 'airwallex', 'provider_ref', 'int_tip_new'));
create temp table lte as select app.payment_event(jsonb_build_object('event_id', 'evt_tip_late', 'type', 'paid', 'payment_id', (select sent from lt), 'provider', 'airwallex', 'provider_ref', 'int_tip_late', 'ours', true)) as j;
select test.eq('a late second tip is recorded', (select status from app.payment where provider_ref = 'int_tip_late'), 'succeeded');
select test.eq('it is shared with nobody, and Finance refunds it', (select count(*) || ':' || (select count(*) from app.todo where ref like 'tiptwice:%' and role = 'finance') from app.tip_share ts join app.tip x on x.id = ts.tip_id where x.payment_id = (select sent from lt)), '0:1');

-- ---------------------------------------------------------------- listing photos: one standard, the original kept
insert into app.listing_photo (listing_id, storage_key, content_type, bytes) values ((select id from app.listing where slug = 'ss-loft'), 'listings/ss/raw-1.png', 'image/png', 100);
select test.eq('a new photo waits for the standard', (select std_status from app.listing_photo where storage_key = 'listings/ss/raw-1.png'), 'queued');
create temp table ps as select app.photo_std_take(20) as j;
select test.ok('the job takes it with the size from Settings', (select (j ->> 'width')::integer = 1600 and j -> 'photos' @> jsonb_build_array(jsonb_build_object('key', 'listings/ss/raw-1.png')) from ps));
select app.photo_std_done(jsonb_build_object('id', (select id from app.listing_photo where storage_key = 'listings/ss/raw-1.png'), 'std_key', 'listings/ss/std-1.jpg'));
update app.listing set status = 'live' where slug = 'ss-loft';
select test.eq('the standard copy is served', (select app.photo_get(id) ->> 'key' || ':' || (app.photo_get(id) ->> 'content_type') from app.listing_photo where storage_key = 'listings/ss/raw-1.png'), 'listings/ss/std-1.jpg:image/jpeg');
select pg_temp.door('Opie', 'staff_do', 'photo_change', jsonb_build_object('listing_id', (select id from app.listing where slug = 'ss-loft'), 'photo_id', (select id from app.listing_photo where storage_key = 'listings/ss/raw-1.png'), 'action', 'original'));
select test.eq('"Use the original" serves the original', (select app.photo_get(id) ->> 'key' from app.listing_photo where storage_key = 'listings/ss/raw-1.png'), 'listings/ss/raw-1.png');
