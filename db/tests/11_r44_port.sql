-- Release 44 port (0025): Sales read their own leads and the open pool, never another person's; they take a lead only
-- for themselves; the hub list follows the rule; a Call reads the number for the owner; which places are free.
select test.suite('r44 port');
select test.mk_staff('Rae', 'sales'); select test.mk_staff('Rio', 'sales'); select test.mk_staff('Ana', 'admin');
insert into app.lead (source, form, name, email, phone) values ('contact_form', 'contact', 'Pool Person', 'pool@example.test', '+15550100201'), ('contact_form', 'contact', 'Rio Person', 'rio@example.test', '+15550100202');
update app.lead set owner_id = test.id('staff:Rio') where email = 'rio@example.test';
create temp table r44 as select (select id from app.lead where email = 'pool@example.test') as pool, (select id from app.lead where email = 'rio@example.test') as rio;
select test.ok('Sales sees the open pool', app.door(test.id('staff:Rae'), 'aal2', 'staff_read', 'leads')::text like '%Pool Person%');
select test.ok('but not a lead another person owns', app.door(test.id('staff:Rae'), 'aal2', 'staff_read', 'leads')::text not like '%Rio Person%');
select test.ok('the owner sees it', app.door(test.id('staff:Rio'), 'aal2', 'staff_read', 'leads')::text like '%Rio Person%');
select test.ok('an Admin sees every lead', app.door(test.id('staff:Ana'), 'aal2', 'staff_read', 'leads')::text like '%Rio Person%');
select test.ok('the lead does not open for another Sales person', app.door(test.id('staff:Rae'), 'aal2', 'staff_read', 'lead', jsonb_build_object('id', (select rio from r44))) is null);
select test.throws('nor takes a note', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_note', '{"id":"%s","text":"x"}')$$, test.id('staff:Rae'), (select rio from r44)), 'not found');
select test.throws('nor a status', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_status', '{"id":"%s","status":"won"}')$$, test.id('staff:Rae'), (select rio from r44)), 'not found');
select test.throws('Sales cannot take another person''s lead', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_assign', '{"id":"%s","staff_id":"%s"}')$$, test.id('staff:Rae'), (select rio from r44), test.id('staff:Rae')), 'for themselves');
select test.throws('nor give a lead to someone else', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_assign', '{"id":"%s","staff_id":"%s"}')$$, test.id('staff:Rae'), (select pool from r44), test.id('staff:Rio')), 'for themselves');
select test.throws('a Call needs the lead taken first', format($$select app.door(%L, 'aal2', 'staff_read', 'lead_call', '{"id":"%s"}')$$, test.id('staff:Rae'), (select pool from r44)), 'Take the lead');
select test.lives('Sales takes an open lead for themselves', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_assign', '{"id":"%s","staff_id":"%s"}')$$, test.id('staff:Rae'), (select pool from r44), test.id('staff:Rae')));
select test.eq('then the Call reads the number on the server', app.door(test.id('staff:Rae'), 'aal2', 'staff_read', 'lead_call', jsonb_build_object('id', (select pool from r44))) ->> 'phone', '+15550100201');
select test.ok('the hub list for a Sales actor leaves out other people''s leads', app.api_leads(jsonb_build_object('limit', 200, 'only_owner', test.id('staff:Rae')::text))::text not like '%Rio Person%');
-- which places are free
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values
  ('r44-free-loft', 'property', 'Free Loft R44', 'King West', 'toronto', 20000, 'night', 'loft', 4), ('r44-blocked-loft', 'property', 'Blocked Loft R44', 'King West', 'toronto', 20000, 'night', 'loft', 4);
insert into app.calendar_block (listing_id, start_date, end_date, reason) select id, current_date + 30, current_date + 33, 'Owner stay' from app.listing where slug = 'r44-blocked-loft';
create temp table av as select app.door(test.id('staff:Ana'), 'aal2', 'staff_read', 'availability', jsonb_build_object('from', current_date + 30, 'to', current_date + 32)) as a;
select test.eq('a free place reads free', (select x ->> 'free' from av, jsonb_array_elements(av.a) x where x ->> 'slug' = 'r44-free-loft'), 'true');
select test.eq('a blocked place says why', (select x ->> 'reason' from av, jsonb_array_elements(av.a) x where x ->> 'slug' = 'r44-blocked-loft'), 'block');
select test.eq('and when it is free next for the same nights', (select x ->> 'next_free' from av, jsonb_array_elements(av.a) x where x ->> 'slug' = 'r44-blocked-loft'), (current_date + 33)::text);
select test.throws('a check-out before the check-in is refused', format($$select app.door(%L, 'aal2', 'staff_read', 'availability', '{"from":"2026-12-10","to":"2026-12-01"}')$$, test.id('staff:Ana')), 'after it');
