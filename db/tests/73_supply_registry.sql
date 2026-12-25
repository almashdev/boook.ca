select test.suite('supply registry');
create function pg_temp.reg(p_id text, p_name text, p jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', 'qc-' || p_id, 'name', p_name, 'kind', 'stay', 'style', 'vacation_rental', 'region', 'QC', 'town', 'Saint-Registre', 'lat', 46.123456, 'lng', -74.654321, 'website', 'https://' || p_id || '.example.test/', 'phone', null, 'listed', true, 'ask', false,
    'facts', '{"max_people":8,"year_round":true}'::jsonb, 'offers', '["pets"]'::jsonb) || p $$;
create function pg_temp.take(p_mark text, variadic p_rows jsonb[]) returns jsonb language sql as $$ select app.supply_registry_import(jsonb_build_object('release', p_mark, 'rows', to_jsonb(p_rows))) $$;
create function pg_temp.map(p_id text, p_name text, p_listed boolean, p_site text default null) returns jsonb language sql as $$
  select app.supply_import(jsonb_build_object('release', 'm1', 'rows', jsonb_build_array(jsonb_build_object('id', p_id, 'name', p_name, 'kinds', '["stay"]'::jsonb, 'style', 'inn', 'listed', p_listed, 'ask', false, 'town', 'Saint-Registre', 'region', 'QC', 'lat', 46.13, 'lng', -74.66, 'website', coalesce(p_site, 'https://' || p_id || '.example.test/'), 'phone', '+15555550102')))) $$;
create function pg_temp.st(p_id text) returns text language sql as $$ select status from app.supply_business where registry_id = 'qc-' || p_id $$;
select pg_temp.map('regmap', 'Auberge du Registre', false);
select pg_temp.map('regoff', 'Gîte Bloqué', true);
update app.supply_business set status = 'blocked' where source_id = 'regoff';
select test.eq('new ones come in, known ones join', pg_temp.take('a', pg_temp.reg('one', 'Chalet Un'), pg_temp.reg('two', 'Chalet Deux', '{"website":"https://one.example.test/deux"}'), pg_temp.reg('inn', 'AUBERGE DU REGISTRE'), pg_temp.reg('off', 'Gîte Bloqué'),
  pg_temp.reg('kayak', 'Kayak Registre', '{"kind":"boat","style":"paddle_rental","listed":false,"ask":true,"facts":{},"offers":[]}'), pg_temp.reg('car', 'Autos', '{"kind":"car"}')), '{"new":3,"joined":2,"same":0,"skipped":1}'::jsonb);
