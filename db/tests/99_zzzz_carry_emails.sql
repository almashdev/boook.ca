-- 0263 (REQ-150): emails and leads at the right moment: once, to the right person, and not when it is late, switched off or refused.
set timezone to 'America/Toronto';
select test.suite('carry emails');
select test.mk_staff('Cora', 'sales');
select test.mk_staff('Felix', 'finance');
select test.mk_staff('Gwen', 'guest_support');
select test.mk_staff('Ava', 'admin');
create temp table keep_c as select key, value from app.setting;
update app.setting set value = 'false' where key = 'call_first';   -- an offer needs no call in this suite (0282 is checked in 99_zzzzzzz_lead_work)
-- bank emails another test left open may fit the stays made here
update app.bank_receipt set status = 'ignored', settled_at = now() where status = 'new';
update app.setting set value = '"+14165550100"' where key = 'phone_e164';
create function pg_temp.at(h integer) returns timestamptz language sql as $$ select (current_date + make_interval(hours => h)) $$;
create function pg_temp.go(h integer default 15) returns jsonb language sql as $$ select app.carry_moments(pg_temp.at(h)) $$;
create function pg_temp.act(p_who text, p_name text, p jsonb, p_call text default 'staff_do') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.stay(n integer) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('ce-' || n, 'property', 'Carry Place ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2);
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'ce-' || n, 'check_in', current_date + 30, 'check_out', current_date + 33, 'guests', 1, 'name', 'Guest ' || n, 'email', 'ce' || n || '@mail.example', 'phone', '+1416555010' || n % 10), 'visitor-ce-000' || n, 'rk-ce-' || n) ->> 'booking_id')::uuid;
  return v;
end $$;
-- a signed stay with an open balance
create function pg_temp.signed(n integer, p_cents integer) returns uuid language plpgsql as $$
declare v uuid := pg_temp.stay(n);
begin
  perform pg_temp.act('Cora', 'offer_send', jsonb_build_object('id', v));
  update app.offer set status = 'accepted', accepted_at = now(), total_cents = p_cents where booking_id = v;
  update app.booking set status = 'accepted', signed_at = now(), total_cents = p_cents where id = v;
  return v;
end $$;
create function pg_temp.said(p_code text, k uuid) returns integer language sql as $$ select count(*)::int from app.notice n join app.booking b on b.customer_id = n.customer_id where b.id = k and n.code = p_code $$;
create function pg_temp.tok(k uuid) returns text language sql as $$ select token from app.offer where booking_id = k order by sent_at desc limit 1 $$;
create temp table s as select pg_temp.stay(1) as ended, pg_temp.stay(2) as again, pg_temp.stay(3) as late, pg_temp.stay(4) as back, pg_temp.signed(5, 40000) as pay, pg_temp.signed(6, 50000) as wrong, pg_temp.signed(7, 90000) as "right";

-- an offer that ended
select pg_temp.act('Cora', 'offer_send', jsonb_build_object('id', x)) from s, unnest(array[ended, again, late, back]) x;
update app.offer set status = 'expired', expires_at = pg_temp.at(14) from s where booking_id in (ended, again);
update app.offer set status = 'expired', expires_at = pg_temp.at(14) - interval '3 days' from s where booking_id = late;
update app.booking set status = 'requested' from s where id in (ended, again, late);
select app.offer_ask_again(pg_temp.tok(again)) from s;
select pg_temp.go(3);
select test.eq('an offer that ended: nothing at night', (select pg_temp.said('stay_offer_ended', ended) from s), 0);
select pg_temp.go(), pg_temp.go(16);
select test.eq('in the day the guest hears it once', (select pg_temp.said('stay_offer_ended', ended) from s), 1);
select test.ok('with the link to ask for a new one', (select n.url = '/offer/' || pg_temp.tok(s.ended) and n.body like 'Nothing was charged.%' from app.notice n join s on n.once_key = 'stay_offer_ended:' || (select id from app.offer where booking_id = s.ended)));
select test.eq('not a guest who asked again already, not one from days ago', (select pg_temp.said('stay_offer_ended', again) + pg_temp.said('stay_offer_ended', late) from s), 0);

-- an offer that is taken back, and what staff may write
select test.throws('another address is refused', format($$ select pg_temp.act('Cora', 'offer_withdraw', '{"id": "%s", "note": "Write to me at cora@private.example"}') $$, back), 'Leave out the address cora@private.example. Use a BOOOK address.') from s;
select test.throws('another phone number too', format($$ select pg_temp.act('Cora', 'offer_withdraw', '{"id": "%s", "note": "Call me on (647) 555-0188"}') $$, back), 'Leave out the phone number (647) 555-0188. Guests and owners reach us on our own line.') from s;
select test.eq('and the offer is still open', (select o.status from app.offer o join s on o.booking_id = s.back), 'sent');
select pg_temp.act('Cora', 'offer_withdraw', jsonb_build_object('id', back, 'note', 'Order 416-555-0104-22, photo logo@2x.png. We answer at hello@boook.ca or ce4@mail.example.')) from s;
select test.eq('the guest hears that it was taken back, with the words', (select n.data ->> 'note' from app.notice n join app.booking b on b.customer_id = n.customer_id join s on b.id = s.back where n.code = 'stay_offer_withdrawn'), 'Order 416-555-0104-22, photo logo@2x.png. We answer at hello@boook.ca or ce4@mail.example.');
select test.throws('the words of an offer are checked too', format($$ select pg_temp.act('Cora', 'offer_send', '{"id": "%s", "message": "cora@private.example"}') $$, ended), 'Leave out the address cora@private.example. Use a BOOOK address.') from s;

