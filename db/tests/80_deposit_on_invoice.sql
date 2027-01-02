-- 0305: an invoice uses the deposit hold of a stay, and everybody keeps two days between two marketing emails.
-- By hand: a hold of 500.00. Invoice A is 300.00 + 13% = 339.00: the deposit gives 339.00, nothing is left to pay and 161.00 is held
-- again. Invoice B is 600.00 + 13% = 678.00: the deposit gives 500.00 and 178.00 is left to pay.
set timezone to 'America/Toronto';
select test.suite('deposit on an invoice');
select test.mk_staff('Fia80', 'finance'); select test.mk_staff('Ada80', 'admin'); select test.mk_staff('Sal80', 'sales'); select test.mk_staff('Ope80', 'operations');
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, deposit_cents)
  select 'di-' || n, 'property', 'Deposit Place ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 50000 from generate_series(1, 9) n;
create function pg_temp.stay(n integer, p_hold integer default 50000) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'di-' || n, 'check_in', current_date + 30, 'check_out', current_date + 33, 'guests', 1, 'name', 'Gia Guest', 'email', 'di' || n || '@example.test', 'phone', '+1647555019' || n), 'visitor-di-000' || n, 'rk-di-' || n) ->> 'booking_id')::uuid;
  update app.booking set status = 'completed', check_in = current_date - 6, check_out = current_date - 3 where id = v;
  if p_hold > 0 then insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, payment_intent, provider_customer, settled_at) values (v, 'deposit_hold', 'card', p_hold, 'held', 'airwallex', 'int_di_' || n, 'int_di_' || n, 'cus_di_' || n, now()); end if;
  return v;
