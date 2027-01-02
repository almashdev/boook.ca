-- 0057: site errors, self-healing and the Admin's quiet inbox (kit site-errors, self-heal and admin-email-quiet, wired for
-- BOOOK). The kit's own tests (node_modules/@almash/kit/src/sql/tests/16 to 18) cover each rule; this checks the wiring here.
select test.suite('r50 self heal');
select test.mk_staff('HealAdm', 'admin'), test.mk_staff('HealSales', 'sales');
select email as heal_admin from app.staff where id = test.id('staff:HealAdm') \gset
set role service_role;
select test.eq('a crash is logged', app.site_error_log('{"kind": "crash", "path": "/x?y=1", "message": "Minified React error #418"}'), 'ok');
select test.eq('the tick report hands back reruns', app.heal_tick_report('[{"name": "ledger", "ok": false, "error": "timeout"}]'), '[]'::jsonb);
select test.ok('the engine runs', app.job_heal() ? 'ran');
select test.ok('an Admin reads self-healing', jsonb_array_length(app.heal_status(test.id('staff:HealAdm')) -> 'playbooks') > 10);
select test.throws('staff cannot', format($$select app.heal_status(%L)$$, test.id('staff:HealSales')), 'Only an Admin');
select test.eq('the sweep runs', app.crash_todos_sweep(), 0);
select test.ok('an Admin reads the email rules', jsonb_typeof(app.admin_email_rules_read(test.id('staff:HealAdm'))) = 'array');
select test.eq('nothing waits for the daily email yet', jsonb_array_length(app.admin_digests()), 0);
select test.eq('the browser roles cannot run the engine', has_function_privilege('anon', 'app.job_heal(timestamptz)', 'execute') or has_function_privilege('authenticated', 'app.job_heal(timestamptz)', 'execute'), false);
select test.ok('the outbox keeps the template code', app.outbox_queue(:'heal_admin', 'New enquiry on boook.ca', 'x', 'x', 'staff', null, 'staff_enquiry_new') is not null);
select test.ok('a staff note goes at once', app.outbox_queue(:'heal_admin', 'Card dispute', 'x', 'x', 'staff', null, 'staff_note') is not null);
reset role;
select test.eq('an Admin''s ordinary staff email waits for the daily email', (select status from app.notification_outbox where to_address = :'heal_admin' and template = 'staff_enquiry_new'), 'suppressed');
select test.eq('as one line', (select count(*)::int from app.admin_digest_line where subject = 'New enquiry on boook.ca'), 1);
select test.eq('a staff note is queued at once', (select status from app.notification_outbox where to_address = :'heal_admin' and template = 'staff_note'), 'queued');
update app.admin_digest_line set created_at = now() - interval '2 days' where subject = 'New enquiry on boook.ca';
select jsonb_agg(id)::text as heal_ids from app.admin_digest_line where subject = 'New enquiry on boook.ca' \gset
set role service_role;
select test.eq('the daily email is due for that Admin', (select count(*)::int from app.admin_digest_due(((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto') d where d.email = :'heal_admin'), 1);
select test.eq('the daily email is queued at once (a locked kind)', (select count(*)::int from (select app.outbox_queue(:'heal_admin', 'Your BOOOK daily summary', 'x', 'x', 'staff', null, 'admin_digest')) q), 1);
select test.eq('its lines are marked sent', app.admin_digest_done(test.id('staff:HealAdm'), (:'heal_ids')::jsonb), 1);
reset role;
select test.eq('and it is not held back', (select status from app.notification_outbox where template = 'admin_digest' and to_address = :'heal_admin'), 'queued');
-- money is never fixed automatically: an incident marked money, or whose key names money, is refused by every action
insert into app.heal_incident (fingerprint, source, key, title, money) values ('test:money-flag', 'tick', 'calendar_sync', 'Test money flag', true), ('test:money-key', 'tick', 'payout_run', 'Test money key', false);
select test.throws('a money incident is refused', $$select app.heal_run_action('recheck', '{}', i) from app.heal_incident i where fingerprint = 'test:money-flag'$$, 'Money is never fixed');
select test.throws('an incident whose key names money is refused', $$select app.heal_run_action('rerun_job', '{}', i) from app.heal_incident i where fingerprint = 'test:money-key'$$, 'Money is never fixed');

-- 0305: the last round's time, for a daily job whose minute fell inside a release
select test.eq('the last round is the newest report', app.heal_last_tick(), (select max(at) from app.heal_tick_run));
select test.ok('only the server asks for it', has_function_privilege('service_role', 'app.heal_last_tick()', 'execute') and not has_function_privilege('anon', 'app.heal_last_tick()', 'execute'));
