-- 0227: guests request on this site. A business never gets who asked, a guest never gets a way to reach it, and an
-- unfinished form or a long look is a lead.
select test.suite('supplier leads');
create function pg_temp.biz(p_id text, p_name text) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'name', p_name, 'kinds', '{boat}'::text[], 'style', 'boat_rental', 'listed', true, 'town', 'Kenora', 'region', 'ON', 'lat', 49.7, 'lng', -94.4, 'website', 'https://' || p_id || '.example.test/', 'phone', '+15555550101', 'email', null) $$;
select app.supply_import(jsonb_build_object('release', 'g1', 'rows', jsonb_build_array(pg_temp.biz('gull', 'Gull Boats'))));
update app.supply_business set about = 'Call 807 555 0142 or write to desk@gull.example.test, see www.gull.example.test' where source_id = 'gull';
create temp table g as select b.id business, i.id item, b.slug from app.supply_business b join app.supply_item i on i.business_id = b.id where b.source_id = 'gull';
select test.ok('a guest gets no website, phone or email of the business', (select app.supply_page(slug) ->> 'website' is null and app.supply_page(slug) ->> 'phone' is null from g)
  and (select app.supply_page(slug)::text !~ 'gull\.example\.test|555 0142|5550101' from g));
update app.setting set value = 'false' where key = 'supply_show_names';
select test.ok('names can be switched off', (select app.supply_page(slug) ->> 'name' = 'Boat Rental in Kenora' and (app.supply_page(slug) -> 'items')::text !~ 'Gull' from g));
update app.setting set value = 'true' where key = 'supply_show_names';

create function pg_temp.ask(p jsonb) returns jsonb language sql as $$
  select app.supply_request_new(jsonb_build_object('item_id', (select item from g), 'from', current_date + 9, 'to', current_date + 9, 'guests', 2, 'name', 'Nadia Guest', 'email', 'nadia74@example.test') || p, 'k74' || random()) $$;
select test.throws('a phone number is needed', $$select pg_temp.ask('{}')$$, 'phone number');
select test.throws('and what this kind needs', $$select pg_temp.ask('{"phone":"+15555550188"}')$$, 'what time you start');
create temp table k as select pg_temp.ask('{"phone":"+15555550188","details":{"start_time":"3 pm","driver_age":"31"},"message":"Text me at 807 555 0199"}') x;
select test.ok('the answer to the guest names no way to reach the business', (select x ->> 'website' is null and x ->> 'phone' is null from k));
select test.eq('an unjoined business with no address is not written to: our team calls', (select app.supply_ask_mail((x ->> 'ask_id')::uuid) from k), null::jsonb);
insert into app.customer (kind, name, email) values ('guest', 'Gull Owner', 'owner74@example.test');
update app.supply_business set customer_id = (select id from app.customer where email = 'owner74@example.test') where source_id = 'gull';
select test.ok('a joined business reads what is needed, never who asked', (select m like '%Start time: 3 pm%' and m !~ 'nadia74|Nadia|5550188|555 0199' from (select app.supply_ask_mail((x ->> 'ask_id')::uuid)::text m from k) t));

-- a long look by someone we can reach
select app.lead_typed(jsonb_build_object('browser', '00000000-0000-4000-8000-000000007401', 'form', 'contact', 'about', '/contact', 'email', 'omar74@example.test', 'visitor', 'v74'));
select test.eq('somebody we do not know is not followed', app.lead_look(jsonb_build_object('browser', '00000000-0000-4000-8000-000000007402', 'about', '/find/b/' || (select slug from g), 'visitor', 'v74b')) ->> 'ok', 'false');
select test.eq('someone we can reach is a lead', app.lead_look(jsonb_build_object('browser', '00000000-0000-4000-8000-000000007401', 'about', '/find/b/' || (select slug from g), 'visitor', 'v74')) ->> 'ok', 'true');
select test.ok('the business hears of it without who', (select app.biz_leads(business) @> '[{"stage":"look"}]' and app.biz_leads(business)::text !~ 'omar74' from g));
update app.biz_lead set at = now() - interval '1 hour' where business_id = (select business from g);
select test.ok('the joined business is told once, without who', (select d @> '[{"to":"owner74@example.test","n":1}]' and d::text !~ 'omar74' from (select app.supply_interest_due() d) t));
select test.eq('not twice', app.supply_interest_due(), '[]'::jsonb);

-- a name or title that is itself a way to reach them never shows
update app.supply_business set name = 'Gull Boats 807-555-0142' where source_id = 'gull';
select test.ok('a number in the name is not shown', (select app.supply_page(slug) ->> 'name' = 'Boat Rental in Kenora' and app.supply_page(slug)::text !~ '555-0142' from g));

-- a business's website photo goes out under our address, and only while it may be shown
update app.supply_business set name = 'Gull Boats', site_photos = '{https://gull.example.test/1.jpg}', photos_off = false where source_id = 'gull';
select test.ok('the page shows our address, never theirs', (select app.supply_page(slug) #>> '{items,0,photo}' like '/media/site/' || item || '/0?v=%' and app.supply_page(slug)::text !~ 'gull\.example\.test' and app.supply_feed()::text !~ 'gull\.example\.test' from g));
select test.eq('the server reads it from theirs', (select app.supply_photo_source(item, 0) from g), 'https://gull.example.test/1.jpg');
select test.eq('there is no second one', (select app.supply_photo_source(item, 1) from g), null::text);
update app.setting set value = 'false' where key = 'supply_site_photos';
select test.eq('switched off, the address stops', (select app.supply_photo_source(item, 0) from g), null::text);
update app.setting set value = 'true' where key = 'supply_site_photos';

-- what a business reads never follows from a typed contact
delete from app.biz_lead;
create function pg_temp.typed(p_browser integer, p_email text, p_account uuid default null) returns jsonb language sql as $$
  select app.lead_typed(jsonb_build_object('browser', '00000000-0000-4000-8000-00000074' || lpad(p_browser::text, 4, '0'), 'form', 'contact', 'visitor', 'v74p' || p_browser, 'about', '/find/b/' || (select slug from g), 'email', p_email, 'account_id', p_account)) $$;
select pg_temp.typed(1, 'pia74@example.test');
select pg_temp.typed(2, 'pia74@example.test');
select test.eq('the same typed address in two browsers is two people', (select count(*) from app.biz_lead), 2::bigint);
select test.eq('a form being typed is not listed yet', (select jsonb_array_length(app.biz_leads(business)) from g), 0);
update app.biz_lead set at = now() - interval '1 hour';
select test.eq('left unsent, it is', (select jsonb_array_length(app.biz_leads(business)) from g), 2);
select app.lead_form_done(jsonb_build_object('browser', '00000000-0000-4000-8000-000000740001', 'form', 'contact'));
select test.eq('sent, it goes', (select count(*) from app.biz_lead), 1::bigint);
select app.lead_forget(jsonb_build_object('browser', '00000000-0000-4000-8000-000000740002'));
select test.eq('taken back, it goes', (select count(*) from app.biz_lead), 0::bigint);
select pg_temp.typed(3, 'owner74@example.test', (select id from app.customer where email = 'owner74@example.test'));
select test.eq('the business''s own account is not interest', (select count(*) from app.biz_lead), 0::bigint);
