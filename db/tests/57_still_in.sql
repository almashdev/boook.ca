-- REQ-112 (reference platform REQ-1268): a place whose guest is still in past check-out is not free on any later night until the guest is checked out.
select test.suite('still in');
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Toronto')::date + n $$;
create function pg_temp.clash(a integer, b integer) returns integer language sql as $$ select jsonb_array_length(app.date_conflicts(test.id('listing:si'), pg_temp.d(a), pg_temp.d(b), test.id('book:si2'))) $$;
select test.mk_staff('si_adm', 'admin');
insert into app.customer (id, name, email) values (test.id('cust:si1'), 'Stay Late', 'si-one@example.test'), (test.id('cust:si2'), 'Nia Next', 'si-two@example.test');
insert into app.listing (id, slug, category, property_type, title, location_label, price_cents, price_unit, description) values
  (test.id('listing:si'), 'si-still-in-loft', 'property', 'condo', 'Still in loft', 'Queen West', 15000, 'night', repeat('A bright loft near the park. ', 4));
insert into app.booking (id, listing_id, customer_id, status, check_in, check_out) values
  (test.id('book:si1'), test.id('listing:si'), test.id('cust:si1'), 'checked_in', pg_temp.d(-4), pg_temp.d(-1)),
  (test.id('book:si2'), test.id('listing:si'), test.id('cust:si2'), 'requested', pg_temp.d(7), pg_temp.d(9));
select test.ok('nights next week clash while the guest is still in', pg_temp.clash(7, 9) > 0);
select test.throws('no offer goes out for them', format($$select app.door(%L, 'aal2', 'staff_do', 'offer_send', %L)$$, test.id('staff:si_adm'), jsonb_build_object('id', test.id('book:si2'))), 'clash');
select test.eq('the public calendar shows tonight as taken', app.stay_until(k), pg_temp.d(1)) from app.booking k where k.id = test.id('book:si1');
select test.ok('and the listing page reads it', app.listing_page('si-still-in-loft')::text like '%' || pg_temp.d(1) || '%');
update app.booking set check_out = pg_temp.d(0) where id = test.id('book:si1');
select test.eq('a guest leaving today clashes with nothing later', pg_temp.clash(7, 9), 0);
update app.booking set check_out = pg_temp.d(-1), status = 'checked_out' where id = test.id('book:si1');
select test.eq('checked out, the nights are free', pg_temp.clash(7, 9), 0);
select test.eq('and its calendar ends on its own day', app.stay_until(k), pg_temp.d(-1)) from app.booking k where k.id = test.id('book:si1');
