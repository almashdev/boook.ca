-- 0305: five agents with a name (REQ-162). The kit's own tests cover its parts; here: no work of an old agent is lost, each kind of it belongs to
-- one agent or desk, Growth has its own work, and BOOOK's own functions (who wants to work with us, whose number it is, our prices) answer right.
select test.suite('five agents');
select test.eq('five agents, two desks', (select string_agg(concat_ws(':', r.role, r.team, r.name, r.gone_to, r.staff_role), ' ' order by r.role) from app.agent_role r),
  'admin:operations crew:operations finance:finance:Victoria growth:growth:Skye:sales guest_support:customer_service:Olivia operations:operations:Gordon sales:sales:Felix');
select test.eq('no customer sees a name', (select count(*) from app.agent_role where name_shown), 0::bigint);
-- every tool the two old agents had is there, and the Admin desk finishes its plain ones
select test.eq('the desks kept their tools', (select string_agg(role || ':' || n, ' ' order by role) from (select role, count(*) as n from app.agent_tool where role in ('crew', 'admin') group by 1) x), 'admin:21 crew:15');
select test.eq('what the Admin desk does by itself', (select string_agg(tool, ' ' order by tool) from app.agent_tool where role = 'admin' and call like '%\_do' and preview is false), 'chat_reply lead_note stay_note todo_assign todo_close todo_make');
select test.eq('and nothing of an agent decides, approves or moves money', (select string_agg(role || '.' || tool, ' ') from app.agent_tool where call like '%\_do' and name ~ '(approve|refund|payout|payment|settle|release)'), null);

-- ---- the list of the work, kind by kind
create temp table five (k text primary key, id uuid default gen_random_uuid());
insert into five (k) select unnest(array['boss', 'place', 'owner', 'guest', 'later', 'house', 'ended', 'asked', 'quiet', 'issue', 'lead', 'chat', 'chat_house', 'chat_later', 'partner']);
create function pg_temp.f(p text) returns uuid language sql as $$ select id from five where k = p $$;
set session_replication_role = replica; -- each row below stands for one kind of work; what the site adds by itself is not the subject
insert into app.staff (id, email, name, role) values (pg_temp.f('boss'), 'five-boss@example.test', 'Bo Boss', 'admin');
insert into app.customer (id, name, email, phone) values (pg_temp.f('guest'), 'Fay Five', 'fay@five-guest.ca', '+15550100311'), (pg_temp.f('owner'), 'Ove Owner', 'ove@five-guest.ca', null);
insert into app.owner (id, customer_id) values (pg_temp.f('owner'), pg_temp.f('owner'));
insert into app.listing (id, slug, category, status, is_sample, title, location_label, market, price_cents, price_unit, max_guests, property_type, owner_id, description)
values (pg_temp.f('place'), 'five-loft', 'property', 'live', false, 'Five Loft', 'Leslieville', 'Toronto', 20000, 'night', 4, (select id from app.property_type limit 1), pg_temp.f('owner'), 'A loft.');
insert into app.booking (id, number, listing_id, customer_id, status, check_in, check_out, guests, placed_at, updated_at, is_placeholder, total_cents) values
  (pg_temp.f('later'), 'BK-F1', pg_temp.f('place'), pg_temp.f('guest'), 'confirmed', current_date + 30, current_date + 34, 2, now(), now(), false, 90000),
  (pg_temp.f('house'), 'BK-F2', pg_temp.f('place'), pg_temp.f('guest'), 'checked_in', current_date - 2, current_date + 3, 2, now(), now(), false, 90000),
  (pg_temp.f('ended'), 'BK-F3', pg_temp.f('place'), pg_temp.f('guest'), 'checked_out', current_date - 9, current_date - 5, 2, now(), now(), false, 90000),
  (pg_temp.f('asked'), 'BK-F4', pg_temp.f('place'), pg_temp.f('guest'), 'requested', current_date + 60, current_date + 63, 2, now() - interval '1 hour', now(), false, null),
  (pg_temp.f('quiet'), 'BK-F5', pg_temp.f('place'), pg_temp.f('guest'), 'needs_info', current_date + 70, current_date + 73, 2, now() - interval '9 days', now() - interval '3 days', false, null);
insert into app.turnover (booking_id, listing_id, status, due_at, checklist) values (pg_temp.f('ended'), pg_temp.f('place'), 'open', now() - interval '1 hour', '[]');
insert into app.chat_thread (id, booking_id, customer_id, visitor_key, name, email, page, status) values (pg_temp.f('chat'), null, null, repeat('f', 64), 'Vi', 'vi@five-guest.ca', '/book', 'waiting'),
  (pg_temp.f('chat_house'), pg_temp.f('house'), pg_temp.f('guest'), null, 'Fay', null, null, 'waiting'), (pg_temp.f('chat_later'), pg_temp.f('later'), pg_temp.f('guest'), null, 'Fay', null, null, 'waiting');
