-- The every-brand list (0042): notification choices, fallbacks, the terms pop-up, data checks, the birthday credit,
-- the social plan and lead origin and merge.
set timezone to 'America/Toronto';
select test.suite('every brand');
select test.mk_staff('Sue', 'sales');
select test.mk_staff('Ari', 'admin');
update app.setting set value = '{"enabled": true, "per_day": 3}' where key = 'notice_texts';
select test.mk_staff('Finn', 'finance');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
insert into app.customer (kind, name, email, phone, email_verified) values ('guest', 'Nora', 'nora.notify@example.test', '+15550100191', true);
create temp table nc as select id, pg_temp.session(id) as s from app.customer where email = 'nora.notify@example.test';

-- ---------------------------------------------------------------- notification choices
select test.eq('money is locked', app.notify_type_of('stay_charge_proposed'), 'money');
select test.eq('reminders are optional', app.notify_type_of('check_in_soon'), 'reminders');
select test.eq('an unknown code is a booking notice (locked on)', app.notify_type_of('something_new'), 'booking');
select app.account_notify_save((select s from nc), '{"frequency": "daily", "types": {"reviews": {"email": false, "push": false, "text": false}, "news": {"email": true, "push": true, "text": false}, "money": {"email": false}}}');
select test.ok('a locked kind cannot be switched off', (app.notify_plan('c:' || (select id from nc), 'payment_receipt') ->> 'email')::boolean);
select test.eq('an optional kind is off', app.notify_plan('c:' || (select id from nc), 'review_request') ->> 'email', 'false');
select test.ok('the page shows every guest kind, money always on', (select bool_and((t ->> 'locked')::boolean = false or (t ->> 'email')::boolean) from jsonb_array_elements(app.account_notify_prefs((select s from nc)) -> 'types') t));
select app.notice_add((select id from nc), null, 'rewards_earned', 'Points arrived', 'You got points.', '/account/rewards', false, '{}', 'nb:1');
select app.notice_add((select id from nc), null, 'payment_receipt', 'Receipt', 'Paid.', '/account', false, '{}', 'nb:2');
create temp table mails as select app.notices_to_email(50) as j;
select test.ok('a locked notice is emailed at once', (select j @> jsonb_build_array(jsonb_build_object('code', 'payment_receipt', 'customer_id', (select id from nc))) from mails));
select test.ok('a daily-summary notice waits for the summary', (select not (j @> jsonb_build_array(jsonb_build_object('code', 'rewards_earned', 'customer_id', (select id from nc)))) from mails) and exists (select from app.notify_digest_item where who = 'c:' || (select id from nc)));
select test.ok('the account still keeps every notice', (select count(*) = 2 from app.notice where customer_id = (select id from nc)));
update app.notify_setting set digest_sent_at = now() - interval '2 days' where who = 'c:' || (select id from nc);
update app.setting set value = '0' where key = 'notify_digest_hour';
create temp table dg as select app.notify_digest_due() as j;
select test.ok('the summary is handed to the server once', (select j @> jsonb_build_array(jsonb_build_object('who', 'c:' || (select id from nc))) from dg) and not exists (select from app.notify_digest_item where who = 'c:' || (select id from nc)));
-- quiet hours: no text, the email held
select app.account_notify_save((select s from nc), jsonb_build_object('frequency', 'instant', 'quiet_on', true, 'quiet_from', to_char((now() at time zone 'America/Toronto') - interval '1 hour', 'HH24:MI'), 'quiet_until', to_char((now() at time zone 'America/Toronto') + interval '2 hours', 'HH24:MI'),
  'types', '{"reviews": {"email": true, "push": true, "text": true}}'::jsonb));
