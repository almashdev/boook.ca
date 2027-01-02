-- 0262 (REQ-136): e-Transfers on this site's own tables. The matching rules themselves are tested in the kit (sql/tests/54_bank_receipts.sql).
set timezone to 'America/Toronto';
select test.suite('e-transfer match');
create temp table keep_et as select key, value from app.setting;
select test.mk_staff('Etta', 'finance');
select test.mk_staff('Sol', 'sales');
create function pg_temp.stay(n integer, p_name text, p_cents integer) returns uuid language plpgsql as $$
declare v uuid; l uuid;
begin
  insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('et-' || n, 'property', 'Transfer Place ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2) returning id into l;
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'et-' || n, 'check_in', current_date + 30, 'check_out', current_date + 33, 'guests', 1, 'name', p_name, 'email', 'et' || n || '@example.test'), 'visitor-et-000' || n, 'rk-et-' || n) ->> 'booking_id')::uuid;
  update app.booking set status = 'accepted', signed_at = now(), total_cents = p_cents where id = v;
  return v;
end $$;
create function pg_temp.take(p_ref text, p_cents integer, p_from text, p_memo text, p_bank text, p jsonb default '{}') returns text language sql as $$
  select app.bank_receipt_take(jsonb_build_object('ref', p_ref, 'amount_cents', p_cents, 'sender_name', p_from, 'memo', p_memo, 'bank_reference', p_bank, 'sent_at', now(), 'verified', true, 'deposited', true) || p) $$;
create function pg_temp.num(k uuid) returns text language sql as $$ select number from app.booking where id = k $$;
create function pg_temp.st(p_ref text) returns text language sql as $$ select status from app.bank_receipt where ref = p_ref $$;
create temp table s as select pg_temp.stay(1, 'Tara Vance', 40000) as a, pg_temp.stay(2, 'Omar Quill', 52000) as b, pg_temp.stay(3, 'Ines Roth', 61000) as c, pg_temp.stay(4, 'Hugo Lamb', 33000) as d;

