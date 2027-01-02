-- 0146: the agreement and the notices say a time the way people read it.
select test.suite('agreement times');
select test.eq('afternoon', app.clock_words('16:00'), '4:00 p.m.');
select test.eq('morning', app.clock_words('11:30'), '11:30 a.m.');
select test.eq('noon and midnight', app.clock_words('12:00') || ' ' || app.clock_words('00:00'), '12:00 p.m. 12:00 a.m.');
select test.eq('words stay words', app.clock_words('late morning'), 'late morning');
select test.ok('nothing stays nothing', app.clock_words(null) is null);
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests)
  values ('at-1', 'property', 'Agreement Times', 'Downtown', 'toronto', 10000, 'night', 'condo', 2);
create temp table k as select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'at-1', 'check_in', current_date + 5, 'check_out', current_date + 8, 'guests', 1, 'name', 'Time Guest', 'email', 'times@example.test'), 'visitor-at-00001', 'rk-at-1') ->> 'booking_id')::uuid as id;
update app.booking set in_time_agreed = '13:00' where id = (select id from k);
create temp table t as select app.agreement_text(b, 60000, 50000, app.setting('agreement_version') #>> '{}') as body from app.booking b where id = (select id from k);
select test.ok('the agreement has the time agreed with this guest', (select body like '%1:00 p.m.%' from t), (select left(body, 300) from t));
select test.ok('one guest is one guest', (select body like '%up to 1 guest.%' from t));
select test.ok('no 24 hour time and no double full stop', (select body !~ '\m\d{1,2}:\d{2}\M(?! [ap]\.m\.)' and body !~ 'm\.\.' from t));
select test.ok('only the server may call it', not has_function_privilege('anon', 'app.clock_words(text)', 'execute'));
select test.ok('no notice writes a day with a leading zero', not exists (select from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prosrc like '%notice_add(%' and p.prosrc ~ 'Mon(th)? DD'));

-- the management agreement without price limits (app.money of nothing is $0.00)
insert into app.staff (id, name, email, role) values (gen_random_uuid(), 'Sam Sales', 'sam.sales@example.test', 'sales');
insert into app.customer (kind, name, email) values ('owner', 'Olive Owner', 'olive.at@example.test');
insert into app.owner (customer_id) select id from app.customer where email = 'olive.at@example.test';
do $$ begin perform app.door((select id from app.staff where email = 'sam.sales@example.test'), 'aal2', 'staff_do', 'agreement_send', jsonb_build_object('owner_id', (select o.id from app.owner o join app.customer c on c.id = o.customer_id where c.email = 'olive.at@example.test'))); end $$;
create temp table m as select a.document as body from app.party_agreement a join app.owner o on o.id = a.owner_id join app.customer c on c.id = o.customer_id where c.email = 'olive.at@example.test';
select test.ok('no limit is never written as $0.00', (select body not like '%$0.00%' and body like '%never set below the lowest price the owner sets in the owner account or above the highest price the owner sets there%' from m), (select left(body, 900) from m));
select test.ok('all properties reads as a sentence', (select body like '%(the owner) for every property the owner lists with BOOOK%' from m));

-- 0271: a second agreement in place of one not signed yet says so, two equal notices read as a fault
do $$ begin perform app.door((select id from app.staff where email = 'sam.sales@example.test'), 'aal2', 'staff_do', 'agreement_send', jsonb_build_object('owner_id', (select o.id from app.owner o join app.customer c on c.id = o.customer_id where c.email = 'olive.at@example.test'))); end $$;
select test.eq('the second one is an update', (select string_agg(n.title, ' | ' order by a.status desc) from app.party_agreement a join app.owner o on o.id = a.owner_id join app.customer c on c.id = o.customer_id join app.notice n on n.once_key = 'agreement:' || a.id where c.email = 'olive.at@example.test'), 'Your management agreement is ready to sign | Your updated management agreement is ready to sign');
