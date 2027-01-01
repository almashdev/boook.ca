-- Book by kind (0258, platform REQ-148): the lowest price that fits is picked, the next one is like it, an empty kind is told.
select test.suite('by category');
select test.mk_staff('Kim', 'sales');
-- the listings of the other tests step aside, and come back at the end
create temp table aside as select id, status from app.supply_item where status = 'live';
update app.supply_item set status = 'hidden' where status = 'live';
create function pg_temp.place(p_id text, p_style text, p_kind text, p_cents integer, p_unit text, p_lat numeric default 43.9, p_region text default 'ON', p_facts jsonb default '{}', p_offers text[] default '{}') returns uuid language plpgsql as $$
declare v uuid; i uuid;
begin
  perform app.supply_import(jsonb_build_object('release', 'kinds', 'rows', jsonb_build_array(jsonb_build_object('id', 'knd-' || p_id, 'name', 'Kinds ' || p_id, 'kinds', array[p_kind], 'style', p_style, 'listed', true, 'town', 'Whitby', 'region', p_region, 'lat', p_lat, 'lng', -79.3, 'website', 'https://knd-' || p_id || '.example.test/', 'phone', null, 'email', null))));
  update app.supply_business set facts = p_facts, offers = p_offers where source_id = 'knd-' || p_id returning id into v;
  update app.supply_item set price_cents = p_cents, price_unit = p_unit where business_id = v returning id into i;
  return i;
end $$;
create function pg_temp.pick(p jsonb) returns text language sql as $$ select app.kind_pick('{"where":"near","guests":"2"}'::jsonb || jsonb_build_object('from', (now() at time zone 'America/Toronto')::date + 20, 'to', (now() at time zone 'America/Toronto')::date + 22) || p) ->> 'slug' $$;
create temp table k as select pg_temp.place('dear', 'cottage', 'stay', 20000, 'night') dear, pg_temp.place('low', 'lodge', 'stay', 9000, 'night', p_facts => '{"homes":["cabin"]}') low, pg_temp.place('next', 'cabin', 'stay', 11000, 'night') nxt,
  pg_temp.place('motel', 'motel', 'stay', 4000, 'night') motel, pg_temp.place('noprice', 'cottage', 'stay', null, null) noprice, pg_temp.place('far', 'cottage', 'stay', 1000, 'night', 48.4) far,
  pg_temp.place('hour', 'boat_rental', 'boat', 5000, 'hour', p_offers => '{pontoon}') by_hour, pg_temp.place('day', 'boat_rental', 'boat', 15000, 'day', p_offers => '{speedboat}') by_day, pg_temp.place('canoe', 'boat_rental', 'boat', 2000, 'hour', p_offers => '{canoe}') canoe;