select test.eq('off until an owner switches it on', pg_temp.take('et-1', 40000, 'Tara Vance', pg_temp.num(a), 'ETBOOK01'), 'new') from s;
update app.bank_receipt set received_at = now() - interval '30 minutes' where ref = 'et-1';
select app.bank_receipt_tick();
select test.ok('it waits as one To do of Finance that opens Payments', (select role = 'finance' and url = '/staff/money?on=' || split_part(ref, ':', 2) and kind = 'task' from app.todo where ref = 'bank_receipt:' || (select id from app.bank_receipt where ref = 'et-1') and done_at is null));
select test.ok('Finance sees it with the stay it is for', (select app.door(test.id('staff:Etta'), 'aal2', 'staff_read', 'bank_receipts', '{}') #>> '{waiting,0,number}' = pg_temp.num(a) from s));
select test.throws('Sales does not', $$ select app.door(test.id('staff:Sol'), 'aal2', 'staff_read', 'bank_receipts', '{}') $$, 'You do not have access.');
select test.throws('Finance does not switch it on: an owner does', $$ select app.door(test.id('staff:Etta'), 'aal2', 'staff_do', 'bank_receipt_switch', '{"on": true}') $$, 'Only an owner changes this.');
select app.door(test.id('staff:Etta'), 'aal2', 'staff_do', 'bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = 'et-1'), 'do', 'record', 'item', 'stay:' || a)) from s;
select test.eq('a person records it: the stay is paid and confirmed', (select k.status || ' ' || (k.paid_at is not null) || ' ' || app.owed_cents(k) from app.booking k join s on k.id = s.a), 'confirmed true 0');
select test.ok('the payment carries the bank reference and who recorded it', exists (select 1 from app.payment y join s on y.booking_id = s.a where y.provider_ref = 'etransfer:ETBOOK01' and y.method = 'etransfer' and y.created_by = test.id('staff:Etta')));
select test.ok('its To do is closed', (select done_at is not null from app.todo where ref = 'bank_receipt:' || (select id from app.bank_receipt where ref = 'et-1')));
select test.eq('the guest gets one receipt', jsonb_array_length(app.bank_receipt_mails()), 1);
select app.bank_receipt_mailed(id) from app.bank_receipt where ref = 'et-1';
select test.eq('and not a second one', jsonb_array_length(app.bank_receipt_mails()), 0);

update app.bank_receipt_setting set by_itself = true;
select test.eq('by itself: the number and the exact amount', pg_temp.take('et-2', 52000, 'Someone Else', 'Stay ' || pg_temp.num(b), 'ETBOOK02'), 'recorded') from s;
select test.eq('the same email again changes nothing', pg_temp.take('et-2', 52000, 'Someone Else', 'Stay ' || pg_temp.num(b), 'ETBOOK02'), 'repeat') from s;
select test.eq('one payment', (select count(*)::int from app.payment y join s on y.booking_id = s.b), 1);
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select c, 'stay', 'etransfer', 20000, 'succeeded', 'manual', now() from s;
select test.eq('a payment typed by hand on that stay with no reference: a person', pg_temp.take('et-3', 41000, 'Ines Roth', pg_temp.num(c), 'ETBOOK03'), 'new') from s;
update app.payment set note = 'Interac CA7TTX99Q' from s where booking_id = s.c;
select test.ok('a reference typed in the note is read', (select bank_ref = 'CA7TTX99Q' from app._bank_paid(current_date - 1) p join s on p.item = 'stay:' || s.c));
select test.eq('more than is owed: a person', pg_temp.take('et-4', 40000, 'Hugo Lamb', pg_temp.num(d), 'ETBOOK04'), 'new') from s;

-- a damage claim is paid whole
insert into app.stay_claim (booking_id, amount_cents, reason, status, sent_at) select a, 15000, 'Broken window', 'sent', now() from s;
select test.eq('part of a damage claim: a person', pg_temp.take('et-5', 9000, 'Tara Vance', pg_temp.num(a), 'ETBOOK05'), 'new') from s;
select test.eq('all of it closes the claim', pg_temp.take('et-6', 15000, 'Tara Vance', pg_temp.num(a), 'ETBOOK06'), 'recorded') from s;
select test.eq('the claim is paid', (select m.status || ' ' || m.paid_cents from app.stay_claim m join s on m.booking_id = s.a), 'paid 15000');

-- what the site's AI reads: the chat and the emails of that guest
insert into app.chat_thread (booking_id, name) select d, 'Hugo' from s;
insert into app.chat_message (thread_id, author, body) select t.id, x.who, x.said from app.chat_thread t join s on t.booking_id = s.d, (values ('guest', 'I sent $330 from my work account'), ('staff', 'Thank you')) x(who, said);
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, proven, status) values ('et-m1', 'et4@example.test', 'hello@example.test', 'Payment', 'Sent today', now(), true, 'waiting'), ('et-m2', 'et4@example.test', 'hello@example.test', 'Payment', 'A false one', now(), false, 'waiting');
select test.eq('the guest''s words, ours apart, a false email left out', (select count(*) filter (where not w.mine) || ' ' || count(*) filter (where w.mine) from s, app._bank_words('stay:' || s.d, now() - interval '1 day', now() + interval '1 minute') w), '2 1');
select test.eq('an open To do is not written twice, a closed one comes back', (select count(*)::int from (select app._bank_todo('et-x', 'One', 'a'), app._bank_todo('et-x', 'Two', 'b')) z), 1);
select app._bank_todo_close('et-x'), app._bank_todo('et-x', 'Three', 'c');
select test.eq('with its new words', (select title || ' ' || (done_at is null) from app.todo where ref = 'bank_receipt:et-x'), 'Three true');
update app.bank_receipt_setting set by_itself = false;
