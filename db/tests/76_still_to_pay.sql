-- 0203: what a guest owes, a price that changes after the offer, nights taken off and put back, and no dead ends.
set timezone to 'America/Toronto';
select test.suite('still to pay');
create temp table keep as select key, value from app.setting;
update app.setting set value = value || '{"auto": false}' where key = 'stay_asks'; -- the path where a person answers
update app.setting set value = 'false' where key = 'guest_id_required';
update app.setting set value = 'true' where key = 'payments_enabled';
select test.mk_staff('Olga', 'finance');
select test.mk_staff('Pete', 'guest_support');
select test.mk_staff('Rita', 'admin');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.chg(k uuid, p jsonb) returns jsonb language sql as $$ select pg_temp.door('Pete', 'staff_do', 'price_change', p || jsonb_build_object('id', k)) $$;
create function pg_temp.session(k uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) select app.token_hash(v), customer_id, now() + interval '1 day' from app.booking where id = k; return v; end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, cleaning_fee_cents)
  select 'sp-' || n, 'property', 'Still Pay ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 8000 from generate_series(1, 9) n;
create function pg_temp.offered(n integer, p_in date, p_nights integer) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'sp-' || n, 'check_in', p_in, 'check_out', p_in + p_nights, 'guests', 1, 'name', 'Still Guest', 'email', 'sp' || n || '-' || (p_in - current_date) || '@example.test'), 'visitor-sp-000' || n || (p_in - current_date), 'rk-sp-' || n || '-' || (p_in - current_date)) ->> 'booking_id')::uuid;
  perform pg_temp.door('Pete', 'staff_do', 'offer_send', jsonb_build_object('id', v, 'message', 'Parking is included.'));
  return v;
end $$;
create function pg_temp.pay(k uuid, c integer) returns void language plpgsql as $$ begin
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) values (k, 'stay', 'etransfer', c, 'succeeded', 'manual', now()); perform app.booking_settle(k); end $$;
create function pg_temp.paid(n integer, p_in date, p_nights integer) returns uuid language plpgsql as $$
declare v uuid := pg_temp.offered(n, p_in, p_nights); v_total integer;
begin
  update app.offer set status = 'accepted', accepted_at = now() where booking_id = v and status = 'sent' returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now(), total_cents = v_total where id = v;
  perform pg_temp.pay(v, v_total);
  return v;
end $$;
create function pg_temp.tok(k uuid) returns text language sql as $$ select token from app.offer where booking_id = k order by sent_at desc, (status in ('sent', 'accepted')) desc limit 1 $$;
create function pg_temp.adds_up(k uuid) returns boolean language sql as $$ select b.total_cents = o.total_cents and o.total_cents = (o.quote ->> 'total_cents')::integer and o.total_cents = (select sum((l ->> 'amount_cents')::integer) from jsonb_array_elements(o.quote -> 'lines') l)
  and (o.quote ->> 'total_cents')::integer = (o.quote ->> 'subtotal_cents')::integer + (o.quote ->> 'tax_cents')::integer from app.booking b join app.offer o on o.booking_id = b.id and o.status in ('sent', 'accepted') where b.id = k $$;
create function pg_temp.line(k uuid, p_code text) returns integer language sql as $$ select (n - 1)::integer from app.offer o, jsonb_array_elements(o.quote -> 'lines') with ordinality z(l, n) where o.booking_id = k and o.status in ('sent', 'accepted') and l ->> 'code' = p_code order by n limit 1 $$;
create function pg_temp.amt(k uuid, p_code text) returns integer language sql as $$ select sum((l ->> 'amount_cents')::integer)::integer from app.offer o, jsonb_array_elements(o.quote -> 'lines') l where o.booking_id = k and o.status in ('sent', 'accepted') and l ->> 'code' = p_code $$;
create function pg_temp.bal(k uuid) returns integer language sql as $$ select app.booking_balance_cents(k) $$;
create function pg_temp.total(k uuid) returns integer language sql as $$ select total_cents from app.booking where id = k $$;
create function pg_temp.credit(k uuid) returns integer language sql as $$ select price_credit_cents from app.booking where id = k $$;

-- ------------------------------------------------ B: while an offer is out
create temp table F as select pg_temp.offered(1, current_date + 20, 3) as id;
create temp table F0 as select id, pg_temp.tok(id) as t, pg_temp.total(id) as total, pg_temp.amt(id, 'nights') as nights from F;
update app.listing set price_cents = 19900 where slug = 'sp-1';   -- the place costs more now: the offer does not
create temp table F1 as select pg_temp.chg(id, '{"op":"add","label":"Airport pickup","amount":"50"}') as j from F;
select test.eq('an added charge sends the next version of the offer', (select j ->> 'mail' || ':' || (j ->> 'told') from F1), 'stay_offer_sent:true');
select test.eq('one offer is open and the old one is replaced', (select string_agg(status || ':' || c, ',' order by status) from (select status, count(*) c from app.offer where booking_id = (select id from F) group by 1) x), 'sent:1,superseded:1');
select test.ok('the offer, its lines and the stay show one amount', (select pg_temp.adds_up(id) from F));
select test.eq('no other line moved, though the place costs more now', (select pg_temp.amt(id, 'nights') from F), (select nights from F0));
select test.eq('the message typed with the offer stays in its email', (select j ->> 'message' from F1), 'Parking is included.');
select test.eq('the old link shows the newest offer', (select app.offer_view(t) ->> 'next_token' from F0), (select pg_temp.tok(id) from F));
select test.throws('the old link cannot be signed', $$select app.offer_sign((select t from F0), 'Still Guest', true, null, null)$$, 'no longer open');
select test.throws('a page older than the price is told so', $$select pg_temp.chg((select id from F), '{"op":"amount","line":"0:1","amount":"10"}')$$, 'changed meanwhile');
create temp table F2 as select pg_temp.chg(id, jsonb_build_object('op', 'dates', 'check_out', current_date + 24)) as j from F;
select test.ok('new dates before signing price the nights again and keep the added charge', (select pg_temp.adds_up(id) and pg_temp.amt(id, 'extra') = 5000 and pg_temp.amt(id, 'nights') = 4 * 19900 from F));
select pg_temp.chg(id, '{"op":"add","label":"Welcome back","amount":"20","less":"true","tell":"false"}') from F;
select test.eq('a quiet change mails nothing and says so in the history', (select (select count(*) from app.price_change where booking_id = (select id from F) and told_at is null) || ':' || (select count(*) from app.activity where summary like '%Welcome back%not emailed%')), '1:1');
select test.eq('staff send it later from the stay', (select j ->> 'mail' || ':' || (j ->> 'offer_token' = (select pg_temp.tok(id) from F)) from (select pg_temp.door('Pete', 'staff_do', 'price_tell', jsonb_build_object('id', id)) as j from F) x), 'stay_offer_sent:true');
select test.throws('and not twice', $$select pg_temp.door('Pete', 'staff_do', 'price_tell', jsonb_build_object('id', id)) from F$$, 'already has the newest');
select test.throws('another role cannot change a price', $$select pg_temp.door('Olga', 'staff_do', 'price_change', jsonb_build_object('id', id, 'op', 'add', 'label', 'x', 'amount', '1')) from F$$, 'role does not allow');

