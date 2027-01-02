-- 0282 to 0284: two waves of Sales, a call before the first email, calls booked from weekly hours, four tries by phone, and owners a partner hands in.
set timezone to 'America/Toronto';
select test.suite('lead work');
create temp table keep82 as select key, value from app.setting;
update app.lead set owner_id = (select id from app.staff where role = 'admin' limit 1) where owner_id is null;   -- leads of the suites before: not open here
update app.staff set active = false where role = 'sales';
select test.mk_staff('Lw_adm', 'admin'); select test.mk_staff('Lw_sal', 'sales'); select test.mk_staff('Lw_com', 'sales'); select test.mk_staff('Lw_gus', 'guest_support'); select test.mk_staff('Lw_fin', 'finance');
insert into app.staff_pay (staff_id, monthly_salary_cents) values (test.id('staff:Lw_sal'), 300000);
create function pg_temp.d(who text, act text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', 'staff_do', act, p) $$;
create function pg_temp.r(who text, act text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', 'staff_read', act, p) $$;
create function pg_temp.lead(e text) returns uuid language sql as $$ select id from app.lead where (email = e or name = e) order by created_at desc limit 1 $$;
create function pg_temp.ask(n text, p_form text default 'contact', p_phone text default null) returns jsonb language sql as $$
  select app.capture(jsonb_build_object('form', p_form, 'name', 'Lead ' || n, 'email', n || '82@example.test', 'phone', p_phone, 'message', 'Hello'), 'v82-' || n, 'rk82-' || n) $$;
create function pg_temp.mail(who text, n text) returns jsonb language sql as $$
  select pg_temp.d(who, 'lead_email', jsonb_build_object('id', pg_temp.lead(n || '82@example.test'), 'subject', 'About your question ' || n, 'body', 'Thank you for your question.', 'html', '<p>x</p>', 'text', 'x')) $$;

-- ---------------------------------------------------------------- waves
select pg_temp.ask('off');
select test.eq('off as it ships: both of Sales get the alert at once', (select count(*) from app.alert where ref = 'lead:' || pg_temp.lead('off82@example.test') and staff_id in (test.id('staff:Lw_sal'), test.id('staff:Lw_com'))), 2::bigint);
update app.setting set value = '{"on": true, "first": "salary", "minutes": 10}' where key = 'lead_waves';
select pg_temp.ask('one', 'contact', '+15550108201');
select test.eq('on: the first wave alone gets the alert', (select string_agg(s.name, ',') from app.alert a join app.staff s on s.id = a.staff_id where a.ref = 'lead:' || pg_temp.lead('one82@example.test') and s.role = 'sales'), 'Lw_sal');
select test.ok('the second wave reads when it opens and no contact', (select (j ->> 'opens_at') is not null and j ->> 'email' is null and j ->> 'phone' is null from (select pg_temp.r('Lw_com', 'lead', jsonb_build_object('id', pg_temp.lead('one82@example.test'))) j) x));
select pg_temp.ask('ownw', 'owner_application', '+15550108230');
create function pg_temp.appl(who text) returns jsonb language sql as $$ select a from jsonb_array_elements(pg_temp.r(who, 'owners', '{}') -> 'applications') a where a ->> 'id' = pg_temp.lead('ownw82@example.test')::text $$;
select test.ok('the owners page keeps the contact back too', (select j ->> 'name' = 'Lead ownw' and j ->> 'email' is null and j ->> 'phone' is null and j ->> 'message' is null and j -> 'detail' = '{}' from (select pg_temp.appl('Lw_com') j) x) and pg_temp.appl('Lw_sal') ->> 'email' = 'ownw82@example.test');
select test.ok('the first wave reads it all', (select j ->> 'opens_at' is null and j ->> 'phone' = '+15550108201' from (select pg_temp.r('Lw_sal', 'lead', jsonb_build_object('id', pg_temp.lead('one82@example.test'))) j) x));
select test.throws('the second wave cannot take it yet', $$select pg_temp.d('Lw_com', 'lead_take', jsonb_build_object('id', pg_temp.lead('one82@example.test')))$$, 'open to you from');
select test.throws('nor by an outcome', $$select pg_temp.d('Lw_com', 'lead_outcome', jsonb_build_object('id', pg_temp.lead('one82@example.test'), 'how', 'call', 'result', 'reached'))$$, 'open to you from');
select test.throws('nor as its owner', $$select pg_temp.d('Lw_com', 'lead_assign', jsonb_build_object('id', pg_temp.lead('one82@example.test'), 'staff_id', test.id('staff:Lw_com')))$$, 'open to you from');
update app.lead set created_at = now() - interval '11 minutes' where id = pg_temp.lead('off82@example.test');
select test.eq('the next open lead skips the one that waits', (pg_temp.d('Lw_com', 'lead_take', '{}') ->> 'id')::uuid, pg_temp.lead('off82@example.test'));
select pg_temp.d('Lw_adm', 'lead_assign', jsonb_build_object('id', pg_temp.lead('one82@example.test'), 'staff_id', test.id('staff:Lw_com')));
select test.eq('an Admin may give it to anybody', (select owner_id from app.lead where id = pg_temp.lead('one82@example.test')), test.id('staff:Lw_com'));
update app.lead set owner_id = null, created_at = now() - interval '11 minutes' where id = pg_temp.lead('one82@example.test');
select app.lead_waves_tell(), app.lead_waves_tell();
select test.eq('ten minutes later the second wave is told, once', (select count(*) from app.alert where ref = 'lead:' || pg_temp.lead('one82@example.test') and staff_id = test.id('staff:Lw_com')), 1::bigint);
select pg_temp.d('Lw_com', 'lead_take', jsonb_build_object('id', pg_temp.lead('one82@example.test')));
select test.throws('and only one person has it', $$select pg_temp.d('Lw_gus', 'lead_take', jsonb_build_object('id', pg_temp.lead('one82@example.test')))$$, 'just before you');
delete from app.staff_pay where staff_id = test.id('staff:Lw_sal');
select test.eq('nobody in the first wave: everybody is first', app.lead_wave(test.id('staff:Lw_com')), 1);

-- ---------------------------------------------------------------- call first
select test.throws('no email before the call', $$select pg_temp.mail('Lw_com', 'one')$$, 'Call first');
select test.ok('the page says so', (pg_temp.r('Lw_com', 'lead', jsonb_build_object('id', pg_temp.lead('one82@example.test'))) ->> 'call_first')::boolean);
select pg_temp.d('Lw_com', 'lead_outcome', jsonb_build_object('id', pg_temp.lead('one82@example.test'), 'how', 'text', 'result', 'left_message'));
select test.throws('a text is not a call', $$select pg_temp.mail('Lw_com', 'one')$$, 'Call first');
select pg_temp.d('Lw_com', 'lead_outcome', jsonb_build_object('id', pg_temp.lead('one82@example.test'), 'how', 'call', 'result', 'no_answer'));
select test.lives('a call nobody answered is enough', $$select pg_temp.mail('Lw_com', 'one')$$);
select test.lives('no phone number: write at once', $$select pg_temp.mail('Lw_com', 'off')$$);
select pg_temp.ask('wrote', 'contact', '+15550108202');
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status, lead_id) values ('m82@example.test', 'wrote82@example.test', 'hello@example.test', 'Re', 'An answer', now(), 'filed', pg_temp.lead('wrote82@example.test'));
select test.lives('a person who wrote to us gets an answer', $$select pg_temp.mail('Lw_sal', 'wrote')$$);
select pg_temp.ask('sup', 'contact', '+15550108203');
select test.lives('the rule is for Sales', $$select pg_temp.mail('Lw_gus', 'sup')$$);
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('lw-loft', 'property', 'Lead Loft', 'Downtown', 'toronto', 10000, 'night', 'condo', 2);
create temp table B82 as select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'lw-loft', 'check_in', current_date + 40, 'check_out', current_date + 43, 'guests', 1, 'name', 'Stay Lead', 'email', 'stay82@example.test', 'phone', '+15550108204'), 'v82-s', 'rk82-s') ->> 'booking_id')::uuid as id;
select test.ok('the request says so to Sales, not to Guest support', (pg_temp.r('Lw_sal', 'stay', jsonb_build_object('id', (select id from B82))) ->> 'call_first')::boolean and not (pg_temp.r('Lw_gus', 'stay', jsonb_build_object('id', (select id from B82))) ->> 'call_first')::boolean);
select test.throws('no offer before the call', $$select pg_temp.d('Lw_sal', 'offer_send', jsonb_build_object('id', (select id from B82)))$$, 'Call first');
update app.lead set owner_id = test.id('staff:Lw_com') where id = pg_temp.lead('stay82@example.test');
select test.ok('a colleague has the lead: the call is theirs, and nobody else waits for it', not (pg_temp.r('Lw_sal', 'stay', jsonb_build_object('id', (select id from B82))) ->> 'call_first')::boolean and (pg_temp.r('Lw_com', 'stay', jsonb_build_object('id', (select id from B82))) ->> 'call_first')::boolean);
select test.lives('so the offer is not stopped', $$select app.lead_call_first(test.id('staff:Lw_sal'), 'stay:' || (select id from B82))$$);
update app.lead set owner_id = null where id = pg_temp.lead('stay82@example.test');
select pg_temp.d('Lw_sal', 'lead_outcome', jsonb_build_object('id', pg_temp.lead('stay82@example.test'), 'how', 'call', 'result', 'reached'));
select test.lives('after the call the offer goes', $$select pg_temp.d('Lw_sal', 'offer_send', jsonb_build_object('id', (select id from B82)))$$);

