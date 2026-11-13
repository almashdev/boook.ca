select test.suite('internal api');
select test.ok('orders are bookings with one of the five groups', (select bool_and(e ->> 'kind' = 'booking' and e ->> 'status_group' in ('new', 'active', 'waiting', 'done', 'cancelled')) from jsonb_array_elements(app.api_orders('{}') -> 'data') e));
select test.eq('limit 1 returns one row and a cursor', (select jsonb_array_length(j -> 'data')::text || (j -> 'next' is not null and j ->> 'next' <> 'null')::text from (select app.api_orders('{"limit":1}') as j) x), '1true');
select test.ok('the second page differs', (select a -> 'data' <> b -> 'data' from (select app.api_orders('{"limit":1}') as a) x, lateral (select app.api_orders(jsonb_build_object('limit', 1, 'cursor_t', a -> 'next' ->> 't', 'cursor_id', a -> 'next' ->> 'id')) as b) y));
select test.eq('limit is capped at 200', app.api_limit('{"limit":9999}'), 200);
select test.ok('lead rows carry no contact details', (select app.api_leads('{}')::text !~ '@example.test' and app.api_leads('{}')::text !~ '\+1555'));
select test.ok('one lead by id carries them for an actor', (select app.api_lead((select id::text from app.lead where email is not null limit 1)) ? 'email'));
select test.ok('activity summaries have no email or phone', (select bool_and((e ->> 'summary') !~ '@' and (e ->> 'summary') !~ '\d{3}[\s.-]?\d{3}[\s.-]?\d{4}') from jsonb_array_elements(app.api_activity('{"limit":200}') -> 'data') e));
select test.ok('todo titles have no email or phone', (select bool_and(title !~ '@' and coalesce(detail, '') !~ '@') from app.todo));
select test.ok('alerts are one per thing', (select count(*) = count(distinct e ->> 'id') from jsonb_array_elements(app.api_alerts('{"limit":200}') -> 'data') e));
select test.ok('changes holds the four parts', app.api_changes('{}') ?& array['todos', 'alerts', 'activity', 'counts']);
select test.ok('money is integer cents', (app.api_money_summary(current_date - 30, current_date) ->> 'gross_cents') = '0');
select test.ok('customers changes carries contact details for the sync', jsonb_array_length(app.api_customers_changes('{}') -> 'data') >= 3);
-- hub actions: through the door as ops_do, audited with via hub, idempotent
create temp table a1 as select app.api_action('key-000001', test.id('staff:Sam'), 'order.note', jsonb_build_object('id', (select id from app.booking limit 1), 'text', 'From the hub')) as j;
select test.ok('the action answers ok with an audit id', (select (j ->> 'ok')::boolean and j ->> 'audit_id' is not null from a1));
select test.eq('the same key replayed does nothing', (select app.api_action('key-000001', test.id('staff:Sam'), 'order.note', jsonb_build_object('id', (select id from app.booking limit 1), 'text', 'From the hub')) = j from a1), true);
select test.eq('one note only', (select count(*) from app.booking_note where body = 'From the hub'), 1::bigint);
select test.ok('audited with via hub', (select count(*) from app.audit_log where action = 'ops_do' and detail ->> 'via' = 'hub') = 1);
select test.throws('an unknown action is refused', format($$select app.api_action('key-000002', %L, 'price.set', '{}')$$, test.id('staff:Sam')), 'not available');
-- staff sync and revoke
select app.api_staff_sync(jsonb_build_object('staff_id', gen_random_uuid(), 'email', 'Fin@Example.test', 'name', 'Fin', 'role', 'finance', 'status', 'active'));
select test.eq('staff sync upserts', (select role from app.staff where email = 'fin@example.test'), 'finance');
select app.api_staff_sync(jsonb_build_object('staff_id', (select id from app.staff where email = 'fin@example.test'), 'status', 'ended'));
select test.eq('ended removes access', (select active from app.staff where email = 'fin@example.test'), false);
select test.throws('an unknown role is refused', $$select app.api_staff_sync(jsonb_build_object('staff_id', gen_random_uuid(), 'email', 'x@example.test', 'name', 'X', 'role', 'wizard'))$$, 'not known');
select test.throws('sign-in refuses a person whose access ended', format($$select app.staff_sign_in('{"id":"%s","email":"fin@example.test","name":"Fin","role":"finance","sid":"s"}')$$, (select id from app.staff where email = 'fin@example.test')), 'has ended');
select test.eq('schema marker equals the newest migration', (app.health() ->> 'db_schema')::integer, :newest);