insert into app.chat_message (thread_id, author, body, created_at) select id, 'guest', 'Is there parking?', now() - interval '1 hour' from five where k like 'chat%';
insert into app.stay_issue (id, booking_id, customer_id, category, body, created_at) values (pg_temp.f('issue'), pg_temp.f('house'), pg_temp.f('guest'), 'plumbing', 'The tap drips.', now() - interval '1 hour');
insert into app.lead (id, name, email, phone, message, form, created_at) values (pg_temp.f('lead'), 'Lee Lead', 'lee@five-guest.ca', '+15550100312', 'Do you have monthly stays?', 'contact', now() - interval '30 hours');
insert into app.step_pipeline (flow, subject_id, stage, actor, since) values ('owner', pg_temp.f('place'), 'agreement_signed', 'owner', now() - interval '60 days') on conflict (flow, subject_id) do update set stage = 'agreement_signed', actor = 'owner', since = excluded.since, last_nudge_at = null;
insert into app.review (listing_id, rating, body, author) values (pg_temp.f('place'), 5, 'Lovely.', 'Ria');
insert into app.checkin_visit (booking_id, seq, due_on, status, slot_at) values (pg_temp.f('house'), 1, current_date - 3, 'due', null), (pg_temp.f('house'), 2, current_date - 1, 'booked', now() - interval '1 day');
insert into app.payment (booking_id, kind, method, amount_cents, status, provider) values (pg_temp.f('ended'), 'deposit_hold', 'card', 50000, 'held', 'fake');
insert into app.owner_statement (owner_id, period, stays_cents, net_cents) values (pg_temp.f('owner'), '2031-02-01', 10000, 10000);
insert into app.partner (id, name, email, kind, code, key_hash) values (pg_temp.f('partner'), 'Pia Partner', 'pia@example.test', 'concierge', 'fivepia', md5('five'));
insert into app.partner_commission (partner_id, kind, booking_id, amount_cents, status) values (pg_temp.f('partner'), 'stay', pg_temp.f('ended'), 1000, 'earned');
insert into app.refund_ask (booking_id, amount_cents, reason, asked_by) values (pg_temp.f('later'), 1000, 'Left early', pg_temp.f('boss'));
insert into app.offline_request (listing_id, owner_id, from_date, reason) values (pg_temp.f('place'), pg_temp.f('owner'), current_date + 9, 'We repaint');
insert into app.todo (kind, title, role, url, created_at) select 'task', 'five: ' || r, r, '/staff', now() - interval '1 hour' from unnest(array['admin', 'crew', 'finance', 'guest_support', 'operations', 'sales']) r;
update app.agent_item set created_at = created_at - interval '3 days' where id is not null; -- a new day: what the tests before took counts for an earlier one
set session_replication_role = origin;

-- what waits now, as kind and the role it goes to
create temp table held as select distinct case when w.kind = 'daily' then 'daily ' || r.role when w.source = 'todo' then 'To do of ' || r.role when w.kind = 'visit' then 'visit: ' || w.title else w.kind end as kind, r.role
  from app.agent_role r, lateral app._agent_work(r.role) w where w.kind <> 'call';
-- the list (who did it before 0305, and who does it since): docs/changes/2027-01-02-0305_five_agents.md has it in words
create temp table work_list (kind text, was text, now text);
insert into work_list values
  ('chat', 'sales', 'sales'), ('lead', 'sales', 'sales'), ('owner_step', 'sales', 'sales'), ('To do of sales', 'sales', 'sales'),
  ('request', 'guest_support', 'guest_support'), ('no_answer', 'guest_support', 'guest_support'), ('review', 'guest_support', 'guest_support'), ('To do of guest_support', 'guest_support', 'guest_support'),
  ('problem', 'operations', 'operations'), ('visit: A check-in visit is past its day and has no time', 'operations', 'operations'), ('daily operations', 'operations', 'operations'), ('To do of operations', 'operations', 'operations'),
  ('daily crew', 'crew', 'operations'), ('visit: A check-in visit is past its time and has no report', 'crew', 'operations'), ('To do of crew', 'crew', 'operations'),
  ('daily admin', 'admin', 'operations'), ('refund', 'admin', 'operations'), ('offline', 'admin', 'operations'), ('To do of admin', 'admin', 'operations'),
  ('hold', 'finance', 'finance'), ('statement', 'finance', 'finance'), ('commission', 'finance', 'finance'), ('To do of finance', 'finance', 'finance');
