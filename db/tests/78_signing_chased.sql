-- 0301: who was asked to sign and did not is reminded by itself, then a person calls; a holiday greeting keeps two days from
-- another marketing email; a sign-in under way when the hub ended somebody opens nothing.
select test.suite('signing is chased');
select test.mk_staff('Sal Chase', 'sales') as sal \gset
insert into app.customer (name, email, kind) values ('Ola Chased', 'owner78@example.test', 'property_owner') returning id as oid \gset
insert into app.owner (customer_id, company) values (:'oid', 'Ola Homes') returning id as own \gset
create function pg_temp.at(p_days integer, p_hour integer default 12) returns timestamptz language sql stable as $$ select (((now() at time zone 'America/Toronto')::date + p_days) + make_interval(hours => p_hour)) at time zone 'America/Toronto' $$;
insert into app.sign_doc (created_by, title, desk, file_key, file_sha256, bytes, pages, status, sent_at, sent_key, sent_sha256) values (:'sal', 'House waiver', 'sales', 'sign/2026/12/' || gen_random_uuid() || '.pdf', repeat('a', 64), 1000, 1, 'sent', now(), 'sign/2026/12/' || gen_random_uuid() || '.pdf', repeat('b', 64)) returning id as doc \gset
insert into app.sign_doc_signer (doc_id, place, name, email, told_at, told_count, link_until) values (:'doc', 1, 'Sid Chase', 'sid78@example.test', now(), 1, now() + interval '14 days') returning id as sid \gset
insert into app.sign_doc_signer (doc_id, place, name, email, told_at, told_count, signed_at) values (:'doc', 2, 'Done Chase', 'done78@example.test', now(), 1, now());
insert into app.party_agreement (party_kind, owner_id, template_version, fee_pct, document, document_sha256, sent_by) values ('owner', :'own', (select version from app.agreement_template where kind = 'management' order by created_at desc limit 1), 20, 'text', repeat('c', 64), :'sal') returning id as ag \gset
create function pg_temp.mails(p_doc uuid) returns bigint language sql as $$ select count(*) from app.sign_doc_notice where doc_id = p_doc and code = 'document_reminder' $$;
create function pg_temp.asked(p_ag uuid) returns bigint language sql as $$ select count(*) from app.notice where once_key like 'agreement\_remind:' || p_ag || ':%' $$;

select app.sign_rounds(pg_temp.at(1));
select test.eq('the next day nobody is reminded', pg_temp.mails(:'doc') || '|' || pg_temp.asked(:'ag'), '0|0');
select app.sign_rounds(pg_temp.at(4, 23));
select test.eq('nor late in the evening', pg_temp.mails(:'doc') || '|' || pg_temp.asked(:'ag'), '0|0');
update app.setting set value = jsonb_set(value, '{on}', 'false') where key = 'sign_reminders';
select app.sign_rounds(pg_temp.at(4));
select test.eq('nor while it is off', pg_temp.mails(:'doc') || '|' || pg_temp.asked(:'ag'), '0|0');
update app.setting set value = jsonb_set(value, '{on}', 'true') where key = 'sign_reminders';
select app.sign_rounds(pg_temp.at(4)); select app.sign_rounds(pg_temp.at(4, 13));
select test.eq('after three days one email each, not to who signed', pg_temp.mails(:'doc') || '|' || pg_temp.asked(:'ag'), '1|1');
select m -> 'vars' ->> 'path' as path, m ->> 'code' as code, m ->> 'to' as to_ from jsonb_array_elements(app.sign_notices_take(50)) m where m ->> 'to' = 'sid78@example.test' \gset
select test.eq('it is the reminder of a document, with a link that opens it', :'code' || '|' || (app.sign_page(substr(:'path', 7)) ->> 'status'), 'document_reminder|open');
select app.sign_rounds(pg_temp.at(8));
select app.sign_rounds(pg_temp.at(12)); select app.sign_rounds(pg_temp.at(16));
select test.eq('two reminders and no more', pg_temp.mails(:'doc') || '|' || pg_temp.asked(:'ag'), '2|2');
select test.eq('then one To do each for Sales', (select string_agg(role || ' ' || url, ',' order by url) from app.todo where (ref like 'signlate:' || :'sid' || ':%' or ref like 'signlate:' || :'ag' || ':%') and done_at is null), 'sales /staff/documents/' || :'doc' || ',sales /staff/owners/' || :'own');
update app.sign_doc_signer set signed_at = now() where id = :'sid'; update app.party_agreement set status = 'signed', signed_at = now(), signer_name = 'Ola Chased' where id = :'ag';
select app.sign_rounds(pg_temp.at(16, 2));
select test.eq('once it is signed both To dos close', (select count(*) from app.todo where (ref like 'signlate:' || :'sid' || ':%' or ref like 'signlate:' || :'ag' || ':%') and done_at is null), 0::bigint);
select test.eq('and a reminder that waited does not go out', (select count(*) from jsonb_array_elements(app.sign_notices_take(50)) m where m ->> 'to' = 'sid78@example.test'), 0::bigint);

-- an email that could not be queued: the person is reminded all the same
insert into app.sign_doc_signer (doc_id, place, name, email) values (:'doc', 3, 'Ned Chase', 'ned78@example.test') returning id as ned \gset
select app.sign_rounds(pg_temp.at(4));
select test.eq('somebody whose email did not leave is reminded too', (select told_count from app.sign_doc_signer where id = :'ned'), 1);

-- holiday greetings
insert into app.partner (name, email, code, key_hash) values ('Pat Yes', 'yes78@example.test', 'yes78', repeat('8', 64)), ('Pat No', 'no78@example.test', 'no78', repeat('9', 64));
insert into app.customer (name, email) values ('Gus Recent', 'recent78@example.test');
insert into app.contact_consent (email, brand_id, channel, status, basis) select 'recent78@example.test', 'boook', 'email', 'granted', 'express' union all select 'no78@example.test', 'boook', 'email', 'withdrawn', 'express';
select test.eq('a partner is greeted as somebody we work with (0305), and never after a no to our emails', (select string_agg(email, ',') from app.greeting_partners() where email in ('yes78@example.test', 'no78@example.test') and app.greeting_partner_may(email)), 'yes78@example.test');
select test.eq('and is not on the list of guests, who get a code', (select count(*) from app.greeting_people() where email like '%78@example.test' and email <> 'recent78@example.test' and email <> 'owner78@example.test'), 0::bigint);
insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url, status, created_at) values ('recent78@example.test', 'x', 'x', 'x', 'marketing', 'campaign_email', 'https://boook.ca/u', 'sent', '2031-06-30 15:00-04');
select app.greeting_open('2031-07-01 15:00-04');
select test.eq('who got another marketing email yesterday gets no greeting', (select string_agg(r ->> 'email', ',' order by r ->> 'email') from jsonb_array_elements(app.greeting_next(200, '2031-07-01 15:01-04')) r where r ->> 'email' like '%78@example.test'), 'owner78@example.test,yes78@example.test');

-- the hub ended somebody while their first sign-in was under way
select gen_random_uuid() as late \gset
select app.api_staff_sync(jsonb_build_object('staff_id', :'late', 'status', 'ended'));
select app.staff_sign_in(jsonb_build_object('id', :'late', 'email', 'late78@example.test', 'name', 'Late', 'role', 'admin', 'sid', 'sid-late-78'));
select test.eq('a sign-in under way opens nothing', app.session_ok('sid-late-78', :'late'), false);