-- ------------------------------------------------ B: signed and paid, dearer
create temp table P as select pg_temp.paid(2, current_date + 10, 4) as id;
create temp table P0 as select id, pg_temp.session(id) as s, pg_temp.total(id) as total, (select number from app.booking where id = p.id) as number, pg_temp.amt(id, 'nights') as nights from P p;
select test.eq('a paid stay owes nothing', (select app.account_owed(s)::text from P0), '[]');
create temp table P1 as select pg_temp.chg(id, '{"op":"add","label":"Extra bed","amount":"100","message":"As we agreed by phone."}') as j from P;
select test.eq('dearer: one email with what is left', (select (j ->> 'mail') || ':' || (j ->> 'amount' = app.money(pg_temp.bal((select id from P)))) || ':' || (j ->> 'message') from P1), 'stay_price_changed:true:As we agreed by phone.');
select test.ok('the balance is the charge and its tax', (select pg_temp.bal(id) = pg_temp.total(id) - (select total from P0) and pg_temp.bal(id) > 10000 and pg_temp.adds_up(id) from P));
select test.ok('it is on the guest''s list with its own link', (select jsonb_array_length(x) = 1 and (x -> 0 ->> 'cents')::integer = pg_temp.bal((select id from P)) and x -> 0 ->> 'offer_token' = pg_temp.tok((select id from P)) and not (x -> 0 ->> 'first')::boolean from (select app.account_owed(s) as x from P0) y));
select test.eq('no session, an empty list', app.account_owed('nobody'), '[]'::jsonb);
select test.eq('another guest does not see it', app.account_owed((select pg_temp.session(id) from F)), '[]'::jsonb);
create temp table PS as select app.payment_start(pg_temp.tok(id)) as j from P;
select test.eq('Pay asks for what is left', (select (j ->> 'amount_cents')::integer from PS), (select pg_temp.bal(id) from P));
update app.payment set provider = 'airwallex', provider_ref = 'int_old_1' where id = (select (j ->> 'payment_id')::uuid from PS);
create temp table P2 as select pg_temp.chg(id, jsonb_build_object('op', 'amount', 'line', pg_temp.line(id, 'extra') || ':' || 10000, 'amount', '60')) as j from P;
select test.eq('a new amount names the card form that is wrong now', (select j -> 'replaced' from P2), '["int_old_1"]'::jsonb);
create temp table PS2 as select app.payment_start(pg_temp.tok(id)) as j from P;
select test.ok('Pay again asks for the new amount and replaces the old form', (select (j ->> 'amount_cents')::integer = pg_temp.bal((select id from P)) and j -> 'replaced' = '["int_old_1"]'::jsonb and j ->> 'payment_id' <> (select j ->> 'payment_id' from PS) from PS2));
select test.eq('changing one line left the nights alone', (select pg_temp.amt(id, 'nights') from P), (select nights from P0));
select app.payment_event(jsonb_build_object('event_id', 'ev_sp_1', 'type', 'paid', 'payment_id', (select j ->> 'payment_id' from PS2), 'provider', 'fake', 'provider_ref', 'fake_sp_1'));
select test.eq('paid: nothing is left, and pressing Pay again says so', (select pg_temp.bal(id) || ':' || (app.payment_start(pg_temp.tok(id)) ->> 'paid') from P), '0:true');