select test.eq('two homes with their own pages on one website stay two', (select count(*)::integer from app.supply_business where app.supply_host(website) = 'one.example.test'), 2);
select test.eq('the registry proves a page that the map was not sure of', pg_temp.st('inn'), 'listed');
select test.eq('what staff hid stays hidden', pg_temp.st('off'), 'blocked');
select test.eq('a paddle place waits for the proof of its own website', pg_temp.st('kayak'), 'held');
select test.ok('the page has the facts and says where they come from', app.supply_page('chalet-un-saint-registre') @> '{"from_map":true,"registry":true,"rich":true,"offers":["pets"],"facts":{"max_people":8,"year_round":true},"lat":46.12,"lng":-74.65}'::jsonb);
select test.eq('the same read again changes nothing', pg_temp.take('a', pg_temp.reg('one', 'Chalet Un'), pg_temp.reg('inn', 'Auberge du Registre')), '{"new":0,"joined":0,"same":2,"skipped":0}'::jsonb);
select test.eq('another registration of the same business is no second page', pg_temp.take('a', pg_temp.reg('onebis', 'Chalet Un')) ->> 'skipped', '1');
-- the map's own import afterwards
select test.eq('the map brings in no second page for a registry business', pg_temp.map('regdup', 'Chalet Un', true) ->> 'skipped', '1');
select pg_temp.map('regmap', 'Auberge du Registre', false);
select test.eq('and does not hide what the registry proves', pg_temp.st('inn'), 'listed');
-- its own website
select test.ok('its website is read', app.supply_sites_due('{QC}', 500)::text like '%https://one.example.test/"%' and app.supply_sites_due('{QC}', 500)::text like '%kayak.example.test%');
create function pg_temp.told(p_id text, p jsonb) returns integer language sql as $$ select app.supply_site_result(jsonb_build_array('{"state":"ok","email":null,"emailUrl":null,"noSolicit":false,"offers":[],"price":null,"confirms":false,"facts":{},"reader":3}'::jsonb || p || jsonb_build_object('id', (select id from app.supply_business where registry_id = 'qc-' || p_id)))) $$;
select pg_temp.told('one', '{"facts":{"max_people":6,"checkin":"16:00"},"offers":["wifi"]}'), pg_temp.told('kayak', '{"confirms":true}');
select test.ok('what their website says goes over the registry, and the rest stays', app.supply_page('chalet-un-saint-registre') @> '{"facts":{"max_people":6,"year_round":true,"checkin":"16:00"}}'::jsonb and app.supply_page('chalet-un-saint-registre') -> 'offers' = '["pets","wifi"]'::jsonb);
select test.eq('the paddle place proved itself', pg_temp.st('kayak'), 'listed');
select pg_temp.told('two', '{"state":"closed"}'); select pg_temp.take('a', pg_temp.reg('two', 'Chalet Deux', '{"website":"https://one.example.test/deux"}'));
select test.eq('one that its own website calls closed stays hidden', pg_temp.st('two'), 'held');
-- one page for a lodge that also runs a cruise
select test.eq('a cruise of a listed stay joins its page', pg_temp.take('a', pg_temp.reg('cruise', 'Chalet Un', '{"kind":"boat","style":"boat_tour","facts":{},"offers":[]}')) ->> 'joined', '1');
select test.ok('and the page is under both', (select count(*) = 1 and bool_and(kinds = '{stay,boat}') from app.supply_business where app.supply_slug(name) = 'chalet-un') and (select count(*) from app.supply_item i join app.supply_business b on b.id = i.business_id where b.registry_id = 'qc-one') = 2);
select test.eq('another registration in the same read stays one page', pg_temp.take('a', pg_temp.reg('cruise', 'Chalet Un', '{"kind":"boat","style":"boat_tour","facts":{},"offers":[]}')) ->> 'skipped', '1');
-- the next week
select pg_temp.take('b', pg_temp.reg('one', 'Chalet Un Rénové', '{"website":"https://nouveau.example.test/"}'), pg_temp.reg('renewed', 'Chalet Trois'), pg_temp.reg('kayak', 'Kayak Registre', '{"kind":"boat","style":"paddle_rental","listed":false,"ask":true,"facts":{},"offers":[]}'));
select test.ok('a new web address is read from the start', (select name = 'Chalet Un Rénové' and site_checked_at is null and facts = '{"max_people":8,"year_round":true}' and offers = '{pets}' from app.supply_business where registry_id = 'qc-one'));
select test.eq('a new name reaches the title of the listing', (select string_agg(distinct i.title, ', ') from app.supply_item i join app.supply_business b on b.id = i.business_id where b.registry_id = 'qc-one'), 'Chalet Un Rénové');
select test.eq('a proof by its own website lasts', pg_temp.st('kayak'), 'listed');
select test.eq('a renewed registration keeps its page', (select jsonb_build_array(pg_temp.take('b', pg_temp.reg('renewed', 'Chalet Trois')) ->> 'same', pg_temp.take('c', pg_temp.reg('renewed2', 'Chalet Trois')) ->> 'joined', (select count(*) from app.supply_business where name = 'Chalet Trois'))), '["1","1",1]'::jsonb);
update app.supply_business set registry_seen = 'b' where registry_id = 'qc-renewed2';
select test.eq('one that left the registry is hidden, not deleted', app.supply_registry_done('b'), 1);
select test.ok('one from the map keeps its page and loses only the registry', (select registry_id is null and registry = '{}' and facts = '{}' and offers = '{}' and status = 'held' from app.supply_business where source_id = 'regmap'));
select test.eq('the next read does not count it again', app.supply_registry_done('b'), 0);
select test.eq('no email address of the registry is kept', (select count(*)::integer from app.supply_business where source = 'registry' and contact_email is not null), 0);
insert into app.supply_business (slug, name, source, kinds, region, town_slug, registry_id, registry_seen) select 'many-' || n, 'Many ' || n, 'registry', '{stay}', 'QC', 'saint-registre', 'qc-many-' || n, 'b' from generate_series(1, 60) n;
select test.throws('a read that would hide most pages is refused', $$select app.supply_registry_done('d')$$, 'nothing imported');
delete from app.supply_business where region = 'QC' and town_slug = 'saint-registre';