select test.eq('the lowest price of the kind, never a motel, one without a price, or one far away', pg_temp.pick('{"kind":"cottage"}'), (select slug from app.supply_business where source_id = 'knd-low'));
select test.eq('a province has its own', pg_temp.pick('{"kind":"cottage","where":"ON"}'), (select slug from app.supply_business where source_id = 'knd-far'));
select test.eq('an hour is not a day: 50 an hour is more than 150 a day', pg_temp.pick('{"kind":"boat"}'), (select slug from app.supply_business where source_id = 'knd-day'));
select test.eq('a canoe is no motor boat', pg_temp.pick('{"kind":"paddle"}'), (select slug from app.supply_business where source_id = 'knd-canoe'));
-- a business with both: the title says which one a listing is
update app.supply_business set offers = '{pontoon,canoe}' where source_id = 'knd-canoe';
update app.supply_item set title = 'Boat for a day' where id = (select canoe from k);
select test.ok('canoes and pontoons under one name: neither is guessed', pg_temp.pick('{"kind":"paddle"}') is null and pg_temp.pick('{"kind":"boat"}') = (select slug from app.supply_business where source_id = 'knd-day'));
update app.supply_item set title = 'Two person canoe' where id = (select canoe from k);
select test.eq('the title says canoe', pg_temp.pick('{"kind":"paddle"}'), (select slug from app.supply_business where source_id = 'knd-canoe'));
update app.supply_business set facts = '{"homes":["cabin"]}' where source_id = 'knd-motel';
select test.eq('a motel that also has cabins: its room is no cabin', pg_temp.pick('{"kind":"cottage"}'), (select slug from app.supply_business where source_id = 'knd-low'));
update app.supply_item set capacity = 1 where id = (select low from k);
select test.eq('too small for the people: the next one', pg_temp.pick('{"kind":"cottage"}'), (select slug from app.supply_business where source_id = 'knd-next'));
update app.supply_item set capacity = null where id = (select low from k);
insert into app.supply_hold (item_id, during) select low, daterange((now() at time zone 'America/Toronto')::date + 21, (now() at time zone 'America/Toronto')::date + 25) from k;
select test.eq('taken on those days: the next one', pg_temp.pick('{"kind":"cottage"}'), (select slug from app.supply_business where source_id = 'knd-next'));
delete from app.supply_hold where item_id = (select low from k);
update app.supply_item set details = '{"min_nights":3}' where id = (select low from k);
select test.eq('shorter than its shortest stay: the next one', pg_temp.pick('{"kind":"cottage"}'), (select slug from app.supply_business where source_id = 'knd-next'));
update app.supply_item set details = '{}' where id = (select low from k);
select test.eq('nothing of a kind: null, never another kind', pg_temp.pick('{"kind":"jet_ski"}'), null::text);
select test.throws('a stay needs a day to leave', $$select app.kind_pick(jsonb_build_object('kind', 'hotel', 'from', current_date + 3))$$, 'check-out day');
select test.throws('a kind nobody offers', $$select app.kind_pick('{"kind":"castle"}')$$, 'from the list');
-- the tiles say what the pick starts from
select test.ok('the tile has the price of the pick', app.kinds() @> '[{"code":"cottage","open":true,"from_cents":9000,"per":"a night","href":"/pick?kind=cottage"},{"code":"boat","open":true,"from_cents":15000,"per":"a day"},{"code":"jet_ski","open":false,"from_cents":null}]');
-- the request keeps the kind, and the next one is like the first
create function pg_temp.ask(p_item uuid, p_pick text, p_mail text) returns uuid language sql as $$ select (app.supply_request_new(jsonb_build_object('item_id', p_item, 'pick', p_pick, 'from', (now() at time zone 'America/Toronto')::date + 20, 'to', (now() at time zone 'America/Toronto')::date + 22, 'guests', 2, 'name', 'Ana Test', 'email', p_mail, 'phone', '+14165550142'), p_mail) ->> 'ask_id')::uuid $$;
create temp table a as select pg_temp.ask((select low from k), 'cottage', 'ana.kind@example.test') picked, pg_temp.ask((select low from k), 'hotel', 'bo.kind@example.test') other, pg_temp.ask((select low from k), null, 'cy.kind@example.test') plain;
create function pg_temp.req(p uuid) returns app.supply_request language sql as $$ select r from app.supply_request r join app.supply_ask q on q.request_id = r.id where q.id = p $$;
select test.ok('the request says which kind, and the price the guest saw', (pg_temp.req((select picked from a))).pick = 'cottage' and (pg_temp.req((select picked from a))).pick_day_cents = 9000);
select test.ok('a kind the listing is not is dropped', (pg_temp.req((select other from a))).pick is null and (pg_temp.req((select plain from a))).pick is null);
select test.ok('staff see that we picked it', app.door(test.id('staff:Kim'), 'aal2', 'staff_read', 'supply', '{}') #>> '{requests}' like '%Cottage or cabin%');
-- the first one does not answer. An account makes each of the others one that may be asked.
with c as (insert into app.customer (kind, name, email) values ('guest', 'Host Test', 'host.kind@example.test') returning id) update app.supply_business b set customer_id = c.id from c where b.source_id like 'knd-%' and b.source_id <> 'knd-low';
update app.supply_ask set asked_at = now() - interval '9 days', mailed_at = now() where id in (select picked from a);
select app.supply_chase(true);
select test.eq('a motel next door is not asked for a cottage; the one at a similar price is', (select array_agg(b.source_id order by b.source_id) from app.supply_ask q join app.supply_item i on i.id = q.item_id join app.supply_business b on b.id = i.business_id where q.request_id = (pg_temp.req((select picked from a))).id), array['knd-low', 'knd-next']);
update app.supply_ask set asked_at = asked_at - interval '9 days', mailed_at = now() where request_id = (pg_temp.req((select picked from a))).id;
select app.supply_chase(true);
select test.eq('twice the price is not similar: a person helps', (pg_temp.req((select picked from a))).status, 'none');
-- an empty kind is told once a month, and closes by itself
select app.pick_watch();
select test.ok('a To do for each empty kind, none for a full one', (select count(*) from app.todo where ref like 'kind-empty:jet_ski:%' and done_at is null) = 1 and not exists (select 1 from app.todo where ref like 'kind-empty:cottage:%'));
select test.eq('not twice', app.pick_watch(), 0);
update app.todo set ref = replace(ref, to_char(now() at time zone 'America/Toronto', 'YYYY-MM'), '2026-01') where ref like 'kind-empty:%' and done_at is null;
select test.eq('an open one of last month is enough', app.pick_watch(), 0);
select pg_temp.place('ski', 'boat_rental', 'jet_ski', 8000, 'hour');
select app.pick_watch();
select test.ok('it closes when there is one', not exists (select 1 from app.todo where ref like 'kind-empty:jet_ski:%' and done_at is null));
select test.ok('only the server asks', not has_function_privilege('anon', 'app.kind_pick(jsonb)', 'execute') and not has_function_privilege('authenticated', 'app.kinds()', 'execute') and has_function_privilege('service_role', 'app.kind_pick(jsonb)', 'execute'));
update app.supply_item i set status = 'hidden' from app.supply_business b where b.id = i.business_id and b.source_id like 'knd-%';
update app.supply_item i set status = a.status from aside a where a.id = i.id;
