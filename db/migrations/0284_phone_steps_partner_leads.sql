-- 0284_phone_steps_partner_leads: a person who left only a phone number is followed up to the end, and a partner hands in an owner and sees how far it is (almash REQ-150).
-- See docs/changes/0284-phone-steps-partner-leads.md. Test: db/tests/99_zzzzzzz_lead_work.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('phone_step_texts', 'false', 'Text a person who left only a phone number and did not answer', false),
  ('partner_leads', '{"on": true, "per_day": 20}', 'Partners hand in property owners on their page', false);

-- ---------------------------------------------------------------- only a phone number: up to four tries, by day
-- how many times in a row nobody answered; a talk sets it back. The waits are those of the emails: 20 hours, 44 hours, 92 hours.
alter table app.lead add column phone_tries smallint not null default 0;
create function app.phone_step_wait(p_tries integer) returns interval language sql immutable set search_path = app, pg_temp as $$ select (array['20 hours', '44 hours', '92 hours'])[p_tries]::interval $$;
select pg_temp.patch_fn('app.lead_outcome(uuid, jsonb)'::regprocedure, $o$follow_up_at = case when v_result in ('won', 'lost') or v_again is null then null else now() + make_interval(mins => v_again) end$o$,
  $n$phone_tries = case when email is null and v_result in ('no_answer', 'left_message') then least(phone_tries + 1, 4) else 0 end,
    follow_up_at = case when v_result in ('won', 'lost') then null when v_again is not null then now() + make_interval(mins => v_again) when email is null and v_result in ('no_answer', 'left_message') then now() + app.phone_step_wait(phone_tries + 1) end$n$);
select pg_temp.patch_fn('app.lead_follow(timestamptz)'::regprocedure, $o$when l.last_contact_at is null then 'Contact a new lead: ' else$o$, $n$when l.last_contact_at is null then 'Contact a new lead: ' when l.email is null and l.phone_tries between 1 and 3 then 'Call again, try ' || l.phone_tries + 1 || ' of 4: ' else$n$);

-- the leads in the middle of it
create function app.lead_phone_steps() returns setof app.lead language sql stable security definer set search_path = app, pg_temp as $$
  select l from app.lead l where l.email is null and l.phone ~ '^\+[0-9]{8,15}$' and l.phone_tries between 1 and 3 and l.status in ('new', 'contacted', 'qualified', 'quoted') and l.merged_into is null and l.follow_up_at is not null and not app.lead_came_back(l) $$;
/* The steps whose time has come. A text goes only when an Admin switched it on, the shared line is connected (p_line), the STOP list is known, and by day; one for a
   number in a day. Every other step stays due, and lead_follow opens a To do to call. A step nobody did for a day is told to an Admin. */
insert into app.todo_rule (src, role, admin_only, url) values ('phone_steps_late', 'admin', 'An Admin decides who makes the calls that wait.', '/staff/leads') on conflict (src) do nothing;
create function app.lead_phone_follow(p_line boolean, p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; v_day date := (p_now at time zone 'America/Toronto')::date; v_cap integer := coalesce(app.setting_int('lead_text_daily'), 0); v_texts integer := 0; v_late integer; v_first uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('app.lead_follow', 0));
  if p_line and coalesce(app.setting_bool('phone_step_texts'), false) and v_cap > 0 and extract(hour from p_now at time zone 'America/Toronto') between 9 and 19 and coalesce((app.setting('notice_texts') ->> 'enabled')::boolean, true) and app.text_stops_known() then
    for l in select s.* from app.lead_phone_steps() s where s.follow_up_at <= p_now and not app._agent_opted_out(null, s.phone) and not exists (select from app.text_stop x where x.phone_key = app.text_stop_key(s.phone)) order by s.follow_up_at limit 20 loop
      exit when (select count(*) from app.notice_once z where z.code = 'lead_text' and z.key like '%:' || v_day) >= v_cap;
      continue when not app.notice_first('lead_text', l.phone || ':' || v_day, null, p_now);
      insert into app.text_outbox (to_e164, body) values (l.phone, case when l.phone_tries = 3 then 'We could not reach you, so we do not ask again. Do you still need help? Reply here any time and a person on our team answers.'
        else 'We tried to reach you about your question. When is a good time to call? Reply here, or see every place: ' || app.site_origin() || '/book' end);
      update app.lead set phone_tries = phone_tries + 1, last_contact_at = p_now, follow_up_at = p_now + app.phone_step_wait(phone_tries + 1) where id = l.id;
      perform app.lead_say(l.id, null, 'Try ' || l.phone_tries + 1 || ' of 4: they got a text.');
      v_texts := v_texts + 1;
    end loop;
  end if;
  select count(*), (array_agg(x.id order by t.due, x.created_at))[1] into v_late, v_first from app.lead x join app.todo t on t.ref = 'lead:' || x.id and t.done_at is null
   where x.email is null and x.phone is not null and x.status in ('new', 'contacted', 'qualified', 'quoted') and x.created_at > p_now - interval '30 days' and t.due < v_day;
  if v_late = 0 then update app.todo set done_at = p_now where ref = 'phone_steps_late' and done_at is null;
  else
    insert into app.todo as t (kind, title, detail, role, url, ref, priority, due, source) values ('lead', case when v_late = 1 then '1 lead waits over a day for a call' else v_late || ' leads wait over a day for a call' end,
      'They left only a phone number. The link opens the one that waits longest.', 'admin', '/staff/leads/' || v_first, 'phone_steps_late', 2, v_day, 'phone_steps_late')
      on conflict (ref) do update set title = excluded.title, url = excluded.url, done_at = null, closed_note = null, snoozed_until = case when t.done_at is null then t.snoozed_until end, due = case when t.done_at is null then t.due else excluded.due end
      where t.done_at is null and (t.title, t.url) is distinct from (excluded.title, excluded.url) or t.done_at < date_trunc('day', p_now at time zone 'America/Toronto') at time zone 'America/Toronto';
  end if;
  return jsonb_build_object('texts', v_texts, 'late', v_late);
