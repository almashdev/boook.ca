-- 0277 One inbox (platform REQ-150): one conversation a person over chat, email and requests. A chat belongs to the guest who was signed in;
-- a typed address opens nobody's record; each role sees and answers what it may; the answer comes back to the same conversation; mail that was
-- set aside can be passed on; slow pages are told once a day. The kit's own tests cover the shared rules.
select test.suite('one inbox');
create temp table keep as select key, value from app.setting;
select test.mk_staff('IbAdmin', 'admin'), test.mk_staff('IbSales', 'sales'), test.mk_staff('IbSales2', 'sales'), test.mk_staff('IbGuest', 'guest_support'), test.mk_staff('IbOps', 'operations'), test.mk_staff('IbFina', 'finance'), test.mk_staff('IbCrew', 'crew');
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:Ib' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb) returns text language plpgsql as $$ begin return pg_temp.d(p_who, p_call, p_name, p)::text; exception when others then return sqlerrm; end $$;
create function pg_temp.find(p_who text, p_q text) returns text language sql as $$
  select coalesce(string_agg(concat_ws('|', r ->> 'name', case when (r ->> 'waits')::boolean then 'waits' end, r ->> 'guess'), ', ' order by o), '') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'inbox', jsonb_build_object('what', 'list', 'tab', 'all', 'q', p_q)) -> 'rows') with ordinality x(r, o) $$;
