-- 0262 (REQ-150): emails and leads at the right moment: once, to the right person, and not when it is late, switched off or refused.
set timezone to 'America/Toronto';
select test.suite('carry emails');
select test.mk_staff('Cora', 'sales');
select test.mk_staff('Felix', 'finance');
select test.mk_staff('Gwen', 'guest_support');
select test.mk_staff('Ava', 'admin');
create temp table keep_c as select key, value from app.setting;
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
insert into app.notification_outbox (to_address, subject, html, body_text, category, status, sent_at) values ('ce1@mail.example', 'x', 'x', 'x', 'transactional', 'sent', now()), ('ce4@mail.example', 'x', 'x', 'x', 'transactional', 'failed', null);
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

update app.setting s set value = k.value from keep_c k where k.key = s.key and s.value is distinct from k.value;
