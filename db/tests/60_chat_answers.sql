-- 0143: the chat answers a common question at once; everything else still waits for a person.
select test.suite('chat answers');
select test.mk_staff('ca_gs', 'guest_support');
create function pg_temp.k(c text) returns text language sql as $$ select repeat(c, 64) $$;
create temp table r1 as select app.visitor_chat_send(pg_temp.k('c'), 'rk', '{"body":"What time is check-in?","auto":"Check-in is from 4:00 p.m."}') as r;
select test.eq('the answer follows the question', (select r -> 'messages' -> 1 ->> 'author' from r1), 'system');
select test.eq('and nobody is called', (select count(*) from app.alert a where a.title like 'Chat from%' and a.body = 'What time is check-in?'), 0::bigint);
select test.eq('the thread is not waiting', (select r ->> 'status' from r1), 'open');
select test.eq('and the reply watch counts it as answered', (select e.replied_by from app.reply_event e join app.chat_thread t on t.id::text = e.ref where t.visitor_key = pg_temp.k('c')), 'code');
select test.eq('another question waits for a person', app.visitor_chat_send(pg_temp.k('c'), 'rk', '{"body":"Is the piano tuned?"}') ->> 'status', 'waiting');
select test.eq('while it waits, no quick answer hides it', app.visitor_chat_send(pg_temp.k('c'), 'rk', '{"body":"And check-in?","auto":"Check-in is from 4:00 p.m."}') ->> 'status', 'waiting');
select app.door(test.id('staff:ca_gs'), 'aal2', 'staff_do', 'chat_reply', jsonb_build_object('id', (select id from app.chat_thread where visitor_key = pg_temp.k('c')), 'body', 'Yes, last week.'));
select test.eq('once a person joined, they answer', app.visitor_chat_send(pg_temp.k('c'), 'rk', '{"body":"Pets?","auto":"Ask us."}') ->> 'status', 'waiting');
-- 0269: one question of two is answered
create temp table r2 as select app.visitor_chat_send(pg_temp.k('d'), 'rk2', '{"body":"Are dogs fine, and can we get in before noon?","auto":"It depends on the place.","open":true}') as r;
select test.eq('the visitor reads the answer we have', (select r -> 'messages' -> 1 ->> 'body' from r2), 'It depends on the place.');
select test.eq('and the chat waits for the rest', (select r ->> 'status' from r2), 'waiting');
select test.ok('the reply watch counts no answer yet', (select e.replied_at is null from app.reply_event e join app.chat_thread t on t.id::text = e.ref where t.visitor_key = pg_temp.k('d')));
select test.eq('the next message has a quick answer, and the chat still waits', app.visitor_chat_send(pg_temp.k('d'), 'rk2', '{"body":"Is there parking?","auto":"Places with parking list it."}') ->> 'status', 'waiting');