create function pg_temp.th(p_who text, p_c text) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', p_c)) $$;
create function pg_temp.lines(p_who text, p_c text) returns text language sql as $$ select string_agg(replace(l ->> 'body', E'\n', ' '), ' / ' order by o) from jsonb_array_elements(pg_temp.th(p_who, p_c) -> 'lines') with ordinality x(l, o) where (l ->> 'note')::boolean is not true $$;
create function pg_temp.ways(p_who text, p_c text) returns text language sql as $$ select coalesce(string_agg(w ->> 'channel', ' ' order by w ->> 'channel'), 'none') from jsonb_array_elements(pg_temp.th(p_who, p_c) -> 'ways') w $$;
create function pg_temp.mail(p_id text, p_from text, p_words text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbox_mail_in(jsonb_build_object('message_id', p_id, 'from', p_from, 'to', 'hello@site.example', 'subject', 'Question', 'body', p_words || ' (old words)', 'words', p_words, 'received_at', now()) || p_more) $$;
create function pg_temp.send(p_who text, p_id text, p_body text) returns text language sql as $$
  select pg_temp.say(p_who, 'staff_do', 'lead_email', jsonb_build_object('id', p_id, 'subject', 'About your stay', 'body', p_body, 'html', '<p>x</p>', 'text', p_body)) $$;
create function pg_temp.of(p_id text) returns text language sql as $$ select 'lead:' || lead_id from app.inbound_mail where message_id = p_id $$;
insert into app.customer (id, kind, email, name, phone, email_verified) values (test.id('ib:c'), 'guest', 'olive@ib-guest.ca', 'Olive Ibis', '+14165550141', true), (test.id('ib:c2'), 'guest', 'rita@ib-guest.ca', 'Rita Ibis', null, true);
insert into app.listing (id, slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values (test.id('ib:l'), 'ib-loft', 'property', 'Ibis Loft', 'Downtown', 'toronto', 10000, 'night', 'condo', 4);
insert into app.booking (id, listing_id, customer_id, check_in, check_out, guests) values (test.id('ib:b'), test.id('ib:l'), test.id('ib:c'), current_date + 20, current_date + 22, 2);
create temp table k as select 'customer:' || test.id('ib:c') as c, 'customer:' || test.id('ib:c2') as c2;

-- chats: the signed-in guest, never a typed address
insert into app.chat_thread (id, visitor_key, customer_id, name, email, status) values
  (test.id('ib:t1'), md5('ib1') || md5('ib1'), test.id('ib:c'), 'Olive', 'someone.else@ib-typed.ca', 'waiting'), (test.id('ib:t2'), md5('ib2') || md5('ib2'), null, 'Typed Tess', 'olive@ib-guest.ca', 'waiting'),
  (test.id('ib:t3'), md5('ib3') || md5('ib3'), null, 'Thankful Theo', null, 'waiting'), (test.id('ib:t4'), md5('ib4') || md5('ib4'), null, 'Later Lou', 'lou@ib-typed.ca', 'waiting');
insert into app.chat_message (thread_id, author, body) values (test.id('ib:t1'), 'guest', 'Ibis chat one'), (test.id('ib:t2'), 'guest', 'Ibis chat two'), (test.id('ib:t3'), 'guest', 'Thanks so much!'), (test.id('ib:t4'), 'guest', 'Ibis chat four');
select test.eq('a chat of a signed-in guest is theirs, whatever address was typed in it', pg_temp.find('Guest', 'ibis chat one') || '/' || (pg_temp.th('Guest', 'chat:' || test.id('ib:t1')) ->> 'c'), (select 'Olive Ibis|waits/' || c from k));
select test.eq('an address typed in a chat is only suggested', pg_temp.find('Guest', 'ibis chat two') || '/' || (pg_temp.th('Guest', 'chat:' || test.id('ib:t2')) ->> 'person' is null), 'Typed Tess|waits|Olive Ibis/true');
select test.eq('a bare thanks waits for nobody', pg_temp.find('Guest', 'thankful') || (select count(*) from app.reply_event where ref = test.id('ib:t3')::text), 'Thankful Theo0');
select test.eq('Operations answer a chat and link nobody', pg_temp.ways('Ops', 'chat:' || test.id('ib:t4')) || (pg_temp.th('Ops', 'chat:' || test.id('ib:t4')) ->> 'can_link'), 'chatfalse');
select test.eq('Finance and the crew read nothing', pg_temp.find('Fina', 'ibis') || pg_temp.say('Fina', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', (select c from k))) || ' ' || pg_temp.say('Crew', 'staff_read', 'inbox', '{"what": "list"}') || pg_temp.say('Fina', 'staff_read', 'inbox_count', '{}'), 'That conversation was not found. Your role does not allow this.0');
select test.eq('the hub still gets the list of chats it knows', (select string_agg(x ->> 'name', ', ' order by x ->> 'name') from jsonb_array_elements(pg_temp.d('Guest', 'staff_read', 'inbox')) x where x ->> 'id' in (test.id('ib:t1')::text, test.id('ib:t4')::text)), 'Later Lou, Olive');
-- the answer, with what the website needs for the email to a visitor who left
create temp table a1 as select pg_temp.d('Ops', 'staff_do', 'inbox', jsonb_build_object('do', 'reply', 'c', 'chat:' || test.id('ib:t4'), 'channel', 'chat', 'id', test.id('ib:t4'), 'body', 'Ibis says yes')) as j;
select test.eq('an answer in the chat tells the website whom to email', (select (j #>> '{mail,email}') || '|' || (j #>> '{mail,name}') || '|' || (j #>> '{mail,once}' like 'chat_reply:' || test.id('ib:t4') || ':%') from a1), 'lou@ib-typed.ca|Later Lou|true');
select test.eq('nobody waits then, and it has who answered', pg_temp.find('Guest', 'later lou') || '/' || (select status || ' ' || (assignee = test.id('staff:IbOps')) from app.chat_thread where id = test.id('ib:t4')), 'Later Lou/open true');
insert into app.notification_outbox (to_address, subject, html, body_text, category, dedupe_key, message_id) select 'lou@ib-typed.ca', 'A reply', 'x', 'x', 'transactional', j #>> '{mail,once}', '0100019a-ibis-chat-000000' from a1;
select pg_temp.mail('<ib0>', 'lou@ib-typed.ca', 'Ibis by email now', '{"in_reply_to": "<0100019a-ibis-chat-000000@ca-central-1.amazonses.com>"}');
select test.ok('what they answer by email comes back to the chat', pg_temp.lines('Guest', 'chat:' || test.id('ib:t4')) like 'Ibis chat four / Ibis says yes / Ibis by email now' and (pg_temp.th('Guest', 'chat:' || test.id('ib:t4')) ->> 'waits')::boolean);
-- no answer needed
update app.reply_event set received_at = now() - interval '3 hours' where ref = test.id('ib:t2')::text;
select app.reply_watch();
select pg_temp.d('Guest', 'staff_do', 'inbox', jsonb_build_object('do', 'done', 'c', 'chat:' || test.id('ib:t2')));
select test.eq('No answer needed: no To do, no reminder and no agent', (select count(*) from app.todo where source like 'reply_unanswered:chat:' || test.id('ib:t2') and done_at is null) || '|' || (select count(*) from app.reply_event where ref = test.id('ib:t2')::text and replied_at is null) || '|' || (select status from app.chat_thread where id = test.id('ib:t2')), '0|0|open');
insert into app.chat_message (thread_id, author, body) values (test.id('ib:t2'), 'guest', 'Ibis asks again'); update app.chat_thread set status = 'waiting' where id = test.id('ib:t2');
select test.ok('a new message waits again', (pg_temp.th('Guest', 'chat:' || test.id('ib:t2')) ->> 'waits')::boolean);

-- where the answer goes, and when its email did not leave
create function pg_temp.warn(p_who text, p_c text) returns text language sql as $$ select coalesce(string_agg(l ->> 'body', ' / '), 'nothing') from jsonb_array_elements(pg_temp.th(p_who, p_c) -> 'lines') l where (l ->> 'note')::boolean $$;
create function pg_temp.states(p_c text) returns text language sql as $$ select coalesce(string_agg(coalesce(l ->> 'state', 'fine'), ', ' order by o), '') from jsonb_array_elements(pg_temp.th('Guest', p_c) -> 'lines') with ordinality x(l, o) where (l ->> 'sent')::boolean and l ->> 'note' <> 'true' $$;
select test.eq('no email left: said before the answer', pg_temp.warn('Ops', 'chat:' || test.id('ib:t3')), 'They left no email. They read your answer only in the chat on the site.');
select test.eq('it stands last, above the box', pg_temp.th('Ops', 'chat:' || test.id('ib:t3')) #>> '{lines,-1,note}', 'true');
select test.eq('an address that works: nothing to say', pg_temp.warn('Ops', 'chat:' || test.id('ib:t4')), 'nothing');
insert into app.email_suppression (address, reason) values ('lou@ib-typed.ca', 'bounce');
select test.eq('an address that bounced: said too', pg_temp.warn('Ops', 'chat:' || test.id('ib:t4')), 'Email to their address bounced or was stopped. They read your answer only on the site: call or text them if you have a number.');
delete from app.email_suppression where address = 'lou@ib-typed.ca';
update app.notification_outbox set dedupe_key = (select (j #>> '{mail,once}') || ':lou@ib-typed.ca' from a1) where message_id = '0100019a-ibis-chat-000000';
select test.eq('the email copy left: fine', pg_temp.states('chat:' || test.id('ib:t4')), 'fine');
update app.notification_outbox set status = 'failed' where message_id = '0100019a-ibis-chat-000000';
select test.eq('it did not arrive: under the answer', pg_temp.states('chat:' || test.id('ib:t4')), 'The email copy did not arrive');
update app.notification_outbox set status = 'sent', dedupe_key = null where message_id = '0100019a-ibis-chat-000000';
select test.eq('it was never queued: the sender is told', pg_temp.states('chat:' || test.id('ib:t4')), 'The email copy did not go out. They read it only in the chat');
update app.notification_outbox set dedupe_key = (select (j #>> '{mail,once}') || ':lou@ib-typed.ca' from a1) where message_id = '0100019a-ibis-chat-000000';

-- a second answer inside the gap is not emailed again: it says so
create temp table a2 as select pg_temp.d('Ops', 'staff_do', 'inbox', jsonb_build_object('do', 'reply', 'c', 'chat:' || test.id('ib:t4'), 'channel', 'chat', 'id', test.id('ib:t4'), 'body', 'Ibis says more')) as j;
select test.eq('a second answer inside the gap says that no email went', (select count(*) filter (where l ->> 'body' = 'Ibis says more' and l::text like '%did not go out%') || '/' || count(*) filter (where l ->> 'body' = 'Ibis says yes' and l::text like '%did not go out%') from jsonb_array_elements(pg_temp.th('Ops', 'chat:' || test.id('ib:t4')) -> 'lines') l), '1/0');
delete from app.chat_message where thread_id = test.id('ib:t4') and body = 'Ibis says more';

-- a chat closes by itself after a day, with a copy by email: an answered one, one that needs no answer and one that ended in thanks; not one that waits
insert into app.chat_thread (id, visitor_key, name, email, status) select test.id('ib:e' || n), md5('ibe' || n) || md5('ibe' || n), 'End ' || n, 'end' || n || '@ib-typed.ca', 'waiting' from generate_series(1, 4) n;
insert into app.chat_message (thread_id, author, body) select test.id('ib:e' || n), 'guest', 'Ibis end?' from generate_series(1, 4) n;
select pg_temp.d('Ops', 'staff_do', 'inbox', jsonb_build_object('do', 'reply', 'c', 'chat:' || test.id('ib:e' || n), 'channel', 'chat', 'id', test.id('ib:e' || n), 'body', 'Ibis end.')) from unnest(array[1, 3]) n;
select pg_temp.d('Ops', 'staff_do', 'inbox', jsonb_build_object('do', 'done', 'c', 'chat:' || test.id('ib:e2')));
insert into app.chat_message (thread_id, author, body) values (test.id('ib:e3'), 'guest', 'Thanks so much!'); update app.chat_thread set status = 'waiting' where id = test.id('ib:e3');
update app.chat_thread set last_at = now() - interval '25 hours' where id = any (select test.id('ib:e' || n) from generate_series(1, 4) n);
create temp table ended as select app.tick_guest_ops() -> 'transcripts' as j;
select test.eq('a day later', (select string_agg(n || ' ' || t.status || case when exists (select 1 from ended, jsonb_array_elements(j) x where x ->> 'email' = t.email) then ' with a copy' else '' end, ', ' order by n) from generate_series(1, 4) n join app.chat_thread t on t.id = test.id('ib:e' || n)),
  '1 closed with a copy, 2 closed with a copy, 3 closed with a copy, 4 waiting');

-- requests and forms
insert into app.lead (id, name, email, phone, message, source, customer_id, owner_id, booking_id, created_at) values
  (test.id('ib:l1'), 'Somebody', 'olive@ib-guest.ca', null, 'Ibis form one', 'stay_request', test.id('ib:c'), null, test.id('ib:b'), now() - interval '3 hours'),
  (test.id('ib:l2'), 'Pat Plain', 'pat@ib-plain.ca', null, 'Ibis form two', 'contact_form', null, test.id('staff:IbSales'), null, now() - interval '2 hours'),
  (test.id('ib:l3'), 'Gia Game', 'gia@ib-game.ca', null, 'Ibis game', 'prize_game', null, null, null, now()), (test.id('ib:l4'), 'Una Unsent', 'una@ib-unsent.ca', null, 'Ibis unsent', 'unfinished_form', null, null, null, now()),
  (test.id('ib:l5'), 'Missy Missed', null, '+14165550155', null, 'missed_call', null, null, null, now());
select test.eq('a request with the address of a customer: suggested', pg_temp.find('Admin', 'ibis form one'), 'Somebody|waits|Olive Ibis');
select test.eq('the lead of a colleague stays with the colleague', pg_temp.find('Sales2', 'ibis form two') || '/' || pg_temp.find('Sales', 'ibis form two') || '/' || pg_temp.find('Guest', 'ibis form two'), '/Pat Plain|waits/Pat Plain|waits');
select test.eq('a prize and a form nobody sent are no message, a missed call is', pg_temp.find('Admin', 'ibis game') || pg_temp.find('Admin', 'ibis unsent') || pg_temp.find('Admin', 'missy'), 'Missy Missed|waits');
select test.eq('Operations read a request and do not answer it', pg_temp.ways('Ops', 'lead:' || test.id('ib:l2')) || ' ' || pg_temp.send('Ops', 'inbox:lead:' || test.id('ib:l2'), 'Hello there'), 'none You can read this conversation, not answer it.');
insert into app.todo (title, role, ref, source) values ('Answer a new enquiry', 'sales', 'lead:' || test.id('ib:l2'), 'lead');
select pg_temp.send('Sales', test.id('ib:l2')::text, 'Ibis answer by email.');
select test.eq('an email from the Leads page is in the conversation once, and nobody waits', pg_temp.lines('Sales', 'lead:' || test.id('ib:l2')) || '|' || (pg_temp.th('Sales', 'lead:' || test.id('ib:l2')) ->> 'waits'), 'Ibis form two / Ibis answer by email.|false');
update app.booking set signed_at = now() where id = test.id('ib:b');
select test.eq('signed: now it is sure whose request it was, their chat still waits', pg_temp.find('Admin', 'olive ibis') || '|' || (pg_temp.th('Admin', 'lead:' || test.id('ib:l1')) #>> '{card,records,0,url}'), (select 'Olive Ibis|waits|/staff/requests/' || test.id('ib:b')));
select test.eq('the menu counts what the list shows', (select pg_temp.d('Admin', 'staff_read', 'inbox_count')::int from (select app.inbox_wait_fill()) x), (pg_temp.d('Admin', 'staff_read', 'inbox', '{"what": "list"}') #>> '{counts,waiting}')::int);

-- an email from the stay, and the answer to it
select test.ok('an email from a stay page is sent once, also pressed twice', pg_temp.send('Guest', 'stay:' || test.id('ib:b'), 'Ibis: call you at 416-555-0141?') like '%"ok": true%' and pg_temp.send('Guest', 'stay:' || test.id('ib:b'), 'Ibis: call you at 416-555-0141?') like '%"again": true%');
select test.ok('it is in the conversation of the guest, the chat was answered with it', pg_temp.lines('Guest', (select c from k)) like '%Ibis form one%Ibis chat one%0141?' and not (pg_temp.th('Guest', (select c from k)) ->> 'waits')::boolean);
update app.notification_outbox set message_id = '0100019a-ibis-000000' where id = (select max(outbox_id::text)::uuid from app.lead_email_sent where lead_id = 'inbox:' || (select c from k));
select pg_temp.mail('<ib5>', 'olive@ib-guest.ca', 'Ibis answers', '{"in_reply_to": "<0100019a-ibis-000000@ca-central-1.amazonses.com>"}');
select test.ok('comes back to the same conversation', pg_temp.lines('Admin', (select c from k)) like '%0141? / Ibis answers' and (pg_temp.th('Admin', (select c from k)) ->> 'waits')::boolean);
update app.setting set value = '"+14165550100"' where key = 'phone_e164';
select test.eq('from the inbox: their own number may stand in it, another one not', pg_temp.send('Guest', 'inbox:' || (select c from k), 'Shall we call 416-555-0199?') || (pg_temp.send('Guest', 'inbox:' || (select c from k), 'Or call you on 416-555-0141?')::jsonb ->> 'ok'), 'Leave out the phone number 416-555-0199. Guests and owners reach us on our own line.true');

select pg_temp.mail('<ib19>', 'olive@ib-guest.ca', 'Ibis waits by email', '{"proven": true}');
select test.eq('Operations may answer the chat of a guest, not their email: No answer needed for both is refused', pg_temp.ways('Ops', (select c from k)) || ' ' || pg_temp.say('Ops', 'staff_do', 'inbox', jsonb_build_object('do', 'done', 'c', (select c from k))), 'chat You can read this conversation, not answer it.');

-- take, give back and No answer needed on a lead
insert into app.lead (id, name, email, message, source, form, created_at) values (test.id('ib:l9'), 'Nia Nothing', 'nia@ib-nia.ca', 'Ibis, nothing to ask.', 'contact_form', 'contact', now() - interval '3 hours');
select app.lead_todo(test.id('ib:l9'), 'Contact a new lead: Nia');
create function pg_temp.l9() returns text language sql as $$ select concat_ws('|', l.status, (select s.name from app.staff s where s.id = l.owner_id), 'todo ' || (select count(*) from app.todo where ref = 'lead:' || l.id and done_at is null), 'unanswered ' || (select count(*) from jsonb_array_elements(pg_temp.d('Guest', 'staff_read', 'unanswered')) u where u ->> 'id' = l.id::text), 'agent ' || (select count(*) from app._agent_waits() w where w.conv = 'lead:' || l.id)) from app.lead l where l.id = test.id('ib:l9') $$;
create function pg_temp.l9_do(p_who text, p_do text) returns text language sql as $$ select pg_temp.say(p_who, 'staff_do', 'inbox', jsonb_build_object('do', p_do, 'c', 'lead:' || test.id('ib:l9'))) $$;
select test.eq('a new lead is on Unanswered, with the agent and with its To do', pg_temp.l9(), 'new|todo 1|unanswered 1|agent 1');
select pg_temp.l9_do('Guest', 'take');
select test.eq('Take it takes the lead, and a colleague is refused as on Leads', split_part(pg_temp.l9(), '|', 2) || ' ' || pg_temp.l9_do('Admin', 'take'), (select name from app.staff where id = test.id('staff:IbGuest')) || ' Somebody took this lead just before you.');
select pg_temp.l9_do('Guest', 'release');
select test.eq('Give back frees it', pg_temp.l9(), 'new|todo 1|unanswered 1|agent 1');
select test.eq('Operations reads it and cannot say that it needs no answer', pg_temp.l9_do('Ops', 'done') || (pg_temp.th('Guest', 'lead:' || test.id('ib:l9')) ->> 'waits'), 'You can read this conversation, not answer it.true');
select pg_temp.l9_do('Guest', 'done');
select test.eq('No answer needed: nowhere any more, and nobody was in touch', pg_temp.l9() || (select last_contact_at is null from app.lead where id = test.id('ib:l9')) || (pg_temp.th('Guest', 'lead:' || test.id('ib:l9')) ->> 'waits') || (select count(*) from app.lead_followups() f where f::text like '%' || test.id('ib:l9') || '%'), 'contacted|todo 0|unanswered 0|agent 0truefalse0');
select pg_temp.l9_do('Guest', 'undone');
select test.eq('taken back: it waits again', pg_temp.l9(), 'new|todo 0|unanswered 1|agent 1');

-- an email: one that proves who wrote is theirs, another one is suggested
select pg_temp.mail('<ib1>', 'rita@ib-guest.ca', 'Ibis mail one');
select test.eq('an email that proves nothing: suggested', pg_temp.find('Admin', 'ibis mail one'), 'rita|waits|Rita Ibis');
select pg_temp.d('Guest', 'staff_do', 'inbox', jsonb_build_object('do', 'link', 'c', pg_temp.of('<ib1>'), 'to', (select c2 from k)));
select test.eq('linked by a person, with the trail', pg_temp.find('Admin', 'ibis mail one') || (select count(*) from app.audit_log where action = 'inbox.link' and actor = test.id('staff:IbGuest')::text), 'Rita Ibis|waits1');
select pg_temp.mail('<ib2>', 'rita@ib-guest.ca', 'Ibis mail two', '{"proven": true}');
select test.eq('the mail server vouches for it: theirs by itself', pg_temp.lines('Admin', (select c2 from k)), 'Ibis mail one / Ibis mail two');
select test.ok('an address is never part of a key', not exists (select 1 from app._inbox_all() a where a.key like '%@%' or a.conv like '%@%'));

-- set aside
select pg_temp.mail('<ib7>', 'lost@ib-real.ca', 'Ibis for two in May?', '{"why": "pitch"}'), pg_temp.mail('<ib8>', 'codes@ib-codes.ca', 'Ibis code 123456', '{"why": "code"}');
select pg_temp.mail('<ib9>', 'bank@ib-bank.ca', 'Ibis sent you 500 dollars', '{"why": "bank", "subject": "Ibis transfer"}'), pg_temp.mail('<ib10>', 'codes@ib-codes.ca', 'Ibis offers this week', '{"why": "pitch"}');
create function pg_temp.aside(p_who text) returns text language sql as $$ select coalesce(string_agg((r ->> 'from') || ' ' || (r ->> 'why'), ', ' order by r ->> 'from', r ->> 'why'), '') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'mail_aside', '{"before": ""}') -> 'rows') r where r ->> 'from' like '%@ib-%' $$;
create function pg_temp.aside_tab(p_who text) returns text language sql as $$ select coalesce(string_agg(r ->> 'words', ', ' order by r ->> 'words'), '') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'inbox', '{"what": "list", "tab": "aside"}') -> 'rows') r where r ->> 'words' like 'Ibis%' $$;
select test.eq('an Admin reads what was set aside, with its reason', pg_temp.aside('Admin') || '/' || pg_temp.aside_tab('Admin'), 'bank@ib-bank.ca bank, codes@ib-codes.ca code, codes@ib-codes.ca pitch, lost@ib-real.ca pitch/Ibis code 123456, Ibis for two in May?, Ibis offers this week, Ibis sent you 500 dollars');
select test.eq('Guest support reads it without the sign-in codes and the bank', pg_temp.aside('Guest') || '/' || pg_temp.aside_tab('Guest'), 'codes@ib-codes.ca pitch, lost@ib-real.ca pitch/Ibis for two in May?, Ibis offers this week');
select test.eq('not by opening or searching them either', pg_temp.say('Guest', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', (select conv from app.inbound_mail where message_id = '<ib9>'))) || pg_temp.find('Guest', '500 dollars') || pg_temp.say('Guest', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', (select conv from app.inbound_mail where message_id = '<ib8>'))) || pg_temp.lines('Guest', (select conv from app.inbound_mail where message_id = '<ib10>')), 'That conversation was not found.That conversation was not found.Ibis offers this week');
select test.eq('Sales and Operations do not', pg_temp.say('Sales', 'staff_read', 'mail_aside', '{}') || pg_temp.say('Ops', 'staff_do', 'mail_customer', jsonb_build_object('id', (select id from app.inbound_mail where message_id = '<ib7>'))) || pg_temp.find('Sales', 'ibis code') || (select count(*) from jsonb_array_elements(pg_temp.d('Ops', 'staff_read', 'inbox', '{"what": "list", "tab": "aside"}') -> 'rows') r where r ->> 'c' like 'mail%'), 'Your role does not allow this.Your role does not allow this.0');
select test.ok('This is a customer: a lead, and the conversation waits', (pg_temp.d('Guest', 'staff_do', 'mail_customer', jsonb_build_object('id', (select id from app.inbound_mail where message_id = '<ib7>'))) ->> 'lead')::uuid is not null and pg_temp.find('Sales', 'ibis for two') = 'lost|waits');

-- the history, and an account that is removed
select test.ok('the history has the messages and the stay', (select bool_or(r ->> 'kind' = 'message') and bool_or(r ->> 'title' like 'BK-%: agreement signed') from jsonb_array_elements(pg_temp.d('Admin', 'staff_read', 'inbox', jsonb_build_object('what', 'history', 'person', (select c from k))) -> 'rows') r));
insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash('ibis-rita-session'), test.id('ib:c2'), now() + interval '1 day');
select app.account_delete('ibis-rita-session');
select test.eq('a removed account takes its emails away', pg_temp.find('Admin', 'ibis mail') || (select count(*) from app.inbound_mail where from_address = 'rita@ib-guest.ca'), '0');

-- slow pages: the day before, a pattern and nothing else
create temp table day as select ((current_date - 1) + time '10:00') at time zone 'America/Toronto' as y;
select app.page_time_add((select jsonb_agg(jsonb_build_object('route', '/staff/ibis/[id]', 'ms', 6000)) || '[{"route": "/staff?q=olive", "ms": 9000}]' from generate_series(1, 5)));
update app.page_time set at = (select y from day);
create temp table ticks as select app.slow_pages_tick() as n; insert into ticks select app.slow_pages_tick();
select test.eq('one To do for an Admin names the slow page of the day before, once', (select string_agg(n::text, '|' order by n desc) from ticks) || '|' || (select count(*) || '|' || min(role) || '|' || min(url) || '|' || bool_and(title like 'Slow staff pages on %: /staff/ibis/[id] 6.0 s (opened 5 times)') from app.todo where source = 'slow_pages' and done_at is null), '1|0|1|admin|/admin/health|true');
update app.setting s set value = k.value from keep k where k.key = s.key and k.value is distinct from s.value;
select test.eq('a page offers to open a conversation only where there is one, and only to who reads it',
  concat_ws(' ', pg_temp.d('Admin', 'staff_read', 'inbox', jsonb_build_object('what', 'has', 'c', k.c)), pg_temp.d('Fina', 'staff_read', 'inbox', jsonb_build_object('what', 'has', 'c', k.c)),
    pg_temp.d('Admin', 'staff_read', 'inbox', jsonb_build_object('what', 'has', 'c', 'customer:' || gen_random_uuid()))), 'true false false') from (select c from k limit 1) k;

-- a large inbox keeps its rows (app.inbox_row) for everybody: each role reads there what it reads in a small one, whoever's look filled it
create function pg_temp.looks() returns text language sql as $$ select string_agg(w || t || (r ->> 'counts') || (select coalesce(string_agg(concat_ws(' ', x ->> 'c', x ->> 'waits', x ->> 'guess'), ',' order by o), '') from jsonb_array_elements(r -> 'rows') with ordinality y(x, o)), E'\n' order by w, t)
  from unnest(array['Admin', 'Sales', 'Guest', 'Ops']) w, unnest(array['waiting', 'all', 'aside', 'link']) t, lateral (select pg_temp.d(w, 'staff_read', 'inbox', jsonb_build_object('what', 'list', 'tab', t)) as r) z $$;
create temp table small as select pg_temp.looks() as a;
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 0 $$;
select app.inbox_minute();
select test.eq('a large inbox shows every role the same', pg_temp.looks(), (select a from small));
select test.ok('and it was the large one', app._inbox_ready() and exists (select 1 from app.inbox_row));
-- a code, a question and a chat in the same minute, first looked at by Guest support
select pg_temp.mail('<ib21>', 'codes@ib-codes.ca', 'Ibis code 999', '{"why": "code"}'), pg_temp.mail('<ib22>', 'new@ib-new.ca', 'Ibis asks late');
insert into app.chat_message (thread_id, author, body) values (test.id('ib:t2'), 'guest', 'Ibis chat goes on'); update app.chat_thread set status = 'waiting', last_at = now() where id = test.id('ib:t2');
select test.eq('what just came in shows at once, the code not to Guest support', pg_temp.find('Guest', 'ibis asks late') || '/' || pg_temp.find('Guest', 'chat goes on') || '/' || pg_temp.find('Guest', 'ibis code') || '/' || pg_temp.aside_tab('Guest'), 'new|waits/Typed Tess|waits|Olive Ibis//Ibis offers this week');
select test.ok('and to an Admin', pg_temp.aside_tab('Admin') like 'Ibis code 999%');
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 2000 $$;
update app.inbox_sync set full_at = now() - interval '2 hours' where one;
select app.inbox_minute();
select test.eq('a small one keeps nothing', (select count(*) from app.inbox_row), 0::bigint);
-- a copy of an email: half a year from the day it came in, whatever its own date says
select pg_temp.mail('<ibold>', 'clock@ib-typed.ca', 'Ibis with a wrong clock', '{"received_at": "2020-01-01T10:00:00Z"}');
select test.eq('an email with an old date is kept when it comes in', (select count(*)::int from app.inbound_mail where message_id = '<ibold>'), 1);
update app.inbound_mail set created_at = now() - interval '181 days' where message_id = '<ibold>';
select app.inbound_mail_clean();
select test.eq('after half a year its copy is gone, filed or not', (select count(*)::int from app.inbound_mail where message_id = '<ibold>'), 0);
-- somebody signed in types the address of another customer, who then answers our email: the chat stays with who signed in
insert into app.customer (id, kind, email, name, email_verified) values (test.id('ib:an'), 'guest', 'anna@ib-two.ca', 'Anna Two', true), (test.id('ib:be'), 'guest', 'ben@ib-two.ca', 'Ben Two', true);
insert into app.chat_thread (id, visitor_key, customer_id, name, email, status) values (test.id('ib:tx'), md5('ibx') || md5('ibx'), test.id('ib:an'), 'Anna', 'ben@ib-two.ca', 'waiting'), (test.id('ib:ty'), md5('iby') || md5('iby'), test.id('ib:be'), 'Ben', 'anna@ib-two.ca', 'waiting');
insert into app.chat_message (thread_id, author, body) values (test.id('ib:tx'), 'guest', 'Two of Anna'), (test.id('ib:ty'), 'guest', 'Two of Ben');
insert into app.notification_outbox (to_address, subject, html, body_text, category, dedupe_key, message_id) values ('ben@ib-two.ca', 'A reply', 'x', 'x', 'transactional', 'chat_reply:' || test.id('ib:tx') || ':1:ben@ib-two.ca', '0100019a-ibis-two-x'), ('anna@ib-two.ca', 'A reply', 'x', 'x', 'transactional', 'chat_reply:' || test.id('ib:ty') || ':1:anna@ib-two.ca', '0100019a-ibis-two-y');
select pg_temp.mail('<ibtwo1>', 'ben@ib-two.ca', 'Two answers x', '{"in_reply_to": "<0100019a-ibis-two-x@ca-central-1.amazonses.com>"}'), pg_temp.mail('<ibtwo2>', 'anna@ib-two.ca', 'Two answers y', '{"in_reply_to": "<0100019a-ibis-two-y@ca-central-1.amazonses.com>"}');
select test.eq('a chat stays with who signed in, whoever answers the email', (pg_temp.th('Guest', 'chat:' || test.id('ib:tx')) ->> 'c') || ' ' || (pg_temp.th('Guest', 'chat:' || test.id('ib:ty')) ->> 'c'), 'customer:' || test.id('ib:an') || ' customer:' || test.id('ib:be'));
