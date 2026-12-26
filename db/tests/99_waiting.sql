-- 0233: nobody waits without an end, and nothing goes out too late.
select test.suite('waiting guests');
update app.setting set value = '60' where key = 'chat_again_minutes';
update app.setting set value = '30' where key = 'chat_holding_minutes';
insert into app.staff (id, email, name, role, active) values (test.id('staff:Wanda'), 'wanda.waits@example.test', 'Wanda', 'guest_support', true), (test.id('staff:Finn'), 'finn.waits@example.test', 'Finn', 'finance', true) on conflict do nothing;

-- 1. a chat nobody answers
create temp table noon as select ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto' + interval '1 day' as at;
insert into app.chat_thread (id, visitor_key, status, name, email, last_at) values (test.id('chat:w'), repeat('b', 64), 'waiting', 'Vera Visitor', 'vera@example.test', (select at from noon) - interval '40 minutes');
insert into app.chat_message (thread_id, author, body, created_at) values (test.id('chat:w'), 'guest', 'Is there a crib?', (select at from noon) - interval '40 minutes');
select app.reply_watch((select at from noon));
create temp table held as select app.chat_waits((select at from noon)) as mails;
select test.eq('after 30 minutes the person hears once that we still have the message', (select count(*) from held, jsonb_array_elements(mails) m where m ->> 'email' = 'vera@example.test'), 1::bigint);
select test.eq('and it stands in the chat', (select author from app.chat_message where thread_id = test.id('chat:w') order by id desc limit 1), 'system');
select test.eq('they still wait: it is not an answer', (select status || coalesce(' ' || e.replied_by, '') from app.chat_thread t join app.reply_event e on e.ref = t.id::text where t.id = test.id('chat:w')), 'waiting');
select test.eq('it is said once', app.chat_waits((select at from noon) + interval '1 minute'), '[]'::jsonb);
select test.eq('no second alert before the hour', (select count(*) from app.alert where ref like 'chat:' || test.id('chat:w') || ':again:%'), 0::bigint);
select app.chat_waits((select at from noon) + interval '25 minutes'), app.chat_waits((select at from noon) + interval '40 minutes'), app.chat_waits((select at from noon) + interval '90 minutes');
select test.eq('the team is told again each hour', (select count(distinct ref) from app.alert where ref like 'chat:' || test.id('chat:w') || ':again:%'), 2::bigint);
select app.chat_waits((select at from noon) + interval '11 hours');
select test.eq('not at night', (select count(distinct ref) from app.alert where ref like 'chat:' || test.id('chat:w') || ':again:%'), 2::bigint);
update app.chat_thread set last_at = now() - interval '3 days' where id = test.id('chat:w');
select app.tick_guest_ops();
select test.eq('a chat nobody answered does not close by itself', (select status from app.chat_thread where id = test.id('chat:w')), 'waiting');
select app.door(test.id('staff:Wanda'), 'aal2', 'staff_do', 'chat_reply', jsonb_build_object('id', test.id('chat:w'), 'body', 'Yes, we bring one.'));
select test.eq('the answer closes the To do', (select count(*) from app.todo where source = 'reply_unanswered:chat:' || test.id('chat:w') and done_at is null), 0::bigint);
update app.chat_thread set last_at = now() - interval '3 days' where id = test.id('chat:w');
select app.tick_guest_ops();
select test.eq('an answered one still closes', (select status from app.chat_thread where id = test.id('chat:w')), 'closed');
insert into app.chat_thread (id, visitor_key, status) values (test.id('chat:x'), repeat('c', 64), 'waiting');
insert into app.chat_message (thread_id, author, body, created_at) values (test.id('chat:x'), 'guest', 'spam', now() - interval '15 minutes');
select app.reply_watch();
select app.door(test.id('staff:Wanda'), 'aal2', 'staff_do', 'chat_close', jsonb_build_object('id', test.id('chat:x')));
select test.eq('closing a chat by hand ends its To do and its wait', (select count(*) from app.todo where source = 'reply_unanswered:chat:' || test.id('chat:x') and done_at is null) + (select count(*) from app.reply_event where ref = test.id('chat:x')::text and replied_at is null), 0::bigint);

-- a chat an agent left to a person stays open until the person wrote or closed it
insert into app.chat_thread (id, visitor_key, status, last_at) values (test.id('chat:y'), repeat('f7', 32), 'open', now() - interval '2 days');
insert into app.todo (kind, title, role, source) values ('agent_handback', 'AG-Y needs a person', 'sales', 'agent_handback:sales:chat:' || test.id('chat:y'));
select app.tick_guest_ops();
select test.eq('a chat left to a person does not close by itself', (select status from app.chat_thread where id = test.id('chat:y')), 'open');
select app.door(test.id('staff:Wanda'), 'aal2', 'staff_do', 'chat_close', jsonb_build_object('id', test.id('chat:y')));
select test.eq('closing it by hand ends that To do too', (select count(*) from app.todo where source = 'agent_handback:sales:chat:' || test.id('chat:y') and done_at is null), 0::bigint);