-- ------------------------------------------------ B: cheaper, a credit that waits for a person
create temp table C as select pg_temp.paid(3, current_date + 10, 4) as id;
create temp table C0 as select id, pg_temp.total(id) as total from C;
create temp table C1 as select pg_temp.chg(id, '{"op":"add","label":"No balcony","amount":"100","less":"true"}') as j from C;
select test.ok('cheaper: the difference is a credit and nothing is owed', (select pg_temp.credit(id) = (select total from C0) - pg_temp.total(id) and pg_temp.credit(id) > 10000 and pg_temp.bal(id) = 0 and (select j ->> 'credit' from C1) = app.money(pg_temp.credit(id)) from C));
select test.eq('one refund waits for Finance and no money moved', (select (select count(*) from app.todo where ref = 'pricecredit:' || (select id from C) and done_at is null and role = 'finance') || ':' || (select count(*) from app.payment where booking_id = (select id from C) and kind = 'refund')), '1:0');
select pg_temp.chg(id, jsonb_build_object('op', 'amount', 'line', pg_temp.line(id, 'discount') || ':-10000', 'amount', '150')) from C;
select test.ok('it follows the next change up, still one To do', (select pg_temp.credit(id) = (select total from C0) - pg_temp.total(id) and (select title like '%' || app.money(pg_temp.credit(C.id)) || '%' from app.todo where ref = 'pricecredit:' || C.id and done_at is null) from C));
select pg_temp.chg(id, '{"op":"add","label":"Second parking spot","amount":"50"}') from C;
select test.ok('and down', (select pg_temp.credit(id) = (select total from C0) - pg_temp.total(id) from C));
create temp table C2 as select pg_temp.credit(id) as c from C;
update app.setting set value = '100' where key = 'refund_finance_limit_cents';
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', (select id from C), 'amount', (select (c / 100.0)::text from C2)));
select pg_temp.chg(id, '{"op":"add","label":"Late linen","amount":"10"}') from C;
select test.eq('a refund that waits for an Admin follows the price too', (select amount_cents from app.refund_ask where booking_id = (select id from C) and status = 'waiting'), (select pg_temp.credit(id) from C));
select pg_temp.door('Rita', 'admin_do', 'refund_decide', jsonb_build_object('id', (select id from app.refund_ask where booking_id = (select id from C) and status = 'waiting'), 'approve', 'true', 'amount_cents', (select amount_cents from app.refund_ask where booking_id = (select id from C) and status = 'waiting')));
select test.eq('given back: no credit, no balance, the To do is closed', (select pg_temp.credit(id) || ':' || pg_temp.bal(id) || ':' || (select count(*) from app.todo where ref = 'pricecredit:' || C.id and done_at is null) from C), '0:0:0');
select pg_temp.chg(id, '{"op":"add","label":"Pet fee","amount":"30"}') from C;
select test.ok('dearer after the refund: only the new charge is owed', (select pg_temp.bal(id) between 3000 and 3600 from C));
select test.throws('money taken off is never more than the price', $$select pg_temp.chg((select id from C), '{"op":"add","label":"All","amount":"90000","less":"true"}')$$, 'more than the price');

-- a goodwill refund is a gift: it is not owed again
create temp table G as select pg_temp.paid(4, current_date + 10, 3) as id;
update app.setting set value = '100000' where key = 'refund_finance_limit_cents';
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', (select id from G), 'amount', '40'));
select test.eq('a goodwill refund leaves nothing to pay', (select pg_temp.bal(id) || ':' || pg_temp.credit(id) from G), '0:0');

-- ------------------------------------------------ C: more nights are billed once, fewer give back once
create temp table N as select pg_temp.paid(5, current_date + 10, 4) as id;
create temp table N0 as select id, pg_temp.total(id) as total, (select check_out from app.booking where id = n.id) as d from N n;
select pg_temp.chg(id, jsonb_build_object('op', 'dates', 'check_out', d + 2)) from N0;
create temp table N1 as select pg_temp.total(id) as total, pg_temp.bal(id) as bal from N;
select test.ok('two more nights: only they are billed, no second cleaning', (select bal = total - (select total from N0) and (select pg_temp.amt(id, 'nights') from N) = 60000 and (select pg_temp.amt(id, 'cleaning') from N) = 8000 from N1));
select pg_temp.pay(id, (select bal from N1)) from N;
update app.listing set price_cents = 25000 where slug = 'sp-5';
select pg_temp.chg(id, '{"op":"add","label":"Crib","amount":"10"}') from N;
select test.ok('a later change of a fee does not bill the added nights again', (select pg_temp.bal(id) between 1000 and 1200 and pg_temp.amt(id, 'nights') = 60000 from N));
select pg_temp.pay(id, pg_temp.bal(id)) from N;
select pg_temp.chg(id, jsonb_build_object('op', 'dates', 'check_out', (select d + 1 from N0))) from N;
select test.ok('one night less gives back that night and its tax', (select pg_temp.credit(id) = ((select total from N1) - (select total from N0)) / 2 and pg_temp.adds_up(id) and (select check_out from app.booking where id = N.id) = (select d + 1 from N0) from N));
select pg_temp.chg(id, jsonb_build_object('op', 'dates', 'check_out', (select d + 2 from N0))) from N;
select test.eq('put back before the money went: as it was, nothing billed twice', (select pg_temp.credit(id) || ':' || pg_temp.bal(id) || ':' || pg_temp.amt(id, 'nights_again') from N), '0:0:10000');
select pg_temp.chg(id, jsonb_build_object('op', 'dates', 'check_out', (select d - 1 from N0))) from N;
select test.eq('three nights less, across the booked and the added ones: each is given back once', (select pg_temp.amt(id, 'nights_back') from N), -10000 - 30000);
create temp table N2 as select pg_temp.credit(id) as c from N;
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', (select id from N), 'amount', (select (c / 100.0)::text from N2)));
select pg_temp.chg(id, jsonb_build_object('op', 'dates', 'check_out', (select d + 2 from N0))) from N;
select test.eq('put back after the refund: billed again, at the price they were given back for', (select pg_temp.bal(id) from N), (select c from N2));
select test.eq('the owner is told of the new last day', (select count(*) > 0 from app.price_change where booking_id = (select id from N) and nights = 'shorter'), true);
select test.throws('a signed stay keeps its check-in day', $$select pg_temp.chg(id, jsonb_build_object('op', 'dates', 'check_in', current_date + 11)) from N$$, 'keeps its check-in day');
select test.throws('nights are not taken off as a line', $$select pg_temp.chg(id, jsonb_build_object('op', 'remove', 'line', pg_temp.line(id, 'nights') || ':' || pg_temp.amt(id, 'nights'))) from N$$, null);

-- a quiet change: the balance sends no reminder until the guest is told
create temp table Z as select pg_temp.paid(6, current_date + 10, 3) as id;
create temp table Z1 as select pg_temp.chg(id, '{"op":"add","label":"Boat dock","amount":"40","tell":"false"}') as j from Z;
select test.ok('quiet: no email in the answer, the balance is there', (select j ->> 'mail' is null and pg_temp.bal((select id from Z)) > 4000 from Z1));
update app.offer set accepted_at = now() - interval '20 days' where booking_id = (select id from Z) and status = 'accepted';
select test.ok('and no reminder names it', (select not exists (select from jsonb_array_elements(app.balance_reminders()) e where e ->> 'number' = (select number from app.booking where id = (select id from Z)))));

