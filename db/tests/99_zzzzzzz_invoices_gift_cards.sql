-- 0280 (almash REQ-150): an invoice to any person or company, and gift cards. Every cent, no double use, refunds by people.
set timezone to 'America/Toronto';
select test.suite('invoices and gift cards');
create temp table keep_ig as select key, value from app.setting;
select test.mk_staff('Ines', 'finance');
select test.mk_staff('Saul', 'sales');
create function pg_temp.does(p_name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:Ines'), 'aal2', 'staff_do', p_name, p) $$;
create function pg_temp.sees() returns jsonb language sql as $$ select app.door(test.id('staff:Ines'), 'aal2', 'staff_read', 'invoices', '{}') $$;
create function pg_temp.stay(n integer, p_cents integer) returns uuid language plpgsql as $$
declare v uuid; l uuid;
begin
  insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('ig-' || n, 'property', 'Gift Place ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2) returning id into l;
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'ig-' || n, 'check_in', current_date + 30, 'check_out', current_date + 33, 'guests', 1, 'name', 'Gift Guest ' || n, 'email', 'ig' || n || '@example.test'), 'visitor-ig-000' || n, 'rk-ig-' || n) ->> 'booking_id')::uuid;
  insert into app.offer (booking_id, quote, total_cents, deposit_cents, expires_at, status, accepted_at) values (v, jsonb_build_object('lines', '[]'::jsonb, 'nights', 3, 'nights_cents', p_cents, 'total_cents', p_cents), p_cents, 0, now() + interval '2 days', 'accepted', now());
  update app.booking set status = 'accepted', signed_at = now(), total_cents = p_cents where id = v;
  return v;
end $$;
create function pg_temp.tok(k uuid) returns text language sql as $$ select token from app.offer where booking_id = k and status = 'accepted' $$;