end $$;
-- how many people would get a text, beside the list of people who went quiet
select pg_temp.patch_fn('app.s_lead_followups(jsonb)'::regprocedure, $o$return jsonb_build_object($o$, $n$return jsonb_build_object('phone', jsonb_build_object('people', (select count(*) from app.lead_phone_steps() s where app.lead_seen(s.owner_id)), 'texts', coalesce(app.setting_bool('phone_step_texts'), false)), $n$);

-- ---------------------------------------------------------------- a partner hands in an owner
create function app.partner_may_hand_in(x app.partner) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((app.setting('partner_leads') ->> 'on')::boolean, false) and x.status = 'active' and exists (select from app.party_agreement a where a.partner_id = x.id and a.status = 'signed') $$;
-- A person we knew already: no lead and no fee. The partner reads what every partner reads, and the team reads that we knew them.
create table app.partner_known (
  id          uuid primary key default gen_random_uuid(),
  partner_id  uuid not null references app.partner (id) on delete cascade,
  name        text not null,
  lead_id     uuid references app.lead (id) on delete cascade,
  customer_id uuid references app.customer (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index partner_known_partner on app.partner_known (partner_id, created_at desc);
create index partner_known_lead on app.partner_known (lead_id);
create index partner_known_customer on app.partner_known (customer_id);
alter table app.partner_known enable row level security;
revoke all on app.partner_known from public, anon, authenticated, service_role;
grant select on app.partner_known to service_role;
create function app.partner_lead_add(p_id uuid, p_key text, p jsonb, p_rate_key text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare x app.partner; l app.lead; v_lead uuid; v_owner uuid; v_customer uuid; v_name text := nullif(btrim(p ->> 'name'), ''); v_email text := nullif(lower(btrim(p ->> 'email')), ''); v_phone text := nullif(btrim(p ->> 'phone'), ''); v_about text := nullif(btrim(p ->> 'about'), ''); v_city text := nullif(left(btrim(p ->> 'city'), 120), '');
begin
  if p_rate_key is not null and not app.rate_limit('partner:' || p_rate_key, 120, interval '1 hour') then raise exception 'Too many tries. Wait an hour.' using errcode = 'P0429'; end if;
  x := app.partner_by_key(p_id, p_key);
  if x.id is null then raise exception 'This partner link is not valid.' using errcode = '42501'; end if;
  if not app.partner_may_hand_in(x) then raise exception 'You can hand in owners when your agreement is signed and your partner page is active.'; end if;
  if v_name is null or length(v_name) not between 2 and 120 then raise exception 'Type the name of the owner.'; end if;
  if v_email is null and v_phone is null then raise exception 'Type a phone number or an email address of the owner.'; end if;
  if v_email is not null and v_email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' then raise exception 'That email address does not look right. Please check it.'; end if;
  if v_phone is not null and v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'That phone number does not look right. Please check it.'; end if;
  if length(coalesce(v_about, '')) > 1000 then raise exception 'That note is too long. Please shorten it.'; end if;
  if not coalesce((p ->> 'agreed')::boolean, false) then raise exception 'Ask the owner first. Then tick that they agreed that we contact them.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('app.partner_lead:' || x.id, 0));
  if (select count(*) from app.lead where partner_id = x.id and form = 'partner_lead' and created_at > now() - interval '1 day') + (select count(*) from app.partner_known where partner_id = x.id and created_at > now() - interval '1 day') >= coalesce((app.setting('partner_leads') ->> 'per_day')::integer, 20) then raise exception 'That is all we can take in one day. Please send the next ones tomorrow.'; end if;
  -- somebody we are already in touch with is nobody's hand-in: the fee is for a new owner. The answer is the same, so a partner never learns who we know
  select d.id into v_lead from app.lead d where d.status not in ('merged', 'spam', 'lost') and d.created_at > now() - interval '365 days' and (lower(d.email) = v_email or app.text_stop_key(d.phone) = app.text_stop_key(v_phone)) and (d.form in ('owner_application', 'partner_lead') or d.role_hint = 'property_owner') order by d.created_at desc limit 1;
  select o.id, o.customer_id into v_owner, v_customer from app.owner o join app.customer c on c.id = o.customer_id where c.email = v_email or app.text_stop_key(c.phone) = app.text_stop_key(v_phone) order by o.created_at limit 1;
  if v_lead is not null or v_owner is not null then
    insert into app.partner_known (partner_id, name, lead_id, customer_id) values (x.id, v_name, v_lead, v_customer);
    if v_lead is not null then perform app.lead_say(v_lead, null, 'The partner ' || x.name || ' handed in this person too. We knew them already, so there is no fee for it.'); end if;
    if v_owner is not null then perform app.activity_add('handed_in', 'owner', v_owner::text, 'The partner ' || x.name || ' handed in this owner. We knew them already, so there is no fee for it', '/staff/owners/' || v_owner);
    else perform app.activity_add('handed_in', 'lead', v_lead::text, 'The partner ' || x.name || ' handed in a person we knew already', '/staff/leads/' || v_lead); end if;
    perform app.live_bump(array['leads', 'partners']);
    return jsonb_build_object('ok', true);
  end if;
  insert into app.lead (name, email, phone, message, source, form, brand_id, role_hint, market, partner_id, detail)
    values (v_name, v_email, v_phone, v_about, 'partner', 'partner_lead', 'boook', 'property_owner', v_city, x.id, jsonb_build_object('handed_in_by', x.name)) returning * into l;
  perform app.todo_open('lead', 'Call a property owner that a partner handed in', null, 'sales', '/staff/leads/' || l.id, 'lead:' || l.id, 2, (now() at time zone 'America/Toronto')::date);
  perform app.alert_raise('owner_application', 'A partner handed in an owner', 'The owner agreed that we contact them. Open the lead and call.', '/staff/leads/' || l.id, 'lead:' || l.id);
  perform app.activity_add('created', 'lead', l.id::text, 'New lead from a partner', '/staff/leads/' || l.id);
  perform app.live_bump(array['leads', 'partners']);
  return jsonb_build_object('ok', true);
end $$;
/* What the partner sees of each one: the name they typed, how far it is, and the fee once it is earned. Never a contact, a note or a reason.
   A person we knew already stays at the first stage. */
create function app.partner_handed(p_partner uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', r.name, 'at', r.created_at, 'stage', r.stage, 'fee_cents', r.fee) order by r.created_at desc), '[]'::jsonb) from (
    select l.name, l.created_at, c.amount_cents as fee, case when c.id is not null or o.live then 'live' when o.id is not null then 'joined' when d.status in ('lost', 'spam') then 'closed' when m.id is not null then 'call_booked' when d.last_contact_at is not null or d.status in ('contacted', 'qualified', 'quoted') then 'talking' else 'sent' end as stage
      from app.lead l join app.lead d on d.id = coalesce(l.merged_into, l.id)
      left join lateral (select w.id, exists (select from app.listing g where g.owner_id = w.id and g.status = 'live') as live from app.owner w where w.lead_id in (l.id, d.id) order by w.created_at limit 1) o on true
      left join app.partner_commission c on c.owner_id = o.id and c.partner_id = p_partner and c.status <> 'void'
      left join app.lead_meeting m on m.lead_id = d.id and m.status = 'booked'
     where l.partner_id = p_partner and l.form = 'partner_lead'
    union all select n.name, n.created_at, null, 'sent' from app.partner_known n where n.partner_id = p_partner
     order by 2 desc limit 100) r $$;
select pg_temp.patch_fn('app.partner_portal(uuid, text, text)'::regprocedure, $o$    'referred', jsonb_build_object($o$, $n$    'hand_in', app.partner_may_hand_in(x), 'handed', app.partner_handed(x.id),
    'referred', jsonb_build_object($n$);
select pg_temp.patch_fn('app.partner_portal(uuid, text, text)'::regprocedure, $o$'paid', (select status from app.payout$o$, $n$'paid', (select case when status = 'held' and hold_reason = 'Paid by hand' then 'pending' else status end from app.payout$n$);

-- the fee of an owner who was handed in is a flat amount that Finance sends by hand and records: no job ever pays it
create function app.commission_by_hand(c app.partner_commission) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select from app.owner o join app.lead l on l.id = o.lead_id where o.id = c.owner_id and (l.form = 'partner_lead' or exists (select from app.lead m where m.merged_into = l.id and m.form = 'partner_lead'))) $$;
select pg_temp.patch_fn('app.d_commission_decide(jsonb)'::regprocedure, $o$    update app.partner_commission set status = 'approved',$o$, $n$    if v_pay is not null and app.commission_by_hand(c) then
      update app.payout set status = 'held', held_by = app.me(), hold_reason = 'Paid by hand', updated_at = now() where id = v_pay and status = 'pending';
      perform app.todo_open('payout', 'Send ' || app.money(c.amount_cents) || ' to a partner by hand, then record it', 'The fee for an owner they handed in. Record the bank reference on the payout.', 'finance', '/staff/payouts?on=' || v_pay, 'payout_manual:' || v_pay, 2, (now() at time zone 'America/Toronto')::date);
    end if;
    update app.partner_commission set status = 'approved',$n$);
select pg_temp.patch_fn('app.d_commission_decide(jsonb)'::regprocedure, $o$'It is paid to the payout account on your partner page.'$o$, $n$case when app.commission_by_hand(c) then 'Our Finance team sends it to you.' else 'It is paid to the payout account on your partner page.' end$n$);

select pg_temp.patch_fn('app.payout_hold(uuid, uuid, boolean, text)'::regprocedure, $o$  if p_hold then$o$, $n$  if not p_hold and exists (select from app.payout where id = p_id and hold_reason = 'Paid by hand') then raise exception 'This fee is sent by hand. Send it, then record the bank reference.' using errcode = '22023'; end if;
  if p_hold then$n$);

-- staff pages: with the owner applications, under its own name
select pg_temp.patch_fn('app.s_owners(jsonb)'::regprocedure, $o$where d.form = 'owner_application' and$o$, $n$where d.form in ('owner_application', 'partner_lead') and$n$);
select pg_temp.patch_fn('app.lead_heat(app.lead)'::regprocedure, $o$when 'owner_application' then 30$o$, $n$when 'owner_application' then 30 when 'partner_lead' then 30$n$);
select pg_temp.patch_fn('app.lead_heat(app.lead)'::regprocedure, $o$when 'owner_application' then 'Wants us to manage a property'$o$, $n$when 'owner_application' then 'Wants us to manage a property' when 'partner_lead' then 'A partner handed them in'$n$);
select pg_temp.patch_fn('app.dash_leads(timestamptz)'::regprocedure, $o$when 'concierge_partner' then 'Concierge partners'$o$, $n$when 'concierge_partner' then 'Concierge partners' when 'partner_lead' then 'Handed in by partners'$n$);
-- this person did not write to us: the first word is from a person of the team, never from an agent
select pg_temp.patch_fn('app._agent_waits()'::regprocedure, $o$from app.lead d where d.source <> 'unfinished_form' and$o$, $n$from app.lead d where d.source not in ('unfinished_form', 'partner') and$n$);
select pg_temp.patch_fn('app._agent_own(uuid, text, jsonb)'::regprocedure, $o$      if d.source = 'unfinished_form' then$o$, $n$      if d.source = 'partner' and d.last_contact_at is null then raise exception 'A partner handed this person in. A person of the team makes the first contact.'; end if;
      if d.source = 'unfinished_form' then$n$);
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$where source in ('unfinished_form', 'phone_box') and$o$, $n$where source in ('unfinished_form', 'phone_box', 'partner') and$n$);
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$  delete from app.contact_consent where email = v_email;$o$, $n$  delete from app.partner_known where customer_id = v or lead_id in (select l.id from app.lead l where l.customer_id = v or lower(l.email) = lower(v_email)
    or l.email is null and l.phone = (select c.phone from app.customer c where c.id = v));
  delete from app.contact_consent where email = v_email;$n$);

do $$ declare f record; begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'app'::regnamespace and proname in ('phone_step_wait', 'lead_phone_steps', 'lead_phone_follow', 'partner_may_hand_in', 'partner_lead_add', 'partner_handed', 'commission_by_hand') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig); execute format('grant execute on function %s to service_role', f.sig); end loop;
end $$;

update app.schema_marker set version = 284, applied_at = now();
