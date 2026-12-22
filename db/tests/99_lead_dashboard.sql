-- The leads dashboard (REQ-112): every lead, request and win of the range counted once, with its money; Sales see their own leads and the
-- open pool, as in the leads list; a role that does not work leads or money is refused.
select test.suite('lead dashboard');
select test.mk_staff('ld_a', 'sales');
select test.mk_staff('ld_b', 'sales');
select test.mk_staff('ld_adm', 'admin');
select test.mk_staff('ld_ops', 'operations');
create temp table ld_before as select app.door(test.id('staff:ld_a'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as sales, app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as adm;
insert into app.customer (id, name, email) values (test.id('ld:cust'), 'Dana Dash', 'ld-dana@example.test');
insert into app.listing (id, slug, category, property_type, title, location_label, price_cents, price_unit, description) values
  (test.id('ld:place'), 'ld-dash-loft', 'property', 'condo', 'Dash loft', 'Queen West', 15000, 'night', repeat('A bright loft near the park. ', 4));
insert into app.booking (id, listing_id, customer_id, status, check_in, check_out, total_cents, paid_at) values (test.id('ld:book'), test.id('ld:place'), test.id('ld:cust'), 'confirmed', (now() at time zone 'America/Toronto')::date + 5, (now() at time zone 'America/Toronto')::date + 8, 45000, now());
insert into app.lead (form, name, email, owner_id, booking_id) values ('stay_request', 'Dana Dash', 'ld-dana@example.test', test.id('staff:ld_a'), test.id('ld:book')), ('contact', 'Hal Held', 'ld-hal@example.test', test.id('staff:ld_b'), null);
create temp table ld_after as select app.door(test.id('staff:ld_a'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as sales, app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as adm;
create function pg_temp.up(p_who text, p_key text) returns bigint language sql as $$
  select case p_who when 'sales' then (a.sales #>> array['totals', p_key])::bigint - (b.sales #>> array['totals', p_key])::bigint else (a.adm #>> array['totals', p_key])::bigint - (b.adm #>> array['totals', p_key])::bigint end from ld_after a, ld_before b $$;
select test.eq('Sales count their own lead, not the one a colleague holds', pg_temp.up('sales', 'captured'), 1::bigint);
select test.eq('an Admin counts both leads', pg_temp.up('adm', 'captured'), 2::bigint);
select test.eq('the stay counts as one request', pg_temp.up('adm', 'requested'), 1::bigint);
select test.eq('and as one paid booking', pg_temp.up('adm', 'booked'), 1::bigint);
select test.eq('with its money', pg_temp.up('adm', 'revenue_cents'), 45000::bigint);
select test.ok('the source is named in words', exists (select 1 from ld_after, jsonb_array_elements(adm -> 'sources') x where x ->> 'label' = 'Stay requests'));
select test.eq('30 days has a bar a day', jsonb_array_length(app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"30"}') -> 'series'), 30);
select test.ok('all time adds up to at least today', (app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"all"}') #>> '{totals,captured}')::bigint >= (select (adm #>> '{totals,captured}')::bigint from ld_after));
select test.throws('Operations cannot open it', $$select app.door(test.id('staff:ld_ops'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}')$$, 'This is for');