-- ------------------------------------------------ A: a damage claim is paid from the list
update app.booking set status = 'checked_in' where id = (select id from G);
update app.booking set status = 'checked_out', checked_out_at = now() where id = (select id from G);
insert into app.stay_claim (booking_id, amount_cents, reason, status, sent_at, created_by) select id, 12000, 'Broken lamp', 'sent', now() - interval '60 days', test.id('staff:Olga') from G;
create temp table D as select c.id, pg_temp.session(c.booking_id) as s, c.booking_id from app.stay_claim c where c.booking_id = (select id from G);
select test.eq('a claim is on the list, past its day', (select x -> 0 ->> 'kind' || ':' || (x -> 0 ->> 'cents') || ':' || (x -> 0 ->> 'overdue') from (select app.account_owed(s) as x from D) y), 'claim:12000:true');
create temp table D1 as select app.account_claim_pay(s, id) as j from D;
select test.eq('Pay again reuses the one open payment', (select app.account_claim_pay(s, id) ->> 'payment_id' from D), (select j ->> 'payment_id' from D1));
select test.throws('another guest cannot pay it', $$select app.account_claim_pay((select s from P0), id) from D$$, 'not in your account');
select test.eq('paid: the event asks for no stay receipt', (select app.payment_event(jsonb_build_object('event_id', 'ev_sp_2', 'type', 'paid', 'payment_id', (select j ->> 'payment_id' from D1), 'provider', 'fake', 'provider_ref', 'fake_sp_2')) ->> 'claim'), 'true');
select test.eq('the claim is closed as paid and off the list', (select (select status || ':' || paid_cents from app.stay_claim c where c.id = D.id) || ':' || app.account_owed(s)::text from D), 'paid:12000:[]');
select app.ledger_sweep(2000);
select test.eq('the books take a claim paid by card once, in balance', (select count(*) || ':' || sum((select sum(l.debit_cents - l.credit_cents) from app.journal_line l where l.journal_id = j.id)) from app.journal j, D1 where j.source_key = 'charge:' || (D1.j ->> 'payment_id')), '1:0');
select test.eq('the charge it became knows its payment', (select count(*) from app.stay_charge c where c.booking_id = (select booking_id from D) and c.payment_id = (select (j ->> 'payment_id')::uuid from D1) and c.collected_cents = 12000), 1::bigint);
select test.eq('the balance of the stay did not move', (select pg_temp.bal(booking_id) from D), 0);

-- ------------------------------------------------ D: no dead ends
create temp table E as select pg_temp.offered(7, current_date + 15, 2) as id;
create temp table E0 as select id, pg_temp.tok(id) as t from E;
update app.offer set expires_at = now() - interval '1 hour' where booking_id = (select id from E);
select app.tick_stays();
select test.eq('an ended offer can be asked for again', (select app.offer_view(t) ->> 'can_ask_again' from E0), 'true');
select app.offer_ask_again(t) from E0;
select test.eq('one tap: one To do, and the page says it was asked', (select (select count(*) from app.todo where ref like 'offeragain:%' and done_at is null) || ':' || (app.offer_view(t) ->> 'asked_again') from E0), '1:true');
update app.offer set expires_at = now() - interval '90 days' where booking_id = (select id from E);
select app.tick_stays();
select test.eq('the request stays open while the guest waits', (select status from app.booking where id = (select id from E)), 'requested');
select pg_temp.door('Pete', 'staff_do', 'offer_send', jsonb_build_object('id', (select id from E)));
select test.eq('the new offer closes the ask, and the old link leads to it', (select (select count(*) from app.todo where ref like 'offeragain:%' and done_at is null) || ':' || (app.offer_view(t) ->> 'next_token' = pg_temp.tok(id)) from E0), '0:true');
create temp table H as select pg_temp.offered(8, current_date + 15, 2) as id;
update app.booking set check_in = current_date - 1, check_out = current_date + 1 where id = (select id from H);
select test.throws('a check-in day that passed cannot be signed', $$select app.offer_sign(pg_temp.tok(id), 'Still Guest', true, null, null) from H$$, 'check-in day has passed');
-- a stay that costs nothing goes on without a payment
create temp table I as select pg_temp.offered(9, current_date + 15, 1) as id;
update app.offer set status = 'accepted', accepted_at = now(), total_cents = 0, quote = quote || '{"total_cents":0}' where booking_id = (select id from I);
update app.booking set status = 'accepted', signed_at = now(), total_cents = 0 where id = (select id from I);
select test.eq('nothing to pay: Pay says so', (select app.payment_start(pg_temp.tok(id)) ->> 'paid' from I), 'true');
select test.eq('and the stay is confirmed', (select status from app.booking where id = (select id from I)), 'confirmed');
-- a stay with money open is not closed by itself
update app.booking set status = 'checked_in' where id = (select id from Z);
update app.booking set status = 'checked_out', checked_out_at = now() - interval '9 days' where id = (select id from Z);
select app.tick_stays();
select test.eq('money open: the stay stays open and can be paid', (select status || ':' || (pg_temp.bal(id) > 0) from app.booking where id = (select id from Z)), 'checked_out:true');

-- ------------------------------------------------ nobody is shown or emailed a debt they may not have
create function pg_temp.signed(n integer, p_in date, p_nights integer) returns uuid language plpgsql as $$
declare v uuid := pg_temp.offered(n, p_in, p_nights);
begin
  update app.offer set status = 'accepted', accepted_at = now() where booking_id = v and status = 'sent';
  update app.booking set status = 'accepted', signed_at = now() where id = v;
  return v;
