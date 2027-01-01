-- REQ-055: Report a bug from the kit (0081). The kit table, the Admin To do, the old door cases on the new table, and who may read or triage.
select test.suite('kit bug report');
select test.mk_staff('Rhea', 'sales');
select test.mk_staff('Quin', 'finance');
select test.mk_staff('Ada2', 'admin');
create temp table br as select app.door(test.id('staff:Rhea'), 'aal2', 'staff_do', 'bug_report_send', jsonb_build_object('severity', 'blocks_work', 'page_path', '/staff/requests?x=1',
  'happened', 'The requests list stays empty after I pick a date range', 'steps', 'Open Requests, pick a range')) as j;
select test.eq('a report gets a number and an Admin To do', (select count(*) from app.todo where ref = 'bug:' || (select j ->> 'id' from br) and role = 'admin' and priority = 1), 1::bigint);
select test.eq('the page is kept without its query string', (select page_path from app.bug_report where id = (select (j ->> 'id')::uuid from br)), '/staff/requests');
select test.throws('a report of fewer than 30 characters is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'bug_report_send', '{"severity":"annoying","happened":"too short"}')$$, test.id('staff:Rhea')), 'at least 30');
select test.eq('a person reads only their own reports', jsonb_array_length(app.door(test.id('staff:Quin'), 'aal2', 'staff_read', 'bug_reports', '{}') -> 'reports'), 0);
select test.eq('the reporter reads their own', jsonb_array_length(app.door(test.id('staff:Rhea'), 'aal2', 'staff_read', 'bug_reports', '{}') -> 'reports'), 1);
select test.throws('another person cannot open it', format($$select app.door(%L, 'aal2', 'staff_read', 'bug_reports', '{"id":"%s"}')$$, test.id('staff:Quin'), (select j ->> 'id' from br)), 'No such bug report');
select test.ok('an Admin reads every report, not only their own', jsonb_array_length(app.door(test.id('staff:Ada2'), 'aal2', 'staff_read', 'bug_reports', '{}') -> 'reports') > 1);
select test.throws('only an Admin triages', format($$select app.door(%L, 'aal2', 'admin_do', 'bug_report_set', '{"id":"%s","status":"fixed"}')$$, test.id('staff:Rhea'), (select j ->> 'id' from br)), 'administrators');
select app.door(test.id('staff:Ada2'), 'aal2', 'admin_do', 'bug_report_set', jsonb_build_object('id', (select j ->> 'id' from br), 'status', 'fixed', 'fixed_in', 'p2026-12-19'));
select test.eq('the To do says it once (0271)', (select count(*) from app.todo where ref = 'bug:' || (select j ->> 'id' from br) and detail is not null), 0::bigint);
select test.eq('a fixed report closes its To do', (select count(*) from app.todo where ref = 'bug:' || (select j ->> 'id' from br) and done_at is not null), 1::bigint);
-- the door cases of the old image still work, on the kit table
create temp table br2 as select app.door(test.id('staff:Rhea'), 'aal2', 'staff_do', 'bug_report', '{"page":"/staff/leads","body":"The list did not load"}') as j;
select test.eq('the old short form still files a kit report', (select severity || ':' || status from app.bug_report where id = (select (j ->> 'id')::uuid from br2)), 'annoying:new');
select app.door(test.id('staff:Ada2'), 'aal2', 'admin_do', 'bug_close', jsonb_build_object('id', (select j ->> 'id' from br2), 'status', 'closed'));
select test.throws('the old close refuses a report that is not open', format($$select app.door(%L, 'aal2', 'admin_do', 'bug_close', '{"id":"%s","status":"closed"}')$$, test.id('staff:Ada2'), (select j ->> 'id' from br2)), 'not open');
select test.eq('the old close sets won''t fix', (select status from app.bug_report where id = (select (j ->> 'id')::uuid from br2)), 'wont_fix');
select test.eq('site health lists them with the words open, fixed and closed', (select string_agg(b ->> 'status', ',' order by b ->> 'status') from jsonb_array_elements(app.s_health('{}') -> 'bugs') b
  where b ->> 'id' in ((select j ->> 'id' from br), (select j ->> 'id' from br2))), 'closed,fixed');
select test.mk_staff('Cai', 'crew');
select test.lives('the crew sees What''s new', format($$select app.door(%L, 'aal2', 'staff_read', 'release_seen', '{}')$$, test.id('staff:Cai')));
select test.lives('the crew reads its own reports', format($$select app.door(%L, 'aal2', 'staff_read', 'bug_reports', '{}')$$, test.id('staff:Cai')));
