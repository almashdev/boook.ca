select test.suite('supply prices');
insert into app.supply_business (id, slug, name, source, source_id, kinds, style, status, region, town, town_slug)
  select ('00000000-0000-4000-8000-00000000650' || n)::uuid, 'price-place-' || n, 'Price Place ' || n, 'overture', 'price-' || n, '{stay}', 'motel', 'listed', 'NU', case when n < 4 then 'Iqaluit' else 'Arviat' end, case when n < 4 then 'iqaluit' else 'arviat' end from generate_series(1, 5) n;
insert into app.supply_item (business_id, kind, title, price_cents, price_unit, status)
  select ('00000000-0000-4000-8000-00000000650' || n)::uuid, 'stay', 'Price Place ' || n, (array[9000, 12000, 20000, 5000, 99000])[n], 'night', case when n = 5 then 'hidden' else 'live' end from generate_series(1, 5) n;
insert into app.supply_item (business_id, kind, title, price_cents, price_unit) values ('00000000-0000-4000-8000-000000006501', 'stay', 'Weekly place', 50000, 'week');
insert into app.supply_item (business_id, kind, title) values ('00000000-0000-4000-8000-000000006502', 'stay', 'No price');
select test.eq('a town shows its lowest and highest price and how many it is from', app.supply_prices('stay', 'NU', 'iqaluit'), '[{"unit":"night","n":3,"low":9000,"high":20000}]'::jsonb);
select test.eq('a province adds its towns, and a hidden listing never counts', app.supply_prices('stay', 'NU'), '[{"unit":"night","n":4,"low":5000,"high":20000}]'::jsonb);
select test.eq('fewer than three prices show nothing', app.supply_prices('stay', 'NU', 'arviat'), '[]'::jsonb);
select test.eq('another kind has its own prices', app.supply_prices('boat', 'NU'), '[]'::jsonb);
update app.supply_business set status = 'blocked' where source = 'overture' and source_id = 'price-1';
select test.eq('a business that is taken off takes its price with it', app.supply_prices('stay', 'NU', 'iqaluit'), '[]'::jsonb);
select test.ok('only the server may call it', not has_function_privilege('anon', 'app.supply_prices(text, text, text)', 'execute') and not has_function_privilege('authenticated', 'app.supply_prices(text, text, text)', 'execute') and has_function_privilege('service_role', 'app.supply_prices(text, text, text)', 'execute'));
delete from app.supply_business where source = 'overture' and source_id like 'price-%';