select test.eq('every kind of work the six agents had still waits for the same desk', (select string_agg(x.kind || ' of ' || x.was, ', ') from work_list x where not exists (select 1 from held h where h.kind = x.kind and h.role = x.was)), null);
select test.eq('and for the agent the list names', (select string_agg(x.kind || ' of ' || x.was || ' went to ' || coalesce(r.gone_to, r.role), ', ') from work_list x join app.agent_role r on r.role = x.was where coalesce(r.gone_to, r.role) <> x.now), null);
select test.eq('no kind but a conversation waits for two', (select string_agg(kind, ', ') from (select kind from held group by kind having count(*) > 1) x where kind <> 'chat'), null);
select test.eq('a conversation waits for one of three, by its stay', (select string_agg(x.k || ':' || r.role, ' ' order by x.k) from five x, app.agent_role r, lateral app._agent_work(r.role) w where x.k like 'chat%' and w.ref like 'chat:' || x.id || '@%'),
  'chat:sales chat_house:operations chat_later:guest_support');
select test.eq('the work that is new is Growth''s alone', (select string_agg(distinct h.role, ',') from held h where h.kind not in (select kind from work_list)), 'growth');
select test.eq('Growth finds the page with too few words, one a day', (select count(*) from app._agent_work('growth') where kind = 'page_words'), 1::bigint);

-- ---- who wants to work with us: an owner's lead has its own words, a guest's has none
select test.eq('a lead of an owner, and one of a guest', (select string_agg(coalesce(app._agent_supply(jsonb_populate_record(l, jsonb_build_object('role_hint', h))), 'none'), ', ' order by h) from app.lead l, unnest(array['guest', 'property_owner', 'vehicle_owner']) h where l.id = pg_temp.f('lead')),
  'none, an owner who may list a property, an owner who may list a vehicle');
-- ---- whose number it is
select test.eq('a guest in the house is Operations'', though they have a later stay', (select role || (conv = 'chat:' || pg_temp.f('chat_house')) from app._agent_call_who('+15550100311')), 'operationstrue');
select test.eq('a lead is Sales''', (select role || (conv = 'lead:' || pg_temp.f('lead')) from app._agent_call_who('+15550100312')), 'salestrue');
select test.eq('a number nobody has is nobody''s', (select count(*) from app._agent_call_who('+15550100399')), 0::bigint);
update app.booking set status = 'checked_out' where id = pg_temp.f('house');
select test.eq('with only a later stay it is Guest support''s', (select role || (conv = 'chat:' || pg_temp.f('chat_later')) from app._agent_call_who('+15550100311')), 'guest_supporttrue');
-- ---- the prices a line from the team may name are ours
select test.eq('every price and time has a value', (select string_agg(token, ' ' order by token) from app._agent_tokens() where value ~ '[0-9]'), 'check_in check_out deposit late_checkout');
-- ---- and each desk is in one agent's turn only
select test.eq('Gordon works three desks, the others their own', (select string_agg(r.role || '=' || array_to_string(app._agent_team(r.role), '+'), ' ' order by r.role) from app.agent_role r where r.gone_to is null),
  'finance=finance growth=growth guest_support=guest_support operations=operations+admin+crew sales=sales');
-- ---- the Admin desk reads every desk, and answers only a chat that nobody has, or what an Admin asks
create function pg_temp.admin_reply(p_source text, p_chat text) returns text language plpgsql as $$
declare v uuid;
begin
  insert into app.agent_item (role, source, source_ref, title, status, claimed_at) values ('admin', p_source, 'five:' || gen_random_uuid(), 'five: a round', 'running', now()) returning id into v;
  perform set_config('app.agent_item', v::text, true);
  perform app._agent_rule('chat_reply', jsonb_build_object('id', pg_temp.f(p_chat), 'body', 'Yes, there is a space behind the house.'));
  return 'may';
exception when raise_exception then return sqlerrm;
end $$;
create temp table was_on as select role, enabled from app.agent_role;
update app.agent_role set enabled = true where role in ('sales', 'operations', 'guest_support');
select test.eq('a chat of Sales, Operations or Guest support is not the Admin desk''s', (select string_agg(distinct pg_temp.admin_reply('routine', k), ' | ') from unnest(array['chat', 'chat_later']) k), 'Another agent or a person has this chat and answers it. Leave it to them.');
select test.eq('what an Admin asks for is', pg_temp.admin_reply('staff', 'chat'), 'may');
update app.agent_role set enabled = false where role = 'sales';
select test.eq('and a chat that no agent and no person has', pg_temp.admin_reply('routine', 'chat'), 'may');
update app.chat_thread set status = 'open' where id = pg_temp.f('chat');
insert into app.chat_message (thread_id, author, staff_id, body) values (pg_temp.f('chat'), 'staff', pg_temp.f('boss'), 'I look at it.');
select test.ok('not once a person has it', pg_temp.admin_reply('routine', 'chat') <> 'may');
update app.agent_role r set enabled = w.enabled from was_on w where w.role = r.role;
delete from app.agent_item where title = 'five: a round';