select app.notice_add((select id from nc), null, 'review_replied', 'We replied', 'Reply.', '/account', true, '{}', 'nb:3');
select test.ok('in quiet hours an optional notice is held and not texted', (select send_after is not null from app.notice where once_key = 'nb:3') and not exists (select from app.text_outbox t join app.notice n on n.id = t.notice_id where n.once_key = 'nb:3'));
select app.notice_add((select id from nc), null, 'stay_charge_proposed', 'Charge', 'A charge.', '/account', true, '{}', 'nb:4');
select test.ok('a money text still goes in quiet hours', exists (select from app.text_outbox t join app.notice n on n.id = t.notice_id where n.once_key = 'nb:4'));

-- ---------------------------------------------------------------- fallbacks
insert into app.text_outbox (notice_id, to_e164, body, status, created_at) select id, '+15550100191', 'An old text from yesterday', 'queued', now() - interval '25 hours' from app.notice where once_key = 'nb:4';
select test.ok('a text older than a day is never taken', not exists (select from jsonb_array_elements(app.texts_take(50)) j where j ->> 'body' = 'An old text from yesterday'));
select test.ok('and it is dropped', app.texts_drop_stale() >= 1);
select app.text_result((select t.id from app.text_outbox t join app.notice n on n.id = t.notice_id where n.once_key = 'nb:4' and t.body <> 'An old text from yesterday' limit 1), 'failed', null, 'no route');
select test.ok('a failed text tells the person once', (select count(*) = 1 from app.notice where customer_id = (select id from nc) and code = 'text_failed'));

-- ---------------------------------------------------------------- terms pop-up
select test.throws('staff cannot publish terms', $$select pg_temp.door('Sue', 'admin_do', 'terms_publish', '{"title":"New terms","summary":"We changed the cancellation rules for stays."}')$$, 'administrators');
select pg_temp.door('Ari', 'admin_do', 'terms_publish', '{"audience":"all","title":"New terms","summary":"We changed the cancellation rules for stays.","url":"/terms"}');
select test.ok('a guest sees it', (app.account_terms_pending((select s from nc)) ->> 'title') = 'New terms');
select app.account_terms_ack((select s from nc), (select id from app.terms_notice order by id desc limit 1));
select test.ok('once', app.account_terms_pending((select s from nc)) is null);
select test.ok('and the click is logged', exists (select from app.audit_log where action = 'terms.acknowledged' and actor = 'c:' || (select id from nc)));
select test.ok('staff see it too', (pg_temp.door('Sue', 'staff_read', 'terms_pending', '{}') ->> 'title') = 'New terms');
select pg_temp.door('Sue', 'staff_do', 'terms_ack', jsonb_build_object('id', (select id from app.terms_notice order by id desc limit 1)));
select test.ok('and confirm it once', pg_temp.door('Sue', 'staff_read', 'terms_pending', '{}') is null);

-- ---------------------------------------------------------------- data checks
insert into app.customer (kind, name, email) values ('guest', 'Mono', 'mono.name@example.test');
create temp table dc as select id, pg_temp.session(id) as s from app.customer where email = 'mono.name@example.test';
select test.ok('one name and no phone are warnings', (select app.account_data_checks(s) @> '[{"code": "name", "level": "warn"}, {"code": "phone", "level": "warn"}]' from dc));
select test.throws('a fix needs a first and last name', $$select app.account_fix((select s from dc), '{"fix":"name","value":"Mono"}')$$, 'first and last');
select app.account_fix((select s from dc), '{"fix":"name","value":"Mono Lastname"}');
select app.account_fix((select s from dc), '{"fix":"phone","value":"(416) 555-0199"}');
select test.eq('fixed inline, phone normalised', (select name || ' ' || phone from app.customer where id = (select id from dc)), 'Mono Lastname +14165550199');
select test.eq('nothing left to check', (select jsonb_array_length(app.account_data_checks(s)) from dc), 0);

-- ---------------------------------------------------------------- birthday credit
update app.customer set birthday = make_date(1990, extract(month from (now() at time zone 'America/Toronto'))::integer, extract(day from (now() at time zone 'America/Toronto'))::integer), birthday_set_at = now() - interval '40 days' where id = (select id from nc);
select test.ok('a credit on the birthday', app.birthday_credits() >= 1);
select test.eq('worth $25', (select value_cents from app.reward_code where customer_id = (select id from nc) and kind = 'credit'), 2500);
select test.eq('once a year', app.birthday_credits(), 0);

