-- 0098: the staff search, the occupancy strip and the crew's own pages.
select test.suite('staff search');
create function pg_temp.d(n integer) returns date language sql as $$ select (now() at time zone 'America/Toronto')::date + n $$;
create function pg_temp.find(who text, q text) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', 'staff_read', 'search', jsonb_build_object('q', q)) $$;
select test.mk_staff('ss_adm', 'admin'), test.mk_staff('ss_sal', 'sales'), test.mk_staff('ss_sal2', 'sales'), test.mk_staff('ss_fin', 'finance'), test.mk_staff('ss_crew', 'crew');
insert into app.customer (id, name, email, phone) values (test.id('cust:ss1'), 'Quilla Search', 'quilla@example.test', '+14165550177'), (test.id('cust:ss2'), 'Odo Landlord', 'odo@example.test', '+14165550188');
insert into app.owner (id, customer_id, status, company) values (test.id('owner:ss'), test.id('cust:ss2'), 'active', 'Landlord Holdings');
insert into app.listing (id, slug, category, property_type, title, location_label, price_cents, price_unit, description, status, owner_id) values
  (test.id('listing:ss1'), 'ss-zephyr-loft', 'property', 'condo', 'Zephyr loft', 'Queen West', 15000, 'night', repeat('A bright loft near the park. ', 4), 'live', test.id('owner:ss')),
  (test.id('listing:ss2'), 'ss-zephyr-suite', 'property', 'condo', 'Zephyr suite', 'Queen West', 15000, 'night', repeat('A bright suite near the park. ', 4), 'live', null);
insert into app.booking (id, listing_id, customer_id, status, check_in, check_out) values
  (test.id('book:ss1'), test.id('listing:ss1'), test.id('cust:ss1'), 'confirmed', pg_temp.d(0), pg_temp.d(3));
insert into app.lead (id, name, email, phone, source, status, owner_id) values
  (test.id('lead:ss1'), 'Quilla Search', 'quilla@example.test', '+14165550177', 'contact', 'contacted', test.id('staff:ss_sal2'));
select test.eq('a stay is found by its number', pg_temp.find('ss_fin', (select lower(number) from app.booking where id = test.id('book:ss1'))) #>> '{stays,0,id}', test.id('book:ss1')::text);
select test.eq('a guest is found by name, with the stay to open', pg_temp.find('ss_fin', 'quilla') #>> '{guests,0,stay_id}', test.id('book:ss1')::text);
select test.eq('a guest is found by email', jsonb_array_length(pg_temp.find('ss_fin', 'QUILLA@example.test') -> 'guests'), 1);
select test.eq('and by the whole phone number however it is typed', jsonb_array_length(pg_temp.find('ss_fin', '1 (416) 555-0177') -> 'guests'), 1);
select test.eq('and by its last 4 digits', jsonb_array_length(pg_temp.find('ss_fin', '0177') -> 'guests'), 1);
select test.eq('a few digits in the middle find nobody', jsonb_array_length(pg_temp.find('ss_sal', '65550') -> 'guests'), 0);
select test.ok('no result carries a whole phone number or an email', pg_temp.find('ss_adm', 'quilla')::text !~ '4165550177|example\.test');
select test.eq('an owner is found by company', pg_temp.find('ss_sal', 'landlord hold') #>> '{owners,0,id}', test.id('owner:ss')::text);
select test.eq('Admin opens a place in Listings', pg_temp.find('ss_adm', 'zephyr loft') #>> '{places,0,url}', '/admin/listings/' || test.id('listing:ss1'));
select test.eq('everyone else opens it on the calendar', pg_temp.find('ss_sal', 'zephyr loft') #>> '{places,0,url}', '/staff/calendar?listing=' || test.id('listing:ss1'));
select test.eq('Sales do not find a colleague''s lead', jsonb_array_length(pg_temp.find('ss_sal', 'quilla') -> 'leads'), 0);
select test.eq('its owner does', jsonb_array_length(pg_temp.find('ss_sal2', 'quilla') -> 'leads'), 1);
select test.eq('one letter finds nothing', jsonb_array_length(pg_temp.find('ss_adm', 'q') -> 'guests'), 0);
select test.eq('a percent sign is a plain letter, not a wildcard', jsonb_array_length(pg_temp.find('ss_adm', '%%') -> 'stays'), 0);
select test.throws('the crew has no search', $$select pg_temp.find('ss_crew', 'quilla')$$, 'does not allow');

select test.ok('the strip lists today''s arrival', app.door(test.id('staff:ss_sal'), 'aal2', 'staff_read', 'occupancy') -> 'arrivals' @> jsonb_build_array(jsonb_build_object('id', test.id('book:ss1'))));
select test.ok('its place is not free tonight and the other one is', (select not (o -> 'free' @> jsonb_build_array(jsonb_build_object('id', test.id('listing:ss1')))) and o -> 'free' @> jsonb_build_array(jsonb_build_object('id', test.id('listing:ss2')))
  from app.door(test.id('staff:ss_sal'), 'aal2', 'staff_read', 'occupancy') o));
update app.booking set status = 'checked_in' where id = test.id('book:ss1');
select test.ok('checked in, the guest is in the house', app.door(test.id('staff:ss_sal'), 'aal2', 'staff_read', 'occupancy') -> 'in_house' @> jsonb_build_array(jsonb_build_object('id', test.id('book:ss1'))));

-- the crew's menu: every page in it opens
select test.lives('the crew opens Check-ins', format($$select app.door(%L, 'aal2', 'staff_read', 'checkin_queue')$$, test.id('staff:ss_crew')));
select test.lives('the crew opens a visit', format($$select app.door(%L, 'aal2', 'staff_read', 'checkin_visit', '{"id":"%s"}')$$, test.id('staff:ss_crew'), gen_random_uuid()));
select test.throws('the crew reaches the check-in actions, which answer in their own words', format($$select app.door(%L, 'aal2', 'staff_do', 'checkin', '{"op":"skip","id":"%s"}')$$, test.id('staff:ss_crew'), gen_random_uuid()), 'not found');
select test.lives('the crew opens My pay', format($$select app.door(%L, 'aal2', 'staff_read', 'my_pay')$$, test.id('staff:ss_crew')));
select test.throws('the crew still cannot open payroll', format($$select app.door(%L, 'aal2', 'staff_read', 'payroll')$$, test.id('staff:ss_crew')), 'does not allow');
select test.throws('nor change the check-in settings', format($$select app.door(%L, 'aal2', 'admin_do', 'checkin_settings', '{}')$$, test.id('staff:ss_crew')), 'administrators');
