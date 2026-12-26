select test.suite('staff');
create temp table ld as select id from app.lead where source = 'contact_form' and email = 'gina@example.test';
select test.ok('today shows counts', (app.door(test.id('staff:Sam'), 'aal2', 'staff_read', 'today') -> 'counts' ->> 'open_leads')::integer >= 1);
select test.ok('lead lists mask the phone number', (select app.door(test.id('staff:Sam'), 'aal2', 'staff_read', 'leads')::text not like '%+15550100%'));
select test.eq('lead hold for the first person', (app.door(test.id('staff:Sam'), 'aal2', 'staff_do', 'lead_hold', jsonb_build_object('id', (select id from ld))) ->> 'held')::boolean, true);
select test.eq('the second person sees who holds it', app.door(test.id('staff:Ada'), 'aal2', 'staff_do', 'lead_hold', jsonb_build_object('id', (select id from ld))) ->> 'held_by', 'Sam');
select test.throws('the lead to-do closes itself', format($$select app.door(%L, 'aal2', 'staff_do', 'todo_close', '{"id":"%s"}')$$, test.id('staff:Sam'), (select id from app.todo where ref = 'lead:' || (select id from ld))), 'closes by itself');
select test.lives('assign the lead', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_assign', '{"id":"%s","staff_id":"%s"}')$$, test.id('staff:Ada'), (select id from ld), test.id('staff:Sam')));
select test.throws('assign to a stranger is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_assign', '{"id":"%s","staff_id":"%s"}')$$, test.id('staff:Ada'), (select id from ld), gen_random_uuid()), 'does not hold a role');
select test.lives('note on the lead', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_note', '{"id":"%s","text":"Called, will email dates."}')$$, test.id('staff:Sam'), (select id from ld)));
select test.throws('a note has a limit', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_note', '{"id":"%s","text":"%s"}')$$, test.id('staff:Sam'), (select id from ld), repeat('x', 2001)), '2,000');
select test.lives('lead moves to contacted', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_status', '{"id":"%s","status":"contacted"}')$$, test.id('staff:Sam'), (select id from ld)));
select test.eq('its to-do closed', (select count(*) from app.todo where ref = 'lead:' || (select id from ld) and done_at is null), 0::bigint);
select test.throws('an unknown lead status is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_status', '{"id":"%s","status":"vip"}')$$, test.id('staff:Sam'), (select id from ld)), 'not a lead status');
select test.throws('operations cannot work leads', format($$select app.door(%L, 'aal2', 'staff_do', 'lead_note', '{"id":"%s","text":"x"}')$$, test.id('staff:Olive'), (select id from ld)), 'role does not allow');
select test.throws('snooze is at most 7 days', format($$select app.door(%L, 'aal2', 'staff_do', 'todo_snooze', '{"id":"%s","until":"%s"}')$$, test.id('staff:Sam'), (select id from app.todo limit 1), now() + interval '8 days'), 'at most 7 days');
-- unassigned lead alert from the tick
update app.lead set created_at = now() - interval '20 minutes' where source = 'missed_call';
select test.eq('the tick raises the unassigned alert once', (app.tick_minutely() ->> 'unassigned')::integer + (app.tick_minutely() ->> 'unassigned')::integer, 1);
select test.ok('unassigned alert exists', (select count(*) from app.alert where code = 'lead_unassigned') >= 1);
-- admin: listing save reads named fields only, settings change, sales cannot
create temp table nl as select app.door(test.id('staff:Ada'), 'aal2', 'admin_do', 'listing_save', '{"category":"property","title":"Harbour Condo","price":"185","price_unit":"night","property_type":"condo","city_id":"toronto","max_guests":"3","exact_address":"1 Private Rd","status":"live","available":"true","amenities":"wifi, gym","images":"https://images.example.test/a.jpg javascript:alert(1)","role":"admin","is_sample":"false"}') as j;
select test.eq('listing saved with a slug', (select slug from app.listing where id = (select (j ->> 'id')::uuid from nl)), 'harbour-condo');
select test.eq('price in cents', (select price_cents from app.listing where slug = 'harbour-condo'), 18500);
select test.eq('only https image addresses are kept', (select jsonb_array_length(images) from app.listing where slug = 'harbour-condo'), 1);
select test.throws('sales cannot save a listing', format($$select app.door(%L, 'aal2', 'admin_do', 'listing_save', '{"category":"property","title":"X Y Z","price":"1"}')$$, test.id('staff:Sam')), 'administrators');
select test.lives('admin changes a setting', format($$select app.door(%L, 'aal2', 'admin_do', 'setting_set', '{"key":"check_in_time","value":"15:00"}')$$, test.id('staff:Ada')));
select test.eq('public settings follow', app.public_settings() ->> 'check_in_time', '15:00');
select test.ok('scripts come with tokens', (select app.door(test.id('staff:Sam'), 'aal2', 'staff_read', 'scripts') -> 'tokens' ? 'check_in_time'));
select test.ok('no script greeting names the business', (select bool_and(body::text !~* 'thank you for calling boook|boook,? how') from app.call_script));
-- outbox
select app.outbox_queue('Gina@example.test', 'Hello', '<p>Hi</p>', 'Hi', 'transactional');
select test.eq('outbox row is due', jsonb_array_length(app.outbox_due() -> 'rows'), 1);
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', (select id from app.notification_outbox limit 1), 'status', 'sent', 'provider', 'ses', 'messageId', 'm1')));
select test.eq('sent rows leave the queue', jsonb_array_length(app.outbox_due() -> 'rows'), 0);
insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url, send_after) values ('shop@example.test', 'News', '<p>Hi</p>', 'Hi', 'marketing', 'https://boook.example.test/unsubscribe', now() - interval '1 hour');
select app.outbox_queue('gina@example.test', 'Your stay', '<p>Hi</p>', 'Hi', 'transactional');
select test.eq('an email about a stay goes before older marketing', app.outbox_due(1) #>> '{rows,0,subject}', 'Your stay');
delete from app.notification_outbox where subject in ('News', 'Your stay');
