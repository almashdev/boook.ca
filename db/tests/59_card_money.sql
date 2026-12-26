-- 0144: money follows the processor that took it. Airwallex stays get their deposit hold and their refunds are sent, a
-- stay with no card gives staff one To do, a hold is renewed before it lapses, and an open balance is reminded, not twice.
set timezone to 'America/Toronto';
select test.suite('card money');
create temp table keep as select key, value from app.setting;
update app.setting set value = 'false' where key = 'guest_id_required';
update app.setting set value = '48' where key = 'deposit_hold_hours';
select test.mk_staff('Mona', 'finance');
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, deposit_cents)
  select 'cm-' || n, 'property', 'Card Money ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 50000 from generate_series(1, 9) n;
-- a signed stay from p_in for p_nights; paid p_paid cents through p_provider (null: nothing paid)
create function pg_temp.stay(n integer, p_in date, p_nights integer, p_provider text, p_paid integer) returns uuid language plpgsql as $$
declare v uuid; o uuid; v_total integer;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'cm-' || n, 'check_in', p_in, 'check_out', p_in + p_nights, 'guests', 1, 'name', 'Card Guest', 'email', 'cm' || n || '@example.test'), 'visitor-cm-000' || n, 'rk-cm-' || n) ->> 'booking_id')::uuid;
  o := (app.offer_make(v, test.id('staff:Mona')) ->> 'offer_id')::uuid;
  update app.offer set status = 'accepted', accepted_at = now() where id = o returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now() where id = v;
  if p_provider is not null then
    insert into app.payment (booking_id, kind, method, amount_cents, status, provider, payment_intent, provider_customer, settled_at)
    values (v, 'stay', case when p_provider = 'manual' then 'etransfer' else 'card' end, coalesce(p_paid, v_total), 'succeeded', p_provider, case when p_provider <> 'manual' then 'int_cm_' || n end, case when p_provider <> 'manual' then 'cus_' || n end, now());
    perform app.booking_settle(v);
  end if;
  return v;
end $$;
create function pg_temp.due(b uuid) returns jsonb language sql as $$ select e from jsonb_array_elements(app.deposits_due()) e where e ->> 'booking_id' = b::text $$;
select app.deposits_no_card();   -- the other tests' stays, out of the way
create temp table S as select pg_temp.stay(1, current_date + 1, 9, 'airwallex', null) as aw, pg_temp.stay(2, current_date + 1, 2, 'manual', null) as et, pg_temp.stay(3, current_date + 20, 2, 'manual', null) as far;

