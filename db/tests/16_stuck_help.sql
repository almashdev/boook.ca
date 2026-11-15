-- "Stuck?" help: the log is kept only for a signed-in person, capped, readable by an Admin; guide sections are served.
select test.suite('stuck help');
select test.mk_staff('Hal', 'guest_support');
select test.mk_staff('Ida', 'admin');
select app.help_stuck_log(jsonb_build_object('staff_id', test.id('staff:Hal'), 'portal', 'staff', 'route', '/staff/requests/[id]', 'trigger', 'errors', 'action', 'shown'));
select app.help_stuck_log(jsonb_build_object('staff_id', test.id('staff:Hal'), 'portal', 'staff', 'route', '/staff/requests/[id]', 'action', 'guide'));
select app.help_stuck_log(jsonb_build_object('portal', 'staff', 'route', '/staff', 'action', 'shown'));
select test.eq('nobody signed in: nothing kept', (select count(*) from app.help_stuck_event where staff_id is null and customer_id is null), 0::bigint);
select test.throws('an unknown action is refused', $$select app.help_stuck_log(jsonb_build_object('staff_id', test.id('staff:Hal'), 'portal', 'staff', 'route', '/staff', 'action', 'drop'))$$, 'check constraint');
do $$ begin for i in 1..70 loop perform app.help_stuck_log(jsonb_build_object('staff_id', test.id('staff:Hal'), 'portal', 'staff', 'route', '/staff', 'action', 'snooze')); end loop; end $$;
select test.eq('at most 60 events a person an hour', (select count(*) from app.help_stuck_event where staff_id = test.id('staff:Hal')), 60::bigint);
select test.ok('the Admin sees where people got stuck', (select (r ->> 'guide')::integer = 1 from jsonb_array_elements(app.door(test.id('staff:Ida'), 'aal2', 'admin_read', 'help_stuck', '{}') -> 'routes') r where r ->> 'route' = '/staff/requests/[id]'));
select test.throws('staff cannot read it', format($$select app.door(%L, 'aal2', 'admin_read', 'help_stuck', '{}')$$, test.id('staff:Hal')), 'administrators');
select test.ok('a guide section is served with its html', (app.help_section('staff', 'requests') ->> 'html') like '%<%');
select test.ok('a missing section is null', app.help_section('staff', 'no-such-section') is null);
