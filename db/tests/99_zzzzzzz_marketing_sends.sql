-- 0285: marketing emails only to people who said yes, each approved by an Admin with the count he saw, capped, and off until switched on.
set timezone to 'America/Toronto';
select test.suite('marketing sends');
create temp table keep as select key, value from app.setting;
select test.mk_staff('MkAda', 'admin');
select test.mk_staff('MkSam', 'sales');
select test.mk_staff('MkOle', 'operations');
create function pg_temp.door(who text, call text, name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.conf(k text, v jsonb) returns void language sql as $$ update app.setting set value = value || v where key = k $$;
create function pg_temp.yes(e text, how text default 'granted') returns void language sql as $$ insert into app.contact_consent (email, brand_id, channel, status, basis) values (e, 'boook', 'email', how, 'express') $$;
create function pg_temp.who(a text) returns text language sql as $$ select string_agg(split_part(email, '@', 1), ',' order by email) from app.marketing_people(a) where email like 'mk.%' $$;
create function pg_temp.noon() returns timestamptz language sql as $$ select (current_date + time '12:00') at time zone 'America/Toronto' $$;
select test.eq('both start switched off', (select string_agg(value ->> 'on', ',') from app.setting where key in ('marketing_sends', 'new_places_digest')), 'false,false');
update app.setting set value = '"100 Example Street, Toronto ON"' where key = 'supply_mail_address';
update app.setting set value = '100000' where key = 'ses_daily_cap';
select app.text_stops_set('["+14165550177"]');

-- who
insert into app.customer (kind, email, name, phone) values ('guest', 'mk.past@example.test', 'Pat Past', null), ('guest', 'mk.silent@example.test', 'Sil Ent', null), ('guest', 'mk.stop@example.test', 'Sto Pped', '+14165550177'), ('guest', 'mk.left@example.test', 'Lef T', null), ('property_owner', 'mk.owner@example.test', 'Own Er', null);
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('mk-1', 'property', 'Mark One', 'Downtown', 'toronto', 10000, 'night', 'condo', 2);
insert into app.booking (number, listing_id, customer_id, check_in, check_out, guests, status, source)
  select 'BK-MK' || row_number() over (), (select id from app.listing where slug = 'mk-1'), c.id, current_date - 200 - 10 * (row_number() over ())::integer, current_date - 195 - 10 * (row_number() over ())::integer, 1, 'completed', 'site' from app.customer c where c.email in ('mk.past@example.test', 'mk.silent@example.test');
select pg_temp.yes(x) from unnest(array['mk.past@example.test', 'mk.stop@example.test', 'mk.left@example.test', 'mk.owner@example.test', 'mk.reader@example.test', lower((select email from app.staff where id = test.id('staff:MkSam')))]) x;
select pg_temp.yes('mk.left@example.test', 'withdrawn');
select test.eq('only a last word of yes: not who never said it, left, or texted STOP', pg_temp.who('everyone'), 'mk.owner,mk.past,mk.reader');
select test.ok('never staff', not exists (select from app.marketing_people('everyone') p join app.staff s on lower(s.email) = p.email));
select test.eq('guests, owners, subscribers, quiet', concat_ws('|', pg_temp.who('guests'), pg_temp.who('owners'), pg_temp.who('subscribers'), pg_temp.who('quiet')), 'mk.past|mk.owner|mk.past,mk.reader|mk.past');

-- write, look, approve
create temp table D as select (pg_temp.door('MkSam', 'staff_do', 'campaign_save', '{"kind":"campaign","audience":"everyone","subject":"Spring by the lake","heading":"Spring","body":"Pick your dates for spring.","button_label":"See it","button_path":"/book"}') ->> 'id')::uuid as id;
select test.throws('a button opens our own site only', $$select pg_temp.door('MkSam', 'staff_do', 'campaign_save', '{"kind":"campaign","audience":"everyone","subject":"Spring","heading":"Spring","body":"Pick your dates.","button_label":"See it","button_path":"//evil.example.test"}')$$, 'page of this site');
select test.throws('operations cannot write one', $$select pg_temp.door('MkOle', 'staff_read', 'campaigns')$$, 'role does not allow');
create function pg_temp.approve(who text, d jsonb default '{}') returns jsonb language sql as $$ select pg_temp.door(who, 'admin_do', 'campaign_approve', (select jsonb_build_object('id', x.id, 'version', c.version, 'people', (app.marketing_count(c.audience) ->> 'people')::integer) from D x join app.campaign c on c.id = x.id) || d) $$;
select test.throws('off: cannot be approved', $$select pg_temp.approve('MkAda')$$, 'are off');
select test.throws('sales cannot switch it on', $$select pg_temp.door('MkSam', 'admin_do', 'send_switch', '{"key":"marketing_sends","on":true}')$$, 'administrators');
select test.lives('an Admin switches it on', $$select pg_temp.door('MkAda', 'admin_do', 'send_switch', '{"key":"marketing_sends","on":true}')$$);
select test.throws('sales cannot approve', $$select pg_temp.approve('MkSam')$$, 'administrators');
select test.throws('the count he saw must still be true', $$select pg_temp.approve('MkAda', '{"people": 99999}')$$, 'The list changed');
select test.throws('and the words', $$select pg_temp.approve('MkAda', '{"version": 7}')$$, 'words changed');
update app.setting set value = '""' where key = 'supply_mail_address';
select test.throws('no mailing address: no go', $$select pg_temp.approve('MkAda')$$, 'mailing address');
update app.setting set value = '"100 Example Street, Toronto ON"' where key = 'supply_mail_address';
select test.eq('the page shows the count', pg_temp.door('MkSam', 'staff_read', 'campaign', (select jsonb_build_object('id', id) from D)) ->> 'people', app.marketing_count('everyone') ->> 'people');
select test.eq('nothing leaves before the approval', jsonb_array_length(app.campaign_next(50, pg_temp.noon())), 0);
select test.lives('approved', $$select pg_temp.approve('MkAda')$$);
select test.throws('an approved email is not changed', $$select pg_temp.door('MkSam', 'staff_do', 'campaign_save', (select jsonb_build_object('id', id) from D) || '{"kind":"campaign","audience":"everyone","subject":"Other","heading":"Other","body":"Other words here."}')$$, 'cannot be changed');

-- sending
select test.eq('not at night', jsonb_array_length(app.campaign_next(50, pg_temp.noon() + interval '9 hours')), 0);
select pg_temp.conf('marketing_sends', '{"daily": 0}');
select test.eq('the daily limit holds', jsonb_array_length(app.campaign_next(50, pg_temp.noon())), 0);
select pg_temp.conf('marketing_sends', '{"daily": 5000}');
select pg_temp.yes('mk.reader@example.test', 'withdrawn');
create temp table N as select r from jsonb_array_elements(app.campaign_next(50, pg_temp.noon())) r;
select test.eq('who unsubscribed after the approval is left out', (select string_agg(r ->> 'email', ',' order by r ->> 'email') from N where r ->> 'email' like 'mk.%') || '|' || (select status from app.campaign_send where email = 'mk.reader@example.test'), 'mk.owner@example.test,mk.past@example.test|skipped');
create function pg_temp.queue(c uuid, e text) returns boolean language sql as $$ select app.campaign_queue(c, e, 'Spring', '<p>x</p>', 'x', 'https://boook.example.test/unsubscribe', pg_temp.noon()) $$;
select test.eq('one person, one email', (select pg_temp.queue(id, 'mk.past@example.test') || ':' || pg_temp.queue(id, 'mk.past@example.test') from D), 'true:false');
select test.eq('marketing, with its link to unsubscribe', (select category || ':' || template || ':' || (unsubscribe_url is not null) from app.notification_outbox where to_address = 'mk.past@example.test'), 'marketing:campaign_email:true');
select test.ok('the next one waits some days', app.marketing_lately('mk.past@example.test') and not app.marketing_lately('mk.past@example.test', now() + interval '9 days'));
select test.lives('stopped', $$select pg_temp.door('MkAda', 'admin_do', 'campaign_stop', (select jsonb_build_object('id', id) from D))$$);
select test.eq('what had not left is stopped', (select (select count(*) from app.campaign_send where campaign_id = D.id and status = 'waiting') || ':' || (select status from app.notification_outbox where to_address = 'mk.past@example.test') || ':' || pg_temp.queue(id, 'mk.owner@example.test') from D), '0:suppressed:false');

-- switched off: what waits in the outbox stays there, on the page and in Settings
insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url) values ('mk.a@example.test', 'x', 'x', 'x', 'marketing', 'campaign_email', 'https://boook.example.test/u'), ('mk.b@example.test', 'x', 'x', 'x', 'marketing', 'new_places', 'https://boook.example.test/u'), ('mk.c@example.test', 'x', 'x', 'x', 'transactional', 'stay_request_confirmed', null);
create function pg_temp.out() returns text language sql as $$ select string_agg(status, ',' order by to_address) from app.notification_outbox where to_address in ('mk.a@example.test', 'mk.b@example.test', 'mk.c@example.test') $$;
select pg_temp.door('MkAda', 'admin_do', 'send_switch', '{"key":"marketing_sends","on":false}');
select test.eq('campaigns off: a waiting campaign email does not leave, the others do', pg_temp.out(), 'suppressed,queued,queued');
update app.campaign set status = 'sending' where id = (select id from D);
update app.campaign_send set status = 'waiting' where campaign_id = (select id from D) and email = 'mk.owner@example.test';
select test.eq('and nothing new goes in', (select pg_temp.queue(id, 'mk.owner@example.test') from D), false);
update app.campaign set status = 'stopped' where id = (select id from D);
select pg_temp.conf('new_places_digest', '{"on": false}');
select test.eq('new places off: the same', pg_temp.out(), 'suppressed,suppressed,queued');
select pg_temp.conf('marketing_sends', '{"on": true}');