-- ---------------------------------------------------------------- the hold
select test.eq('a stay paid on Airwallex is due its deposit hold, on that payment', (select pg_temp.due(aw) ->> 'provider' || ':' || (pg_temp.due(aw) ->> 'payment_intent') || ':' || (pg_temp.due(aw) ->> 'customer') from S), 'airwallex:int_cm_1:cus_1');
select test.ok('a stay paid by e-Transfer has no card to hold on', (select pg_temp.due(et) is null from S));
select test.eq('it gives staff a To do, once; one further ahead waits', app.deposits_no_card(), 1);
select test.eq('not again', app.deposits_no_card(), 0);
select test.eq('the To do is Guest support''s, due before check-in', (select role || ':' || (due <= current_date + 1)::text from app.todo, S where ref = 'nohold:' || S.et), 'guest_support:true');
-- the card was not kept: staff are told, the guest is not told their card refused it
create temp table nk as select app.deposit_result(jsonb_build_object('booking_id', aw, 'ok', false, 'amount_cents', 50000, 'provider', 'airwallex', 'error', 'the card used for the stay was not kept', 'why', 'no_card')) as j from S;
select test.eq('no card kept: no refusal email to the guest', (select j ->> 'mail' from nk), null::text);
select test.ok('and a To do says why', exists (select from app.todo, S where ref = 'holdfail:' || S.aw and detail like 'The card was not kept%' and done_at is null));
select test.ok('a failed hold waits three hours', (select pg_temp.due(aw) is null from S));
update app.payment set created_at = now() - interval '7 hours' where kind = 'deposit_hold' and booking_id = (select aw from S);
select test.eq('then it is tried again, as a new try', (select (pg_temp.due(aw) ->> 'try')::integer from S), 1);
select test.eq('a refused card emails the guest', (select app.deposit_result(jsonb_build_object('booking_id', aw, 'ok', false, 'amount_cents', 50000, 'provider', 'airwallex', 'error', 'declined', 'why', 'declined')) ->> 'mail' from S), 'deposit_declined');
update app.payment set created_at = now() - interval '7 hours' where kind = 'deposit_hold' and booking_id = (select aw from S);
select app.deposit_result(jsonb_build_object('booking_id', aw, 'ok', true, 'ref', 'int_hold_1', 'amount_cents', 50000, 'provider', 'airwallex')) from S;
select test.eq('the hold is kept with its processor and customer', (select provider || ':' || status || ':' || provider_customer from app.payment where provider_ref = 'int_hold_1'), 'airwallex:held:cus_1');
select test.ok('the To do about the failed hold closes', (select done_at is not null from app.todo, S where ref = 'holdfail:' || S.aw));
select test.ok('a held stay is not due again', (select pg_temp.due(aw) is null from S));
-- renewal: due at six days and still held then (it was marked lapsed before the renewal could run)
update app.booking set status = 'checked_in', check_in = current_date - 6, check_out = current_date + 3, checked_in_at = now() - interval '6 days' where id = (select aw from S);
update app.payment set created_at = now() - interval '6 days 1 hour', settled_at = now() - interval '6 days 1 hour' where provider_ref = 'int_hold_1';
select app.tick_stays();
select test.eq('six days on, the hold is still open', (select status from app.payment where provider_ref = 'int_hold_1'), 'held');
select test.ok('and due to be renewed on Airwallex', exists (select from jsonb_array_elements(app.deposits_reauth_due()) e where e ->> 'payment_intent' = 'int_hold_1' and e ->> 'provider' = 'airwallex' and e ->> 'customer' = 'cus_1'));
select app.deposit_renewed(jsonb_build_object('payment_id', (select id from app.payment where provider_ref = 'int_hold_1'), 'ok', true, 'ref', 'int_hold_2'));
select test.ok('a renewed hold is not placed a second time', (select pg_temp.due(aw) is null from S));
-- the renewal never came through: the lapsed hold is placed again while the guest is in
update app.payment set created_at = now() - interval '8 days', settled_at = now() - interval '8 days' where provider_ref = 'int_hold_2';
update app.payment set created_at = now() - interval '9 days' where provider_ref = 'int_hold_1';
update app.payment set created_at = now() - interval '10 days' where kind = 'deposit_hold' and status = 'failed' and booking_id = (select aw from S);
select app.tick_stays();
select test.eq('past seven days it has lapsed', (select status from app.payment where provider_ref = 'int_hold_2'), 'expired');
select test.ok('and a new hold is due while the guest is still in', (select pg_temp.due(aw) is not null from S));

-- ---------------------------------------------------------------- refunds
create temp table rf as select app.door(test.id('staff:Mona'), 'aal2', 'staff_do', 'refund', jsonb_build_object('id', aw, 'amount', '100', 'note', 'Goodwill')) as j from S;
select test.eq('a refund of an Airwallex payment waits for Airwallex, it is not marked sent', (select (j ->> 'pending') || ':' || (j ->> 'provider') || ':' || (j ->> 'payment_intent') from rf), 'true:airwallex:int_cm_1');
select test.eq('nothing is counted as given back yet', (select status from app.payment where id = (select (j ->> 'refund_id')::uuid from rf)), 'pending');
select test.eq('a refund with no answer is asked about again after five minutes, not at once', jsonb_array_length(app.refunds_open()), 0);
update app.payment set created_at = now() - interval '6 minutes' where id = (select (j ->> 'refund_id')::uuid from rf);
select test.eq('it is the same refund, for the same amount', (select (e ->> 'refund_id') || ':' || (e ->> 'amount_cents') from jsonb_array_elements(app.refunds_open()) e), (select (j ->> 'refund_id') || ':10000' from rf));
select app.refund_result((select (j ->> 'refund_id')::uuid from rf), true, 'rfd_1');
select test.eq('answered: not asked again', jsonb_array_length(app.refunds_open()), 0);
select app.ledger_sweep();
select test.eq('a refund Airwallex later could not send is failed', app.refund_failed('rfd_1'), true);
select test.eq('its books line is reversed', (select coalesce(sum(l.debit_cents - l.credit_cents), 0) from app.journal j join app.journal_line l on l.journal_id = j.id where j.source_key in ('refund:' || (select j ->> 'refund_id' from rf), 'refund_failed:' || (select j ->> 'refund_id' from rf)) and l.account_code = '1000'), 0::numeric);
select test.ok('and Finance gets a To do', exists (select from app.todo where ref = 'refundfail:' || (select j ->> 'refund_id' from rf) and role = 'finance' and done_at is null));
select test.eq('the notice again changes nothing', app.refund_failed('rfd_1'), false);
create temp table rm as select app.door(test.id('staff:Mona'), 'aal2', 'staff_do', 'refund', jsonb_build_object('id', et, 'amount', '20')) as j from S;
select test.eq('an e-Transfer refund is recorded by hand', (select j ->> 'pending' from rm), 'false');
-- paid in parts: one payment must hold the whole refund
create temp table P as select pg_temp.stay(4, current_date + 40, 2, 'airwallex', 6000) as id;
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'stay', 'etransfer', 30000, 'succeeded', 'manual', now() from P;
select test.eq('a refund goes back on the payment that has enough left', (select provider from app.refund_source((select id from P), 20000)), 'manual');
select test.eq('the card is preferred when it has enough', (select provider from app.refund_source((select id from P), 6000)), 'airwallex');
select test.throws('one refund cannot span two payments', format($$select app.door(%L, 'aal2', 'staff_do', 'refund', '{"id":"%s","amount":"350"}')$$, test.id('staff:Mona'), (select id from P)), 'paid in parts');

