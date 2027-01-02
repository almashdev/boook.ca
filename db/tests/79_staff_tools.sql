-- 0297: the hub reads what the person wrote and the heat, the hottest lead first, the last three messages of a chat, hand-backs open the record.
set timezone to 'America/Toronto';
select test.suite('staff tools');
select test.mk_staff('st_adm', 'admin'); select test.mk_staff('st_sal', 'sales'); select test.mk_staff('st_fin', 'finance');
create function pg_temp.d(who text, call text, act text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, act, p) $$;
create temp table had as select id from app.lead where owner_id is null;
update app.lead set owner_id = test.id('staff:st_adm') where owner_id is null;   -- leads of the suites before: not free here
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('st-loft', 'property', 'ST Loft', 'ST Hood', 'toronto', 20000, 'night', 'loft', 4);
create temp table s79 as select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'st-loft', 'check_in', '2031-03-04', 'check_out', '2031-03-07', 'guests', 2, 'name', 'Stay Seventynine', 'email', 'stay79@example.test', 'message', E'  Is there\n\n parking? '), 'v79', 'rk79') ->> 'booking_id')::uuid as id;
insert into app.lead (id, name, email, phone, message, source, form, path, market, created_at, last_contact_at, status, brand_id) values
  (test.id('t79:old'), 'Old Hot', 'old79@example.test', '+15555550179', null, 'owner_application', 'owner_application', null, 'Toronto', now() - interval '2 hours', null, 'new', 'boook'),
  (test.id('t79:cold'), 'Older Cold', 'cold79@example.test', null, 'Hi', 'contact_form', 'contact', null, null, now() - interval '5 hours', null, 'new', 'boook'),
  (test.id('t79:look'), 'Looker', null, '+15555550178', null, 'phone_box', 'photos', '/book/st-loft', null, now() - interval '40 days', now() - interval '39 days', 'contacted', 'boook'),
  (test.id('t79:none'), 'Nothing', 'none79@example.test', null, '  ', 'contact_form', 'contact', null, null, now() - interval '40 days', now() - interval '39 days', 'contacted', 'boook'),
  (test.id('t79:won'), 'Won Long', 'won79@example.test', null, repeat('word ', 200), 'contact_form', 'contact', null, null, now() - interval '1 hour', now(), 'won', 'boook');
