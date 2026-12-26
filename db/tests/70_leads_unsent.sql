-- 0171: a form typed and not sent is one lead, the phone box makes one at once, one email in all, and the staff rules on top.
select test.suite('leads from unsent forms');
select test.mk_staff('lu_adm', 'admin'); select test.mk_staff('lu_sam', 'sales'); select test.mk_staff('lu_kim', 'sales'); select test.mk_staff('lu_gus', 'guest_support'); select test.mk_staff('lu_fin', 'finance');
update app.lead set owner_id = test.id('staff:lu_adm') where owner_id is null;   -- leads of the suites before: not free here
create function pg_temp.b(n integer) returns text language sql as $$ select '00000000-0000-4000-8000-00000070' || lpad(n::text, 4, '0') $$;
create function pg_temp.typed(n integer, p jsonb) returns boolean language sql as $$ select (app.lead_typed(jsonb_build_object('browser', pg_temp.b(n), 'form', 'contact', 'visitor', 'v70-' || n) || p) ->> 'ok')::boolean $$;
create function pg_temp.d(who text, act text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', 'staff_do', act, p) $$;
create function pg_temp.lead(e text) returns uuid language sql as $$ select id from app.lead where email = e and merged_into is null and status <> 'merged' order by created_at desc limit 1 $$;
create function pg_temp.mails(n interval) returns text language sql as $$ select coalesce(string_agg(x ->> 'to', ',' order by x ->> 'to'), 'none') from jsonb_array_elements(app.lead_follow(now() + n) -> 'finish') x $$;

select test.eq('a name alone is not kept', pg_temp.typed(1, '{"name": "Nobody"}'), false);
select pg_temp.typed(1, '{"email": "typo70@example.test"}'), pg_temp.typed(1, '{"email": "ann70@example.test", "name": "Ann Typed", "about": "/contact"}');
select test.eq('one row for the form and the browser', (select count(*) from app.lead_capture where browser = pg_temp.b(1)::uuid), 1::bigint);
select app.lead_follow();
select test.ok('still typing: no lead', pg_temp.lead('ann70@example.test') is null);
create temp table f70 as select app.lead_follow(now() + interval '11 minutes') as r;
select app.lead_follow(now() + interval '12 minutes');
select test.eq('left alone: exactly one lead', (select count(*) || '|' || min(source) || '|' || min(form) from app.lead where email = 'ann70@example.test'), '1|unfinished_form|contact');
select test.eq('no account is opened for a typed address', (select count(*) from app.customer where email = 'ann70@example.test'), 0::bigint);
select test.ok('Sales are told', exists (select from app.alert where code = 'lead_new' and ref = 'lead:' || pg_temp.lead('ann70@example.test') and staff_id = test.id('staff:lu_sam')));

-- the one email: not to a person who unsubscribed here, who is suppressed, who is on the team, or about a business's form
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('no70@example.test', 'boook', 'email', 'granted', 'express');
select app.unsubscribe('no70@example.test');
insert into app.email_suppression (address, reason) values ('gone70@example.test', 'unsubscribe'), ('bounce70@example.test', 'bounce') on conflict do nothing;
update app.staff set email = 'team70@example.test' where id = test.id('staff:lu_kim');
select pg_temp.typed(2, '{"email": "no70@example.test"}'), pg_temp.typed(3, '{"email": "gone70@example.test"}'), pg_temp.typed(4, '{"email": "bounce70@example.test"}'), pg_temp.typed(5, '{"email": "team70@example.test"}'),
  pg_temp.typed(6, '{"email": "biz70@example.test", "form": "supply_claim", "finish": false}');
select app.lead_follow(now() + interval '11 minutes');
select test.eq('only the person who never said no is asked to finish', pg_temp.mails('61 minutes'), 'ann70@example.test');
select pg_temp.typed(7, '{"email": "ann70@example.test", "form": "stay_request"}');
select app.lead_follow(now() + interval '80 minutes');
select test.eq('one email in all, also about another form', pg_temp.mails('3 hours'), 'none');
select test.eq('and still one lead', (select count(*) from app.lead where email = 'ann70@example.test'), 1::bigint);
select test.eq('nobody made contact: one To do for Sales', (select count(*) || '|' || min(role) || '|' || min(title) from app.todo where ref = 'lead:' || pg_temp.lead('ann70@example.test') and done_at is null), '1|sales|Contact a new lead: Ann Typed');
select test.ok('an address is not in the lead''s history twice', (select count(*) from app.lead_note where lead_id = pg_temp.lead('ann70@example.test')) = 2);

-- taking, giving back, outcomes
select test.throws('Finance does not take leads', format($$select pg_temp.d('lu_fin', 'lead_take', '{"id": "%s"}')$$, pg_temp.lead('ann70@example.test')), 'role does not allow');
select test.throws('Finance does not read the box', $$select app.door(test.id('staff:lu_fin'), 'aal2', 'staff_read', 'lead_box', '{}')$$, 'role does not allow');
select pg_temp.d('lu_sam', 'lead_take', jsonb_build_object('id', pg_temp.lead('ann70@example.test')));
select test.eq('the To do goes with the lead', (select assignee_staff_id from app.todo where ref = 'lead:' || pg_temp.lead('ann70@example.test')), test.id('staff:lu_sam'));
select test.throws('a colleague cannot take it too', format($$select pg_temp.d('lu_gus', 'lead_take', '{"id": "%s"}')$$, pg_temp.lead('ann70@example.test')), 'just before you');
select test.throws('another Sales person does not even see it', format($$select pg_temp.d('lu_kim', 'lead_take', '{"id": "%s"}')$$, pg_temp.lead('ann70@example.test')), 'was not found');
select test.throws('nor gives it back', format($$select pg_temp.d('lu_kim', 'lead_give_back', '{"id": "%s"}')$$, pg_temp.lead('ann70@example.test')), 'not yours');
select test.throws('nor writes an outcome', format($$select pg_temp.d('lu_kim', 'lead_outcome', '{"id": "%s", "how": "call", "result": "reached"}')$$, pg_temp.lead('ann70@example.test')), 'was not found');
select test.throws('lost needs a reason', format($$select pg_temp.d('lu_sam', 'lead_outcome', '{"id": "%s", "how": "call", "result": "lost"}')$$, pg_temp.lead('ann70@example.test')), 'why this lead is lost');
select test.throws('come back later needs a time', format($$select pg_temp.d('lu_sam', 'lead_outcome', '{"id": "%s", "how": "call", "result": "later"}')$$, pg_temp.lead('ann70@example.test')), 'when to contact');
select app.lead_follow(now() + interval '16 minutes');
select test.ok('a claim without contact ends', (select owner_id is null from app.lead where id = pg_temp.lead('ann70@example.test')));
select pg_temp.d('lu_sam', 'lead_take', jsonb_build_object('id', pg_temp.lead('ann70@example.test')));
select pg_temp.d('lu_adm', 'lead_assign', jsonb_build_object('id', pg_temp.lead('ann70@example.test'), 'staff_id', test.id('staff:lu_kim')));
select app.lead_follow(now() + interval '16 minutes');
select test.eq('a lead an Admin gave to a person stays with them', (select owner_id from app.lead where id = pg_temp.lead('ann70@example.test')), test.id('staff:lu_kim'));
select pg_temp.d('lu_kim', 'lead_outcome', jsonb_build_object('id', pg_temp.lead('ann70@example.test'), 'how', 'call', 'result', 'no_answer', 'again', '60'));
select test.eq('an outcome: contacted, the To do closed, a time to try again', (select status || '|' || (follow_up_at > now() + interval '59 minutes') from app.lead where id = pg_temp.lead('ann70@example.test')) || '|' || (select done_at is not null from app.todo where ref = 'lead:' || pg_temp.lead('ann70@example.test')), 'contacted|true|true');
select app.lead_follow(now() + interval '61 minutes');
select test.eq('and then the same To do opens again for its owner', (select title || '|' || (done_at is null) || '|' || (assignee_staff_id = test.id('staff:lu_kim')) from app.todo where ref = 'lead:' || pg_temp.lead('ann70@example.test')), 'Contact this lead again: Ann Typed|true|true');
insert into app.agent_item (id, role, source, source_ref, title, status, claimed_at) values (test.id('item:lu70'), 'sales', 'inbox', 'lead:' || pg_temp.lead('ann70@example.test') || '@1', 'agents: unsent form', 'running', now());
select set_config('app.agent_item', test.id('item:lu70')::text, false);
select test.throws('the Sales agent does not email them', format($$select app._agent_own(test.id('staff:lu_adm'), 'lead_reply', '{"id": "%s", "body": "Hello, may we help you with your dates?"}')$$, pg_temp.lead('ann70@example.test')), 'did not send their form');
select set_config('app.agent_item', '', false);

-- sent after all: the lead of the form takes over
select pg_temp.typed(8, '{"email": "bea70@example.test", "name": "Bea"}'); select app.lead_follow(now() + interval '11 minutes');
select pg_temp.d('lu_sam', 'lead_take', jsonb_build_object('id', pg_temp.lead('bea70@example.test')));
create temp table o70 as select pg_temp.lead('bea70@example.test') as id;
select app.capture('{"form": "contact", "name": "Bea", "email": "bea70@example.test", "message": "Hello"}'::jsonb);
select app.lead_form_done(jsonb_build_object('browser', pg_temp.b(8), 'form', 'contact'));
select test.eq('the unsent one folds into it, with its owner', (select l.status || '|' || n.form || '|' || n.source || '|' || (n.owner_id = test.id('staff:lu_sam')) from app.lead l join app.lead n on n.id = l.merged_into where l.id = (select id from o70)), 'merged|contact|contact_form|true');
select test.eq('and nobody asks them to finish it', pg_temp.mails('62 minutes'), 'none');
select pg_temp.typed(9, '{"email": "cat70@example.test"}'); select app.capture('{"form": "contact", "name": "Cat", "email": "Cat70@example.test", "message": "Hi"}'::jsonb); select app.lead_follow(now() + interval '11 minutes');
select test.eq('sent on another device: no second lead', (select string_agg(source, ',') from app.lead where email = 'cat70@example.test'), 'contact_form');
select pg_temp.typed(10, '{"email": "own70@example.test", "form": "owner_application"}'); select app.lead_follow(now() + interval '11 minutes');
select test.ok('an application not sent is not in the applications', app.door(test.id('staff:lu_adm'), 'aal2', 'staff_read', 'owners', '{}')::text not like '%' || pg_temp.lead('own70@example.test') || '%');

-- one browser, two people: the second contact never mixes with the first; a visitor who chooses the least takes it back
select pg_temp.typed(20, '{"email": "one70@example.test", "phone": "+15550107020", "name": "One"}'); select app.lead_follow(now() + interval '11 minutes');
select pg_temp.typed(20, '{"email": "two70@example.test"}'); select app.lead_follow(now() + interval '11 minutes');
select test.eq('the second person has their own lead, without the first one''s name or number', (select coalesce(name, '-') || coalesce(phone, '-') from app.lead where id = pg_temp.lead('two70@example.test')), '--');
select test.eq('and the first one keeps theirs', (select name || phone from app.lead where id = pg_temp.lead('one70@example.test')), 'One+15550107020');
select pg_temp.typed(21, '{"email": "least70@example.test"}'); select app.lead_forget(jsonb_build_object('browser', pg_temp.b(21)));
select test.eq('chose the least: what was typed is gone', (select count(*) from app.lead_capture where browser = pg_temp.b(21)::uuid), 0::bigint);
create temp table g70 as select pg_temp.lead('two70@example.test') as id;
select app.lead_todo((select id from g70), 'Contact a new lead: Two'); update app.lead_capture set lead_id = null where lead_id = (select id from g70); delete from app.lead_note where lead_id = (select id from g70); delete from app.lead where id = (select id from g70);
select app.lead_todo((select id from g70), null);
select test.eq('a lead that is gone takes its To do with it', (select count(*) from app.todo where ref = 'lead:' || (select id from g70)), 0::bigint);

select pg_temp.typed(22, '{"email": "old70@example.test"}'); select app.lead_follow(now() + interval '11 minutes');
update app.lead set created_at = now() - interval '200 days' where email = 'old70@example.test'; update app.lead_capture set typed_at = now() - interval '200 days' where email = 'old70@example.test'; select app.lead_follow();
select test.eq('after half a year a lead nobody contacted is deleted with what was typed', (select count(*) from app.lead where email = 'old70@example.test') + (select count(*) from app.lead_capture where email = 'old70@example.test'), 0::bigint);

-- the number left for the photos and then the form with the same number: one lead. Another number: both stay
select app.lead_phone(jsonb_build_object('browser', pg_temp.b(30), 'kind', 'photos', 'phone', '+15550107030'));
select app.capture('{"form": "contact", "name": "Fay", "email": "fay70@example.test", "phone": "+15550107030", "message": "Hello"}'::jsonb); select app.lead_form_done(jsonb_build_object('browser', pg_temp.b(30), 'form', 'contact'));
select test.eq('one open lead for the box and the form', (select string_agg(source, ',') from app.lead where phone = '+15550107030' and status = 'new'), 'contact_form');
select app.lead_phone(jsonb_build_object('browser', pg_temp.b(31), 'kind', 'photos', 'phone', '+15550107031'));
select app.lead_form_done(jsonb_build_object('browser', pg_temp.b(31), 'form', 'supply_request'));
select test.eq('a form that does not name the number leaves it to call', (select status || '|' || (follow_up_at is not null) from app.lead where phone = '+15550107031'), 'new|true');

-- the phone box
create temp table p70 as select app.lead_phone(jsonb_build_object('browser', pg_temp.b(11), 'kind', 'photos', 'phone', '+15550107011', 'about', '/book/x', 'visitor', 'v70', 'offers', true)) as r;
select test.eq('a number is a lead at once', (select l.source || '|' || l.form || '|' || l.path from app.lead l where l.id = (select (r ->> 'id')::uuid from p70)), 'phone_box|photo_box|/book/x');
select test.eq('offers by text only when ticked', (select status || '|' || channel from app.contact_consent where phone = '+15550107011'), 'granted|text');
select app.lead_phone(jsonb_build_object('browser', pg_temp.b(12), 'kind', 'photos', 'phone', '+15550107012'));
select test.eq('not ticked: no consent', (select count(*) from app.contact_consent where phone = '+15550107012'), 0::bigint);
select test.ok('staff see how the box does, with no person in it', (app.door(test.id('staff:lu_sam'), 'aal2', 'staff_read', 'lead_box', '{}') -> 0 ->> 'given')::integer >= 2);
select test.eq('the lead page says what was typed', app.door(test.id('staff:lu_adm'), 'aal2', 'staff_read', 'lead', jsonb_build_object('id', pg_temp.lead('own70@example.test'))) -> 'typed' -> 0 ->> 'form', 'owner_application');

-- a paid stay wins the lead of the same person
select pg_temp.typed(13, '{"email": "win70@example.test"}'); select app.lead_follow(now() + interval '11 minutes');
insert into app.customer (id, name, email) values (test.id('cust:win70'), 'Win', 'win70@example.test');
insert into app.listing (id, slug, category, property_type, title, location_label, price_cents, price_unit, description) values (test.id('listing:lu'), 'lu-loft', 'property', 'condo', 'Lead loft', 'Queen West', 15000, 'night', repeat('A bright loft near the park. ', 4));
insert into app.booking (listing_id, customer_id, status, check_in, check_out, paid_at, placed_at) values (test.id('listing:lu'), test.id('cust:win70'), 'confirmed', current_date + 40, current_date + 42, now(), now() + interval '1 second');
select app.lead_follow();
select test.eq('they booked: won', (select status from app.lead where email = 'win70@example.test'), 'won');
update app.setting set value = value || '{"on": false}' where key = 'leads_unsent';
select test.eq('switched off: nothing is kept', pg_temp.typed(14, '{"email": "off70@example.test"}'), false);
update app.setting set value = value || '{"on": true}' where key = 'leads_unsent';

-- only the browser that made a lead may change it (REQ-112)
do $$
declare b1 constant uuid := gen_random_uuid(); b2 constant uuid := gen_random_uuid(); b3 constant uuid := gen_random_uuid(); l uuid; n integer;
begin
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'email', 'own.lead@halfway.example.test', 'name', 'Own')); perform app.lead_follow(now() + interval '11 minutes');
  select id into l from app.lead where email = 'own.lead@halfway.example.test';
  perform test.ok('the browser made it', (select made from app.lead_capture where browser = b1));
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'email', 'own.lead@halfway.example.test', 'name', 'Owen', 'phone', '+14165550939'));
  perform test.eq('typed again: the lead follows', (select name || phone from app.lead where id = l), 'Owen+14165550939');
  perform app.lead_typed(jsonb_build_object('browser', b2, 'form', 'contact', 'email', 'own.lead@halfway.example.test', 'name', 'Stranger')); perform app.lead_follow(now() + interval '11 minutes');
  perform test.eq('another browser only joins the lead', (select (lead_id = l) || ' ' || made from app.lead_capture where browser = b2), 'true false');
  perform app.lead_typed(jsonb_build_object('browser', b2, 'form', 'contact', 'email', 'own.lead@halfway.example.test', 'phone', '+14165550940'));
  perform test.ok('what it adds is a note', (select string_agg(body, ' ') from app.lead_note where lead_id = l) like '%not checked%+14165550940%');
  perform app.lead_form_done(jsonb_build_object('browser', b2, 'form', 'contact'));
  perform app.lead_typed(jsonb_build_object('browser', b2, 'form', 'contact', 'email', 'own.lead@halfway.example.test')); perform app.lead_follow(now() + interval '11 minutes'); perform app.lead_forget(jsonb_build_object('browser', b2));
  perform test.eq('it never changes, closes or deletes the lead', (select name || ' ' || phone || ' ' || status from app.lead where id = l), 'Owen +14165550939 new');
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'email', 'second.person@halfway.example.test'));
  perform test.eq('two people at one browser are two rows', (select count(*) from app.lead_capture where browser = b1), 2::bigint);
  perform app.lead_forget(jsonb_build_object('browser', b1));
  perform test.eq('forgotten: every row and the lead this browser made', (select count(*) from app.lead_capture where browser = b1) + (select count(*) from app.lead where id = l), 0::bigint);
  for n in 1..12 loop perform app.lead_typed(jsonb_build_object('browser', gen_random_uuid(), 'form', 'contact', 'email', 'flood' || n || '@halfway.example.test', 'visitor', 'uf-flood')); end loop;
  perform test.eq('ten new rows a day from one address', (select count(*) from app.lead_capture where visitor = 'uf-flood'), 10::bigint);
  perform app.lead_typed(jsonb_build_object('browser', b3, 'form', 'contact', 'email', 'gone.by.hand@halfway.example.test')); perform app.lead_follow(now() + interval '11 minutes');
  delete from app.lead where email = 'gone.by.hand@halfway.example.test'; perform app.lead_follow(now() + interval '30 minutes');
  perform test.eq('a deleted lead does not come back', (select count(*) from app.lead where email = 'gone.by.hand@halfway.example.test'), 0::bigint);
  perform app.lead_typed(jsonb_build_object('browser', gen_random_uuid(), 'form', 'contact', 'email', 'after.forget@halfway.example.test', 'visitor', 'uf-flood'));
  perform test.eq('and typing with forgetting is no way around it', (select count(*) from app.lead_capture where email = 'after.forget@halfway.example.test'), 0::bigint);
  perform app.lead_typed(jsonb_build_object('browser', b3, 'form', 'contact', 'email', 'sent.it@halfway.example.test')); perform app.lead_follow(now() + interval '11 minutes');
  update app.lead_capture set sent_at = now() where browser = b3; perform app.lead_forget(jsonb_build_object('browser', b3));
  perform test.eq('a sent form is not forgotten', (select count(*) from app.lead where email = 'sent.it@halfway.example.test'), 1::bigint);
  delete from app.lead_capture where email like '%@halfway.example.test'; delete from app.lead where email like '%@halfway.example.test';
end $$;
