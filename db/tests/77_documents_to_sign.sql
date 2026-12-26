-- Documents to sign (REQ-112). The rules and the evidence are the kit's own test; here is what BOOOK adds: who sees what, whom
-- each role may pick, the limits of Settings, the emails, and what happens when an account is deleted.
select test.suite('documents to sign');
select test.mk_staff('Sal Sign', 'sales') as sal, test.mk_staff('Gus Sign', 'guest_support') as sup, test.mk_staff('Opal Sign', 'operations') as ops, test.mk_staff('Fay Sign', 'finance') as fin, test.mk_staff('Cy Sign', 'crew') as crew, test.mk_staff('Ann Sign', 'admin') as adm \gset
insert into app.customer (name, email) values ('Gina Signguest', 'guest77@example.test') returning id as gid \gset
insert into app.customer (name, email, kind) values ('Olaf Signowner', 'owner77@example.test', 'property_owner') returning id as oid \gset
insert into app.owner (customer_id, company) values (:'oid', 'Olaf Homes');
insert into app.partner (name, email, code, key_hash) values ('Pia Signpartner', 'partner77@example.test', 'sign77', repeat('7', 64)) returning id as pid \gset
create function pg_temp.door(p_staff uuid, p_call text, p_name text, p jsonb) returns jsonb language sql as $$ select app.door(p_staff, 'aal2', p_call, p_name, p) $$;
create function pg_temp.new(p_staff uuid, p_kind text, p_party text, p_email text, p_after text default null) returns uuid language plpgsql as $$
declare d uuid := (pg_temp.door(p_staff, 'staff_do', 'sign_doc_new', jsonb_build_object('title', 'House waiver', 'file_key', 'sign/2026/12/' || gen_random_uuid() || '.pdf', 'file_sha256', repeat('a', 64), 'bytes', 1000, 'pages', 2,
    'signers', jsonb_build_array(jsonb_build_object('name', 'Sid Signer', 'email', p_email, 'party_kind', p_kind, 'party_id', p_party)))) ->> 'id')::uuid;
begin
  perform pg_temp.door(p_staff, 'staff_do', 'sign_doc_save', jsonb_build_object('id', d, 'after_note', p_after, 'fields', jsonb_build_array(jsonb_build_object('id', 'a', 'kind', 'signature', 'who', 'signer', 'n', 0, 'page', 1, 'x', 0.1, 'y', 0.1, 'w', 0.3, 'h', 0.05))));
  return d;
end $$;
create function pg_temp.send(p_staff uuid, p_doc uuid) returns jsonb language sql as $$
  select pg_temp.door(p_staff, 'staff_do', 'sign_doc_send', jsonb_build_object('id', p_doc, 'updated_at', pg_temp.door(p_staff, 'staff_read', 'sign_doc', jsonb_build_object('id', p_doc)) ->> 'updated_at', 'sent_key', 'sign/2026/12/' || gen_random_uuid() || '.pdf', 'sent_sha256', repeat('b', 64))) $$;
create function pg_temp.finds(p_staff uuid) returns text language sql as $$ select string_agg(x ->> 'kind', ',' order by x ->> 'kind') from jsonb_array_elements(pg_temp.door(p_staff, 'staff_read', 'sign_people', '{"q": "77@example.test"}')) x $$;
create function pg_temp.sees(p_staff uuid, variadic p uuid[]) returns bigint language sql as $$ select count(*) from jsonb_array_elements(pg_temp.door(p_staff, 'staff_read', 'sign_docs', '{}')) x where (x ->> 'id')::uuid = any (p) $$;

select test.eq('Sales and Finance find guests, owners and partners', pg_temp.finds(:'sal') || '|' || pg_temp.finds(:'fin'), 'guest,owner,partner|guest,owner,partner');
select test.eq('Guest support and Operations find guests and owners', pg_temp.finds(:'sup') || '|' || pg_temp.finds(:'ops'), 'guest,owner|guest,owner');
select test.throws('and cannot send to a partner by its id', format('select pg_temp.new(%L, ''partner'', %L, ''partner77@example.test'')', :'sup', :'pid'), 'Type their name');
select test.throws('a crew has no documents', format('select pg_temp.sees(%L, null::uuid)', :'crew'));