-- ---------------------------------------------------------------- social plan
select test.throws('finance does not run the social plan', $$select pg_temp.door('Finn', 'staff_read', 'social', '{}')$$, 'role');
create temp table sg as select pg_temp.door('Sue', 'staff_do', 'social', jsonb_build_object('do', 'generate', 'month', (date_trunc('month', now()) + interval '2 months')::date)) as j;
select test.ok('a month of drafts for each channel', (select (j ->> 'created')::integer = 36 from sg));
create function pg_temp.post() returns uuid language sql as $$ select id from app.social_plan_post where status = 'draft' order by day, channel limit 1 $$;
select test.throws('nothing is posted unapproved', format($$select pg_temp.door('Sue', 'staff_do', 'social', '{"do":"posted","id":"%s"}')$$, pg_temp.post()), 'Approve this post');
create temp table p1 as select pg_temp.post() as id;
select pg_temp.door('Sue', 'staff_do', 'social', jsonb_build_object('do', 'approve', 'id', (select id from p1)));
select pg_temp.door('Sue', 'staff_do', 'social', jsonb_build_object('do', 'save', 'id', (select id from p1), 'caption', 'An edited caption for the post.'));
select test.eq('an edit sends it back to draft', (select status from app.social_plan_post where id = (select id from p1)), 'draft');
-- 0089: the kit's rules through the same door name
select test.ok('TikTok posts are videos, Instagram captions carry the hashtags', (select bool_and(format = 'video') from app.social_plan_post where channel = 'tiktok')
  and (select bool_and(caption like '%#staycation%') from app.social_plan_post where channel = 'instagram'));
select caption as c0 from app.social_plan_post where id = (select id from p1) \gset
select pg_temp.door('Sue', 'staff_do', 'social', jsonb_build_object('do', 'regenerate', 'id', (select id from p1)));
select test.ok('writing again changes the words', (select caption <> :'c0' and status = 'draft' from app.social_plan_post where id = (select id from p1)));
select test.throws('not even straight in the table', format($$update app.social_plan_post set status = 'posted' where id = %L$$, (select id from p1)), 'Approve');
select pg_temp.door('Sue', 'staff_do', 'social', jsonb_build_object('do', 'approve_all', 'id', (select id from p1)));
select test.ok('approve all closes the To do', not exists (select 1 from app.todo where ref like 'social:%' and done_at is null));
select test.ok('the reader names who decided', (pg_temp.door('Sue', 'staff_read', 'social', jsonb_build_object('month', (select month from app.social_plan_post where id = (select id from p1)))) -> 'rows' -> 0 ->> 'by') is not null);

-- ---------------------------------------------------------------- leads
select app.capture('{"form":"contact","name":"Lia Lead","email":"lia.lead@example.test","message":"First","origin":{"utm_source":"instagram","utm_campaign":"fall","evil":"x"}}');
select app.capture('{"form":"contact","name":"Lia Lead","email":"lia.lead@example.test","message":"Second"}');
select test.eq('where the lead came from is kept (known keys only)', (select origin::text from app.lead where email = 'lia.lead@example.test' order by created_at limit 1), '{"utm_source": "instagram", "utm_campaign": "fall"}');
select test.ok('the duplicate is listed', jsonb_array_length(pg_temp.door('Sue', 'staff_read', 'lead_duplicates', '{}')) >= 1);
select pg_temp.door('Sue', 'staff_do', 'lead_merge', (select jsonb_build_object('keep', d -> 'keep' ->> 'id', 'other', d -> 'other' ->> 'id') from jsonb_array_elements(pg_temp.door('Sue', 'staff_read', 'lead_duplicates', '{}')) d limit 1));
select test.eq('merged into the first', (select count(*) from app.lead where email = 'lia.lead@example.test' and status = 'merged'), 1::bigint);