end $$;
create function pg_temp.owed(k uuid) returns integer language plpgsql as $$ declare v text := pg_temp.session(k); begin return jsonb_array_length(app.account_owed(v)); end $$;
create function pg_temp.mailed(k uuid, j jsonb) returns text language sql as $$ select coalesce(string_agg(e ->> 'mail', ',' order by e ->> 'mail'), '') from jsonb_array_elements(j) e where e ->> 'booking_id' = k::text and e ->> 'mail' in ('payment_reminder', 'balance_overdue') $$;
create temp table O1 as select pg_temp.signed(1, current_date + 40, 3) as id;
select test.eq('signed and not paid: it is on the list', (select pg_temp.owed(id) from O1), 1);
update app.booking set signed_at = now() - interval '80 hours', check_in = current_date - 5, check_out = current_date - 2 where id = (select id from O1);
update app.offer set accepted_at = now() - interval '80 hours' where booking_id = (select id from O1) and status = 'accepted';
select test.eq('signed, never paid, the days are gone: no debt on the list or on the offer, and no email', (select pg_temp.owed(id) || ':' || (app.offer_view(pg_temp.tok(id)) ->> 'due_cents') || ':' || pg_temp.mailed(id, app.tick_stays() -> 'mails') from O1), '0:0:');
create temp table O2 as select pg_temp.signed(1, current_date + 40, 3) as id;
create temp table O3 as select pg_temp.paid(1, current_date + 41, 1) as id;
select test.eq('its nights were taken by another stay: no debt either', (select pg_temp.owed(id) from O2), 0);
create temp table O4 as select pg_temp.signed(2, current_date + 40, 3) as id;
update app.booking set status = 'confirmed' where id = (select id from O4);
select test.eq('taken further by staff with no payment recorded: staff see it open, the guest does not', (select pg_temp.owed(id) || ':' || (pg_temp.bal(id) > 0) from O4), '0:true');

-- ------------------------------------------------ a night taken off is worth what it cost
create function pg_temp.off(k uuid, n integer) returns jsonb language sql as $$ select pg_temp.chg(k, jsonb_build_object('op', 'dates', 'check_out', (select check_out - n from app.booking where id = k))) $$;
update app.listing set weekend_price_cents = 20000, cleaning_fee_cents = 0 where slug in ('sp-3', 'sp-4');
create temp table W1 as select pg_temp.paid(3, date_trunc('week', current_date + 60)::date, 6) as id;   -- Monday to Sunday
select pg_temp.off(id, 2) from W1;
select test.eq('Friday and Saturday off: the weekend price, not the average', (select pg_temp.amt(id, 'nights_back') from W1), -40000);
create temp table W2 as select pg_temp.paid(4, date_trunc('week', current_date + 60)::date + 4, 5) as id;   -- Friday to Wednesday
select pg_temp.off(id, 3) from W2;
select test.eq('Sunday to Tuesday off: the weekday price', (select pg_temp.amt(id, 'nights_back') from W2), -30000);
select pg_temp.off(id, -2) from W2;
select pg_temp.off(id, 3) from W2;
select test.ok('some put back, then off again with a weekend night: each at its own price', (select -pg_temp.amt(id, 'nights_back') - pg_temp.amt(id, 'nights_again') = 30000 + 20000 and pg_temp.adds_up(id) from W2));
update app.listing set weekly_discount_pct = 10 where slug = 'sp-4';
create temp table W3 as select pg_temp.paid(4, date_trunc('week', current_date + 90)::date, 7) as id;
select pg_temp.chg(id, '{"op":"add","label":"Sorry","amount":"81","less":"true"}') from W3;
select pg_temp.off(id, 1) from W3; select pg_temp.off(id, 1) from W3;
select test.eq('discounts come off with the nights in proportion, also one added later', (select pg_temp.amt(id, 'nights_back') from W3), -(9000 - 900) - (18000 - 1800));
update app.listing set weekly_discount_pct = 0, weekend_price_cents = null where slug = 'sp-4';
create temp table keep_rule as select id from app.price_rule;
update app.setting set value = 'true' where key = 'pricing_rules_on';
insert into app.price_rule (active, listing_id, kind, name, start_date, end_date, price_cents) select true, id, 'season', 'Test week', current_date + 122, current_date + 130, 35000 from app.listing where slug = 'sp-4';
create temp table W4 as select pg_temp.paid(4, current_date + 120, 4) as id;
delete from app.price_rule where id not in (select id from keep_rule);   -- the rule is gone; the price of each night is not
select pg_temp.off(id, 1) from W4;
select test.ok('nights priced by a rule: the last night at the price of its season', (select pg_temp.amt(id, 'nights_back') = -35000 and pg_temp.amt(id, 'nights') = 20000 and pg_temp.amt(id, 'rule_nights') = 70000 from W4));
-- a price from before the nights were kept
create temp table W5 as select pg_temp.paid(3, date_trunc('week', current_date + 100)::date, 6) as id;
update app.offer set quote = jsonb_set(quote, '{lines}', (select jsonb_agg(l - 'on') from jsonb_array_elements(quote -> 'lines') l)) where booking_id = (select id from W5);
select pg_temp.off(id, 1) from W5;
select test.eq('an older price of weekday and weekend nights is read from its lines', (select pg_temp.amt(id, 'nights_back') || ':' || (select count(*) from app.todo where kind = 'price_check' and url like '%' || W5.id) from W5), '-20000:0');
update app.offer set quote = jsonb_set(quote, '{lines}', (select jsonb_agg((l - 'on') || case when l ->> 'code' = 'weekend_nights' then '{"code":"rule_nights","label":"2 nights at $200.00, Fair"}'::jsonb else '{}' end) from jsonb_array_elements(quote -> 'lines') l where l ->> 'code' <> 'nights_back')) where booking_id = (select id from W5);
select pg_temp.off(id, 1) from W5;
select test.eq('not certain: the average, and Finance checks it before money goes back', (select count(*) from app.todo where kind = 'price_check' and done_at is null and url like '%' || (select id from W5)), 1::bigint);
update app.listing set weekend_price_cents = null where slug = 'sp-3';

