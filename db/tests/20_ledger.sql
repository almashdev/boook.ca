-- The books (0043): every money event posts once, balanced, on the business's own day.
set timezone to 'America/Toronto';
select test.suite('ledger');
select test.mk_staff('Flo', 'finance');
select test.mk_staff('Sal', 'sales');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('ledger-flat', 'property', 'Ledger Flat', 'Downtown', 'toronto', 10000, 'night', 'condo', 2);
create temp table lb as select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'ledger-flat', 'check_in', current_date + 500, 'check_out', current_date + 502, 'guests', 1, 'name', 'Lee Ledger', 'email', 'lee.ledger@example.test')) ->> 'booking_id')::uuid as id;
update app.booking set total_cents = 22600, signed_at = now(), paid_at = now() where id = (select id from lb);
-- an evening payment (23:30 Toronto is already the next day in UTC)
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'stay', 'card', 22600, 'succeeded', 'fake', ((now() at time zone 'America/Toronto')::date + time '23:30') at time zone 'America/Toronto' - interval '1 day' from lb;
create temp table sw as select app.ledger_sweep(500) as j;
select test.ok('the sweep posts the payment', (select (j ->> 'posted')::integer >= 1 from sw));
select test.eq('on its Toronto day', (select posted_on from app.journal where source_key = 'pay:' || (select id from app.payment where booking_id = (select id from lb) and kind = 'stay')), (now() at time zone 'America/Toronto')::date - 1);
select test.ok('cash in, card fee, revenue', (select bool_or(account_code = '1000' and debit_cents between 21000 and 22600) and bool_or(account_code = '5000') and bool_or(account_code = '4000' and credit_cents > 0) from app.journal_line l join app.journal j on j.id = l.journal_id where j.source_key like 'pay:%' and j.ref = (select number from app.booking where id = (select id from lb))));
select test.eq('posting again changes nothing', (select (app.ledger_sweep(500) ->> 'posted')::integer), 0);
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'refund', 'card', 2600, 'succeeded', 'fake', now() from lb;
select app.ledger_sweep(500);
select test.ok('a refund gives back in proportion, revenue as refunded fees', exists (select from app.journal_line l join app.journal j on j.id = l.journal_id where j.source_key like 'refund:%' and l.account_code = '4900' and l.debit_cents > 0));
select test.eq('the books balance', (select sum(debit_cents) - sum(credit_cents) from app.journal_line), 0::numeric);
select test.ok('Finance reads the trial balance', pg_temp.door('Flo', 'staff_read', 'accounting', '{"view":"tb"}') ? 'view');
select test.throws('Sales cannot read the books', $$select pg_temp.door('Sal', 'staff_read', 'accounting', '{"view":"tb"}')$$, 'role');
select test.throws('entries are never changed', $$update app.journal set memo = 'x'$$, 'cannot be changed');
select test.ok('a manual entry posts balanced', (pg_temp.door('Flo', 'staff_do', 'ledger_entry', '{"memo":"Bank fee","account_1":"5900","debit_1":"5.00","account_2":"1010","credit_2":"5.00"}') ->> 'ok')::boolean);