-- ---------------------------------------------------------------- a booked call
select test.eq('off as it ships: no link', pg_temp.ask('own0', 'owner_application') ->> 'call_token', null);
update app.setting set value = value || '{"on": true, "notice_hours": 4, "days_ahead": 14, "minutes": 30, "at_once": 1}' where key = 'call_booking';
update app.setting set value = (select jsonb_agg(jsonb_build_object('day', d::text, 'from', '10:00', 'until', '12:00')) from generate_series(0, 6) d) where key = 'call_hours';
create temp table C82 as select pg_temp.ask('own1', 'owner_application') ->> 'call_token' as one, pg_temp.ask('own2', 'partner_application', '+15550108206') ->> 'call_token' as two, pg_temp.ask('gst', 'contact') ->> 'call_token' as guest;
select test.ok('an owner and a partner get a link, a guest not', (select one ~ '^[a-f0-9]{64}$' and two ~ '^[a-f0-9]{64}$' and guest is null from C82));
-- by hand: 10:00 to 12:00 in halves of an hour is 4 times a day
select test.eq('the times of a day', (select string_agg(to_char(s, 'HH24:MI'), ',' order by s) from unnest(app.call_slots()) s where s::date = current_date + 2), '10:00,10:30,11:00,11:30');
create temp table T82 as select ((current_date + 2) + time '10:30')::timestamptz as a, ((current_date + 2) + time '11:00')::timestamptz as b;
select test.throws('without a phone number we cannot call', $$select app.call_book((select one from C82), (select a from T82))$$, 'phone number we call');
select test.throws('a time outside the hours is refused', $$select app.call_book((select two from C82), (select a + interval '5 hours' from T82))$$, 'just taken');
select app.call_book((select one from C82), (select a from T82), '+15550108205');
select test.throws('a time is given once', $$select app.call_book((select two from C82), (select a from T82))$$, 'just taken');
select test.ok('the page shows the time and only the end of the number', (select (j ->> 'booked_at')::timestamptz = (select a from T82) and j ->> 'phone' = '8205' and j::text not like '%own182@%' from (select app.call_page((select one from C82)) j) x));
select test.eq('one To do on the day of the call', (select count(*) || '|' || min(due - current_date) || '|' || bool_and(title like 'Call Lead own1 on % at 10:30 a.m.: they booked this time') from app.todo where ref = 'lead:' || pg_temp.lead('own182@example.test') and done_at is null), '1|2|true');
select pg_temp.d('Lw_sal', 'lead_take', jsonb_build_object('id', pg_temp.lead('own182@example.test')));
select test.ok('a claim with a booked call does not end', (select claim_until is null from app.lead where id = pg_temp.lead('own182@example.test')));
create function pg_temp.mails() returns text language sql as $$ select coalesce(string_agg(x ->> 'kind' || ':' || split_part(x ->> 'to', '@', 1), ',' order by x ->> 'to'), 'none') from jsonb_array_elements(app.call_mails()) x $$;
create function pg_temp.sent() returns void language sql as $$ select app.call_mail_done((x ->> 'id')::uuid, x ->> 'kind', (x ->> 'slot_at')::timestamptz) from jsonb_array_elements(app.call_mails()) x $$;
select test.eq('a confirmation', pg_temp.mails(), 'booked:own182');
select pg_temp.sent();
select test.eq('once', pg_temp.mails(), 'none');
select app.call_book((select one from C82), (select b from T82));
select test.eq('moved: a new confirmation, and the first time is open again', pg_temp.mails() || '|' || ((select a from T82) = any (app.call_slots())), 'booked:own182|true');
select pg_temp.sent();
update app.lead_meeting set slot_at = now() + interval '2 hours', mailed = extract(epoch from now() + interval '2 hours')::bigint::text, booked_at = now() - interval '1 day' where token = (select one from C82);
select test.eq('a reminder before the call', pg_temp.mails(), 'reminder:own182');
select pg_temp.sent();
select test.eq('once too', pg_temp.mails(), 'none');
update app.lead_meeting set slot_at = now() + interval '10 minutes', mailed = extract(epoch from now() + interval '10 minutes')::bigint::text, reminded_for = now() + interval '10 minutes' where token = (select one from C82);
select pg_temp.mails(), pg_temp.mails();
select test.eq('the person who has the lead is told just before, once', (select count(*) || '|' || bool_and(staff_id = test.id('staff:Lw_sal')) from app.alert where code = 'call_booked' and ref like '%:soon%'), '1|true');
select app.call_cancel((select one from C82));
select test.eq('cancelled by the person: an email, and the To do is for today', pg_temp.mails() || '|' || (select title || '|' || (due = current_date) from app.todo where ref = 'lead:' || pg_temp.lead('own182@example.test')), 'cancelled:own182|Contact Lead own1: the booked call was cancelled|true');
select pg_temp.sent();
select app.call_book((select two from C82), (select a from T82));
select test.throws('Finance does not touch it', $$select pg_temp.d('Lw_fin', 'lead_meeting', jsonb_build_object('id', pg_temp.lead('own282@example.test'), 'act', 'cancel'))$$, 'role does not allow');
select test.eq('staff see the booked calls', (select count(*) from jsonb_array_elements(pg_temp.r('Lw_gus', 'lead_meetings', '{}') -> 'calls')), 1::bigint);
select test.throws('a link is an email too: call first', $$select pg_temp.d('Lw_sal', 'lead_meeting', jsonb_build_object('id', pg_temp.lead('own282@example.test'), 'act', 'link'))$$, 'Call first');
select pg_temp.d('Lw_gus', 'lead_meeting', jsonb_build_object('id', pg_temp.lead('own282@example.test'), 'act', 'cancel', 'note', 'We are closed that day.'));
select test.eq('not mailed yet, so nothing to take back', pg_temp.mails(), 'none');
select test.eq('staff send the link', pg_temp.d('Lw_gus', 'lead_meeting', jsonb_build_object('id', pg_temp.lead('own282@example.test'), 'act', 'link')) ->> 'token', (select two from C82));
select test.ok('pressed twice is one email', (select (j ->> 'again')::boolean and j ->> 'token' is null from (select pg_temp.d('Lw_gus', 'lead_meeting', jsonb_build_object('id', pg_temp.lead('own282@example.test'), 'act', 'link')) j) x));
select app.call_book((select two from C82), (select a from T82));
update app.lead set status = 'spam' where id = pg_temp.lead('own282@example.test');
select test.eq('spam: the time is open again and no email goes', (select status from app.lead_meeting where token = (select two from C82)) || '|' || pg_temp.mails(), 'cancelled|none');
select test.eq('a wrong link shows nothing', app.call_page(repeat('a', 64)), null::jsonb);
-- applied twice, booked on the later one, merged into the first
create temp table G82 as select (j ->> 'lead_id')::uuid as keep, null::uuid as other, null::text as token from (select pg_temp.ask('twice', 'owner_application', '+15550108231') j) x;
update G82 set (other, token) = (select (j ->> 'lead_id')::uuid, j ->> 'call_token' from (select pg_temp.ask('twice', 'owner_application', '+15550108231') j) x);
select app.call_book((select token from G82), (select a from T82));
select pg_temp.sent();
select pg_temp.d('Lw_gus', 'lead_merge', (select jsonb_build_object('keep', keep, 'other', other) from G82));
select test.eq('a merge keeps the booked call, its link and its To do, and nobody is written to', (select m.status || '|' || (m.token = G82.token) || '|' || pg_temp.mails() || '|' || (select count(*) from app.todo where ref = 'lead:' || G82.keep and done_at is null and title like 'Call Lead twice on %') from app.lead_meeting m join G82 on G82.keep = m.lead_id), 'booked|true|none|1');
create temp table V82 as select (app.call_page(token) ->> 'seq')::integer as n from G82;
update app.lead_meeting set created_at = created_at - interval '1 minute' where token = (select token from G82);   -- a minute goes by
select app.call_book((select token from G82), (select b from T82));
select test.ok('a moved call has a higher version for the calendar', (select (app.call_page(token) ->> 'seq')::integer from G82) > (select n from V82));
-- a lead a partner handed in, with a booked call, of somebody who then deletes the account
insert into app.lead (name, email, source, form, brand_id, role_hint) values ('Gone Soon', 'gone82@example.test', 'partner', 'partner_lead', 'boook', 'property_owner');
select app.lead_meeting_token(pg_temp.lead('gone82@example.test'));
update app.lead_meeting set status = 'booked', slot_at = now() + interval '1 day', booked_at = now() where lead_id = pg_temp.lead('gone82@example.test');
select app.lead_todo(pg_temp.lead('gone82@example.test'), 'Call Gone Soon');
create temp table X82 as select pg_temp.lead('gone82@example.test') as lead, md5(random()::text) || md5(random()::text) as s;
insert into app.customer (kind, name, email) values ('property_owner', 'Gone Soon', 'gone82@example.test');
insert into app.customer_session (token_hash, customer_id, expires_at) select app.token_hash(s), (select id from app.customer where email = 'gone82@example.test'), now() + interval '1 day' from X82;
select app.account_delete((select s from X82));
select test.eq('a deleted account takes its booked call and To do along', (select (select count(*) from app.lead_meeting where lead_id = X82.lead) || '|' || (select count(*) from app.todo where ref = 'lead:' || X82.lead) || '|' || (select coalesce(name, '-') from app.lead where id = X82.lead) from X82), '0|0|-');