-- ---------------------------------------------------------------- payment events
create temp table E as select pg_temp.stay(5, current_date + 50, 2, null, null) as id;
create temp table st as select app.payment_start((select token from app.offer where booking_id = E.id and status = 'accepted')) as j from E;
select app.payment_event(jsonb_build_object('event_id', 'airwallex:e1', 'type', 'paid', 'payment_id', (select j ->> 'payment_id' from st), 'provider', 'airwallex', 'provider_ref', 'int_e', 'payment_intent', 'int_e', 'customer', 'cus_e'));
select test.eq('a payment settled by the webhook alone keeps its processor', (select provider || ':' || payment_intent || ':' || provider_customer from app.payment where id = (select (j ->> 'payment_id')::uuid from st)), 'airwallex:int_e:cus_e');
select app.payment_event(jsonb_build_object('event_id', 'airwallex:e2', 'type', 'paid', 'provider_ref', 'int_lost', 'payment_intent', 'int_lost', 'ours', true));
select test.ok('our money that matches nothing reaches Finance', exists (select from app.todo where ref = 'unmatched:int_lost' and role = 'finance'));
select app.payment_event(jsonb_build_object('event_id', 'airwallex:e3', 'type', 'paid', 'provider_ref', 'int_other', 'payment_intent', 'int_other', 'ours', false));
select test.ok('another brand''s payment on the joint account does not', not exists (select from app.todo where ref = 'unmatched:int_other'));
create temp table dp as select app.payment_event(jsonb_build_object('event_id', 'airwallex:dispute:d1', 'type', 'dispute', 'payment_intent', 'int_e', 'due', (current_date + 12)::text)) as j;
select test.eq('an Airwallex dispute opens Finance''s To do with its answer date', (select due from app.todo where ref = 'dispute:airwallex:dispute:d1' and role = 'finance'), current_date + 12);
select test.eq('and tells staff once', (app.payment_event(jsonb_build_object('event_id', 'airwallex:dispute:d1', 'type', 'dispute', 'payment_intent', 'int_e')) ->> 'seen')::boolean, true);
-- 0189: a guest who comes back hours later pays the same payment, never a second one beside it; a late "paid" is recorded
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, deposit_cents) values ('cm-20', 'property', 'Card Money 20', 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 50000);
create temp table L as select pg_temp.stay(20, current_date + 60, 2, null, null) as id;
create function pg_temp.start_l() returns jsonb language sql as $$ select app.payment_start((select token from app.offer where booking_id = (select id from L) and status = 'accepted')) $$;
create temp table l1 as select (pg_temp.start_l() ->> 'payment_id')::uuid as id;
select app.payment_ref_set((select id from l1), 'int_l_late', 'airwallex');
update app.payment set created_at = now() - interval '3 hours' where id = (select id from l1);
select test.eq('hours later the pay link still has its payment', app.payment_ref_get((select id from l1)), 'int_l_late');
select test.eq('and paying again uses the same one', (pg_temp.start_l() ->> 'payment_id')::uuid, (select id from l1));
select test.eq('so one payment is open', (select count(*)::integer from app.payment where booking_id = (select id from L) and status = 'pending'), 1);
create temp table l2 as select app.payment_event(jsonb_build_object('event_id', 'evt_l_late', 'type', 'paid', 'payment_id', (select id from l1), 'provider', 'airwallex', 'provider_ref', 'int_l_late', 'payment_intent', 'int_l_late', 'ours', true)) as j;
select test.eq('a "paid" that comes hours late confirms the stay', (select status from app.booking where id = (select id from L)), 'confirmed');
select test.ok('and nothing is left to pay', (pg_temp.start_l() ->> 'paid')::boolean);

