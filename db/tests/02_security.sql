select test.suite('security');
select test.eq('SECURITY DEFINER functions without a search_path', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'app' and p.prosecdef and not exists (select from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 0::bigint);
select test.eq('app functions callable by a browser role', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'app' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);
-- the server role calls every function but these: inner steps of the agents, which only app.agent_op and the like run (0305). A name more or less is a decision
select test.eq('app functions the server role cannot call', (select string_agg(p.proname, ' ' order by p.proname collate "C") from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'app' and not has_function_privilege('service_role', p.oid, 'execute')), replace('_agent_busy _agent_call_who _agent_day _agent_from_person _agent_given _agent_given_error _agent_given_plain _agent_included_error _agent_known
_agent_known_asks _agent_known_do _agent_known_favour _agent_known_fill _agent_known_for _agent_known_json _agent_known_learn _agent_known_ok
_agent_known_page _agent_known_price _agent_known_said _agent_learn_cases _agent_learn_save _agent_line _agent_mark _agent_names_of _agent_plain
_agent_promises _agent_quiz _agent_quiz_by _agent_quiz_marks _agent_said _agent_said_before _agent_site_said _agent_stems _agent_supply
_agent_supply_of _agent_supply_role _agent_tokens _agent_unanswered _agent_word_bag _agent_words_error _agent_work_of', e'\n', ' '));
-- no public function returns the exact address
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, exact_address, max_guests)
values ('sec-test-loft', 'property', 'Security Test Loft', 'King West', 'toronto', 20000, 'night', 'loft', '99 Secret Lane Unit 7', 4);
select test.ok('catalogue has no exact address', app.catalogue()::text not like '%Secret Lane%');
select test.ok('listing page has no exact address', app.listing_page('sec-test-loft')::text not like '%Secret Lane%');
select test.ok('place page has no exact address', coalesce(app.seo_page('loft', null, 'toronto')::text, '') not like '%Secret Lane%');
select test.ok('listing page has no exact_address key', not (app.listing_page('sec-test-loft') ? 'exact_address'));
-- the audit log cannot be changed
insert into app.audit_log (actor, action) values ('test', 'probe');
select test.throws('audit log rows cannot be updated', $$update app.audit_log set action = 'x' where actor = 'test'$$, 'cannot be changed');
select test.throws('audit log rows cannot be deleted', $$delete from app.audit_log where actor = 'test'$$, 'cannot be changed');
-- the door: no access without the second step, an unknown name, an inactive person
select test.mk_staff('Ada', 'admin');
select test.mk_staff('Sam', 'sales');
select test.mk_staff('Olive', 'operations');
select test.throws('door refuses aal1', format($$select app.door(%L, 'aal1', 'staff_read', 'whoami')$$, test.id('staff:Ada')), 'second step');
select test.throws('door refuses an unknown name', format($$select app.door(%L, 'aal2', 'staff_read', 'drop_everything')$$, test.id('staff:Ada')), 'not available');
select test.throws('door refuses a non-admin on the admin tier', format($$select app.door(%L, 'aal2', 'admin_read', 'settings')$$, test.id('staff:Sam')), 'administrators');
select test.throws('door refuses a stranger', $$select app.door(gen_random_uuid(), 'aal2', 'staff_read', 'whoami')$$, 'do not have access');
update app.staff set active = false where id = test.id('staff:Olive');
select test.throws('suspending a person ends access at once', format($$select app.door(%L, 'aal2', 'staff_read', 'whoami')$$, test.id('staff:Olive')), 'do not have access');
select test.eq('session_ok is false for a suspended person', app.session_ok('s1', test.id('staff:Olive')), false);
update app.staff set active = true where id = test.id('staff:Olive');
select app.api_staff_revoke('{"sid":"s-revoked"}');
select test.eq('a revoked session is refused', app.session_ok('s-revoked', test.id('staff:Ada')), false);
select test.eq('another session of the same person still works', app.session_ok('s-other', test.id('staff:Ada')), true);
select test.lives('admin reads settings through the door', format($$select app.door(%L, 'aal2', 'admin_read', 'settings')$$, test.id('staff:Ada')));
select app.door(test.id('staff:Ada'), 'aal2', 'staff_do', 'alerts_read', '{}');
select test.eq('a write through the door is audited', (select count(*) from app.audit_log where action = 'staff_do' and subject = 'alerts_read'), 1::bigint);