end $$;
create function pg_temp.act(who text, what text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', 'staff_do', what, p) $$;
create function pg_temp.inv(b uuid, dollars numeric, p_use boolean default true, p_email text default null) returns uuid language sql as $$
  select (pg_temp.act('Fia80', 'invoice_save', jsonb_build_object('booking_id', b, 'use_deposit', p_use, 'item1', 'Extra cleaning', 'amount1', dollars::text, 'tax_pct', '13', 'email', p_email, 'to_name', case when p_email is not null then 'Somebody Else' end)) ->> 'id')::uuid $$;
create function pg_temp.send(i uuid) returns jsonb language sql as $$ select pg_temp.act('Fia80', 'invoice_send', jsonb_build_object('id', i)) $$;
create function pg_temp.take(i uuid, who text default 'Fia80') returns jsonb language sql as $$ select pg_temp.act(who, 'invoice_deposit_take', jsonb_build_object('id', i)) $$;
create function pg_temp.said(i uuid, ok boolean) returns jsonb language sql as $$ select app.invoice_deposit_result(jsonb_build_object('id', i, 'ok', ok)) $$;
create function pg_temp.row(i uuid) returns text language sql as $$ select e ->> 'status' || '|' || (e ->> 'deposit_cents') || '|' || (e ->> 'open_cents') || '|' || coalesce(e ->> 'deposit', '-') from jsonb_array_elements(app.door(test.id('staff:Fia80'), 'aal2', 'staff_read', 'invoices', '{}') -> 'rows') e where e ->> 'id' = i::text $$;
create function pg_temp.holds(b uuid) returns text language sql as $$ select string_agg(status || ':' || amount_cents || ':' || captured_cents, ',' order by created_at, status) from app.payment where booking_id = b and kind = 'deposit_hold' $$;
create function pg_temp.rel(b uuid, who text, why text default null) returns text language sql as $$ select format('select pg_temp.act(%L, ''deposit_release'', %L::jsonb)', who, jsonb_build_object('payment_id', (select id from app.payment where booking_id = b and kind = 'deposit_hold' and status = 'held'), 'reason', why)) $$;

-- ---------------------------------------------------------------- who may, and for whom
create temp table S as select pg_temp.stay(1) as a, pg_temp.stay(2) as b, pg_temp.stay(3, 0) as none, pg_temp.stay(4) as v, pg_temp.stay(5) as r, pg_temp.stay(6, 90000) as big, pg_temp.stay(7) as x, pg_temp.stay(8) as f;
select test.throws('an invoice for somebody else cannot use the deposit of this guest', format($$select pg_temp.inv(%L, 300, true, 'di2@example.test')$$, (select a from S)), 'Send this invoice to the email of that guest');
select test.throws('a stay with nothing held has none to use', format('select pg_temp.inv(%L, 300)', (select none from S)), 'No deposit is held');
select test.throws('the tick needs a stay', $$select pg_temp.act('Fia80', 'invoice_save', '{"to_name": "Gia", "email": "di1@example.test", "item1": "Key", "amount1": "10", "booking_id": "", "use_deposit": true}')$$, 'Pick the stay');
create temp table I as select pg_temp.inv(a, 300) as a, pg_temp.inv(a, 100) as a2, pg_temp.inv(b, 600) as b, pg_temp.inv(v, 300) as v, pg_temp.inv(r, 300) as r, pg_temp.inv(big, 700) as big, pg_temp.inv(x, 300) as x, pg_temp.inv(f, 300) as f from S;
select test.eq('the guest is filled in, and a draft only says what it would use', (select (select to_name || ' ' || email from app.invoice where id = I.a) || ' ' || pg_temp.row(I.a) from I), 'Gia Guest di1@example.test draft|33900|0|wish');
select test.eq('a draft keeps nothing back', (select pg_temp.holds(a) from S), 'held:50000:0');
select test.throws('a draft is not taken', format('select pg_temp.take(%L)', (select a from I)), 'uses no held deposit');

-- ---------------------------------------------------------------- the whole invoice from the deposit
select pg_temp.send(a) from I;
select test.eq('sent: 339.00 from the deposit, nothing to pay, and the hold is as it was', (select pg_temp.row(I.a) || ' ' || pg_temp.holds(S.a) from I, S), 'sent|33900|0|held held:50000:0');
select test.ok('Finance has a To do', (select exists (select from app.todo where ref = 'invdep:' || I.a and role = 'finance' and done_at is null) from I));
select test.ok('the guest reads where the money comes from', (select body::text like '%339.00%deposit hold on your card%nothing else to pay%' from (select to_jsonb(m) as body from app.money_mail m where m.to_email = 'di1@example.test' order by m.created_at desc limit 1) q));
select test.eq('and the page of the invoice says it', (select v ->> 'deposit_cents' || '|' || (v ->> 'open_cents') || '|' || (v ->> 'deposit_taken') from (select app.invoice_view((select token from app.invoice where id = I.a)) as v from I) q), '33900|0|false');
select test.throws('a second invoice cannot use the same deposit', format('select pg_temp.send(%L)', (select a2 from I)), 'uses this deposit');
select test.ok('the stay says what its hold waits for', (select exists (select from jsonb_array_elements(app.deposit_blockers(a)) e where e ->> 'kind' = 'invoice') from S));
select test.throws('Finance does not give it back meanwhile', pg_temp.rel((select a from S), 'Fia80'), 'nvoice');
select test.throws('an Admin with a reason does not either', pg_temp.rel((select a from S), 'Ada80', 'the guest asked me for it'), 'Take it on the invoice, or void');
select test.throws('and no charge takes it', format($$update app.payment set status = 'captured', captured_cents = 50000 where booking_id = %L and kind = 'deposit_hold'$$, (select a from S)), 'Take it on the invoice, or void');
select test.throws('Sales does not take it', format('select pg_temp.take(%L, ''Sal80'')', (select a from I)), '');
select test.throws('nor Operations', format('select pg_temp.take(%L, ''Ope80'')', (select a from I)), '');
create temp table T1 as select pg_temp.take(a) as j from I;
select test.eq('the card is asked for 339.00 and 161.00 is to hold again', (select j ->> 'capture_cents' || '|' || (j ->> 'rest_cents') || '|' || (j ->> 'payment_intent') from T1), '33900|16100|int_di_1');
select test.throws('a second press asks nothing', format('select pg_temp.take(%L)', (select a from I)), 'being taken right now');
select test.throws('and it is not voided meanwhile', format($$select pg_temp.act('Fia80', 'invoice_void', '{"id": "%s"}')$$, (select a from I)), 'being taken');
select test.eq('the answer pays the invoice', (select pg_temp.said(a, true) ->> 'ok' from I), 'true');
select test.eq('the same answer again changes nothing', (select pg_temp.said(a, true) ->> 'repeat' from I), 'true');
select test.eq('a late no changes nothing', (select pg_temp.said(a, false) ->> 'ok' from I), 'true');
select test.eq('paid, once', (select pg_temp.row(I.a) || ' ' || (select count(*) || ':' || sum(amount_cents) from app.invoice_payment where invoice_id = I.a) || ' ' || pg_temp.holds(S.a) from I, S), 'paid|33900|0|taken 1:33900 captured:50000:33900');
select test.eq('the rest is held again, once', (select (app.invoice_deposit_rest(p) ->> 'ok') || (app.invoice_deposit_rest(p) ->> 'ok') from (select jsonb_build_object('id', a, 'ok', true, 'ref', 'int_di_1r') as p from I) q), 'truetrue');
select test.eq('161.00 stays on the card', (select (select string_agg(status || ':' || amount_cents, ',' order by status) from app.payment where booking_id = a and kind = 'deposit_hold') from S), 'captured:50000,held:16100');
select test.eq('a second hold for the rest is let go', (select app.invoice_deposit_rest(jsonb_build_object('id', a, 'ok', true, 'ref', 'int_di_1z')) ->> 'extra' from I), 'true');
select test.ok('what is left is not renewed as if the whole were asked', (select not exists (select from jsonb_array_elements(app.deposits_reauth_due()) e where e ->> 'booking_id' = a::text) from S));
select test.throws('what was taken is no typing mistake', format($$select pg_temp.act('Fia80', 'invoice_refund', '{"id": "%s", "amount": "10", "method": "other", "note": "typed wrong", "mistake": true}')$$, (select a from I)), 'left the card for real');
select test.throws('a paid invoice is not voided', format($$select pg_temp.act('Fia80', 'invoice_void', '{"id": "%s"}')$$, (select a from I)), '');
select md5('di80a') || md5('di80b') as tok \gset
insert into app.customer_session (customer_id, token_hash, expires_at) select k.customer_id, app.token_hash(:'tok'), now() + interval '1 day' from app.booking k join S on k.id = S.a;
select test.eq('the guest sees what was taken, and the invoice', (select (select string_agg(e ->> 'amount_cents', ',' order by e ->> 'amount_cents') from jsonb_array_elements(v -> 'payments') e where e ->> 'kind' = 'deposit_hold') || '|' || (v #>> '{deposit_invoices,0,cents}') || '|' || (v #>> '{deposit_invoices,0,taken}') from (select app.account_stay(:'tok', k.number) as v from S join app.booking k on k.id = S.a) q), '16100,33900|33900|true');
select test.eq('the team sees it on the stay', (select app.door(test.id('staff:Fia80'), 'aal2', 'staff_read', 'stay', jsonb_build_object('id', a)) #>> '{deposit_invoices,0,cents}' from S), '33900');
select test.eq('cash moved counts it as card money, once', (select count(*) from app.cash_moved where amount_cents = 33900 and method = 'card' and kind = 'stay'), 1::bigint);

-- ---------------------------------------------------------------- a part of the invoice
select pg_temp.send(b) from I;
select test.eq('500.00 from the deposit, 178.00 to pay', (select pg_temp.row(b) from I), 'sent|50000|17800|held');
select test.throws('more than the 178.00 is not written down', format($$select pg_temp.act('Fia80', 'invoice_pay', '{"id": "%s", "amount": "178.01", "method": "etransfer"}')$$, (select b from I)), '');
select pg_temp.act('Fia80', 'invoice_pay', jsonb_build_object('id', b, 'amount', '178.00', 'method', 'etransfer')) from I;
select test.eq('the e-Transfer is in, the deposit is not taken yet, so it is not paid', (select pg_temp.row(b) from I), 'sent|50000|0|held');
select pg_temp.take(b) from I; select pg_temp.said(b, true) from I;
select test.eq('now it is, and nothing is left on the card', (select pg_temp.row(I.b) || ' ' || pg_temp.holds(S.b) from I, S), 'paid|50000|0|taken captured:50000:50000');
select test.eq('there is no rest to hold', (select app.invoice_deposit_rest(jsonb_build_object('id', b, 'ok', true, 'ref', 'int_di_2r')) ->> 'ok' from I), 'false');

-- ---------------------------------------------------------------- void, returned, refused, ran out
select pg_temp.send(v) from I; select pg_temp.act('Fia80', 'invoice_void', jsonb_build_object('id', v)) from I;
select test.eq('voided: the hold is as it was', (select pg_temp.holds(v) from S), 'held:50000:0');
select test.ok('the To do is closed', (select not exists (select from app.todo where ref = 'invdep:' || v and done_at is null) from I));
select test.throws('a void invoice takes nothing', format('select pg_temp.take(%L)', (select v from I)), 'uses no held deposit');
select test.ok('and the hold may go back again', (select not exists (select from jsonb_array_elements(app.deposit_blockers(v)) e where e ->> 'kind' = 'invoice') from S));
update app.payment set status = 'released', settled_at = now() where booking_id = (select r from S) and kind = 'deposit_hold';
select test.throws('a deposit that went back is not used', format('select pg_temp.send(%L)', (select r from I)), 'not held any more');
select pg_temp.send(big) from I;
select test.throws('over the limit only an Admin takes it', format('select pg_temp.take(%L)', (select big from I)), 'taken by an Admin');
select test.eq('an Admin does', (select pg_temp.take(big, 'Ada80') ->> 'capture_cents' from I), '79100');
select pg_temp.send(f) from I; select pg_temp.take(f) from I; select pg_temp.said(f, false) from I;
select test.eq('the card said no: nothing moved and it can be asked again', (select pg_temp.row(I.f) || ' ' || pg_temp.holds(S.f) || ' ' || (select count(*) from app.invoice_payment where invoice_id = I.f) from I, S), 'sent|33900|0|held held:50000:0 0');
select pg_temp.take(f) from I; update app.invoice set deposit_asked_at = now() - interval '3 minutes' where id = (select f from I);
select test.eq('no answer: after two minutes the same hold is asked again', (select pg_temp.take(f) ->> 'payment_intent' from I), 'int_di_8');
select pg_temp.send(x) from I; update app.payment set status = 'expired' where booking_id = (select x from S) and kind = 'deposit_hold';
select test.eq('the bank let it go: the whole amount is open', (select pg_temp.row(x) from I), 'sent|0|33900|-');
select test.ok('and Finance is told', (select exists (select from app.todo where ref = 'invdepend:' || x and done_at is null) from I));
-- a renewed hold takes the place of the old one
select pg_temp.stay(9) as s9 \gset
select pg_temp.inv(:'s9', 300) as i9 \gset
select pg_temp.send(:'i9');
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, payment_intent, settled_at) values (:'s9', 'deposit_hold', 'card', 50000, 'held', 'airwallex', 'int_di_9n', 'int_di_9n', now());
update app.payment set status = 'released' where provider_ref = 'int_di_9';
select test.eq('the new hold pays it', pg_temp.take(:'i9') ->> 'payment_intent', 'int_di_9n');
-- two people at the same moment, in two sessions: one wins
select (select none from S) as r1, test.id('staff:Fia80') as fia \gset
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, payment_intent, settled_at) values (:'r1', 'deposit_hold', 'card', 50000, 'held', 'airwallex', 'int_di_3', 'int_di_3', now());
select pg_temp.inv(:'r1', 300) as i1, pg_temp.inv(:'r1', 200) as i2 \gset
create table test.race80 (what text);
\setenv R80_DB :DBNAME
\setenv R80_ME :fia
\setenv R80_A :i1
\setenv R80_B :i2
\! for i in "$R80_A" "$R80_B"; do psql -q -d "$R80_DB" -c "select app.door('$R80_ME', 'aal2', 'staff_do', 'invoice_send', jsonb_build_object('id', '$i')); insert into test.race80 values ('send'); select pg_sleep(1)" >/dev/null 2>&1 & done; wait
select test.eq('two invoices sent at once: one uses the deposit', (select count(*) from test.race80 where what = 'send') || ':' || (select count(*) from app.invoice x where x.booking_id = :'r1' and app.invoice_deposit_waits(x) > 0), '1:1');
select id as won from app.invoice x where x.booking_id = :'r1' and app.invoice_deposit_waits(x) > 0 \gset
\setenv R80_A :won
\! for i in 1 2; do psql -q -d "$R80_DB" -c "select app.door('$R80_ME', 'aal2', 'staff_do', 'invoice_deposit_take', jsonb_build_object('id', '$R80_A')); insert into test.race80 values ('take'); select pg_sleep(1)" >/dev/null 2>&1 & done; wait
select test.eq('two presses at once: the card is asked once', (select count(*) from test.race80 where what = 'take'), 1::bigint);
\! for i in 1 2; do psql -q -d "$R80_DB" -c "select app.invoice_deposit_result(jsonb_build_object('id', '$R80_A', 'ok', true)); select pg_sleep(1)" >/dev/null 2>&1 & done; wait
select test.eq('and two answers at once pay it once', (select count(*) from app.invoice_payment where invoice_id = :'won'), 1::bigint);
drop table test.race80;
-- the books balance
select app.ledger_sweep(5000);
select test.eq('the books: 339.00 through the card account with its fee as a cost, 300.00 income, 39.00 tax', (select string_agg(a || ' ' || c, ', ' order by a) from (select case when l.account_code in ('1000', '5000') then 'card and fee' else l.account_code end a, sum(l.debit_cents - l.credit_cents)::int c from app.journal j join app.journal_line l on l.journal_id = j.id join app.invoice i on i.number = j.ref where i.id = (select a from I) group by 1) z), '2100 -3900, 4300 -30000, card and fee 33900');
select test.eq('and the hold itself is not in the books a second time', (select count(*) from app.journal j join app.booking k on k.number = j.ref where k.id = (select a from S)), 0::bigint);

-- ---------------------------------------------------------------- two days between two marketing emails
select test.suite('two days between marketing emails');
create function pg_temp.mail(p_to text, p_cat text, p_status text, p_ago interval) returns void language sql as $$
  insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url, status, created_at) values (p_to, 'x', 'x', 'x', p_cat, 'campaign_email', case when p_cat = 'marketing' then 'https://boook.ca/u' end, p_status, now() - p_ago) $$;
select pg_temp.mail('Day1.80@example.test', 'marketing', 'sent', '47 hours'), pg_temp.mail('day2.80@example.test', 'marketing', 'sent', '49 hours'), pg_temp.mail('wait.80@example.test', 'marketing', 'queued', '1 hour'), pg_temp.mail('book.80@example.test', 'transactional', 'sent', '1 hour'), pg_temp.mail('stop.80@example.test', 'marketing', 'suppressed', '1 hour');
select test.eq('47 hours or one that waits to go: not yet. 49 hours, a booking email or one that never left: yes', (select string_agg(app.marketing_rested(e || '.80@example.test')::text, ',' order by o) from unnest(array['day1', 'wait', 'day2', 'book', 'stop']) with ordinality x(e, o)), 'false,false,true,true,true');
select test.ok('big and small letters are one address', not app.marketing_rested('DAY1.80@example.test'));
update app.setting set value = jsonb_set(value, '{gap_days}', '0') where key = 'marketing_sends';
select test.ok('the setting of campaigns never goes under two days', app.marketing_lately('day1.80@example.test') and not app.marketing_lately('day2.80@example.test'));
update app.setting set value = jsonb_set(value, '{gap_days}', '7') where key = 'marketing_sends';
-- the greeting of partners and owners
insert into app.partner (name, email, code, key_hash) values ('Pia Partner', 'pia80@example.test', 'pia80', repeat('a', 64)), ('Rex Recent', 'rex80@example.test', 'rex80', repeat('b', 64)), ('Uma Gone', 'uma80@example.test', 'uma80', repeat('c', 64));
insert into app.customer (name, email, kind) values ('Oda Owner', 'oda80@example.test', 'property_owner') returning id as oda \gset
insert into app.owner (customer_id, company) values (:'oda', 'Oda Homes');
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('uma80@example.test', 'boook', 'email', 'withdrawn', 'express');
insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url, status, created_at) values ('rex80@example.test', 'x', 'x', 'x', 'marketing', 'campaign_email', 'https://boook.ca/u', 'sent', '2032-06-30 15:00-04');
select app.text_stops_set('[]');
select app.greeting_open('2032-07-01 15:00-04');
create temp table G as select r from jsonb_array_elements(app.greeting_next(500, '2032-07-01 15:01-04')) r where r ->> 'email' like '%80@example.test';
select test.eq('partners and owners get the words of the day, without points or a code; not after a no, and not one day after another email', (select string_agg((r ->> 'email') || ' ' || (r ->> 'partner') || ' ' || coalesce(r ->> 'points', '0') || ' ' || (r -> 'offer')::text, ',' order by r ->> 'email') from G), 'oda80@example.test true 0 {},pia80@example.test true 0 {}');
select app.greeting_open('2032-07-01 15:05-04');
select test.eq('the day is opened once: one line each', (select max(n) from (select count(*) as n from app.greeting_send where email like '%80@example.test' group by run_id, email) q), 1::bigint);
delete from app.money_mail where to_email like 'di_@example.test';   -- the invoice test counts every email