select pg_temp.new(:'sup', 'guest', :'gid', 'guest77@example.test') as d1, pg_temp.new(:'fin', 'other', '', 'other77@example.test') as d2, pg_temp.new(:'sal', 'owner', :'oid', 'owner77@example.test', 'Open the calendar') as d3, pg_temp.new(:'adm', 'partner', :'pid', 'partner77@example.test') as d4 \gset
select test.eq('each desk sees its own and an Admin sees all', concat_ws(',', pg_temp.sees(:'sup', :'d1', :'d2', :'d3', :'d4'), pg_temp.sees(:'ops', :'d1', :'d2', :'d3', :'d4'), pg_temp.sees(:'fin', :'d1', :'d2', :'d3', :'d4'), pg_temp.sees(:'sal', :'d1', :'d2', :'d3', :'d4'), pg_temp.sees(:'adm', :'d1', :'d2', :'d3', :'d4')), '1,0,1,2,4');
select test.throws('another desk cannot open it by its address', format('select pg_temp.door(%L, ''staff_read'', ''sign_doc'', %L)', :'fin', jsonb_build_object('id', :'d1')), 'not found');

select pg_temp.send(:'sup', :'d1') as sent \gset
select substr(:'sent'::jsonb -> 'mail' -> 0 -> 'vars' ->> 'path', 7) as token \gset
select test.eq('the email goes to the signer, with a link', (:'sent'::jsonb -> 'mail' -> 0 ->> 'to') || ' ' || length(:'token'), 'guest77@example.test 64');
select test.eq('the activity list has it, with who did it', (select count(*) from app.activity where url = '/staff/documents/' || :'d1' and summary like '%sent to be signed'), 1::bigint);
set role service_role;
select test.eq('the server opens the page by the link', app.sign_page(:'token') ->> 'status', 'open');
select test.eq('a wrong link shows nothing', app.sign_page(repeat('0', 64)), null::jsonb);
reset role;
set role anon;
select test.ok('a browser reads no table of it and calls no function of it', test.visible('select 1 from app.sign_doc_signer') <= 0);
select test.throws('not even with a link', format('select app.sign_page(%L)', :'token'), 'permission denied');
reset role;

-- signed by the owner, with what we asked for afterwards as a To do of the desk
select substr(pg_temp.send(:'sal', :'d3') -> 'mail' -> 0 -> 'vars' ->> 'path', 7) as t3 \gset
create function pg_temp.sign(p_token text) returns jsonb language sql as $$ select app.sign_sign(p_token, jsonb_build_object('method', 'typed', 'signed_name', 'Sid Signer', 'consent', true, 'consent_text', 'I agree to sign electronically.', 'file_sha256', repeat('b', 64), 'values', '{}'::jsonb)) $$;
select pg_temp.sign(:'t3') is not null;
select test.eq('it is signed, at the time of the database', (select status || ' ' || (signed_at > now() - interval '1 minute') from app.sign_doc where id = :'d3'), 'signed true');
select test.eq('the desk has its To do', (select role || '|' || url from app.todo where ref like 'sign_doc:' || :'d3' || ':%' and title like '%Open the calendar' and done_at is null), 'sales|/staff/documents/' || :'d3');
select test.throws('a signed one cannot be withdrawn', format('select pg_temp.door(%L, ''staff_do'', ''sign_doc_act'', %L)', :'adm', jsonb_build_object('id', :'d3', 'what', 'withdraw', 'note', 'Wrong')), 'signed');
select app.sign_doc_todo(:'d2', 'Look at this one', 'finance'); update app.todo set done_at = now() where title = 'Look at this one'; select app.sign_doc_todo(:'d2', 'Look at this one', 'finance');
select test.eq('the same To do opens again, it is not made twice', (select count(*) || '|' || count(done_at) from app.todo where title = 'Look at this one'), '1|0');
select app.sign_doc_todo(:'d4', 'An Admin document', 'admin');
select test.eq('the To do of an Admin''s own document stays with the Admin', (select role from app.todo where title = 'An Admin document'), 'admin');