-- an invoice
select test.throws('Sales does not write invoices', $$ select app.door(test.id('staff:Saul'), 'aal2', 'staff_do', 'invoice_save', '{"to_name": "Ada Lane", "email": "ada@example.test", "item1": "Work", "amount1": "10"}') $$, 'Your role does not allow this.');
select test.throws('a line needs an amount', $$ select pg_temp.does('invoice_save', '{"to_name": "Ada Lane", "email": "ada@example.test", "item1": "Work"}') $$, 'Line 1 needs words and an amount above zero.');
create temp table v as select (pg_temp.does('invoice_save', '{"to_name": "Ada Lane", "company": "Lane Events", "email": "Ada@example.test", "item1": "Photo day", "amount1": "1,000.10", "item2": "Travel", "amount2": "50.05", "tax_pct": "13"}') ->> 'id')::uuid as id;
select test.eq('tax to the cent', (select i.subtotal_cents || ' ' || i.tax_cents || ' ' || i.total_cents from app.invoice i join v using (id)), '105015 13652 118667');
select test.ok('a draft has no page', (select app.invoice_view(i.token) is null from app.invoice i join v using (id)));
select pg_temp.does('invoice_send', jsonb_build_object('id', id)) from v;
select test.ok('sent: one email with the link to the page', (select count(*) = 1 from app.money_mail m, app.invoice i join v using (id) where m.code = 'invoice_sent' and m.to_email = 'ada@example.test' and m.data ->> 'url' = '/invoice/' || i.token));
select test.throws('a sent invoice keeps its amounts', format($$ select pg_temp.does('invoice_save', '{"id": "%s", "to_name": "Ada Lane", "email": "ada@example.test", "item1": "Work", "amount1": "1"}') $$, id), 'An invoice that is sent keeps its amounts. Void it and write a new one.') from v;
select app.invoice_said(i.token), app.invoice_said(i.token) from app.invoice i join v using (id);
select test.eq('"I sent it" is one To do of Finance that opens the invoice', (select count(*)::int from app.todo t, v where t.ref like 'invsaid:' || v.id || ':%' and t.role = 'finance' and t.url = '/staff/invoices?on=' || v.id and t.done_at is null), 1);
select test.throws('never more than is open', format($$ select pg_temp.does('invoice_pay', '{"id": "%s", "amount": "1186.68", "method": "cash"}') $$, id), 'Only $1,186.67 is open on this invoice.') from v;
select pg_temp.does('invoice_pay', jsonb_build_object('id', id, 'amount', '186.67', 'method', 'cash')) from v;
select test.throws('the same amount twice in a minute', format($$ select pg_temp.does('invoice_pay', '{"id": "%s", "amount": "186.67", "method": "cash"}') $$, id), 'A payment of $186.67 was just recorded here. If the same amount came twice, wait one minute.') from v;
-- the rest comes by e-Transfer with the number in the message: a person records it, also when the site records stays by itself
update app.bank_receipt_setting set by_itself = true;
select test.eq('it waits for a person', app.bank_receipt_take(jsonb_build_object('ref', 'ig-1', 'amount_cents', 100000, 'sender_name', 'Ada Lane', 'memo', (select number from app.invoice i join v using (id)), 'bank_reference', 'IGBANK01', 'sent_at', now(), 'verified', true, 'deposited', true)), 'new');
update app.bank_receipt_setting set by_itself = false;
select pg_temp.does('bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = 'ig-1'), 'do', 'record', 'item', 'invoice:' || id)) from v;
select test.eq('paid in full, its To do closed', (select i.status || ' ' || app.invoice_open_cents(i) || ' ' || (select count(*) from app.todo t where t.ref like 'invsaid:' || i.id || ':%' and t.done_at is null) from app.invoice i join v using (id)), 'paid 0 0');
select test.eq('a receipt for each payment', (select count(*)::int from app.money_mail where code = 'invoice_receipt'), 2);
select test.ok('stays and invoices keep to their own receipts', not exists (select from jsonb_array_elements(app.bank_receipt_mails()) x join app.bank_receipt r on r.id::text = x ->> 'receipt' where r.ref = 'ig-1'));
select pg_temp.does('invoice_refund', jsonb_build_object('id', id, 'amount', '100', 'note', 'A day less')) from v;
select test.throws('no more goes back than came in', format($$ select pg_temp.does('invoice_refund', '{"id": "%s", "amount": "1086.68", "note": "All of it"}') $$, id), 'Only $1,086.67 was received on this invoice.') from v;
select test.throws('money was received: no void', format($$ select pg_temp.does('invoice_void', '{"id": "%s"}') $$, id), 'Only an invoice that is not paid can be voided.') from v;

-- a late one
create temp table w as select (pg_temp.does('invoice_save', '{"to_name": "Bo Hart", "email": "bo@example.test", "item1": "Key", "amount1": "20"}') ->> 'id')::uuid as id;
select pg_temp.does('invoice_send', jsonb_build_object('id', id)) from w;
update app.invoice set due_on = current_date - 2 from w where app.invoice.id = w.id;
select test.eq('reminders are off: nobody is written to', app.invoice_rounds(), 0);
select test.ok('Finance has the To do, and sees who would get one', exists (select from app.todo t, w where t.ref = 'invlate:' || w.id and t.url = '/staff/invoices?on=' || w.id) and (pg_temp.sees() ->> 'would_remind')::int = 1);
select pg_temp.does('invoice_void', jsonb_build_object('id', id)) from w;
select test.ok('voided: nothing is open and its To do is closed', (select app.invoice_open_cents(i) = 0 and (select done_at is not null from app.todo where ref = 'invlate:' || i.id) from app.invoice i join w using (id)));

-- a gift card
select test.throws('off at first', $$ select app.gift_order('{"amount": "300", "name": "Cleo Marsh", "email": "cleo@example.test"}', 'k') $$, 'Gift cards are not for sale right now.');
update app.setting set value = '{"on": true, "min_cents": 2500, "max_cents": 100000}' where key = 'gift_cards';
select test.throws('inside the amounts', $$ select app.gift_order('{"amount": "1000.01", "name": "Cleo Marsh", "email": "cleo@example.test"}', 'k') $$, 'Pick an amount from $25.00 to $1,000.00.');
create temp table g as select app.gift_order('{"amount": "300", "name": "Cleo Marsh", "email": "cleo@example.test", "to_name": "Dara Moss", "to_email": "dara@example.test", "message": "Enjoy"}', 'k') ->> 'token' as token;
create temp table gc as select c.id, c.code, c.invoice_id from app.gift_card c join app.invoice i on i.id = c.invoice_id join g on g.token = i.token;
create temp table s as select pg_temp.stay(1, 25000) as a, pg_temp.stay(2, 20000) as b;
select test.ok('the code has 12 letters nobody mixes up', (select code ~ '^GIFT-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$' from gc));
select test.eq('not paid yet: the code does not work', (select app.gift_use(pg_temp.tok(a), code, 'x') ->> 'error' from s, gc), 'That code does not work. Check it again, or reply to our email.');
select test.eq('and nobody has the code', (select count(*)::int from app.money_mail where code = 'gift_card'), 0);
select pg_temp.does('invoice_pay', jsonb_build_object('id', invoice_id, 'amount', '300', 'method', 'etransfer')) from gc;
select test.ok('paid: the card works and its email goes to the person it is for', (select c.status = 'active' and c.balance_cents = 30000 and exists (select from app.money_mail where code = 'gift_card' and to_email = 'dara@example.test' and data -> 'facts' @> to_jsonb(array[array['Code', c.code]])) from app.gift_card c join gc using (id)));
select test.ok('staff see the last four letters only', (select pg_temp.sees()::text not like '%' || code || '%' and pg_temp.sees()::text like '%"last4": "' || right(code, 4) || '"%' from gc));
select test.eq('a stay paid with it', (select (r ->> 'amount') || ' ' || (r ->> 'left') || ' ' || (r ->> 'confirmed') from (select app.gift_use(pg_temp.tok(a), lower(replace(code, '-', ' ')), 'x') as r from s, gc) z), '$250.00 $50.00 true');
select test.eq('the stay is paid, never twice', (select app.gift_use(pg_temp.tok(a), code, 'x') ->> 'error' from s, gc), 'Nothing is open on this stay.');
select test.eq('the next stay gets what is left, not more', (select (r ->> 'amount') || ' ' || (r ->> 'left') from (select app.gift_use(pg_temp.tok(b), code, 'x') as r from s, gc) z), '$50.00 $0.00');
select test.eq('and the rest stays open', (select app.booking_balance_cents(b) from s), 15000);
select test.eq('an empty card pays nothing', (select app.gift_use(pg_temp.tok(b), code, 'x') ->> 'error' from s, gc), 'This gift card is used up.');
select test.throws('the table itself refuses a balance below zero', $$ update app.gift_card set balance_cents = balance_cents - 1 where id in (select id from gc) $$);
select test.throws('what was used is not refunded on the card', format($$ select pg_temp.does('invoice_refund', '{"id": "%s", "amount": "1", "note": "Changed mind"}') $$, invoice_id), 'Only $0.00 is left on this gift card. What was used on a stay goes back through the stay.') from gc;
select pg_temp.does('refund', jsonb_build_object('id', a, 'amount', '100', 'note', 'One night less')) from s;
select test.eq('a refund of that stay goes back on the card', (select c.balance_cents from app.gift_card c join gc using (id)), 10000);
select test.eq('every move is written down', (select sum(case what when 'paid_in' then amount_cents when 'back' then amount_cents else -amount_cents end)::int from app.gift_move m join gc on gc.id = m.card_id), 10000);
-- the books and the reports
do $$ begin for n in 1 .. 3 loop perform app.ledger_sweep(); end loop; end $$;
select test.eq('the books hold what is left on gift cards', (select sum(l.credit_cents - l.debit_cents)::int from app.journal_line l where l.account_code = '2300'), 10000);
select test.eq('and the invoice without its tax, and the tax', (select string_agg(a || ' ' || c, ', ' order by a) from (select l.account_code a, sum(l.credit_cents - l.debit_cents)::int c from app.journal j join app.journal_line l on l.journal_id = j.id join app.invoice i on i.number = j.ref join v on v.id = i.id where l.account_code <> '1010' group by 1) z), '2100 12502, 4300 96165');
select test.ok('a gift card used on a stay is not money that came in again', not exists (select from app.cash_moved where method = 'gift') and (select count(*) from app.payment where method = 'gift') = 3 and exists (select from app.cash_moved where amount_cents = 18667 and method = 'cash'));

-- a payment written down by mistake
create temp table g2t as select app.gift_order('{"amount": "40", "name": "Cleo Marsh", "email": "cleo@example.test"}', 'k') ->> 'token' as token;
create temp table g2 as select c.id, c.invoice_id from g2t z join app.invoice i on i.token = z.token join app.gift_card c on c.invoice_id = i.id;
select pg_temp.does('invoice_pay', jsonb_build_object('id', invoice_id, 'amount', '40', 'method', 'cash')) from g2;
select pg_temp.does('invoice_refund', jsonb_build_object('id', invoice_id, 'amount', '40', 'note', 'Typed on the wrong one', 'mistake', 'true')) from g2;
select test.eq('the card stops and the invoice is open again', (select c.status || ' ' || c.balance_cents || ' ' || i.status || ' ' || app.invoice_open_cents(i) from app.gift_card c join g2 using (id) join app.invoice i on i.id = c.invoice_id), 'waiting 0 sent 4000');

-- the same card twice on one stay: each use goes back by itself
create temp table g3t as select app.gift_order('{"amount": "500", "name": "Cleo Marsh", "email": "cleo3@example.test"}', 'k') ->> 'token' as token;
create temp table g3 as select z.token, c.id, c.code, c.invoice_id from g3t z join app.invoice i on i.token = z.token join app.gift_card c on c.invoice_id = i.id;
select pg_temp.does('invoice_pay', jsonb_build_object('id', invoice_id, 'amount', '500', 'method', 'cash')) from g3;
create temp table s3 as select pg_temp.stay(3, 30000) as c;
select app.gift_use(pg_temp.tok(c), code, 'y') from s3, g3;
update app.booking set total_cents = 40000 from s3 where id = c; update app.offer set total_cents = 40000 from s3 where booking_id = c;
select app.gift_use(pg_temp.tok(c), code, 'y') from s3, g3;
select pg_temp.does('refund', jsonb_build_object('id', c, 'amount', '300', 'note', 'First use')) from s3;
select pg_temp.does('refund', jsonb_build_object('id', c, 'amount', '100', 'note', 'Second use')) from s3;
select test.eq('both are back on the card, to the cent', (select g.balance_cents || ' ' || app.booking_paid_cents(c) from s3, app.gift_card g join g3 using (id)), '50000 0');

-- refunded before its email goes out
create temp table g4t as select app.gift_order(jsonb_build_object('amount', '50', 'name', 'Cleo Marsh', 'email', 'cleo4@example.test', 'to_name', 'Dara Moss', 'to_email', 'dara4@example.test', 'send_on', current_date + 5), 'k') ->> 'token' as token;
create temp table g4 as select c.id, c.invoice_id from g4t z join app.invoice i on i.token = z.token join app.gift_card c on c.invoice_id = i.id;
select pg_temp.does('invoice_pay', jsonb_build_object('id', invoice_id, 'amount', '50', 'method', 'cash')) from g4;
select pg_temp.does('invoice_refund', jsonb_build_object('id', invoice_id, 'amount', '20', 'note', 'Too much')) from g4;
select test.eq('part of it back: the email says what is left, on the same day', (select count(*) || ' ' || min(data ->> 'title') || ' ' || min((send_after at time zone 'America/Toronto')::date - current_date) from app.money_mail, g4 where once = 'gift:' || g4.id), '1 Cleo Marsh sent you a BOOOK gift card of $30.00 5');
select pg_temp.does('invoice_refund', jsonb_build_object('id', invoice_id, 'amount', '30', 'note', 'The rest too')) from g4;
select test.eq('all of it back: no email', (select count(*)::int from app.money_mail, g4 where once = 'gift:' || g4.id), 0);
select test.throws('and no code to send again', format($$ select pg_temp.does('gift_resend', '{"id": "%s"}') $$, invoice_id), 'Nothing is left on this gift card, so there is no code to send.') from g4;
-- the tax return
select test.eq('invoices are in the sales line of the GST/HST return', (select cra_line from app.ledger_account where code = '4300'), '101');
update app.setting s set value = k.value from keep_ig k where k.key = s.key and s.value is distinct from k.value;