-- ------------------------------------------------ approving a refund
select test.mk_staff('Ruth', 'admin');
update app.setting set value = '10000' where key = 'refund_finance_limit_cents';
create function pg_temp.ask(k uuid) returns app.refund_ask language sql as $$ select a from app.refund_ask a where booking_id = k and status = 'waiting' $$;
create function pg_temp.yes(who text, k uuid, x jsonb default '{}') returns jsonb language sql as $$ select pg_temp.door(who, 'admin_do', 'refund_decide', jsonb_build_object('id', (pg_temp.ask(k)).id, 'approve', 'true') || x) $$;
create temp table R1 as select pg_temp.paid(5, current_date + 40, 10) as id;
select pg_temp.chg(id, '{"op":"add","label":"No balcony","amount":"100","less":"true"}') from R1;
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', id, 'amount', (pg_temp.credit(id) / 100.0)::text)) from R1;
select pg_temp.door('Rita', 'staff_do', 'price_change', jsonb_build_object('id', id, 'op', 'add', 'label', 'More off', 'amount', '700', 'less', 'true', 'tell', 'false')) from R1;
select test.eq('an ask never grows: the rest waits for an ask of its own', (select (pg_temp.ask(id)).amount_cents || ':' || pg_temp.credit(id) from R1), '11900:95200');
select test.throws('the Admin who lowered the price cannot approve its refund', $$select pg_temp.yes('Rita', id, '{"amount_cents":11900}') from R1$$, 'You lowered this price');
select test.eq('and is told so on the page', (select (select x ->> 'mine' from jsonb_array_elements(pg_temp.door('Rita', 'staff_read', 'approvals', '{}') -> 'refunds') x where x ->> 'booking_id' = id::text) from R1), 'true');
select test.throws('an approval for another amount than the one waiting is refused', $$select pg_temp.yes('Ruth', id, '{"amount_cents":95200}') from R1$$, 'refund is now \$119.00');
select test.throws('and one that names no amount after the price changed', $$select pg_temp.yes('Ruth', id) from R1$$, 'price changed meanwhile');
select pg_temp.yes('Ruth', id, '{"amount_cents":11900}') from R1;
select test.eq('another Admin approves what was asked, the rest stays a credit', (select pg_temp.credit(id) || ':' || (select title from app.todo where ref = 'pricecredit:' || R1.id and done_at is null) like '83300:Refund $833.00 %' from R1), true);
create temp table R2 as select pg_temp.paid(6, current_date + 40, 10) as id;
select pg_temp.chg(id, '{"op":"add","label":"Off","amount":"100","less":"true"}') from R2;
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', id, 'amount', '150', 'note', 'The credit and $31 as a gift')) from R2;
select pg_temp.chg(id, jsonb_build_object('op', 'remove', 'line', pg_temp.line(id, 'discount') || ':-10000')) from R2;
select test.eq('the credit is gone: only the gift still waits', (select (pg_temp.ask(id)).amount_cents from R2), 3100);
select pg_temp.chg(id, '{"op":"add","label":"Off again","amount":"100","less":"true"}') from R2;
select pg_temp.yes('Ruth', id, '{"amount_cents":3100}') from R2;
select test.eq('a gift does not use up a later price cut and is not owed again', (select pg_temp.credit(id) || ':' || pg_temp.bal(id) from R2), '11900:0');
update app.setting set value = '100000000' where key = 'refund_finance_limit_cents';

-- ------------------------------------------------ commission and points
create temp table M as select 'cut' as k, pg_temp.paid(7, current_date + 40, 6) as id union all select 'booked', pg_temp.paid(8, current_date + 40, 4);
select pg_temp.off(id, 2) from M where k = 'cut';
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', id, 'amount', (pg_temp.credit(id) / 100.0)::text)) from M where k = 'cut';
update app.booking set status = 'checked_in' where id in (select id from M);
update app.booking set status = 'checked_out', checked_out_at = now() where id in (select id from M);
select test.eq('a stay cut from 6 nights to 4 earns the commission of 4 nights', (select app.commission_base(id) from M where k = 'cut'), (select app.commission_base(id) from M where k = 'booked'));
update app.setting set value = value || '{"on":true}' where key = 'rewards';
update app.booking set status = 'completed' where id in (select id from M);
select test.eq('and the points of 4 nights', (select points from app.reward_ledger where source_key = 'stay:' || (select id from M where k = 'cut')), (select points from app.reward_ledger where source_key = 'stay:' || (select id from M where k = 'booked')));

-- ------------------------------------------------ the guest cancels while a credit is open
create temp table X as select pg_temp.paid(9, current_date + 10, 5) as id;
select pg_temp.chg(id, '{"op":"add","label":"Off","amount":"100","less":"true"}') from X;
create temp table X1 as select app.cancel_quote(id) as q from X;
select test.eq('before cancelling, the guest is told both parts', (select q ->> 'refund_cents' || ':' || (q ->> 'credit_cents') from X1), '40220:11900');
create temp table X2 as select pg_temp.door('Pete', 'staff_do', 'stay_cancel', jsonb_build_object('id', id, 'reason', 'Guest asked')) as j from X;
select test.eq('the guest cancels: one To do with the rule and the credit', (select (j ->> 'refund') || ':' || (select count(*) || ':' || bool_and(detail like 'Refund $402.20: $283.20 by the cancellation rule and $119.00%') from app.todo t where t.kind = 'refund' and t.done_at is null and t.url = '/staff/requests/' || X.id) from X2, X), '$402.20:1:true');
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', id, 'amount', '402.20')) from X;
select test.eq('refunded: nothing is left of the credit', (select pg_temp.credit(id) || ':' || app.stay_over_cents(b) from X join app.booking b using (id)), '0:0');