-- 2. the ID of the last stay
insert into app.listing (id, slug, category, title, location_label, price_cents, price_unit, status, city_id, property_type, max_guests) values (test.id('list:w'), 'waits-loft', 'property', 'Waits Loft', 'King West', 10000, 'night', 'live', 'toronto', 'loft', 4);
insert into app.customer (id, name, email) values (test.id('cust:w'), 'Ida Again', 'ida.again@example.test');
insert into app.booking (id, number, listing_id, customer_id, status, check_in, check_out, guests)
select test.id('book:w' || n), 'WT-' || n, test.id('list:w'), test.id('cust:w'), 'requested', current_date + n * 20, current_date + n * 20 + 3, 2 from generate_series(1, 4) n;
update app.booking set status = 'confirmed' where id = test.id('book:w1');
select test.eq('a first stay has no ID yet', (select count(*) from app.guest_id where booking_id = test.id('book:w1')), 0::bigint);
insert into app.guest_id (booking_id, customer_id) values (test.id('book:w1'), test.id('cust:w'));
select app.door(test.id('staff:Wanda'), 'aal2', 'staff_do', 'id_review', jsonb_build_object('id', test.id('book:w1'), 'approve', true));
update app.booking set status = 'accepted' where id = test.id('book:w2');
select test.eq('an approved ID counts for the next stay', (select status || ' ' || (from_booking = test.id('book:w1')) from app.guest_id where booking_id = test.id('book:w2')), 'approved true');
select test.eq('staff see where it was checked', app.stay_ops(test.id('book:w2')) -> 'guest_id' ->> 'from', 'WT-1');
select app.door(test.id('staff:Wanda'), 'aal2', 'staff_do', 'id_review', jsonb_build_object('id', test.id('book:w2'), 'approve', false, 'code', 'other', 'reason', 'Please send it once more'));
select test.eq('staff can still ask for it again', (select status from app.guest_id where booking_id = test.id('book:w2')), 'rejected');
update app.booking set status = 'accepted' where id = test.id('book:w3');
select test.eq('and then the next stay asks too', (select count(*) from app.guest_id where booking_id = test.id('book:w3')), 0::bigint);
delete from app.guest_id where booking_id = test.id('book:w2');
update app.customer set name = 'Someone Else' where id = test.id('cust:w');
update app.booking set status = 'accepted' where id = test.id('book:w4');
select test.eq('with a new name the ID is asked for again', (select count(*) from app.guest_id where booking_id = test.id('book:w4')), 0::bigint);

-- 3. email about today
select app.outbox_queue('late@example.test', 'Check-out today', '<p>x</p>', 'x', 'transactional', null, 'check_out_due');
select app.outbox_queue('late@example.test', 'Receipt', '<p>x</p>', 'x', 'transactional', null, 'payment_receipt');
update app.notification_outbox set expires_at = expires_at - interval '7 hours' where to_address = 'late@example.test';
select test.eq('a late one is not given to the mail service', (select string_agg(x ->> 'template', ',') from jsonb_array_elements(app.outbox_due(500) -> 'rows') x where x ->> 'to' = 'late@example.test'), 'payment_receipt');
select test.ok('and is closed', app.mail_drop_late() >= 1);
select test.eq('with its reason', (select status || ': ' || left(last_error, 16) from app.notification_outbox where to_address = 'late@example.test' and template = 'check_out_due'), 'failed: Too late to help');
insert into app.staff (id, email, name, role, active) values (test.id('staff:Adwait'), 'adwait@example.test', 'Adwait', 'admin', true);
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', (select id from app.notification_outbox where to_address = 'late@example.test' and template = 'payment_receipt'), 'status', 'retry', 'retryAt', extract(epoch from now())::bigint * 1000, 'error', 'Email address is not verified: late@example.test')));
select test.eq('Admins hear the first refusal, without the address', (select body from app.alert where staff_id = test.id('staff:Adwait') and ref = 'outbox-refused:' || current_date), 'It is tried again by itself. It said: Email address is not verified: an address');

