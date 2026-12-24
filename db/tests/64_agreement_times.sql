-- 0104: the agreement and the notices say a time the way people read it.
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
create temp table t as select app.agreement_text(b, 60000, 50000) as body from app.booking b where id = (select id from k);
select test.ok('the agreement has the time agreed with this guest', (select body like '%1:00 p.m.%' from t), (select left(body, 300) from t));
select test.ok('one guest is one guest', (select body like '%up to 1 guest.%' from t));
select test.ok('no 24 hour time and no double full stop', (select body !~ '\m\d{1,2}:\d{2}\M(?! [ap]\.m\.)' and body !~ 'm\.\.' from t));
select test.ok('only the server may call it', not has_function_privilege('anon', 'app.clock_words(text)', 'execute'));
select test.ok('no notice writes a day with a leading zero', not exists (select from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prosrc like '%notice_add(%' and p.prosrc ~ 'Mon(th)? DD'));