-- ------------------------------------------------ what a quiet change leaves behind
create temp table Q1 as select pg_temp.offered(2, current_date + 70, 3) as id;
select pg_temp.chg(id, '{"op":"add","label":"Less","amount":"20","less":"true","tell":"false"}') from Q1;
create temp table QX as select id, pg_temp.door('Pete', 'staff_do', 'offer_send', jsonb_build_object('id', id)) from Q1;
select test.eq('a new offer that is sent tells the guest the price', (select count(*) from app.price_change where booking_id = (select id from Q1) and told_at is null), 0::bigint);
select pg_temp.chg(id, '{"op":"add","label":"Less","amount":"30","less":"true","tell":"false"}') from Q1;
select pg_temp.door('Pete', 'staff_do', 'sign_paper', jsonb_build_object('id', id, 'name', 'Still Guest')) from Q1;
select test.eq('so does signing it', (select count(*) from app.price_change where booking_id = (select id from Q1) and told_at is null), 0::bigint);
select test.throws('more nights before the first payment: said plainly', $$select pg_temp.off(id, -2) from Q1$$, 'The guest pays first');
update app.booking set signed_at = now() - interval '30 hours' where id = (select id from Q1);
select pg_temp.chg(id, '{"op":"add","label":"Boat","amount":"100","tell":"false"}') from Q1;
select test.eq('the payment reminder waits while the guest was not told the price', (select pg_temp.mailed(id, app.tick_stays() -> 'mails') from Q1), '');
select pg_temp.door('Pete', 'staff_do', 'price_tell', jsonb_build_object('id', id)) from Q1;
select test.eq('and goes out after', (select pg_temp.mailed(id, app.tick_stays() -> 'mails') from Q1), 'payment_reminder');
select pg_temp.pay(id, pg_temp.total(id) - 5000) from Q1;
select pg_temp.chg(id, '{"op":"add","label":"Half the boat","amount":"50","less":"true","tell":"false"}') from Q1;
create temp table Q2 as select pg_temp.door('Pete', 'staff_do', 'price_tell', jsonb_build_object('id', id)) as j from Q1;
select test.eq('a quiet price that confirmed the stay: its confirmation goes with the email sent later', (select (select status from app.booking where id = (select id from Q1)) || ':' || (j ->> 'confirmed') || ':' || (j ->> 'told') from Q2), 'confirmed:true:true');
create temp table U as select pg_temp.paid(3, current_date + 200, 3) as id;
select pg_temp.chg(id, jsonb_build_object('op', 'dates', 'check_out', current_date + 205, 'tell', 'false')) from U;
create temp table U1 as select count(*) as n from app.notice where customer_id = (select customer_id from app.booking where id = (select id from U));
select pg_temp.door('Pete', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select id from app.stay_ask where booking_id = (select id from U)), 'action', 'undo'));
select test.eq('a quiet extension that is taken back leaves nothing to send, and no notice', (select (select count(*) from app.price_change where booking_id = (select id from U)) || ':' || (select count(*) - (select n from U1) from app.notice where customer_id = (select customer_id from app.booking where id = (select id from U)))), '0:0');

-- ------------------------------------------------ a payment and a price change at the same moment (the order they lock in was tried with two sessions)
create temp table T as select pg_temp.paid(5, current_date + 200, 3) as id;
select pg_temp.chg(id, '{"op":"add","label":"Bed","amount":"100"}') from T;
create temp table T1 as select app.payment_start(pg_temp.tok(id)) as j from T;
select pg_temp.chg(id, jsonb_build_object('op', 'remove', 'line', pg_temp.line(id, 'extra') || ':10000')) from T;
select app.payment_event(jsonb_build_object('event_id', 'ev_sp_9', 'type', 'paid', 'payment_id', (select j ->> 'payment_id' from T1), 'provider', 'fake', 'provider_ref', 'fake_sp_9'));
select test.eq('the old amount was paid after the price went down: one To do to refund it, nothing owed', (select pg_temp.bal(id) || ':' || (select count(*) from app.todo where ref = 'overpaid:' || (select j ->> 'payment_id' from T1) and done_at is null) from T), '0:1');

-- ------------------------------------------------ goodwill, failed refunds and asks that wait beside another change
create temp table GW as select pg_temp.paid(6, current_date + 200, 5) as id union all select pg_temp.paid(7, current_date + 10, 5) union all select pg_temp.paid(8, current_date + 10, 5);
alter table GW add column n serial;
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', id, 'amount', case n when 3 then '600' else '100' end)) from GW;
select pg_temp.chg(id, '{"op":"add","label":"Off","amount":"200","less":"true"}') from GW;
select test.eq('a goodwill refund, then a lower price, then a cancellation: what we still hold, not more; the rule counts without the credit',
  (select string_agg((app.cancel_quote(id) ->> 'refund_cents') || ' of ' || (app.cancel_quote(id) ->> 'paid_cents'), ', ' order by n) from GW), '58540 of 58540, 41170 of 58540, 8540 of 8540');
create temp table GW2 as select n, pg_temp.door('Pete', 'staff_do', 'stay_cancel', jsonb_build_object('id', id, 'reason', 'Guest asked')) ->> 'refund' as told from GW;
select test.eq('the guest is emailed the same', (select string_agg(told, ', ' order by n) from GW2), '$585.40, $411.70, $85.40');
create temp table FF1 as select pg_temp.paid(6, current_date + 220, 5) as id;
select pg_temp.chg(id, '{"op":"add","label":"Off","amount":"100","less":"true"}') from FF1;
insert into app.payment (booking_id, kind, method, amount_cents, status, provider) select id, 'refund', 'card', pg_temp.credit(id), 'pending', 'airwallex' from FF1;
select pg_temp.chg(id, '{"op":"add","label":"Bed","amount":"100"}') from FF1;
select app.refund_result(y.id, false) from app.payment y where y.booking_id = (select id from FF1) and y.kind = 'refund';
select test.eq('a refund that fails after the price went up again: only what is still above the price goes back', (select pg_temp.credit(id) || ':' || app.stay_over_cents(b) || ':' || (select title from app.todo where ref = 'pricecredit:' || FF1.id and done_at is null) from FF1 join app.booking b using (id)),
  (select '600:600:Refund $6.00 on ' || number || ': the price went down' from app.booking where id = (select id from FF1)));