-- a win-back goes once a year
insert into app.campaign (kind, audience, subject, heading, body, status, approved_at, ends_at) values ('win_back', 'quiet', 'Come back', 'Come back', 'Pick your dates.', 'sent', now(), now());
insert into app.campaign_send (campaign_id, email, status, at) select id, 'mk.past@example.test', 'queued', now() - interval '30 days' from app.campaign where subject = 'Come back';
select test.ok('a win-back goes to a person once a year', pg_temp.who('quiet') is null);

-- new places
create function pg_temp.slot() returns timestamptz language sql as $$ select pg_temp.noon() + make_interval(days => mod(4 - extract(isodow from current_date)::integer + 7, 7)) $$;
insert into app.listing_new (listing_id, told_at) select id, now() from app.listing on conflict (listing_id) do update set told_at = now();
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, status, available, description, images)
  values ('mk-new', 'property', 'Mark New', 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 'live', true, repeat('A bright place. ', 5), (select jsonb_agg('https://images.example.test/' || n || '.jpg') from generate_series(1, 30) n));
select test.eq('off: nothing opens', app.new_places_open(pg_temp.slot()), 0);
select pg_temp.conf('new_places_digest', '{"on": true}');
select test.eq('not on another day', app.new_places_open(pg_temp.slot() + interval '1 day'), 0);
select test.ok('the week''s email opens once, for the new place only', app.new_places_open(pg_temp.slot()) >= 0 and app.new_places_open(pg_temp.slot()) = 0);
select test.eq('with its one place, and told', (select count(*) || ':' || min(app.campaign_body(c) #>> '{places,0,title}') || ':' || min(jsonb_array_length(app.campaign_body(c) -> 'places')) from app.campaign c where c.kind = 'new_places') || ':' || (select count(*) from app.new_places(pg_temp.slot())), '1:Mark New:1:0');

-- an agent never approves, a deleted account leaves the lists
select test.ok('an agent is refused by rule', pg_get_functiondef('app.d_campaign_approve(jsonb)'::regprocedure) like '%app.is_agent(app.me())%');
update app.campaign set status = 'stopped' where status = 'sending';
update app.setting s set value = k.value from keep k where k.key = s.key and s.value is distinct from k.value;
select app.text_stops_set('[]');
update app.listing set status = 'hidden' where slug in ('mk-1', 'mk-new');