-- ---------------------------------------------------------------- an open balance
create temp table B as select pg_temp.stay(6, current_date + 30, 2, 'airwallex', null) as id;
select test.eq('paid in full: no balance', app.booking_balance_cents((select id from B)), 0);
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, payment_intent, settled_at) select id, 'refund', 'card', 1000, 'succeeded', 'airwallex', 'int_cm_6', now() from B;
select test.eq('a goodwill refund does not open one', app.booking_balance_cents((select id from B)), 0);
create temp table T as select total_cents as cents from app.booking where id = (select id from B);
update app.booking set total_cents = total_cents + 12000 where id = (select id from B);
update app.offer set total_cents = total_cents + 12000 where booking_id = (select id from B) and status = 'accepted';
select test.eq('a change that adds to the total does', app.booking_balance_cents((select id from B)), 12000);
select test.eq('the pay page asks for the balance only', (app.payment_start((select token from app.offer where booking_id = (select id from B) and status = 'accepted')) ->> 'amount_cents')::integer, 12000);
create function pg_temp.reminded() returns integer language sql as $$ select count(*)::integer from jsonb_array_elements(app.tick_stays() -> 'mails') m where m ->> 'mail' = 'balance_overdue' and m ->> 'booking_id' = (select id::text from B) $$;
select test.eq('nothing before the first reminder is due', pg_temp.reminded(), 0);
update app.offer set accepted_at = now() - interval '25 hours' where booking_id = (select id from B) and status = 'accepted';
update app.booking set signed_at = now() - interval '25 hours' where id = (select id from B);
select test.eq('one reminder after the first hours', pg_temp.reminded(), 1);
select test.eq('and not twice', pg_temp.reminded(), 0);
update app.offer set accepted_at = now() - interval '100 hours' where booking_id = (select id from B) and status = 'accepted';
update app.booking set signed_at = now() - interval '100 hours' where id = (select id from B);
select test.eq('the second when it is due', pg_temp.reminded(), 1);
select test.ok('then a To do for Guest support', exists (select from app.todo where ref like 'balance:' || (select id from app.offer where booking_id = (select id from B) and status = 'accepted') || ':%' and role = 'guest_support' and done_at is null));
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'stay', 'etransfer', 12000, 'succeeded', 'manual', now() from B;
select test.ok('paid: the To do closes', (select done_at is not null from app.todo where ref like 'balance:' || (select id from app.offer where booking_id = (select id from B) and status = 'accepted') || ':%'));
select test.eq('and no more reminders', pg_temp.reminded(), 0);
-- a stay never paid keeps its one payment reminder; the balance reminder starts with the second step
create temp table N as select pg_temp.stay(7, current_date + 33, 2, null, null) as id;
update app.offer set accepted_at = now() - interval '25 hours' where booking_id = (select id from N) and status = 'accepted';
update app.booking set signed_at = now() - interval '25 hours' where id = (select id from N);
select test.eq('never paid: one email, the payment reminder', (select string_agg(m ->> 'mail', ',') from jsonb_array_elements(app.tick_stays() -> 'mails') m where m ->> 'booking_id' = (select id::text from N)), 'payment_reminder');
update app.booking set status = 'cancelled' where id = (select id from N);
update app.offer set accepted_at = now() - interval '200 hours' where booking_id = (select id from N);
select test.eq('cancelled: no reminder', (select count(*)::integer from jsonb_array_elements(app.tick_stays() -> 'mails') m where m ->> 'booking_id' = (select id::text from N)), 0);
select test.ok('cancelled: its To do closes', (select done_at is not null from app.todo where ref = 'payrem:' || (select id from N)));
select test.eq('the balance notice is a money notice, locked on', app.notify_type_of('balance_overdue'), 'money');
select test.eq('no browser role may call the new functions', (select count(*) from pg_proc p where p.proname in ('card_provider', 'deposits_no_card', 'refund_source', 'refund_failed', 'booking_balance_cents', 'balance_reminders') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);
update app.setting s set value = keep.value from keep where keep.key = s.key and s.value is distinct from keep.value;
