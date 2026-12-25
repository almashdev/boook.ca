-- 0149, the December security pass: a repeated refund or payment counts once, requests at the same moment take turns, and a phone number alone never opens another person's record.
set timezone to 'America/Toronto';
select test.suite('security pass, December 2026');
select test.mk_staff('SpFina', 'finance');
create function pg_temp.fina(name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:SpFina'), 'aal2', 'staff_do', name, p) $$;
insert into app.listing (id, slug, category, title, location_label, price_cents, price_unit, property_type, max_guests, bedrooms) values (test.id('listing:sp1'), 'sp-one', 'property', 'SP One', 'Main', 20000, 'night', 'loft', 4, 1);
insert into app.customer (id, name, email, phone) values (test.id('cust:sp'), 'Known Guest', 'sp.known@example.test', '+16135550171');
insert into app.booking (id, number, customer_id, listing_id, status, check_in, check_out, guests, estimate_cents, total_cents)
  values (test.id('bk:sp'), 'SP-1', test.id('cust:sp'), test.id('listing:sp1'), 'confirmed', current_date + 20, current_date + 22, 2, 40000, 40000);

-- payments and refunds
create function pg_temp.pay(p jsonb) returns jsonb language sql as $$ select pg_temp.fina('payment_manual', p || jsonb_build_object('id', test.id('bk:sp'))) $$;
create function pg_temp.refund(a text) returns jsonb language sql as $$ select pg_temp.fina('refund', jsonb_build_object('id', test.id('bk:sp'), 'amount', a)) $$;
select pg_temp.pay('{"amount":"300","method":"cash"}');
select test.throws('the same payment again at once is refused', $$select pg_temp.pay('{"amount":"300","method":"cash"}')$$, 'just recorded');
select pg_temp.pay('{"amount":"100","method":"cash"}');
select test.eq('another amount is recorded', app.booking_paid_cents(test.id('bk:sp')), 40000);
select pg_temp.refund('10');
select test.throws('the same refund again at once is refused', $$select pg_temp.refund('10')$$, 'just made');
select test.eq('one refund stands', (select count(*) from app.payment where booking_id = test.id('bk:sp') and kind = 'refund'), 1::bigint);
update app.payment set created_at = created_at - interval '2 minutes' where booking_id = test.id('bk:sp');
select pg_temp.refund('10');
select test.eq('a minute later the same amount may be sent again', (select count(*) from app.payment where booking_id = test.id('bk:sp') and kind = 'refund'), 2::bigint);

-- turns: one session cannot make a race, so the lock itself is checked (the races were run over HTTP)
select test.ok(f || ' takes its turn', pg_get_functiondef(f::regprocedure) ~ 'for update')
  from unnest(array['app.refund_do(jsonb)', 'app.d_refund(jsonb)', 'app.d_payment_manual(jsonb)', 'app.payment_start(text)', 'app.d_offer_send(jsonb)']) f;
select test.ok('the prize game takes its turn', pg_get_functiondef('app.game_draw(text,text)'::regprocedure) ~ 'pg_advisory_xact_lock');

-- the phone number of another person
create function pg_temp.form(p jsonb) returns uuid language sql as $$ select (app.capture('{"form":"contact","message":"Hello"}'::jsonb || p) ->> 'customer_id')::uuid $$;
select test.ok('a known guest''s phone with another email: a new customer', pg_temp.form('{"name":"Someone Else","email":"sp.other@example.test","phone":"+16135550171"}') <> test.id('cust:sp'));
select test.eq('and the guest''s record is as it was', (select name || ' ' || email from app.customer where id = test.id('cust:sp')), 'Known Guest sp.known@example.test');
insert into app.customer (id, name, phone) values (test.id('cust:sp2'), 'Caller Only', '+16135550172'), (test.id('cust:sp3'), null, '+16135550173'), (test.id('cust:sp4'), null, '+16135550174');
select test.ok('a caller''s number with another name: a new customer', pg_temp.form('{"name":"Someone Else","email":"sp.other2@example.test","phone":"+16135550172"}') <> test.id('cust:sp2'));
select test.eq('and the caller has no email from it', (select email from app.customer where id = test.id('cust:sp2')), null);
select test.eq('the caller writing in their own name is joined', pg_temp.form('{"name":"caller only","email":"sp.caller@example.test","phone":"+16135550172"}'), test.id('cust:sp2'));
select test.eq('a number with nothing behind it is joined', pg_temp.form('{"name":"New Caller","email":"sp.new@example.test","phone":"+16135550173"}'), test.id('cust:sp3'));
insert into app.booking (id, number, customer_id, listing_id, status, check_in, check_out, guests, estimate_cents) values (test.id('bk:sp4'), 'SP-4', test.id('cust:sp4'), test.id('listing:sp1'), 'requested', current_date + 40, current_date + 42, 2, 40000);
select test.ok('a number with a stay behind it is not', pg_temp.form('{"name":"New Caller","email":"sp.new4@example.test","phone":"+16135550174"}') <> test.id('cust:sp4'));
select test.eq('a missed call still finds the guest by number', (app.capture('{"form":"missed_call","phone":"+16135550171"}') ->> 'customer_id')::uuid, test.id('cust:sp'));