-- a photo ID
insert into app.guest_id (booking_id, customer_id, status) select b.id, b.customer_id, 'submitted' from s, app.booking b where b.id in (s.pay, s.wrong);
select pg_temp.act('Gwen', 'id_review', jsonb_build_object('id', pay, 'approve', true)), pg_temp.act('Gwen', 'id_review', jsonb_build_object('id', wrong, 'approve', false, 'code', 'other', 'reason', 'The photo is dark')) from s;
select test.eq('an approved ID is told, a refused one not', (select pg_temp.said('guest_id_approved', pay) || ' ' || pg_temp.said('guest_id_approved', wrong) from s), '1 0');

-- "I sent the e-Transfer"
select app.etransfer_said_put(pg_temp.tok(pay)), app.etransfer_said_put(pg_temp.tok(pay)) from s;
select test.eq('Finance gets one To do', (select count(*)::int from app.todo t join app.etransfer_said e on t.ref = 'etsaid:' || e.id join s on e.booking_id = s.pay where t.role = 'finance' and t.done_at is null), 1);
select test.ok('it is no payment', (select b.paid_at is null and app.booking_paid_cents(b.id) = 0 from app.booking b join s on b.id = s.pay));
select test.ok('the guest page and the stay show it', (select app.offer_view(pg_temp.tok(pay)) ->> 'etransfer_said_at' is not null and pg_temp.act('Felix', 'stay', jsonb_build_object('id', pay), 'staff_read') #>> '{etransfer_said,amount_cents}' = '40000' from s));
update app.booking set signed_at = now() - interval '5 days' from s where id in (pay, wrong);
create temp table tick as select app.tick_stays() as j;
select test.ok('no reminder to pay while Finance looks, and one to who said nothing', (select j::text not like '%' || (select number from app.booking where id = pay) || '%' and j::text like '%' || (select number from app.booking where id = wrong) || '%' from tick, s));
select test.throws('a word nobody signed', $$ select app.etransfer_said_put(repeat('a', 40)) $$, 'Sign the agreement first, then pay.');
select test.throws('Sales does not decide on money', format($$ select pg_temp.act('Cora', 'etransfer_declined', '{"id": "%s", "reason": "It came back"}') $$, pay), 'does not allow') from s;
select test.throws('the reason is needed', format($$ select pg_temp.act('Felix', 'etransfer_declined', '{"id": "%s", "reason": ""}') $$, pay), 'Say what went wrong. The guest reads it.') from s;
select pg_temp.act('Felix', 'etransfer_declined', jsonb_build_object('id', pay, 'reason', 'The answer to the question was wrong')) from s;
select test.ok('the guest hears why, at once, with the way to pay', (select n.urgent and n.data ->> 'reason' = 'The answer to the question was wrong' and n.url = '/offer/' || pg_temp.tok(s.pay) || '?pay=etransfer' from app.notice n join app.booking b on b.customer_id = n.customer_id join s on b.id = s.pay where n.code = 'payment_etransfer_declined'));
select test.throws('told twice in a row', format($$ select pg_temp.act('Felix', 'etransfer_declined', '{"id": "%s", "reason": "It came back"}') $$, pay), 'The guest was just told. Wait ten minutes before you tell them again.') from s;
select test.eq('and the To do is closed', (select count(*)::int from app.todo t join app.etransfer_said e on t.ref = 'etsaid:' || e.id join s on e.booking_id = s.pay where t.done_at is null), 0);

-- the link to pay
select pg_temp.act('Cora', 'pay_link', jsonb_build_object('id', pay)) from s;
select test.ok('the link to pay names what is open', (select n.title like '$400.00 to pay%' and n.url = '/offer/' || pg_temp.tok(s.pay) from app.notice n join app.booking b on b.customer_id = n.customer_id join s on b.id = s.pay where n.code = 'stay_payment_link'));

-- a payment that is put right
create temp table y as select pg_temp.act('Felix', 'payment_manual', jsonb_build_object('id', wrong, 'amount', '300', 'method', 'etransfer')) as j from s;
select app.ledger_extra_post('pay:' || (j ->> 'payment_id'), 10, j ->> 'payment_id') from y;
select test.eq('the receipt knows how the money came in', (select j ->> 'method' from y), 'etransfer');
select test.throws('Sales does not put it right', format($$ select pg_temp.act('Cora', 'payment_fix', '{"id": "%s", "payment_id": "%s", "reason": "Wrong stay"}') $$, wrong, j ->> 'payment_id'), 'does not allow') from s, y;
select test.throws('a stay that does not exist', format($$ select pg_temp.act('Felix', 'payment_fix', '{"id": "%s", "payment_id": "%s", "reason": "Wrong stay", "to": "BK-999999999"}') $$, wrong, j ->> 'payment_id'), 'There is no stay BK-999999999.') from s, y;
create temp table m as select pg_temp.act('Felix', 'payment_fix', jsonb_build_object('id', wrong, 'payment_id', j ->> 'payment_id', 'reason', 'It was for another stay', 'to', (select number from app.booking where id = s."right"))) as j from s, y;
select test.eq('the money stands on the right stay', (select app.booking_paid_cents(wrong) || ' ' || app.booking_paid_cents("right") || ' ' || app.booking_balance_cents("right") from s), '0 30000 60000');
select test.eq('the books hold it once', (select sum(l.credit_cents - l.debit_cents)::int from app.journal_line l join app.journal o on o.id = l.journal_id where o.source_key in (select p || (select j ->> 'payment_id' from y) from unnest(array['pay:', 'payback:']) p)), 0);
select test.eq('and turned round once', (select count(*)::int from app.journal where source_key = 'payback:' || (select j ->> 'payment_id' from y)), (select count(*)::int from app.journal where source_key = 'pay:' || (select j ->> 'payment_id' from y)));
select test.ok('the first guest hears it, and that nothing was taken', (select n.body like '%No money was taken from you. Your stay now has $500.00 left to pay.' from app.notice n join app.booking b on b.customer_id = n.customer_id join s on b.id = s.wrong where n.code = 'payment_corrected'));
select test.ok('the receipt goes to the right guest', (select j ->> 'to' = 'ce7@mail.example' and j ->> 'amount' = '$300.00' from m));
select test.throws('not twice', format($$ select pg_temp.act('Felix', 'payment_fix', '{"id": "%s", "payment_id": "%s", "reason": "Once more"}') $$, wrong, j ->> 'payment_id'), 'Only a payment that a person recorded on the stay is put right here. A card payment is refunded.') from s, y;
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select pay, 'stay', 'card', 40000, 'succeeded', 'fake', now() from s;
select test.throws('a card payment is refunded', format($$ select pg_temp.act('Felix', 'payment_fix', '{"id": "%s", "payment_id": "%s", "reason": "Wrong stay"}') $$, pay, (select id from app.payment where booking_id = pay and provider = 'fake')), 'Only a payment that a person recorded on the stay is put right here. A card payment is refunded.') from s;
select test.throws('no link when nothing is open', format($$ select pg_temp.act('Cora', 'pay_link', '{"id": "%s"}') $$, pay), 'Nothing is open on this stay.') from s;
select app.etransfer_said_put(pg_temp.tok("right")) from s;
update app.booking set total_cents = 30000 from s where id = s."right";
select pg_temp.go();
select test.eq('an e-Transfer that is in closes by itself', (select e.status from app.etransfer_said e join s on e.booking_id = s."right"), 'arrived');

-- an email that did not arrive: only ours count
select test.ok('an address we never wrote to changes nothing', not app.mail_event('stranger@mail.example', 'bounce') and not exists (select 1 from app.email_suppression where address = 'stranger@mail.example'));
insert into app.notification_outbox (to_address, subject, html, body_text, category, status, sent_at, created_at) values ('ce1@mail.example', 'x', 'x', 'x', 'transactional', 'sent', now(), pg_temp.at(10)), ('ce4@mail.example', 'x', 'x', 'x', 'transactional', 'failed', null, pg_temp.at(10));   -- at 10: the round below looks back from 3 pm, whatever the hour the suite runs
select test.ok('ours counts', app.mail_event('CE1@mail.example', 'bounce') and app.mail_event('ce1@mail.example', 'bounce'));
select test.ok('the address is off and one To do opens the stay', exists (select 1 from app.email_suppression where address = 'ce1@mail.example') and (select count(*) = 1 and bool_and(t.url = '/staff/requests/' || s.ended and t.title like '%BK-%' and t.title || t.detail not like '%@%') from app.todo t, s where t.ref = 'maillost:' || md5('ce1@mail.example') || ':bounce'));
select app.carry_rounds(pg_temp.at(15)), app.carry_rounds(pg_temp.at(15) + interval '20 minutes');
select test.eq('an email that could not be sent makes one To do', (select count(*)::int from app.todo where ref like 'maillost:' || md5('ce4@mail.example') || ':%'), 1);

-- the fee of an owner
insert into app.customer (email, name) values ('ow1@mail.example', 'Olive'), ('ow2@mail.example', 'Oscar');
insert into app.owner (customer_id, fee_pct, created_at) select id, 20, now() - interval '30 days' from app.customer where email in ('ow1@mail.example', 'ow2@mail.example');
create temp table o as select (select o.id from app.owner o join app.customer c on c.id = o.customer_id where c.email = 'ow1@mail.example') as a, (select o.id from app.owner o join app.customer c on c.id = o.customer_id where c.email = 'ow2@mail.example') as b;
update app.listing set owner_id = o.a from o where slug = 'ce-1';
update app.listing set owner_id = o.b from o where slug = 'ce-2';
create function pg_temp.fees(p uuid) returns integer language sql as $$ select count(*)::int from app.notice n join app.owner w on w.customer_id = n.customer_id where w.id = p and n.code = 'owner_terms_fee' $$;
select app.carry_rounds(pg_temp.at(15));
select test.eq('an owner we meet first is told nothing', (select pg_temp.fees(a) + pg_temp.fees(b) from o), 0);
select test.throws('only an Admin plans a fee', format($$ select pg_temp.act('Cora', 'owner_fee_plan', '{"owner_id": "%s", "pct": "22", "from": "%s", "reason": "New services"}', 'admin_do') $$, a, current_date + 14), 'This is for administrators.') from o;
select test.throws('not today', format($$ select pg_temp.act('Ava', 'owner_fee_plan', '{"owner_id": "%s", "pct": "22", "from": "%s", "reason": "New services"}', 'admin_do') $$, a, current_date), 'Pick a day after today, within a year.') from o;
create temp table pl as select pg_temp.act('Ava', 'owner_fee_plan', jsonb_build_object('owner_id', a, 'pct', '22', 'from', current_date + 14, 'reason', 'New services'), 'admin_do') ->> 'id' as id from o;
update app.owner_fee_plan set created_at = pg_temp.at(15) - interval '5 minutes' where id = (select id::uuid from pl);
select pg_temp.go();
select test.eq('not in the first ten minutes', (select pg_temp.fees(a) from o), 0);
update app.owner_fee_plan set created_at = pg_temp.at(15) - interval '11 minutes' where id = (select id::uuid from pl);
select pg_temp.go(), pg_temp.go(16);
select test.eq('then once, and only that owner', (select pg_temp.fees(a) || ' ' || pg_temp.fees(b) from o), '1 0');
select test.ok('with the day and both fees', (select n.title = 'Your management fee changes to 22%' and n.body like 'From ' || to_char(current_date + 14, 'FMMonth FMDD, YYYY') || ', our management fee is 22%% of the nightly revenue. It was 20%.%' from app.notice n join app.owner w on w.customer_id = n.customer_id join o on o.a = w.id where n.code = 'owner_terms_fee'));
select test.eq('the fee is not changed yet', (select fee_pct::int from app.owner, o where id = o.a), 20);
select app.carry_moments(pg_temp.at(15) + interval '14 days');
select test.eq('it starts on its day', (select fee_pct::int from app.owner, o where id = o.a), 22);
select app.carry_rounds(pg_temp.at(15)), app.carry_rounds(pg_temp.at(16));
select test.eq('and is not told again', (select pg_temp.fees(a) from o), 1);
create temp table pl2 as select pg_temp.act('Ava', 'owner_fee_plan', jsonb_build_object('owner_id', a, 'pct', '25', 'from', current_date + 20, 'reason', 'A slip'), 'admin_do') ->> 'id' as id from o;
update app.owner_fee_plan set created_at = pg_temp.at(15) - interval '11 minutes' where id = (select id::uuid from pl2);
select pg_temp.go();
select pg_temp.act('Ava', 'owner_fee_plan_cancel', jsonb_build_object('id', (select id from pl2)), 'admin_do');
select test.ok('a change taken back is told too', exists (select 1 from app.notice n join app.owner w on w.customer_id = n.customer_id join o on o.a = w.id where n.title = 'Your management fee stays 22%'));
update app.owner set fee_pct = 24 from o where id = o.b;
select app.carry_rounds(pg_temp.at(15)), app.carry_rounds(pg_temp.at(15) + interval '5 minutes');
select test.eq('a fee changed by hand: not at once', (select pg_temp.fees(b) from o), 0);
select app.carry_rounds(pg_temp.at(15) + interval '12 minutes'), app.carry_rounds(pg_temp.at(15) + interval '30 minutes');
select test.eq('ten minutes later, once', (select pg_temp.fees(b) from o), 1);

-- a terms update
select pg_temp.act('Ava', 'terms_publish', jsonb_build_object('audience', 'owner', 'title', 'Carry terms', 'summary', 'We changed how we pay for the cleaning.', 'starts_on', current_date + 10), 'admin_do');
select pg_temp.act('Ava', 'terms_publish', jsonb_build_object('audience', 'staff', 'title', 'Carry staff terms', 'summary', 'We changed how staff clock their hours.'), 'admin_do');
update app.terms_notice set published_at = pg_temp.at(14) where title like 'Carry %';
select pg_temp.go(), pg_temp.go(16);
select test.eq('each owner gets it once, with the day it starts', (select count(*)::int from app.notice n join app.owner w on w.customer_id = n.customer_id join o on w.id in (o.a, o.b) where n.code = 'owner_terms_change' and n.title = 'Carry terms' and n.body like '%This starts on ' || to_char(current_date + 10, 'FMMonth FMDD, YYYY') || '.'), 2);
select test.eq('a staff one goes to no owner', (select count(*)::int from app.notice where title = 'Carry staff terms'), 0);

-- leads: a number only
create temp table l (k text primary key, id uuid);
with x as (insert into app.lead (source, form, phone, created_at) values ('phone_box', 'photo_box', '+14165550190', pg_temp.at(15) - interval '5 minutes'), ('phone_box', 'photo_box', '+14165550190', pg_temp.at(15) - interval '4 minutes'), ('phone_box', 'photo_box', '+14165550191', pg_temp.at(15) - interval '5 minutes'), ('phone_box', 'photo_box', '+14165550192', pg_temp.at(15) - interval '2 days') returning id) insert into l select 'p' || row_number() over (), id from x;

create function pg_temp.texts(p text) returns integer language sql as $$ select count(*)::int from app.text_outbox where to_e164 = p and body like 'We have your number%' $$;
create temp table sync as select synced_at from app.text_stop_sync;
delete from app.text_stop_sync where singleton;
select pg_temp.go();
select test.eq('no text while the STOP list is not known', pg_temp.texts('+14165550190'), 0);
insert into app.text_stop_sync (synced_at) values (now());
insert into app.text_stop (phone_key) values (app.text_stop_key('+14165550191'));
update app.setting set value = value || '{"enabled": false}' where key = 'notice_texts';
select pg_temp.go();
select test.eq('none while texts are off', pg_temp.texts('+14165550190'), 0);
update app.setting set value = value || '{"enabled": true}' where key = 'notice_texts';
update app.setting set value = '0' where key = 'lead_text_daily';
select pg_temp.go();
select test.eq('none when the limit is 0', pg_temp.texts('+14165550190'), 0);
update app.setting set value = '30' where key = 'lead_text_daily';
select pg_temp.go(22);
update app.lead set created_at = pg_temp.at(15) - interval '5 minutes' where id in (select id from l where k in ('p1', 'p2', 'p3'));
select pg_temp.go(), pg_temp.go();
select test.eq('two requests from one number: one text, not to who sent STOP, not to an old one', pg_temp.texts('+14165550190') || ' ' || pg_temp.texts('+14165550191') || ' ' || pg_temp.texts('+14165550192'), '1 0 0');

-- nobody took it
create function pg_temp.pings(p_ref text, p_rule text) returns integer language sql as $$ select count(distinct ref)::int from app.alert where code = p_rule and ref like p_ref || ':again%' $$;
create temp table w as select pg_temp.stay(8) as k;
update app.booking set placed_at = pg_temp.at(10) - interval '2 hours' from w where id = w.k;
select app.carry_moments(pg_temp.at(10) + interval '20 minutes');
select test.eq('not before its time', (select pg_temp.pings('waiting:' || k, 'request_waiting') from w), 0);
select app.carry_moments(pg_temp.at(10) + m * interval '10 minutes') from generate_series(3, 60) m;
select test.eq('the alert comes again, and stops after four', (select pg_temp.pings('waiting:' || k, 'request_waiting') from w), 4);
select test.eq('each person has one unread line of it', (select max(n)::int from (select count(*) as n from app.alert, w where code = 'request_waiting' and ref like 'waiting:' || w.k || '%' and read_at is null group by staff_id) q), 1);
insert into l values ('free', gen_random_uuid()), ('mine', gen_random_uuid());
insert into app.lead (id, source, form, email, unassigned_alerted_at, created_at, owner_id) select id, 'site', 'contact', k || '@mail.example', pg_temp.at(10), pg_temp.at(10), case k when 'mine' then test.id('staff:Cora') end from l where k in ('free', 'mine');
select app.carry_moments(pg_temp.at(11));
select test.eq('a lead that nobody has, not one that somebody took', (select string_agg(pg_temp.pings('lead:' || id, 'lead_unassigned')::text, ' ' order by k) from l where k in ('free', 'mine')), '1 0');

-- a hot lead, and one that came back
insert into l values ('hot', gen_random_uuid()), ('cold', gen_random_uuid()), ('seen', gen_random_uuid());
insert into app.lead (id, source, form, email, phone, value_cents, created_at, visitor, owner_id) select id, 'site', case k when 'cold' then 'game_claim' else 'stay_request' end, k || '@mail.example', case k when 'hot' then '+14165550193' end, case k when 'hot' then 400000 end, pg_temp.at(15) - case k when 'seen' then interval '5 days' else interval '10 minutes' end, 'vis-ce-' || k, case k when 'seen' then test.id('staff:Cora') end from l where k in ('hot', 'cold', 'seen');
insert into app.visitor_signal (at, visitor, kind, path) values (pg_temp.at(15) - interval '2 minutes', 'vis-ce-seen', 'page_view', '/book');
select pg_temp.go(), pg_temp.go();
select test.ok('a hot lead raises one alert for each person', (select count(*) > 0 and count(*) = count(distinct staff_id) from app.alert where code = 'lead_hot' and ref = 'hot:' || (select id from l where k = 'hot')));
select test.eq('a cold one none', (select count(*)::int from app.alert where code = 'lead_hot' and ref like 'hot:' || (select id from l where k = 'cold') || '%'), 0);
select test.eq('who is back is told to the person who has the lead, once', (select count(*) || ' ' || min(title) from app.alert where code = 'lead_hot' and ref like 'hot:' || (select id from l where k = 'seen') || '%' and staff_id = test.id('staff:Cora')), '1 Your lead is back on the site');

-- a stay request made from a lead
create temp table nb as select pg_temp.act('Cora', 'booking_create', jsonb_build_object('listing_id', (select id from app.listing where slug = 'ce-3'), 'name', 'Free', 'email', 'free@mail.example', 'check_in', current_date + 50, 'check_out', current_date + 52, 'guests', '1', 'lead_id', (select id from l where k = 'free'))) as j;
select test.ok('the lead has the request and is quoted', (select d.booking_id = (j ->> 'booking_id')::uuid and d.status = 'quoted' and d.owner_id = test.id('staff:Cora') from app.lead d join l on l.id = d.id and l.k = 'free', nb));
select test.ok('and there is no second lead', (select d.status = 'merged' and d.merged_into = (select id from l where k = 'free') from app.lead d, nb where d.id = (j ->> 'lead_id')::uuid));

-- a test is no lead
insert into l values ('test', gen_random_uuid());
insert into app.lead (id, source, form, email) select id, 'site', 'contact', 'qa@example.test' from l where k = 'test';
select test.ok('a test address is filed, a person is not', app.lead_not_real((select id from l where k = 'test')) and not app.lead_not_real((select id from l where k = 'hot')));
select test.eq('and its status says so', (select status from app.lead where id = (select id from l where k = 'test')), 'spam');

-- leads that went quiet
update app.setting set value = '""' where key = 'supply_mail_address';
insert into l values ('quiet', gen_random_uuid()), ('wrote', gen_random_uuid()), ('no', gen_random_uuid()), ('fresh', gen_random_uuid());
insert into app.lead (id, source, form, email, status, owner_id, created_at, last_contact_at) select id, 'site', 'contact', k || '@mail.example', 'contacted', test.id('staff:Cora'), now() - interval '10 days', now() - case k when 'fresh' then interval '1 hour' else interval '5 days' end from l where k in ('quiet', 'wrote', 'no', 'fresh');
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, proven, status) values ('ce-m1', 'wrote@mail.example', 'hello@mail.example', 'Hi', 'Yes please', now() - interval '1 day', true, 'waiting');
select app.email_suppress('no@mail.example', 'unsubscribe');
select test.eq('only who did not come back and may get it', (select string_agg(l.k, ' ' order by l.k) from app.lead_followups() f join l on l.id = f.id), 'quiet');
select test.throws('not without our mailing address', format($$ select pg_temp.act('Cora', 'lead_followup_send', '{"ids": "%s"}') $$, (select id from l where k = 'quiet')), 'Our mailing address is not in Settings yet. The law asks for it in this email.');
update app.setting set value = '"100 Example Street, Toronto ON"' where key = 'supply_mail_address';
create temp table f1 as select pg_temp.act('Cora', 'lead_followup_send', jsonb_build_object('ids', (select string_agg(id::text, ',') from l where k in ('quiet', 'wrote', 'no')))) as j;
select test.eq('each is asked once', (select string_agg(x ->> 'to', ' ') from f1, jsonb_array_elements(j -> 'sent') x), 'quiet@mail.example');
select test.eq('never again', jsonb_array_length(pg_temp.act('Cora', 'lead_followup_send', jsonb_build_object('ids', (select id from l where k = 'quiet'))) -> 'sent'), 0);

-- stay again
create temp table g as select pg_temp.stay(9) as a, pg_temp.stay(10) as low, pg_temp.stay(11) as silent;
update app.booking set status = 'checked_out', check_in = current_date - 11, check_out = current_date - 8 from g where id in (a, low, silent);
insert into app.contact_consent (email, brand_id, channel, status, basis) select c.email, 'boook', 'email', case when b.id = g.silent then 'none' else 'granted' end, 'express' from g, app.booking b join app.customer c on c.id = b.customer_id where b.id in (a, low, silent);
insert into app.review (booking_id, listing_id, customer_id, rating, author) select b.id, b.listing_id, b.customer_id, 2, 'Low' from g, app.booking b where b.id = g.low;
create function pg_temp.again(h integer, m boolean default true) returns text language sql as $$ select coalesce(string_agg(x ->> 'to', ' ' order by x ->> 'to'), '') from jsonb_array_elements(app.carry_rounds(pg_temp.at(h), m) -> 'again') x where x ->> 'to' like 'ce%@mail.example' $$;
update app.greeting_settings set enabled = false where true;
select test.eq('nothing while Greetings is off', pg_temp.again(15), '');
update app.greeting_settings set enabled = true where true;
update app.setting set value = '""' where key = 'supply_mail_address';
select test.eq('nothing without our mailing address', pg_temp.again(15), '');
update app.setting set value = '"100 Example Street, Toronto ON"' where key = 'supply_mail_address';
select test.eq('not at night, and not without a link to unsubscribe', pg_temp.again(3) || pg_temp.again(15, false), '');
select test.eq('who said yes and was happy', pg_temp.again(15), 'ce9@mail.example');
select test.eq('once', pg_temp.again(16), '');

-- an email from the page of a stay
select pg_temp.act('Gwen', 'lead_email', jsonb_build_object('id', 'stay:' || a, 'subject', 'Your stay', 'body', 'The parking is behind the house.', 'html', '<p>x</p>', 'text', 'x')) from g;
select test.ok('it is kept on the stay', exists (select 1 from app.booking_note n join g on n.booking_id = g.a where n.body like 'Emailed the guest: Your stay%' and n.author = test.id('staff:Gwen')));
select test.throws('our own addresses only', format($$ select pg_temp.act('Gwen', 'lead_email', '{"id": "stay:%s", "subject": "Hi", "body": "Write to gwen@private.example", "html": "x", "text": "x"}') $$, a), 'Leave out the address gwen@private.example. Use a BOOOK address.') from g;

-- ---- what a second reader found
create function pg_temp.num(k uuid) returns text language sql as $$ select number from app.booking where id = k $$;
create function pg_temp.owed(k uuid) returns integer language sql as $$ select app.owed_cents(b) from app.booking b where b.id = k $$;
create function pg_temp.cash(k uuid, p_amount text, p jsonb default '{}') returns uuid language sql as $$ select (pg_temp.act('Felix', 'payment_manual', jsonb_build_object('id', k, 'amount', p_amount, 'method', 'etransfer') || p) ->> 'payment_id')::uuid $$;
create function pg_temp.receipt(k uuid, p_pay uuid, p_cents integer, p_from text) returns void language sql as $$
  insert into app.bank_receipt (ref, amount_cents, sender_name, bank_reference, sent_at, verified, deposited, status, item, payment_ref, how, payer_of, settled_at)
  select 'ce-r-' || p_pay, p_cents, p_from, upper(left(md5(p_pay::text), 12)), now(), true, true, 'recorded', 'stay:' || k, p_pay::text, 'by a person', app._bank_name(c.name), now() from app.booking b join app.customer c on c.id = b.customer_id where b.id = k $$;
create temp table z as select pg_temp.signed(20, 50000) as conf, pg_temp.signed(21, 90000) as other, pg_temp.signed(22, 40000) as shut, pg_temp.signed(23, 41700) as waits, pg_temp.signed(24, 60000) as claim, pg_temp.signed(25, 70000) as part, pg_temp.signed(26, 80000) as twice, pg_temp.signed(27, 50000) as nopay, pg_temp.signed(28, 50000) as extra;
update app.customer c set name = x.name from z, lateral (values (z.conf, 'Ann First'), (z.other, 'Bea Second')) x(id, name), app.booking b where b.id = x.id and c.id = b.customer_id;

-- 1, 2: a payment taken back from a stay that is confirmed
create temp table z1 as select pg_temp.cash(conf, '500') as pay from z;
select pg_temp.receipt(conf, pay, 50000, 'Carla Payer') from z, z1;
select test.eq('the stay is confirmed', (select b.status from app.booking b, z where b.id = z.conf), 'confirmed');
update app.booking set signed_at = now() - interval '9 days' from z where id = z.conf;
update app.offer set accepted_at = now() - interval '9 days' from z where booking_id = z.conf;
select pg_temp.act('Felix', 'payment_fix', jsonb_build_object('id', conf, 'payment_id', pay, 'reason', 'It was for another stay', 'to', pg_temp.num(other))) from z, z1;
select test.eq('it owes again, on the page and for the bank emails', (select pg_temp.owed(conf) || ' ' || (app.offer_view(pg_temp.tok(conf)) ->> 'due_cents') || ' ' || (select owed_cents from app._bank_owed() where item = 'stay:' || conf) from z), '50000 50000 50000');
update app.setting set value = value || '{"on": true}' where key = 'balance_reminders';
create temp table rem as select app.balance_reminders()::text as j;
select test.ok('no "overdue" email minutes later: it is open from today', (select j not like '%' || pg_temp.num(conf) || '%' from rem, z));
select test.eq('the sender is known as the payer of the right guest', (select b.payer_of from app.bank_receipt b where b.sender_name = 'Carla Payer'), app._bank_name('Bea Second'));
select pg_temp.cash(conf, '500') from z;
select test.ok('paid again, nothing is owed', (select b.status = 'confirmed' and b.paid_at is not null and pg_temp.owed(b.id) = 0 from app.booking b, z where b.id = z.conf));

-- 3, 4: an e-Transfer that did not work
update app.booking set check_in = current_date - 5, check_out = current_date - 2 from z where id = z.shut;
select test.throws('not on dates that are gone', format($$ select pg_temp.act('Felix', 'etransfer_declined', '{"id": "%s", "reason": "It came back"}') $$, shut), 'These dates have passed. Move the stay first.') from z;
insert into app.bank_receipt (ref, amount_cents, sender_name, memo, bank_reference, sent_at, verified, deposited) select 'ce-wait', 41700, 'Someone Else', pg_temp.num(waits), 'CEWAIT00001', now(), true, true from z;
select test.throws('not while its money may be here', format($$ select pg_temp.act('Felix', 'etransfer_declined', '{"id": "%s", "reason": "It came back"}') $$, waits), 'An e-Transfer that may be for this stay waits on Payments. Settle that one first, so the guest does not pay twice.') from z;
update app.bank_receipt set status = 'ignored', note = 'Not ours', settled_at = now() where ref = 'ce-wait';
insert into app.bank_receipt (ref, amount_cents, sender_name, memo, bank_reference, sent_at, verified, deposited) select 'ce-else', 41700, 'Someone Else', pg_temp.num(other), 'CEELSE00001', now(), true, true from z;
select test.ok('and then it is told, also while the same amount waits for another stay', (select (pg_temp.act('Felix', 'etransfer_declined', jsonb_build_object('id', waits, 'reason', 'It came back')) ->> 'ok')::boolean from z));

update app.bank_receipt set status = 'ignored', note = 'Not ours', settled_at = now() where ref = 'ce-else';
insert into app.bank_receipt (ref, amount_cents, sender_name, bank_reference, sent_at, verified, deposited) select 'ce-bare', 40000, 'Someone Else', 'CEBARE00001', now(), true, true;
update app.booking set check_in = current_date + 90, check_out = current_date + 93 from z where id = z.shut;
select test.throws('the amount alone counts when no number is named', format($$ select pg_temp.act('Felix', 'etransfer_declined', '{"id": "%s", "reason": "It came back"}') $$, shut), 'An e-Transfer that may be for this stay waits on Payments.') from z;
update app.bank_receipt set status = 'ignored', note = 'Not ours', settled_at = now() where ref = 'ce-bare';

-- an extra that is taken back says nothing about the stay
update app.booking b set status = 'confirmed', paid_at = case when b.id = z.extra then now() end from z where b.id in (z.nopay, z.extra);
create temp table zx as select x.id, pg_temp.cash(x.id, '50', '{"kind": "extra"}') as pay from z, unnest(array[z.nopay, z.extra]) x(id);
select pg_temp.act('Felix', 'payment_fix', jsonb_build_object('id', id, 'payment_id', pay, 'reason', 'Typed by mistake')) from zx;
select test.eq('a stay confirmed with no payment still asks for nothing', (select pg_temp.owed(nopay) from z), 0);
select test.ok('a stay that was settled stays settled', (select b.paid_at is not null from app.booking b, z where b.id = z.extra));

-- 6: a damage claim that was paid is no payment for the stay
create temp table z6 as select pg_temp.cash(claim, '600') as pay from z;
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select claim, 'extra', 'etransfer', 70000, 'succeeded', 'manual', now() from z;
select pg_temp.act('Felix', 'payment_fix', jsonb_build_object('id', claim, 'payment_id', pay, 'reason', 'Typed by mistake')) from z, z6;
select test.ok('the stay is not paid any more', (select b.paid_at is null and pg_temp.owed(b.id) = 60000 from app.booking b, z where b.id = z.claim));
select test.eq('and the guest reads what was received for the stay', (select n.data #>> '{facts,1,1}' from app.notice n, z6 where n.once_key = 'payment_corrected:' || z6.pay), app.money(0));

-- 7: the same e-Transfer written down twice
create temp table z7 as select pg_temp.cash(twice, '300') as pay from z;
select pg_temp.receipt(twice, pay, 30000, 'Dora Double') from z, z7;
update app.payment set created_at = now() - interval '1 hour' from z7 where id = z7.pay;
select test.throws('an e-Transfer its bank email recorded', format($$ select pg_temp.cash('%s', '300') $$, twice), 'An e-Transfer of $300.00 is on this stay already') from z;
select test.throws('more than is open', format($$ select pg_temp.cash('%s', '500.01') $$, twice), 'Only $500.00 is open on this stay.') from z;
select test.eq('unless the person says so', (select case when pg_temp.cash(twice, '300', '{"anyway": true}') is not null then app.booking_balance_cents(twice) end from z), 50000);
select test.eq('the second one counts', (select app.booking_balance_cents(twice) from z), 20000);

-- 8: "I sent it" closes on a part too
select app.etransfer_said_put(pg_temp.tok(part)) from z;
select pg_temp.go();
select test.eq('it waits while nothing came', (select e.status from app.etransfer_said e, z where e.booking_id = z.part), 'waiting');
select pg_temp.cash(part, '100') from z;
select pg_temp.go();
select test.eq('a part that came closes it', (select e.status || ' ' || (select count(*) from app.todo t where t.ref = 'etsaid:' || e.id and t.done_at is null) from app.etransfer_said e, z where e.booking_id = z.part), 'arrived 0');

-- 5: a stay keeps the fee of the day it ended, whenever its statement is made
create temp table fee as select pg_temp.signed(30, 100000) as jan, pg_temp.signed(31, 100000) as feb;
update app.booking b set listing_id = (select id from app.listing where slug = 'ce-2'), status = 'completed', check_in = current_date + x.d - 3, check_out = current_date + x.d from fee, lateral (values (fee.jan, 40), (fee.feb, 60)) x(id, d) where b.id = x.id;
create function pg_temp.pct(k uuid) returns integer language sql as $$ select (app.stay_split(k) ->> 'fee_pct')::numeric::int $$;
select pg_temp.act('Ava', 'owner_fee_plan', jsonb_build_object('owner_id', b, 'pct', '30', 'from', current_date + 50, 'reason', 'New services'), 'admin_do') from o;
select test.eq('before the day: each stay has the fee of its own day', (select pg_temp.pct(jan) || ' ' || pg_temp.pct(feb) from fee), '24 30');
select app.carry_moments(pg_temp.at(15) + interval '50 days');
select test.eq('the fee changed', (select w.fee_pct::int from app.owner w, o where w.id = o.b), 30);
select test.eq('after it: the same', (select pg_temp.pct(jan) || ' ' || pg_temp.pct(feb) from fee), '24 30');
select test.eq('the change for every owner too', (select count(*)::int from app.owner_fee_was), (select count(*)::int from app.owner_fee_plan where applied_at is not null));

-- 10, 11, 12: a stay request made from a lead
create function pg_temp.req(p_lead text, p_slug text, d integer) returns jsonb language sql as $$ select pg_temp.act('Cora', 'booking_create', jsonb_build_object('listing_id', (select id from app.listing where slug = p_slug), 'name', 'Nora Number', 'email', 'Nora@mail.example', 'phone', '+14165550197', 'check_in', current_date + d, 'check_out', current_date + d + 2, 'guests', '1', 'lead_id', (select id from l where k = p_lead))) $$;
insert into l values ('number', gen_random_uuid());
insert into app.lead (id, source, form, phone) select id, 'phone_box', 'photo_box', '+14165550198' from l where k = 'number';
update app.listing set instant_book = true where slug = 'ce-3';
create temp table n1 as select pg_temp.req('number', 'ce-3', 70) as j;
select test.ok('a lead with only a number gets the rest, and keeps its number', (select d.email = 'nora@mail.example' and d.name = 'Nora Number' and d.phone = '+14165550198' and d.customer_id = (j ->> 'customer_id')::uuid from app.lead d join l on l.id = d.id and l.k = 'number', n1));
select test.ok('a place that is booked at once: still a request, so no offer nobody told of', (select j ->> 'offer_token' is null and b.status = 'requested' and not exists (select from app.offer o where o.booking_id = b.id) from n1, app.booking b where b.id = (j ->> 'booking_id')::uuid));
select test.throws('one lead, one request', $$ select pg_temp.req('number', 'ce-3', 80) $$, 'This lead has a stay request already: BK-');
select test.eq('and no second one was made', (select count(*)::int from app.booking b join app.customer c on c.id = b.customer_id where c.email = 'nora@mail.example'), 1);

-- 13: our own line is not in Settings
create temp table line as select app.setting_text('phone_e164') as v;
update app.setting set value = '""' where key = 'phone_e164';
select test.ok('without our line a number is not judged, an address is', (select app.staff_words_check('Call us on (647) 555-0188')::text is not null));
select test.throws('an address still is', $$ select app.staff_words_check('x@private.example') $$, 'Leave out the address x@private.example.');
update app.setting set value = to_jsonb(line.v) from line where key = 'phone_e164' and line.v is not null;

-- 14: one bad row stops nothing else
create function app.ce_break() returns trigger language plpgsql as $$ begin if new.once_key = current_setting('ce.bad', true) then raise exception 'broken on purpose'; end if; return new; end $$;
create trigger ce_break before insert on app.notice for each row execute function app.ce_break();
create temp table bad as select pg_temp.stay(40) as one, pg_temp.stay(41) as two;
select pg_temp.act('Cora', 'offer_send', jsonb_build_object('id', x)) from bad, unnest(array[one, two]) x;
update app.offer set status = 'expired', expires_at = pg_temp.at(14) - case when booking_id = one then interval '5 minutes' else interval '0' end from bad where booking_id in (one, two);
update app.booking set status = 'requested' from bad where id in (one, two);
select set_config('ce.bad', 'stay_offer_ended:' || (select id from app.offer, bad where booking_id = one), false);
select pg_temp.act('Ava', 'terms_publish', jsonb_build_object('audience', 'owner', 'title', 'Carry late terms', 'summary', 'We changed how we pay for the cleaning.'), 'admin_do');
update app.terms_notice set published_at = pg_temp.at(14) where title = 'Carry late terms';
create temp table bad1 as select pg_temp.go() as j;
select test.eq('the one after it is told, and the other parts ran', (select pg_temp.said('stay_offer_ended', one) || ' ' || pg_temp.said('stay_offer_ended', two) || ' ' || (select count(*) from app.notice n join app.owner w on w.customer_id = n.customer_id join o on w.id in (o.a, o.b) where n.title = 'Carry late terms') from bad), '0 1 2');
select test.ok('the bad one is named', (select j #>> '{bad,0}' = '1, one row: broken on purpose' from bad1));
select set_config('ce.bad', '', false), pg_temp.go(16);
select test.eq('and told when it works again', (select pg_temp.said('stay_offer_ended', one) from bad), 1);
drop trigger ce_break on app.notice;
drop function app.ce_break();

update app.setting s set value = k.value from keep_c k where k.key = s.key and s.value is distinct from k.value;