-- the feed
create function pg_temp.row79(k text) returns jsonb language sql as $$ select app.api_lead_row(l) from app.lead l where l.id = test.id('t79:' || k) $$;
select test.eq('a request has the words of the guest, on one line, in both feeds', (select (select app.api_lead_row(l) ->> 'message' from app.lead l where l.booking_id = s79.id) || ' ' || (app.api_order(s79.id::text) ->> 'message') from s79), 'Is there parking? Is there parking?');
select test.ok('the lists carry message and heat', (select bool_and(e ? 'message' and e ? 'heat') from jsonb_array_elements(app.api_leads('{}') -> 'data') e) and (select bool_and(e ? 'message') from jsonb_array_elements(app.api_orders('{}') -> 'data') e));
select test.eq('the heat is the score of the staff list', (pg_temp.row79('old') ->> 'heat')::integer, (select (app.lead_heat(l) ->> 'score')::integer from app.lead l where l.id = test.id('t79:old')));
update app.booking set message = null where id = (select id from s79); update app.lead set message = null where booking_id = (select id from s79);
select test.eq('without words it says what they asked for', (select app.lead_words(l) from app.lead l where l.booking_id = (select id from s79)), 'Asked for ST Loft, March 4 to March 7, 2031, 2 guests');
select test.ok('a request without words has none', app.api_order((select id from s79)::text) -> 'message' = 'null');
select test.eq('an owner, and a look at a place', (pg_temp.row79('old') ->> 'message') || '; ' || (pg_temp.row79('look') ->> 'message'), 'Wants us to manage a property in Toronto; Looked at ST Loft');
select test.ok('with nothing known it is null', pg_temp.row79('none') -> 'message' = 'null');
select test.eq('a long message is cut at 500', length(pg_temp.row79('won') ->> 'message'), 500);
-- the list and "take the next free lead"
select test.ok('the leads list is hottest first', not exists (select from (select (r -> 'heat' ->> 'score')::int as s, lag((r -> 'heat' ->> 'score')::int) over (order by n) as before from jsonb_array_elements(pg_temp.d('st_adm', 'staff_read', 'leads')) with ordinality x(r, n)) y where s > before));
insert into app.lead (name, email, source, form, status, last_contact_at, brand_id, owner_id) select 'Cold ' || n, 'many79' || n || '@example.test', 'contact_form', 'contact', 'contacted', now(), 'boook', test.id('staff:st_adm') from generate_series(1, 520) n;
select test.ok('a hot lead older than 500 others stays in the list', exists (select from jsonb_array_elements(pg_temp.d('st_adm', 'staff_read', 'leads')) r where r ->> 'name' = 'Old Hot'));
delete from app.lead where email like 'many79%';
update app.lead set owner_id = test.id('staff:st_adm') where booking_id = (select id from s79) or id in (test.id('t79:look'), test.id('t79:none'));
select test.throws('Finance does not take leads', $$select pg_temp.d('st_fin', 'staff_do', 'lead_take')$$, 'role does not allow');
select test.eq('the next lead is the hottest, not the oldest', pg_temp.d('st_sal', 'staff_do', 'lead_take') ->> 'id', test.id('t79:old')::text);
select test.eq('then the one that is left', pg_temp.d('st_sal', 'staff_do', 'lead_take') ->> 'id', test.id('t79:cold')::text);
insert into app.lead (id, name, email, message, source, form, created_at, brand_id) values (test.id('t79:b'), 'Same B', 'b79@example.test', 'Hi', 'contact_form', 'contact', now() - interval '1 hour', 'boook'), (test.id('t79:a'), 'Same A', 'a79@example.test', 'Hi', 'contact_form', 'contact', now() - interval '3 hours', 'boook');
select test.eq('of two that are as hot, the one that waits longest', pg_temp.d('st_sal', 'staff_do', 'lead_take') ->> 'id', test.id('t79:a')::text);
-- a waiting chat: the last three, oldest first
insert into app.chat_thread (id, visitor_key) values (test.id('t79:chat'), repeat('0', 60) || '0079');
insert into app.chat_message (thread_id, author, body) select test.id('t79:chat'), 'guest', b from (values (1, 'Good morning'), (2, 'Do you have parking?'), (3, E'For two\n cars'), (4, 'Hello?')) v(n, b) order by n;
update app.reply_event set received_at = now() - interval '3 hours' where ref = test.id('t79:chat')::text;
select app.reply_watch();
select test.eq('the To do says the last three messages', (select detail from app.todo where source = 'reply_unanswered:chat:' || test.id('t79:chat') and done_at is null), 'They wrote: Do you have parking? / For two cars / Hello?');
insert into app.chat_message (thread_id, author, body) select test.id('t79:chat'), 'guest', b from (values (1, repeat('long ', 80)), (2, repeat('more ', 80)), (3, 'The newest one, with a question?')) v(n, b) order by n;
select app.reply_todo_words();
select test.ok('two long messages never push the newest out', (select detail like 'They wrote: long %... / more %... / The newest one, with a question?' and length(detail) < 420 from app.todo where source = 'reply_unanswered:chat:' || test.id('t79:chat') and done_at is null));
update app.chat_message set body = 'Do you have parking?' where thread_id = test.id('t79:chat') and body like 'long %';
-- the older two reads of chats: the roles of the inbox only
select test.mk_staff('st_ops', 'operations'); select test.mk_staff('st_gs', 'guest_support'); select test.mk_staff('st_crew', 'crew');
select test.ok(w || ' reads the chats', pg_temp.d(w, 'staff_read', 'inbox') @> jsonb_build_array(jsonb_build_object('id', test.id('t79:chat'))) and pg_temp.d(w, 'staff_read', 'thread', jsonb_build_object('id', test.id('t79:chat'))) ->> 'id' = test.id('t79:chat')::text) from unnest(array['st_adm', 'st_sal', 'st_gs', 'st_ops']) w;
select test.throws(w || ' does not read the list of chats', format($$select pg_temp.d(%L, 'staff_read', 'inbox')$$, w), 'role does not allow'), test.throws(w || ' does not read a chat', format($$select pg_temp.d(%L, 'staff_read', 'thread', '{"id":"%s"}')$$, w, test.id('t79:chat')), 'role does not allow') from unnest(array['st_fin', 'st_crew']) w;
-- the customer's words stay with the roles that may open the inbox
create function pg_temp.sees(who text, act text, k text) returns boolean language sql as $$ select pg_temp.d(who, 'staff_read', act) -> k @> jsonb_build_array(jsonb_build_object('id', (select id from app.todo where source = 'reply_unanswered:chat:' || test.id('t79:chat')))) $$;
select test.ok('Sales and Admin get the To do of a waiting chat', pg_temp.sees('st_sal', 'tasks', 'open') and pg_temp.sees('st_adm', 'tasks', 'open') and pg_temp.sees('st_adm', 'today', 'todos'));
select test.ok('Finance does not, nor its words', not pg_temp.sees('st_fin', 'tasks', 'open') and position('Do you have parking' in pg_temp.d('st_fin', 'staff_read', 'tasks')::text || pg_temp.d('st_fin', 'staff_read', 'today')::text) = 0);
select test.throws('and cannot close it', format($$select pg_temp.d('st_fin', 'staff_do', 'todo_close', '{"id":"%s"}')$$, (select id from app.todo where source = 'reply_unanswered:chat:' || test.id('t79:chat'))), 'was not found');
insert into app.todo (title, detail, role, url, source, merged) values ('ST joined', 'Also: They wrote: my secret words', 'guest_support', '/staff/requests', 'st79', jsonb_build_array(jsonb_build_object('source', 'reply_unanswered:chat:' || test.id('t79:chat'), 'url', null)));
insert into app.todo (title, role, url, source) values ('ST for Finance', 'finance', '/staff/inbox/' || test.id('t79:chat'), 'st79'), ('ST other', 'guest_support', '/staff/requests', 'st79'), ('ST email', 'guest_support', '/staff/inbox?c=mail:x', 'st79'), ('ST email bare', 'guest_support', '/staff/unanswered', 'reply_unanswered:email:st79');
select test.eq('not when it is joined into another To do, nor one of an email; what is written for Finance, and the rest, stays', (select string_agg(e ->> 'title', ', ' order by e ->> 'title') from jsonb_array_elements(pg_temp.d('st_fin', 'staff_read', 'tasks') -> 'open') e where e ->> 'title' like 'ST %'), 'ST for Finance, ST other');
update app.todo set done_at = now() where source = 'reply_unanswered:chat:' || test.id('t79:chat');
select test.ok('a closed one neither', pg_temp.sees('st_sal', 'tasks', 'done') and not pg_temp.sees('st_fin', 'tasks', 'done'));
delete from app.todo where source in ('st79', 'reply_unanswered:email:st79');
-- My pay: your own tips, for Admin and Finance too
insert into app.payment (id, booking_id, kind, amount_cents, status, provider, settled_at) select test.id('t79:pay'), id, 'tip', 3000, 'pending', 'fake', null from s79;
insert into app.tip (id, booking_id, payment_id, amount_cents, sales_cents, cleaner_cents, status, paid_at) select test.id('t79:tip'), id, test.id('t79:pay'), 3000, 1700, 1300, 'paid', now() from s79;
insert into app.tip_share (tip_id, staff_id, role, cents) values (test.id('t79:tip'), test.id('staff:st_adm'), 'sales', 1700), (test.id('t79:tip'), test.id('staff:st_sal'), 'cleaner', 1300);
create function pg_temp.tips(who text, p jsonb) returns text language sql as $$ select string_agg(e ->> 'cents', ',' order by e ->> 'cents') from jsonb_array_elements(pg_temp.d(who, 'staff_read', 'tips', p) -> 'shares') e where e ->> 'number' = (select number from app.booking where id = (select id from s79)) $$;
select test.eq('an Admin reads their own share', pg_temp.tips('st_adm', '{"mine": true}'), '1700');
select test.ok('Finance has none of their own, and nobody else''s', jsonb_array_length(pg_temp.d('st_fin', 'staff_read', 'tips', '{"mine": true}') -> 'shares') = 0);
select test.eq('on Tips both still read every share, Sales only their own', concat_ws(' ', pg_temp.tips('st_adm', '{}'), pg_temp.tips('st_fin', '{}'), pg_temp.tips('st_sal', '{}')), '1300,1700 1300,1700 1300');
delete from app.tip_share where tip_id = test.id('t79:tip'); delete from app.tip where id = test.id('t79:tip'); delete from app.payment where id = test.id('t79:pay');
-- what an agent hands back
create function pg_temp.back(k text, r text) returns text language plpgsql as $$ declare i app.agent_item; begin
  insert into app.agent_item (role, source, source_ref, title, status, finished_at, outcome) values (r, 'inbox', k || ':' || test.id('t79:old') || '@1', 'staff tools', 'handed_back', now(), 'Ask a person') returning * into i;
  perform app._agent_handback(i); return (select url from app.todo where source = 'agent_handback:' || r || ':' || k || ':' || test.id('t79:old') and done_at is null); end $$;
select test.eq('a lead opens the lead', pg_temp.back('lead', 'sales'), '/staff/leads/' || test.id('t79:old'));
select test.eq('a request opens the request', pg_temp.back('request', 'guest_support'), '/staff/requests/' || test.id('t79:old'));
select test.eq('a chat opens the chat', pg_temp.back('chat', 'guest_support'), '/staff/inbox/' || test.id('t79:old'));
select test.ok('anything else opens the Agents page at its row', pg_temp.back('commission', 'finance') like '/staff/agents?on=%');
select test.ok('no browser role calls the new functions', not has_function_privilege('anon', 'app.lead_words(app.lead)', 'execute') and not has_function_privilege('authenticated', 'app._agent_handback_url(text)', 'execute'));
-- leave the later files as they were
update app.todo set done_at = now() where done_at is null and (source like 'agent\_handback:%' || test.id('t79:old') or source like 'agent\_handback:finance:commission:%' or source like '%' || test.id('t79:chat'));
delete from app.agent_item where title = 'staff tools';
update app.lead set owner_id = null where id in (select id from had);