update app.setting set value = '10000' where key = 'refund_finance_limit_cents';
create temp table AA1 as select pg_temp.paid(7, current_date + 220, 5) as id;
select pg_temp.pay(id, pg_temp.total(id)) from AA1;
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', id, 'amount', (pg_temp.total(id) / 100.0)::text)) from AA1;
select pg_temp.chg(id, '{"op":"add","label":"Bed","amount":"100"}') from AA1;
select test.eq('paid twice and then dearer: the ask that waits follows down', (select (pg_temp.ask(id)).amount_cents || ':' || app.stay_over_cents(b) || ':' || (select count(*) from app.todo where ref = 'refundask:' || (pg_temp.ask(AA1.id)).id and title like '%$572.40%' and done_at is null) from AA1 join app.booking b using (id)), '57240:57240:1');
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', id, 'amount', '72.40')) from AA1;
select test.eq('a small refund sent beside it comes off the ask', (select (pg_temp.ask(id)).amount_cents || ':' || app.stay_over_cents(b) from AA1 join app.booking b using (id)), '50000:50000');
select test.throws('the amount that was on the page before is not approved', $$select pg_temp.yes('Ruth', id, '{"amount_cents":68540}') from AA1$$, 'refund is now \$500.00');
update app.setting set value = '100000000' where key = 'refund_finance_limit_cents';
select test.eq('who changes a price, signs, answers an ask, accepts one, settles or pays a claim locks the stay first, so two of them never block each other',
  (select string_agg(f::text, ', ') from unnest(array['app.offer_sign(text,text,boolean,text,text)', 'app.d_sign_paper(jsonb)', 'app.d_offer_withdraw(jsonb)', 'app.d_stay_ask(jsonb)', 'app.account_ask_accept(text,text,uuid)', 'app.d_claim_settle(jsonb)', 'app.account_claim_pay(text,uuid)', 'app.d_price_change(jsonb)', 'app.d_refund_decide(jsonb)']::regprocedure[]) f
   where coalesce((regexp_match(pg_get_functiondef(f), '([^;]*?)for update'))[1], '') !~ 'from app.booking'), null);

-- ------------------------------------------------ the damage deposit hold (0198) is never owed and never a payment of the stay
create temp table DH as select pg_temp.paid(8, current_date + 1, 3) as id;
create function pg_temp.money(k uuid) returns text language sql as $$ select format('owed %s, balance %s, kept %s, received %s, credit %s, cancel %s', pg_temp.owed(k), pg_temp.bal(k), app.stay_paid_cents(k), app.booking_paid_cents(k), app.stay_over_cents(b), app.cancel_quote(k) ->> 'paid_cents') from app.booking b where id = k $$;
create temp table DM (state text, plain text, open text);
insert into DM select 'none', pg_temp.money(id), null from DH;
select pg_temp.chg(id, '{"op":"add","label":"Bed","amount":"100"}') from DH;
update DM set open = (select pg_temp.money(id) from DH);
create temp table DP as with x as (insert into app.payment (booking_id, kind, method, amount_cents, status) select id, 'deposit_hold', 'card', 50000, 'pending' from DH returning id) select id from x;
insert into DM (state, open) select 'pending', pg_temp.money(id) from DH;
do $$ declare s text; begin foreach s in array array['failed', 'held', 'released', 'expired', 'captured'] loop
  update app.payment set status = s where id = (select id from DP); insert into DM (state, open) select s, pg_temp.money(id) from DH; end loop; end $$;
select test.eq('a deposit hold in any state changes nothing in what is owed, kept, received or given back', (select count(distinct open) || ' of ' || count(*) from DM), '1 of 7');
create temp table DS as select pg_temp.session(id) as s from DH;
select test.eq('with a balance open, the list has the stay alone, at its balance', (select string_agg((e ->> 'kind') || ' ' || (e ->> 'cents'), ',') from DS, jsonb_array_elements(app.account_owed(s)) e), 'stay 11300');
update app.payment set status = 'failed' where id = (select id from DP);
select test.eq('a refused deposit has its own panel and amount: the balance is not in it, and it is not in the balance', (select (app.hold_state(id) ->> 'state') || ' ' || ((app.hold_state(id) ->> 'amount_cents')::integer <> pg_temp.bal(id)) || ' ' || pg_temp.bal(id) from DH), 'needed true 11300');
select test.eq('a goodwill refund keeps no deposit back; an open balance does', (select string_agg(e ->> 'label', ',') from DH, jsonb_array_elements(app.deposit_blockers(id)) e where e ->> 'kind' = 'owed'), '$113.00 is still owed for the stay');
select pg_temp.pay(id, 11300) from DH;
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', id, 'amount', '40')) from DH;
select test.eq('so after both the stay is ready and nothing holds the deposit', (select (select e ->> 'done' from jsonb_array_elements(app.stay_ready(id)) e where e ->> 'key' = 'pay') || ':' || jsonb_array_length(app.deposit_blockers(id)) from DH), 'true:0');

-- ------------------------------------------------ an ask made after the cancellation is a part of its To do, so a smaller refund beside it leaves it whole
create temp table CA as select pg_temp.paid(8, current_date + 160, 5) as id;
select pg_temp.chg(id, '{"op":"add","label":"Off","amount":"200","less":"true"}') from CA;
select pg_temp.door('Pete', 'staff_do', 'stay_cancel', jsonb_build_object('id', id, 'reason', 'Guest asked')) from CA;
update app.setting set value = '10000' where key = 'refund_finance_limit_cents';
create temp table CB as select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', id, 'amount', '585.40')) as j from CA;
select pg_temp.door('Olga', 'staff_do', 'refund', jsonb_build_object('id', id, 'amount', '100')) from CA;
select test.eq('a refund asked after the cancellation stays whole when a smaller one goes out beside it', (select (pg_temp.ask(id)).amount_cents::text from CA), '58540');

update app.setting s set value = k.value from keep k where k.key = s.key and s.value is distinct from k.value;
drop table keep;
