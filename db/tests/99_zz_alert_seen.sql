-- 0187: two people of Guest support, one opens a waiting chat, the numbers of both drop and it still waits for an answer; an alert
-- opened on one device is read on the other, for that person only.
select test.suite('alert seen');
select test.mk_staff('seen_ada', 'guest_support'); select test.mk_staff('seen_sam', 'guest_support');
create function pg_temp.door(p_who text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_read', p_name, p) $$;
create function pg_temp.today() returns text language sql as $$
  select concat_ws(' ', pg_temp.door('seen_ada', 'today') #>> '{counts,unread_alerts}', pg_temp.door('seen_sam', 'today') #>> '{counts,unread_alerts}') $$;
create function pg_temp.say(p_body text) returns text language sql as $$ select app.visitor_chat_send(repeat('d', 64), 'seen-rk', jsonb_build_object('body', p_body)) ->> 'status' $$;
create function pg_temp.row187() returns text language sql as $$
  select concat_ws(' ', x ->> 'status', x ->> 'unread') from jsonb_array_elements(pg_temp.door('seen_sam', 'inbox')) x join app.chat_thread t on t.id::text = x ->> 'id' where t.visitor_key = repeat('d', 64) $$;
select test.eq('nothing yet', pg_temp.today(), '0 0');
select pg_temp.say('Is the piano tuned?');
select test.eq('it waits: an alert each', pg_temp.today() || ' ' || pg_temp.row187(), '1 1 waiting true');
select id as tid from app.chat_thread where visitor_key = repeat('d', 64) \gset
update app.chat_thread set last_at = last_at - interval '1 second' where id = :'tid';
select pg_temp.door('seen_ada', 'thread', jsonb_build_object('id', :'tid'));
select test.eq('Ada opens it: gone for both, and it still waits for an answer', pg_temp.today() || ' ' || pg_temp.row187(), '0 0 waiting false');
select pg_temp.say('Hello?');
select test.eq('the guest writes again inside the hour: it counts for both, once', pg_temp.today(), '1 1');
select pg_temp.door('seen_sam', 'thread', jsonb_build_object('id', :'tid'));
insert into app.alert (staff_id, code, tier, title, url) select test.id('staff:' || x), 'test_187', 'normal', 'A stay', '/staff/requests/00000000-0000-4000-8000-0000000187aa#asks' from unnest(array['seen_ada', 'seen_sam']) x;
select test.eq('Ada opens the page on her phone', app.alert_seen(test.id('staff:seen_ada'), null, '/staff/requests/00000000-0000-4000-8000-0000000187aa'), 1);
select test.eq('it is read on her computer, and Sam still has his', pg_temp.today(), '0 1');