-- ---------------------------------------------------------------- only a phone number: four tries
select app.lead_phone(jsonb_build_object('browser', '00000000-0000-4000-8000-000000820001', 'kind', 'photos', 'phone', '+15550108210', 'about', '/book/lw-loft', 'visitor', 'v82-p'));
create function pg_temp.p82() returns app.lead language sql as $$ select l from app.lead l where phone = '+15550108210' $$;
create function pg_temp.try82() returns void language sql as $$ select pg_temp.d('Lw_sal', 'lead_outcome', jsonb_build_object('id', (pg_temp.p82()).id, 'how', 'call', 'result', 'no_answer')) $$;
update app.lead set created_at = now() - interval '11 minutes' where id = (pg_temp.p82()).id;
select pg_temp.try82();
select test.eq('no answer: the next try is 20 hours later', (pg_temp.p82()).phone_tries || '|' || ((pg_temp.p82()).follow_up_at between now() + interval '19 hours 59 minutes' and now() + interval '20 hours'), '1|true');
select app.lead_phone_follow(true, now() + interval '21 hours'), app.lead_follow(now() + interval '21 hours');
select test.eq('texts are off: a To do to call', (select title || '|' || (done_at is null) from app.todo where ref = 'lead:' || (pg_temp.p82()).id) || '|' || (select count(*) from app.text_outbox where to_e164 = '+15550108210'), 'Call again, try 2 of 4: +15550108210|true|0');
select test.eq('staff see how many people are in it', pg_temp.r('Lw_adm', 'lead_followups', '{}') -> 'phone', '{"people": 0, "texts": false}'::jsonb);
select pg_temp.try82();
select test.eq('then 44 hours', (pg_temp.p82()).phone_tries || '|' || ((pg_temp.p82()).follow_up_at between now() + interval '43 hours 59 minutes' and now() + interval '44 hours'), '2|true');
select test.eq('and is counted while it waits', pg_temp.r('Lw_adm', 'lead_followups', '{}') #>> '{phone,people}', '1');
update app.setting set value = 'true' where key = 'phone_step_texts';
update app.setting set value = '30' where key = 'lead_text_daily';
delete from app.text_stop_sync; insert into app.text_stop_sync (synced_at) values (now());
create temp table D82 as select (((now() at time zone 'America/Toronto')::date + 3) + time '12:00') at time zone 'America/Toronto' as noon, (((now() at time zone 'America/Toronto')::date + 3) + time '22:00') at time zone 'America/Toronto' as night;
update app.text_stop_sync set synced_at = now() + interval '3 days';
select test.eq('no line, or at night: no text', (select (app.lead_phone_follow(false, noon) ->> 'texts') || (app.lead_phone_follow(true, night) ->> 'texts') from D82), '00');
select test.eq('on, connected and by day: the step is a text', (select app.lead_phone_follow(true, noon) ->> 'texts' from D82) || '|' || (pg_temp.p82()).phone_tries || '|' || ((pg_temp.p82()).follow_up_at = (select noon + interval '92 hours' from D82)), '1|3|true');
select test.ok('without our words about them or a name', (select count(*) = 1 and bool_and(body not like '%lw-loft%' and length(body) <= 320) from app.text_outbox where to_e164 = '+15550108210'));
update app.setting set value = 'false' where key = 'phone_step_texts';
select pg_temp.try82();
select test.ok('after four tries nothing more', (select (l).phone_tries = 4 and (l).follow_up_at is null from (select pg_temp.p82() l) x));
select app.lead_phone_follow(false, now());
delete from app.todo where ref = 'phone_steps_late';   -- the steps of three days ahead, above, opened and closed one
insert into app.todo (kind, title, role, url, ref, due) select 'lead', 'x', 'sales', '/staff/leads/' || (pg_temp.p82()).id, 'lead:' || (pg_temp.p82()).id, current_date - 1 on conflict (ref) do update set due = excluded.due, done_at = null;
select app.lead_phone_follow(false), app.lead_phone_follow(false);
select test.eq('a step nobody did for a day is told to an Admin, once', (select count(*) || '|' || min(url) || '|' || min(role) from app.todo where ref = 'phone_steps_late' and done_at is null), '1|/staff/leads/' || (pg_temp.p82()).id || '|admin');
update app.todo set done_at = now() where ref = 'lead:' || (pg_temp.p82()).id;
select app.lead_phone_follow(false);
select test.eq('and closes by itself', (select count(*) from app.todo where ref = 'phone_steps_late' and done_at is null), 0::bigint);

-- ---------------------------------------------------------------- a partner hands in an owner
create temp table P82 as select pg_temp.d('Lw_adm', 'partner_add', '{"name": "Hana Hands", "email": "hana82@example.test"}') as j;
create function pg_temp.hand(p jsonb) returns jsonb language sql as $$ select app.partner_lead_add((select (j ->> 'id')::uuid from P82), (select j ->> 'key' from P82), p) $$;
create function pg_temp.page() returns jsonb language sql as $$ select app.partner_portal((select (j ->> 'id')::uuid from P82), (select j ->> 'key' from P82)) $$;
select test.throws('only after the agreement is signed', $$select pg_temp.hand('{"name": "Olga Own", "phone": "+15550108220", "agreed": true}')$$, 'agreement is signed');
select app.partner_sign((select (j ->> 'id')::uuid from P82), (select j ->> 'key' from P82), 'Hana Hands', true, pg_temp.page() #>> '{agreement,sha256}', null);
select test.throws('only with the owner''s yes', $$select pg_temp.hand('{"name": "Olga Own", "phone": "+15550108220"}')$$, 'agreed that we contact');
select test.throws('a wrong key adds nothing', $$select app.partner_lead_add((select (j ->> 'id')::uuid from P82), repeat('b', 64), '{"name": "Olga Own", "phone": "+15550108220", "agreed": true}')$$, 'not valid');
select pg_temp.hand('{"name": "Olga Own", "phone": "+15550108220", "email": "olga82@example.test", "city": "Toronto", "about": "Two condos", "agreed": true}');
select test.eq('an open lead of this partner for Sales, with a To do', (select l.form || '|' || (l.partner_id = (select (j ->> 'id')::uuid from P82)) || '|' || (l.owner_id is null) || '|' || t.role from app.lead l join app.todo t on t.ref = 'lead:' || l.id where l.email = 'olga82@example.test'), 'partner_lead|true|true|sales');
-- somebody we knew: the same answer and a neutral stage for the partner, no lead, and the team reads it
select test.eq('a person we knew gets the same answer', pg_temp.hand('{"name": "O. Own", "phone": "+15550108220", "agreed": true}'), '{"ok": true}'::jsonb);
select test.eq('no second lead, and the lead says so', (select count(*) from app.lead where form = 'partner_lead' and app.text_stop_key(phone) = app.text_stop_key('+15550108220')) || '|' || (select count(*) from app.lead_note where lead_id = pg_temp.lead('olga82@example.test') and body like '%Hana Hands handed in this person too%no fee%'), '1|1');
create function pg_temp.known() returns jsonb language sql as $$ select h from jsonb_array_elements(pg_temp.page() -> 'handed') h where h ->> 'name' = 'O. Own' $$;
select test.eq('the partner reads the first stage, as for anybody', pg_temp.known() - 'at', '{"name": "O. Own", "stage": "sent", "fee_cents": null}'::jsonb);
update app.setting set value = value || '{"per_day": 2}' where key = 'partner_leads';
select test.throws('a person we knew counts toward the day', $$select pg_temp.hand('{"name": "Third One", "phone": "+15550108221", "agreed": true}')$$, 'all we can take in one day');
update app.setting set value = value || '{"per_day": 20}' where key = 'partner_leads';
update app.partner_known set created_at = created_at - interval '1 hour';   -- below, the first of the list is the new owner
select test.eq('no agent writes to this person first', (select count(*) from app._agent_work('sales') w where w.ref like '%' || pg_temp.lead('olga82@example.test') || '%'), 0::bigint);
create function pg_temp.stage() returns text language sql as $$ select (pg_temp.page() #>> '{handed,0,stage}') || ':' || coalesce(pg_temp.page() #>> '{handed,0,fee_cents}', '-') $$;
select test.eq('stage: with our team', pg_temp.stage(), 'sent:-');
select test.ok('the page shows no contact', pg_temp.page()::text not like '%olga82@%' and pg_temp.page()::text not like '%0108220%');
select pg_temp.d('Lw_sal', 'lead_outcome', jsonb_build_object('id', pg_temp.lead('olga82@example.test'), 'how', 'call', 'result', 'reached'));
select test.eq('stage: we talk', pg_temp.stage(), 'talking:-');
create temp table O82 as select (pg_temp.d('Lw_sal', 'owner_approve', jsonb_build_object('lead_id', pg_temp.lead('olga82@example.test'))) ->> 'id')::uuid as id;
select test.eq('stage: an owner with us', pg_temp.stage(), 'joined:-');
select set_config('app.staff_id', test.id('staff:Lw_adm')::text, false);
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, owner_id, status) select 'lw-olga', 'property', 'Olga Loft', 'Downtown', 'toronto', 10000, 'night', 'condo', 2, id, 'draft' from O82;
insert into app.partner_commission (partner_id, kind, owner_id, amount_cents) select (select (j ->> 'id')::uuid from P82), 'owner', id, 25000 from O82 on conflict (owner_id) do nothing;
select test.eq('stage: live, with the flat fee', pg_temp.stage(), 'live:25000');
select test.eq('and the one we knew still says nothing more', pg_temp.known() ->> 'stage', 'sent');
create temp table F82 as select id from app.partner_commission where owner_id = (select id from O82);
select pg_temp.d('Lw_fin', 'commission_decide', jsonb_build_object('id', (select id from F82), 'decision', 'approve'));
create temp table Y82 as select y.* from app.payout y join app.partner_commission c on c.payout_id = y.id where c.id = (select id from F82);
select test.eq('approved: the fee waits for a hand, and no job takes it', (select status || '|' || amount_cents || '|' || hold_reason from Y82) || '|' || (select count(*) from jsonb_array_elements(app.payout_claim(200)) x where x ->> 'id' = (select id::text from Y82)) || '|' || (select count(*) from app.todo where ref = 'payout_manual:' || (select id from Y82) and done_at is null and role = 'finance'), 'held|25000|Paid by hand|0|1');
select test.throws('and nobody lets it go to the job', $$select pg_temp.d('Lw_fin', 'payout_hold', jsonb_build_object('id', (select id from Y82), 'hold', false))$$, 'sent by hand');
select pg_temp.d('Lw_fin', 'payout_manual', jsonb_build_object('id', (select id from Y82), 'reference', 'BANK-82'));
select test.eq('Finance records it', (select status from app.payout where id = (select id from Y82)) || '|' || (pg_temp.page() #>> '{commissions,0,paid}') || '|' || (select count(*) from app.todo where ref = 'payout_manual:' || (select id from Y82) and done_at is null), 'sent|sent|0');

update app.setting s set value = k.value from keep82 k where k.key = s.key and k.value is distinct from s.value;
update app.staff set active = true where role = 'sales';
select set_config('app.staff_id', '', false);