-- 4. night
update app.setting set value = '{"from": 22, "until": 8}' where key = 'push_night';
select test.ok('23:00 is night, noon is not', app.push_is_night((select at from noon) + interval '11 hours') and app.push_is_night((select at from noon) - interval '5 hours') and not app.push_is_night((select at from noon)));
update app.setting set value = '{"from": 8, "until": 8}' where key = 'push_night';
select test.ok('the same hour twice is off', not app.push_is_night((select at from noon) + interval '11 hours'));

-- 5. only a person writes
insert into app.lead (id, form, source, name, email, phone, status) values (test.id('lead:w'), 'contact', 'form', 'Pia Private', 'pia@example.test', '+15555550177', 'new');
select test.ok('at first follow-ups may go', app.email_may_send('pia@example.test', 'marketing') and not app._agent_opted_out('pia@example.test', null));
select app.door(test.id('staff:Wanda'), 'aal2', 'staff_do', 'person_only', jsonb_build_object('id', test.id('lead:w'), 'on', true));
select test.ok('then no marketing and no agent', not app.email_may_send('PIA@example.test', 'marketing') and app._agent_opted_out(null, '+15555550177'));
select test.ok('a booking email still goes', app.email_may_send('pia@example.test', 'transactional'));
select test.eq('the lead says so', app.door(test.id('staff:Wanda'), 'aal2', 'staff_read', 'lead', jsonb_build_object('id', test.id('lead:w'))) ->> 'person_only', 'true');
select test.throws('Finance does not decide it', format($$select app.door(%L, 'aal2', 'staff_do', 'person_only', '{"id":"%s","on":false}')$$, test.id('staff:Finn'), test.id('lead:w')), 'does not allow');
select app.door(test.id('staff:Wanda'), 'aal2', 'staff_do', 'person_only', jsonb_build_object('id', test.id('lead:w'), 'on', false));
select test.ok('and back', app.email_may_send('pia@example.test', 'marketing'));

-- 6. whose call it is
insert into app.customer (id, name, phone, created_at) values (test.id('cust:old'), 'Old Record', '+15555550197', now() - interval '3 years'), (test.id('cust:new'), 'New Guest', '+15555550197', now() - interval '1 day');
select test.eq('the newest record with a number answers', app.api_customer_lookup('{"phone":"+15555550197"}') ->> 'name', 'New Guest');
insert into app.booking (number, listing_id, customer_id, status, check_in, check_out, guests, placed_at) values ('WT-9', test.id('list:w'), test.id('cust:old'), 'requested', current_date + 200, current_date + 203, 1, now());
select test.eq('and the one who asked last before it', app.api_customer_lookup('{"phone":"+15555550197"}') ->> 'name', 'Old Record');

-- 7. what a job did
select app.job_results('[{"name":"waits-job","ok":true,"did":"sent 2"}]'); select app.job_results('[{"name":"waits-job","ok":true,"did":null}]');
select test.eq('a run with nothing to do keeps the last work', (select last_did from app.job_run where name = 'waits-job'), 'sent 2');
select app.note_rest_add('topic-w', 'too short');
select test.eq('a topic that failed rests', app.note_resting(), '["topic-w"]'::jsonb);
update app.note_rest set at = now() - interval '31 days';
select test.eq('for 30 days', app.note_resting(), '[]'::jsonb);

-- 8. captions
select test.ok('an owner caption opens with what owners search for', app.social_compose(2, 'instagram', '2027-01-01') ->> 'caption' like 'Property management for your condo%');

-- 9. two readers, one email
select app.outbox_queue('twice@example.test', 'Once only', '<p>x</p>', 'x', 'transactional');
create function pg_temp.twice() returns integer language sql as $$ select count(*)::integer from jsonb_array_elements(app.outbox_due(500) -> 'rows') x where x ->> 'to' = 'twice@example.test' $$;
select test.eq('the first run takes the email', pg_temp.twice(), 1);
select test.eq('the second does not get it', pg_temp.twice(), 0);
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', (select id from app.notification_outbox where to_address = 'twice@example.test'), 'status', 'held')));
select test.eq('one that could not leave is there for the next run', pg_temp.twice(), 1);
update app.notification_outbox set claimed_until = now() - interval '1 second' where to_address = 'twice@example.test';
select test.eq('and so is one of a run that died', pg_temp.twice(), 1);
insert into app.email_suppression (address, reason) values ('bounced@example.test', 'bounce');
insert into app.chat_thread (id, visitor_key, name, email, status) values (test.id('chat:bounced'), repeat('b', 64), 'Bo', 'bounced@example.test', 'waiting');
select test.eq('staff see that the address bounced', app.s_thread(jsonb_build_object('id', test.id('chat:bounced'))) -> 'mail_ok', 'false'::jsonb);
