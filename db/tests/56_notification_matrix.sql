-- REQ-035: the notification matrix. Every email in the catalogue (emails/catalogue.json, read here as it is in the repo)
-- names who gets it and leaves on a channel the outbox sends; a new event with no recipient or channel fails this test.
-- The registry doc (docs/notifications/registry.md) is checked against the same catalogue by almash-check-notification-registry.
select test.suite('notification matrix');
\set cat `cat emails/catalogue.json`
create temp table cat as select x ->> 'code' as code, x ->> 'to' as rcpt, x ->> 'category' as category from jsonb_array_elements(:'cat'::jsonb) x;
select test.ok('the catalogue is read', (select count(*) from cat) > 80);
select test.eq('every catalogued email has a code', (select count(*)::int from cat where coalesce(code, '') = ''), 0);
select test.eq('every catalogued email names its recipient', (select string_agg(code, ', ') from cat where coalesce(rcpt, '') = ''), null::text);
-- a recipient is a staff member, a kind of account the database keeps (a customer is any guest or owner account), a local business (app.supply_business) or a person who signs a document (app.sign_doc_signer)
select test.eq('every recipient is a person the database knows', (select string_agg(code || ' (' || rcpt || ')', ', ') from cat
  where rcpt not in ('staff', 'customer', 'business', 'signer') and position(quote_literal(rcpt) in (select pg_get_constraintdef(oid) from pg_constraint where conname = 'customer_kind_check' and conrelid = 'app.customer'::regclass)) = 0), null::text);
select test.eq('every email leaves on a channel the outbox sends', (select string_agg(code || ' (' || coalesce(category, 'none') || ')', ', ') from cat
  where category is null or position(quote_literal(category) in (select pg_get_constraintdef(oid) from pg_constraint where conname = 'notification_outbox_category_check')) = 0), null::text);
select test.eq('staff emails are only staff mail', (select string_agg(code, ', ') from cat where (rcpt = 'staff') <> (category = 'staff')), null::text);
select test.eq('staff emails have a role to go to', (select count(*)::int from app.alert_rule where enabled) > 0, true);
select test.eq('each code is listed once', (select count(*) - count(distinct code) from cat)::int, 0);