-- the daily limit, and a deleted account
update app.setting set value = '1' where key = 'sign_daily_emails';
select pg_temp.send(:'fin', :'d2') is not null;
select test.throws('the daily limit of Settings holds', format('select pg_temp.send(%L, pg_temp.new(%L, ''other'', '''', ''more77@example.test''))', :'fin', :'fin'), 'limit');
update app.setting set value = '60' where key = 'sign_daily_emails';
insert into app.customer_session (customer_id, token_hash, expires_at) values (:'gid', encode(sha256(convert_to(repeat('g', 43), 'UTF8')), 'hex'), now() + interval '1 hour'), (:'oid', encode(sha256(convert_to(repeat('o', 43), 'UTF8')), 'hex'), now() + interval '1 hour');
select app.account_delete(repeat('g', 43)); select app.account_delete(repeat('o', 43));
select test.eq('a deleted account: the unsigned one is withdrawn, the signed one stays', (select string_agg(status, ',' order by status) from app.sign_doc where id in (:'d1', :'d3')), 'signed,withdrawn');
select test.eq('and its link opens nothing', app.sign_page(:'token'), null::jsonb);
select test.eq('the chain of signatures is whole', app.sign_docs_chain_check(), null::bigint);

-- the outbox forgets the link once the email is on its way
insert into app.notification_outbox (to_address, subject, html, body_text, category, template) values ('works77@example.test', 'Sign', '<a href="/sign/secret">Sign</a>', '/sign/secret', 'transactional', 'document_to_sign') returning id as mail \gset
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', :'mail', 'status', 'retry', 'retryAt', 0)));
select test.eq('a try that failed keeps the email', (select body_text from app.notification_outbox where id = :'mail'), '/sign/secret');
select app.outbox_result(jsonb_build_array(jsonb_build_object('id', :'mail', 'status', 'sent')));
select test.eq('a sent one keeps no link', (select html || body_text || status from app.notification_outbox where id = :'mail'), 'sent');
select test.eq('the activity list of every desk does not say who signed', (select count(*) filter (where summary ~ '^DOC-[0-9]+: signed$') > 0 and count(*) filter (where summary ~ 'DOC-[0-9]+: (signed|opened) by') = 0 from app.activity), true);

-- gaps closed: an email that was stopped, or failed a day ago, keeps no link either; one that just failed can still be sent again
insert into app.notification_outbox (to_address, subject, html, body_text, category, template) values ('stop-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign'), ('fail-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign'), ('old-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign');
update app.notification_outbox set status = 'suppressed' where to_address = 'stop-gap@example.test';
update app.notification_outbox set status = 'failed', last_error = 'timeout' where to_address in ('fail-gap@example.test', 'old-gap@example.test');
update app.notification_outbox set created_at = now() - interval '25 hours' where to_address = 'old-gap@example.test';
select app.sign_notices_take(1) is not null;
create function pg_temp.links() returns text language sql as $$ select string_agg(split_part(to_address, '@', 1) || ' ' || (to_jsonb(o)::text like '%secret%'), ', ' order by to_address) from app.notification_outbox o where to_address like '%-gap@example.test' $$;
select test.eq('only the email that may go out again keeps its link', pg_temp.links(), 'fail-gap true, old-gap false, stop-gap false');
update app.notification_outbox set status = 'queued' where to_address = 'fail-gap@example.test'; update app.notification_outbox set status = 'sent' where to_address = 'fail-gap@example.test';
select test.eq('and loses it when it is sent', pg_temp.links(), 'fail-gap false, old-gap false, stop-gap false');

-- a deleted account: what waited for the same address under a typed name goes too, but only when the address is proved
insert into app.customer (name, email) values ('Gia Gone', 'gone1@example.test') returning id as g_1 \gset
insert into app.customer (name, email) values ('Gia Gone', 'gone2@example.test') returning id as g_2 \gset
update app.customer set email_verified = now() is not null where id = :'g_1'; update app.customer set email_verified = null is not null where id = :'g_2';
select pg_temp.new(:'fin', 'other', '', 'gone1@example.test') as w1, pg_temp.new(:'fin', 'other', '', 'gone2@example.test') as w2 \gset
insert into app.customer_session (customer_id, token_hash, expires_at) values (:'g_1', encode(sha256(convert_to(repeat('p', 43), 'UTF8')), 'hex'), now() + interval '1 hour'); select app.account_delete(repeat('p', 43)); insert into app.customer_session (customer_id, token_hash, expires_at) values (:'g_2', encode(sha256(convert_to(repeat('q', 43), 'UTF8')), 'hex'), now() + interval '1 hour'); select app.account_delete(repeat('q', 43));
select test.eq('the proved address: withdrawn and cleared; the one nobody proved: untouched', (select string_agg(d.status || ' ' || s.email, ', ' order by d.id = :'w2') from app.sign_doc d join app.sign_doc_signer s on s.doc_id = d.id where d.id in (:'w1', :'w2')), 'withdrawn deleted@example.test, draft gone2@example.test');

-- the activity list: a link for the desk of the document, an Admin and an owner; only the words for the others
create function pg_temp.act(p_staff uuid, p_doc uuid) returns text language sql as $$ select string_agg(distinct coalesce(x ->> 'url', 'no link'), ',') from jsonb_array_elements(app.door(p_staff, 'aal2', 'staff_read', 'activity', '{}')) x where x ->> 'summary' like (select number from app.sign_doc where id = p_doc) || ':%' $$;
select test.eq('the desk and an Admin have the link, another desk does not', concat_ws('|', pg_temp.act(:'fin', :'w2') = '/staff/documents/' || :'w2', pg_temp.act(:'adm', :'w2') = '/staff/documents/' || :'w2', pg_temp.act(:'sup', :'w2')), 't|t|no link');
update app.staff set owner = true where id = :'sup';
select test.eq('an owner has it, whatever their role', pg_temp.act(:'sup', :'w2'), '/staff/documents/' || :'w2');
