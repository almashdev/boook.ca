-- 0171 REQ-123: a form somebody started and did not send, and a phone number given for the photos, become leads with a next step.
-- Kit leads: sql/leads.sql.tmpl (the second part of this file, unchanged). The first part says how it uses BOOOK's own leads, notes,
-- To dos, consent and settings; the third part joins it to the staff pages. Test: db/tests/70_leads_unsent.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('leads_unsent', '{"on": true, "minutes": 10, "email_on": true, "email_minutes": 60, "follow_minutes": 30, "claim_minutes": 15, "keep_days": 180}', 'Forms typed and not sent, and how leads are followed up', false),
  ('phone_box', '{"photos": true, "free": 4, "skip": true}', 'Ask for a mobile number before the other photos', true);

-- the booking says who booked, so an open lead of the same person closes as won
select pg_temp.patch_fn('app.dash_wins(timestamptz)'::regprocedure, $o$null::text, null::text,$o$, $n$(select c.email from app.customer c where c.id = k.customer_id), (select c.phone from app.customer c where c.id = k.customer_id),$n$);

-- the privacy page says how long typed contacts are kept
select pg_temp.patch_fn('app.public_settings()'::regprocedure, $o$jsonb_build_object('lens_keep_days',$o$, $n$jsonb_build_object('lead_keep_days', app.setting('leads_unsent') -> 'keep_days', 'lens_keep_days',$n$);

-- ---------------------------------------------------------------- what the kit asks of the brand
create type app.lead_who as (name text, email text, phone text, account_id uuid, form text, since timestamptz);
create function app.lead_opt(p_key text) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case p_key when 'capture_on' then (v ->> 'on')::boolean::integer when 'finish_on' then (v ->> 'email_on')::boolean::integer when 'capture_minutes' then (v ->> 'minutes')::integer
    when 'finish_minutes' then (v ->> 'email_minutes')::integer else (v ->> p_key)::integer end from (select app.setting('leads_unsent') as v) s $$;
create function app.lead_account(p_account uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('name', name, 'email', email, 'phone', phone) from app.customer where id = p_account and deleted_at is null $$;
-- sent after all, on any device: a form or a call that became a lead, a stay request, a request to a local business, or the date alert itself
create function app.lead_sent_since(p app.lead_who) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select from app.lead l where l.created_at >= p.since and l.source not in ('unfinished_form', 'phone_box') and (l.form <> 'game_claim' or p.form = 'game_claim')
      and (lower(l.email) = p.email or l.phone = p.phone or l.customer_id = p.account_id))
    or exists (select from app.supply_request r where r.created_at >= p.since and (lower(r.email) = p.email or r.phone = p.phone or r.customer_id = p.account_id))
    or (p.form = 'dates_open' and exists (select from app.date_watch w where w.created_at >= p.since and w.email = p.email))
    or (p.form = 'supply_claim' and exists (select from app.todo t where t.created_at >= p.since and t.kind = 'supply' and t.ref like 'supply-claim:%' and right(t.ref, length(p.email) + 1) = ':' || p.email)) $$;
-- never an email: they said no to our email, or the address is one of the team's
create function app.lead_quiet(p app.lead_who) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select c.status = 'withdrawn' from app.contact_consent c where lower(c.email) = p.email and c.brand_id = 'boook' and c.channel = 'email' order by c.at desc, c.id desc limit 1), false)
    or exists (select from app.staff s where lower(s.email) = p.email) $$;
create function app.lead_say(p_lead uuid, p_staff uuid, p_text text) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.lead_note (lead_id, body, author, via) values (p_lead, left(p_text, 2000), p_staff, case when p_staff is null then 'system' else 'portal' end) $$;
create function app.lead_todo(p_lead uuid, p_title text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if p_title is null and not exists (select 1 from app.lead where id = p_lead) then
    delete from app.todo where ref = 'lead:' || p_lead;   -- the lead is gone, and the title may name the person
  elsif p_title is null then
    update app.todo set done_at = now(), closed_note = 'Done on the lead' where ref = 'lead:' || p_lead and done_at is null;
  else
    insert into app.todo as t (kind, title, role, url, ref, priority, due, source, assignee_staff_id)
      select 'lead', p_title, 'sales', '/staff/leads/' || p_lead, 'lead:' || p_lead, 1, (now() at time zone 'America/Toronto')::date, 'system', l.owner_id from app.lead l where l.id = p_lead
      on conflict (ref) do update set title = excluded.title, due = excluded.due, priority = 1, assignee_staff_id = excluded.assignee_staff_id, done_at = null, closed_note = null, snoozed_until = null;
  end if;
  perform app.live_bump(array['leads', 'todos']);
end $$;
-- the open lead of this person, or a new one. A typed contact never opens an account and never changes one.
create function app.lead_open(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v app.lead; v_email text := lower(nullif(p ->> 'email', '')); v_phone text := nullif(p ->> 'phone', ''); v_box boolean := p ->> 'source' = 'phone_box';
begin
  perform pg_advisory_xact_lock(hashtextextended('app.lead_open', 0));
  if coalesce((p ->> 'offers')::boolean, false) and v_phone is not null then
    insert into app.contact_consent (phone, brand_id, channel, status, basis) values (v_phone, 'boook', 'text', 'granted', 'express');
  end if;
  select * into v from app.lead l where l.status in ('new', 'contacted', 'qualified', 'quoted') and l.merged_into is null and (lower(l.email) = v_email or l.phone = v_phone) order by l.created_at desc limit 1;
  if v.id is not null then
    if not exists (select from app.lead_capture c where c.lead_id = v.id and c.form = p ->> 'form') then
      perform app.lead_say(v.id, null, case when v_box then 'Left their number again to see the photos' else 'Started a form and did not send it' end || coalesce(': ' || (p ->> 'about'), '') || '.'
        || case when v_phone is distinct from v.phone and v_phone is not null then ' Phone they typed: ' || v_phone || '.' else '' end || case when v_email is distinct from v.email and v_email is not null then ' Email they typed: ' || v_email || '.' else '' end);
    end if;
    return jsonb_build_object('id', v.id, 'new', false);
  end if;
  insert into app.lead (name, email, phone, source, form, path, visitor, brand_id, customer_id)
    values (nullif(p ->> 'name', ''), v_email, v_phone, p ->> 'source', p ->> 'form', p ->> 'about', p ->> 'visitor', 'boook', (select id from app.customer where id = nullif(p ->> 'account_id', '')::uuid)) returning * into v;
  perform app.alert_raise('lead_new', case when v_box then 'A visitor left a phone number' else 'A form was started and not sent' end, 'Open the lead to take it.', '/staff/leads/' || v.id, 'lead:' || v.id);
  perform app.activity_add('created', 'lead', v.id::text, case when v_box then 'New lead from the phone box on the photos' else 'New lead from a form that was not sent' end, '/staff/leads/' || v.id);
  perform app.live_bump(array['leads']);
  return jsonb_build_object('id', v.id, 'new', true);
end $$;
-- the same people as app.d_lead_assign: an Admin and Guest support any lead, Sales a free one or their own
create function app.lead_may(p_staff uuid, p_lead uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select from app.staff s join app.lead l on l.id = p_lead where s.id = p_staff and s.active and not app.is_agent(s.id)
    and (s.owner or s.role in ('admin', 'guest_support') or (s.role = 'sales' and (l.owner_id is null or l.owner_id = s.id)))) $$;
-- The form came in after all, so the person has a real lead or a request. One nobody contacted yet folds into it.
create function app.lead_form_sent(p_lead uuid, p_form text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.lead; n app.lead;
begin
  select * into o from app.lead where id = p_lead for update;
  perform app.lead_say(o.id, null, case when o.source = 'phone_box' then 'They sent a form too.' else 'They sent the form after all.' end);
  if o.source not in ('unfinished_form', 'phone_box') or o.status <> 'new' or o.last_contact_at is not null then return; end if;
  select * into n from app.lead l where l.id <> o.id and l.merged_into is null and l.status not in ('merged', 'spam') and l.source not in ('unfinished_form', 'phone_box') and l.created_at >= o.created_at
    and (lower(l.email) = lower(o.email) or l.phone = o.phone) order by l.created_at desc limit 1 for update;
  if n.id is not null then
    update app.lead_note set lead_id = n.id where lead_id = o.id;
    update app.lead set owner_id = coalesce(n.owner_id, o.owner_id), phone = coalesce(n.phone, o.phone), email = coalesce(n.email, o.email) where id = n.id;
    update app.todo set assignee_staff_id = coalesce(assignee_staff_id, o.owner_id) where ref = 'lead:' || n.id and done_at is null;
  elsif o.source = 'phone_box' or p_form not in ('supply_request', 'supply_claim', 'supply_join', 'dates_open') then return;   -- nothing to fold into: it stays open
  end if;
  update app.lead set status = 'merged', merged_into = n.id where id = o.id;
  update app.alert set read_at = now() where ref = 'lead:' || o.id and read_at is null;
  perform app.live_bump(array['leads', 'todos']);
end $$;

-- ---------------------------------------------------------------- kit sql/leads.sql.tmpl
-- Leads from unfinished forms and from the phone box, with the rules to follow them up (kit leads, REQ-123).
-- Apply after platform, signals, alerts and lead-dashboard (app.dash_wins closes a lead as won). Placeholder: America/Toronto.
-- The brand writes BEFORE this file, over its own tables (tests/fixtures/leads-brand.sql is a whole example):
--   create type app.lead_who as (name text, email text, phone text, account_id uuid, form text, since timestamptz);
--   app.lead_opt(p_key text) returns integer       its settings; switches are 1 or 0: capture_on, capture_minutes (typed and not
--       sent for so long: a lead), finish_on, finish_minutes (the one "finish your request" email), follow_minutes (a To do for a
--       lead nobody contacted), claim_minutes (a claim without contact ends; 0: never), keep_days
--   app.lead_account(p_account uuid) returns jsonb            name, email and phone of a signed-in person
--   app.lead_sent_since(p app.lead_who) returns boolean       did this person send the form, or anything like it, since p.since?
--   app.lead_quiet(p app.lead_who) returns boolean            true: never an email about it (unsubscribed, said no, not ours to write to)
--   app.lead_open(p jsonb) returns jsonb                      {id, new}: the open lead of this person, or a new one. p: name, email,
--       phone, source (unfinished_form or phone_box), form, about, visitor, account_id, offers (true: agreed to offers by text)
--   app.lead_say(p_lead uuid, p_staff uuid, p_text text) returns void       a line on the lead's history
--   app.lead_todo(p_lead uuid, p_title text) returns void     opens the one follow-up To do of a lead; a null title closes it, and
--       deletes every To do of a lead that is gone (its title may name the person)
--   app.lead_may(p_staff uuid, p_lead uuid) returns boolean   may this person work this lead?
--   app.lead_form_sent(p_lead uuid, p_form text) returns void the form of an unfinished lead was sent after all
create table app.lead_capture (
  id         uuid primary key default gen_random_uuid(),
  browser    uuid not null,
  form       text not null check (form ~ '^[a-z][a-z0-9_]{1,39}$'),
  about      text check (length(about) <= 200),
  name       text check (length(name) <= 80),
  email      text check (email ~ '^[^@[:space:]]+@[^@[:space:]]+$' and length(email) <= 254),
  phone      text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  visitor    text,
  account_id uuid,
  finish     boolean not null default true,
  lead_id    uuid references app.lead (id) on delete set null,
  created_at timestamptz not null default now(),
  typed_at   timestamptz not null default now(),
  sent_at    timestamptz,
  asked_at   timestamptz,
  check (email is not null or phone is not null)
);
create unique index lead_capture_open on app.lead_capture (browser, form) where sent_at is null;
create index lead_capture_waiting on app.lead_capture (typed_at) where sent_at is null;
create index lead_capture_lead on app.lead_capture (lead_id);
create index lead_capture_email on app.lead_capture (email);
create index lead_capture_account on app.lead_capture (account_id);
create table app.lead_box_day (
  day date not null, kind text not null check (kind in ('photos', 'dates')),
  shown integer not null default 0, given integer not null default 0, skipped integer not null default 0, closed integer not null default 0,
  primary key (day, kind)
);
alter table app.lead_capture enable row level security;
alter table app.lead_box_day enable row level security;
revoke all on app.lead_capture, app.lead_box_day from public, anon, authenticated;
grant select on app.lead_capture, app.lead_box_day to service_role;
alter table app.lead add column if not exists last_contact_at timestamptz, add column if not exists claim_until timestamptz, add column if not exists follow_up_at timestamptz, add column if not exists lost_why text;
create index if not exists lead_follow_up on app.lead (follow_up_at) where follow_up_at is not null;
create index if not exists lead_claim_until on app.lead (claim_until) where claim_until is not null;

-- what a person left in a form, as soon as they leave the field. One open row for each browser and form.
create function app.lead_typed(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_browser uuid := (p ->> 'browser')::uuid; v_account uuid := nullif(p ->> 'account_id', '')::uuid; v jsonb := '{}'; c app.lead_capture; o app.lead_capture; v_other boolean := false; v_over boolean := false;
  v_name text := nullif(p ->> 'name', ''); v_email text := lower(nullif(p ->> 'email', '')); v_phone text := nullif(p ->> 'phone', '');
begin
  if app.lead_opt('capture_on') is distinct from 1 then return jsonb_build_object('ok', false); end if;
  if v_account is not null then v := coalesce(app.lead_account(v_account), '{}'); end if;
  if v_email !~ '^[ -~]+$' then v_email := null; end if;   -- an address no mail server of ours can use
  v_name := coalesce(v_name, v ->> 'name'); v_email := coalesce(v_email, v ->> 'email'); v_phone := coalesce(v_phone, v ->> 'phone');
  if v_email is null and v_phone is null then
    -- a form with no contact fields: the number or address this browser left before
    select x.name, x.email, x.phone into v_name, v_email, v_phone from app.lead_capture x where x.browser = v_browser and x.typed_at > now() - interval '90 days' order by x.typed_at desc limit 1;
    if v_email is null and v_phone is null then return jsonb_build_object('ok', false); end if;
  end if;
  -- another email, or another phone with no email that matches: another person, whose contact never mixes with the one before.
  -- A lead that is over is not opened again: the row starts anew.
  select * into o from app.lead_capture where browser = v_browser and form = p ->> 'form' and sent_at is null for update;
  if o.id is not null then
    v_other := case when v_email is not null and o.email is not null then v_email <> o.email else coalesce(v_phone <> o.phone, false) end;
    v_over := exists (select 1 from app.lead l where l.id = o.lead_id and l.status in ('won', 'lost', 'spam', 'merged'));
  end if;
  insert into app.lead_capture as t (browser, form, about, name, email, phone, visitor, account_id, finish)
  values (v_browser, p ->> 'form', left(p ->> 'about', 200), left(v_name, 80), v_email, v_phone, p ->> 'visitor', v_account, coalesce((p ->> 'finish')::boolean, true))
  on conflict (browser, form) where sent_at is null do update set about = coalesce(excluded.about, t.about),
    name = case when v_other then excluded.name else coalesce(excluded.name, t.name) end, email = case when v_other then excluded.email else coalesce(excluded.email, t.email) end,
    phone = case when v_other then excluded.phone else coalesce(excluded.phone, t.phone) end, account_id = case when v_other then excluded.account_id else coalesce(excluded.account_id, t.account_id) end,
    lead_id = case when v_other or v_over then null else t.lead_id end, asked_at = case when v_other then null else t.asked_at end, created_at = case when v_other or v_over then now() else t.created_at end,
    visitor = excluded.visitor, typed_at = now()
  returning * into c;
  -- already a lead: a corrected or added contact goes on it while nobody has used the old one, and only when this browser alone
  -- made it. From another browser it is a note: anyone can type the number or address of somebody else.
  if c.lead_id is not null and exists (select 1 from app.lead_capture x where x.lead_id = c.lead_id and x.browser <> v_browser) then
    if (c.email, c.phone) is distinct from (o.email, o.phone) then perform app.lead_say(c.lead_id, null, 'From another device: ' || concat_ws(', ', c.name, c.email, c.phone) || '.'); end if;
  elsif c.lead_id is not null then
    update app.lead set name = coalesce(c.name, name), email = coalesce(c.email, email), phone = coalesce(c.phone, phone) where id = c.lead_id and source = 'unfinished_form' and status = 'new' and last_contact_at is null;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- the form went through: nobody follows up on it any more
create function app.lead_form_done(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.lead_capture; v_lead uuid;
begin
  update app.lead_capture set sent_at = now() where browser = (p ->> 'browser')::uuid and form = p ->> 'form' and sent_at is null returning * into c;
  if c.lead_id is not null then
    perform app.lead_form_sent(c.lead_id, c.form);
    update app.lead set follow_up_at = null where id = c.lead_id and last_contact_at is null;
    perform app.lead_todo(c.lead_id, null);
  end if;
  -- the number they left in the phone box before is the same person: it folds into the form, when the brand finds the form by it
  for v_lead in select distinct x.lead_id from app.lead_capture x join app.lead l on l.id = x.lead_id
                 where x.browser = (p ->> 'browser')::uuid and x.form in ('photo_box', 'dates_box') and l.source = 'phone_box' and l.status = 'new' and l.last_contact_at is null loop
    perform app.lead_form_sent(v_lead, p ->> 'form');
    if not exists (select 1 from app.lead where id = v_lead and status = 'new') then
      update app.lead set follow_up_at = null where id = v_lead; perform app.lead_todo(v_lead, null);
    end if;
  end loop;
  return jsonb_build_object('ok', c.id is not null);
end $$;

-- the visitor chose the least: what this browser typed and did not send is deleted, and the lead made of it alone that nobody contacted
create function app.lead_forget(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_browser uuid := (p ->> 'browser')::uuid; v_leads uuid[]; v_lead uuid;
begin
  with gone as (delete from app.lead_capture where browser = v_browser and sent_at is null returning lead_id) select array_agg(distinct lead_id) into v_leads from gone where lead_id is not null;
  for v_lead in delete from app.lead x where x.id = any(v_leads) and x.source = 'unfinished_form' and x.status = 'new' and x.last_contact_at is null
                 and not exists (select 1 from app.lead_capture y where y.lead_id = x.id) returning x.id loop
    perform app.lead_todo(v_lead, null);
  end loop;
  return jsonb_build_object('ok', true);
end $$;

create function app.lead_box_count(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.lead_box_day as d (day, kind, shown, given, skipped, closed)
  values ((now() at time zone 'America/Toronto')::date, p ->> 'kind', (p ->> 'e' = 'shown')::int, (p ->> 'e' = 'given')::int, (p ->> 'e' = 'skipped')::int, (p ->> 'e' = 'closed')::int)
  on conflict (day, kind) do update set shown = d.shown + excluded.shown, given = d.given + excluded.given, skipped = d.skipped + excluded.skipped, closed = d.closed + excluded.closed;
  return jsonb_build_object('ok', true);
end $$;

-- a number given to the phone box: a lead at once, because the person gave it on purpose
create function app.lead_phone(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; v_form text := case when p ->> 'kind' = 'dates' then 'dates_box' else 'photo_box' end; v_account uuid := nullif(p ->> 'account_id', '')::uuid;
begin
  v := app.lead_open(jsonb_build_object('phone', p ->> 'phone', 'source', 'phone_box', 'form', v_form, 'about', p ->> 'about', 'visitor', p ->> 'visitor', 'account_id', v_account, 'offers', coalesce((p ->> 'offers')::boolean, false)));
  insert into app.lead_capture (browser, form, about, phone, visitor, account_id, finish, lead_id, sent_at)
  values ((p ->> 'browser')::uuid, v_form, left(p ->> 'about', 200), p ->> 'phone', p ->> 'visitor', v_account, false, (v ->> 'id')::uuid, now());
  if (v ->> 'new')::boolean then update app.lead set follow_up_at = now() + make_interval(mins => app.lead_opt('follow_minutes')) where id = (v ->> 'id')::uuid; end if;
  perform app.lead_box_count(jsonb_build_object('kind', case when v_form = 'dates_box' then 'dates' else 'photos' end, 'e', 'given'));
  return v;
end $$;

-- Taking a lead. With an id that one; without, the next free one: today's first, then the oldest. A claim that leads to no contact
-- within claim_minutes ends by itself.
create function app.lead_take(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; v_owner uuid; v_mins integer := coalesce(app.lead_opt('claim_minutes'), 0); v_next boolean := nullif(p ->> 'id', '') is null;
begin
  if p_staff is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if v_next then
    select l.id into v_id from app.lead l where l.owner_id is null and l.status in ('new', 'contacted') and (l.email is not null or l.phone is not null)
     order by (l.created_at > now() - interval '24 hours') desc, l.created_at limit 1 for update skip locked;
    if v_id is null then raise exception 'No lead is waiting. Well done.' using errcode = 'P0001'; end if;
  end if;
  select l.owner_id into v_owner from app.lead l where l.id = v_id for update;
  if not found or not (v_next or app.lead_may(p_staff, v_id)) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if v_owner is not null and v_owner <> p_staff then raise exception 'Somebody took this lead just before you.' using errcode = 'P0001'; end if;
  update app.lead set owner_id = p_staff, claim_until = case when v_mins > 0 and last_contact_at is null then now() + make_interval(mins => v_mins) end where id = v_id;
  if v_owner is null then perform app.lead_say(v_id, p_staff, 'Took this lead.'); end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
create function app.lead_give_back(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid := (p ->> 'id')::uuid;
begin
  update app.lead set owner_id = null, claim_until = null, follow_up_at = case when status in ('new', 'contacted', 'qualified', 'quoted') then coalesce(follow_up_at, now()) end where id = v_id and owner_id = p_staff;   -- its To do is for the team again
  if not found then raise exception 'This lead is not yours to give back.' using errcode = 'P0001'; end if;
  perform app.lead_say(v_id, p_staff, 'Gave this lead back.');
  return jsonb_build_object('ok', true);
end $$;
-- What came of a call, a text, an email or a visit: the history, the state, the owner, and when to try again.
create function app.lead_outcome(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare
  l app.lead; v_how text := coalesce(p ->> 'how', ''); v_result text := coalesce(p ->> 'result', ''); v_note text := left(btrim(coalesce(p ->> 'note', '')), 1500); v_why text := nullif(p ->> 'lost_why', '');
  v_again integer := nullif(p ->> 'again', '')::integer;
begin
  select * into l from app.lead where id = (p ->> 'id')::uuid for update;
  if l.id is null or p_staff is null or not app.lead_may(p_staff, l.id) then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  if l.status not in ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost') then raise exception 'This lead is closed.' using errcode = 'P0001'; end if;
  if v_how not in ('call', 'text', 'email', 'visit') then raise exception 'Say how you contacted them.' using errcode = 'P0001'; end if;
  if v_result not in ('reached', 'no_answer', 'left_message', 'later', 'won', 'lost') then raise exception 'Say what came of it.' using errcode = 'P0001'; end if;
  if v_result = 'lost' and coalesce(v_why, '') not in ('price', 'dates', 'elsewhere', 'no_need', 'no_reply', 'wrong_contact', 'other') then raise exception 'Say why this lead is lost.' using errcode = 'P0001'; end if;
  if v_result = 'later' and v_again is null then raise exception 'Choose when to contact them again.' using errcode = 'P0001'; end if;
  if v_again is not null and v_again not between 5 and 129600 then raise exception 'Choose a time within 90 days.' using errcode = 'P0001'; end if;
  update app.lead set status = case when v_result in ('won', 'lost') then v_result when status in ('new', 'won', 'lost') then 'contacted' else status end, owner_id = coalesce(owner_id, p_staff), last_contact_at = now(), claim_until = null,
    lost_why = case when v_result = 'lost' then v_why end, follow_up_at = case when v_result in ('won', 'lost') or v_again is null then null else now() + make_interval(mins => v_again) end where id = l.id;
  perform app.lead_say(l.id, p_staff, (case v_how when 'call' then 'Called' when 'text' then 'Texted' when 'email' then 'Emailed' else 'Met them' end) || ': '
    || (case v_result when 'reached' then 'we talked' when 'no_answer' then 'no answer' when 'left_message' then 'left a message' when 'later' then 'come back later' when 'won' then 'won'
        else 'lost, ' || (case v_why when 'price' then 'too dear' when 'dates' then 'not free on their dates' when 'elsewhere' then 'went somewhere else' when 'no_need' then 'no longer needs it' when 'no_reply' then 'never answered' when 'wrong_contact' then 'wrong number or address' else 'another reason' end) end) || '.' || coalesce(E'\n' || nullif(v_note, ''), ''));
  perform app.lead_todo(l.id, null);
  return jsonb_build_object('ok', true);
end $$;

-- The job, every few minutes. Returns the new leads (for the alert to the team) and the "finish your request" emails to send.
create function app.lead_follow(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.lead_capture; l app.lead; v jsonb; w app.lead_who; v_new jsonb := '[]'; v_mail jsonb := '[]'; v_todos integer := 0; v_back integer := 0; v_won integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('app.lead_follow', 0));
  -- 1. typed, left alone and not sent: a lead, unless the person did it another way (up to ten minutes before: a late save after "sent")
  for c in select * from app.lead_capture where sent_at is null and lead_id is null and typed_at < p_now - make_interval(mins => app.lead_opt('capture_minutes')) order by typed_at limit 200 loop
    -- one row the brand's own rules refuse never stops the others
    begin
      w := row(c.name, c.email, c.phone, c.account_id, c.form, c.created_at - interval '10 minutes')::app.lead_who;
      if app.lead_sent_since(w) then update app.lead_capture set sent_at = p_now where id = c.id; continue; end if;
      v := app.lead_open(jsonb_build_object('name', c.name, 'email', c.email, 'phone', c.phone, 'source', 'unfinished_form', 'form', c.form, 'about', c.about, 'visitor', c.visitor, 'account_id', c.account_id, 'offers', false));
      update app.lead_capture set lead_id = (v ->> 'id')::uuid where id = c.id;
      if (v ->> 'new')::boolean then
        update app.lead set follow_up_at = p_now + make_interval(mins => app.lead_opt('follow_minutes')) where id = (v ->> 'id')::uuid;
        v_new := v_new || jsonb_build_object('id', v ->> 'id', 'form', c.form);
      end if;
    exception when others then
      raise warning 'lead_follow: a typed form was left out (%)', sqlstate;
      update app.lead_capture set sent_at = p_now where id = c.id;
    end;
  end loop;
  -- 2. one email in all to a person about an unfinished form, within two days, and at most 100 an hour from the whole site. Not
  -- to someone quiet, and not while a person on the team is already talking to them. It carries no name: anyone can type one.
  if app.lead_opt('finish_on') = 1 then
    for c in select * from app.lead_capture x where x.sent_at is null and x.finish and x.lead_id is not null and x.email is not null and x.asked_at is null
               and x.typed_at between p_now - interval '2 days' and p_now - make_interval(mins => app.lead_opt('finish_minutes'))
               and not exists (select 1 from app.lead_capture y where y.email = x.email and y.asked_at is not null)
               and exists (select 1 from app.lead y where y.id = x.lead_id and y.last_contact_at is null and y.status = 'new')
               and app.email_may_send(x.email, 'marketing') and not app.lead_quiet(row(x.name, x.email, x.phone, x.account_id, x.form, x.created_at)::app.lead_who) order by x.typed_at limit 50 loop
      w := row(c.name, c.email, c.phone, c.account_id, c.form, c.created_at - interval '10 minutes')::app.lead_who;
      -- two forms of one person in this run
      continue when exists (select 1 from app.lead_capture x where x.email = c.email and x.asked_at is not null);
      if app.lead_sent_since(w) then update app.lead_capture set sent_at = p_now where id = c.id; continue; end if;
      exit when not app.rate_check('lead-finish', 100, '1 hour');
      update app.lead_capture set asked_at = p_now where id = c.id;
      perform app.lead_say(c.lead_id, null, 'We sent one email with a link to finish the form.');
      v_mail := v_mail || jsonb_build_object('to', c.email, 'form', c.form, 'about', c.about);
    end loop;
  end if;
  -- 3. a claim that led to no contact ends, and its To do is for the team again
  for l in update app.lead set owner_id = null, claim_until = null, follow_up_at = p_now where claim_until < p_now and last_contact_at is null returning * loop
    perform app.lead_say(l.id, null, 'Nobody made contact in time, so this lead is free again.'); v_back := v_back + 1;
  end loop;
  -- 4. the follow-up is due: one open To do
  for l in update app.lead set follow_up_at = null where follow_up_at <= p_now and status in ('new', 'contacted', 'qualified', 'quoted') returning * loop
    perform app.lead_todo(l.id, left(case when l.last_contact_at is null then 'Contact a new lead: ' else 'Contact this lead again: ' end || coalesce(l.name, l.phone, l.email, 'no name'), 160)); v_todos := v_todos + 1;
  end loop;
  -- 5. the person booked: the lead is won, for whoever holds it
  for l in update app.lead x set status = 'won', claim_until = null, follow_up_at = null from (select s.lead_id, lower(s.email) as email, right(regexp_replace(coalesce(s.phone, ''), '\D', '', 'g'), 10) as phone, s.at from app.dash_wins(p_now - interval '60 days') s where s.booked) s
            where x.status in ('new', 'contacted', 'qualified', 'quoted') and s.at >= x.created_at and (s.lead_id = x.id::text or s.email = lower(x.email) or (s.phone <> '' and s.phone = right(regexp_replace(coalesce(x.phone, ''), '\D', '', 'g'), 10))) returning x.* loop
    perform app.lead_say(l.id, null, 'Won: they booked.'); perform app.lead_todo(l.id, null); v_won := v_won + 1;
  end loop;
  -- 6. nothing typed is kept longer than it is needed
  delete from app.lead_capture where typed_at < p_now - make_interval(days => app.lead_opt('keep_days'));
  -- and a lead made of it that nobody contacted goes with it, with its To do
  for l in delete from app.lead x where x.source = 'unfinished_form' and x.created_at < p_now - make_interval(days => app.lead_opt('keep_days')) and x.last_contact_at is null
            and x.status in ('new', 'lost', 'spam', 'merged') and not exists (select 1 from app.lead_capture y where y.lead_id = x.id) returning x.* loop
    perform app.lead_todo(l.id, null);
  end loop;
  return jsonb_build_object('new', v_new, 'finish', v_mail, 'todos', v_todos, 'freed', v_back, 'won', v_won);
end $$;
-- what a person typed into forms, for the lead's page
create function app.lead_typed_of(p_lead uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('form', form, 'about', about, 'at', typed_at, 'sent', sent_at is not null and form not in ('photo_box', 'dates_box'), 'asked_at', asked_at) order by typed_at desc), '[]'::jsonb) from app.lead_capture where lead_id = p_lead $$;
create function app.lead_box_report(p_days integer default 30) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'gate', kind, 'shown', shown, 'given', given, 'skipped', skipped, 'closed', closed) order by day desc, kind), '[]'::jsonb) from app.lead_box_day where day > (now() at time zone 'America/Toronto')::date - p_days $$;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('lead_typed', 'lead_form_done', 'lead_forget', 'lead_box_count', 'lead_phone', 'lead_take', 'lead_give_back', 'lead_outcome', 'lead_follow', 'lead_typed_of', 'lead_box_report',
    'lead_opt', 'lead_account', 'lead_sent_since', 'lead_quiet', 'lead_open', 'lead_say', 'lead_todo', 'lead_may', 'lead_form_sent') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- the staff pages
-- Any contact ends the first reminder, whoever records it (a note, a status, an email); a closed lead has no next try; a lead given to
-- another person does not keep the first one's time limit.
create function app.lead_follow_rules() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.owner_id is distinct from old.owner_id and new.claim_until is not distinct from old.claim_until then new.claim_until := null; end if;
  if old.last_contact_at is null and new.last_contact_at is not null then
    new.claim_until := null;
    if new.follow_up_at is not distinct from old.follow_up_at then new.follow_up_at := null; end if;
  end if;
  if new.status in ('won', 'lost', 'spam', 'merged') then new.follow_up_at := null; new.claim_until := null; end if;
  return new;
end $$;
create trigger lead_follow_rules before update on app.lead for each row execute function app.lead_follow_rules();

create function app.d_lead_take(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  perform app.need_role('sales', 'guest_support');
  v := app.lead_take(app.me(), p);
  update app.todo set assignee_staff_id = app.me() where ref = 'lead:' || (v ->> 'id') and done_at is null;
  update app.alert set read_at = now() where code in ('lead_unassigned', 'lead_new') and ref = 'lead:' || (v ->> 'id') and read_at is null;
  perform app.live_bump(array['leads', 'todos', 'alerts']);
  return v;
end $$;
create function app.d_lead_give_back(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  perform app.need_role('sales', 'guest_support');
  v := app.lead_give_back(app.me(), p);
  update app.todo set assignee_staff_id = null where ref = 'lead:' || (p ->> 'id') and done_at is null;
  perform app.live_bump(array['leads', 'todos']);
  return v;
end $$;
create function app.d_lead_outcome(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('sales', 'guest_support');
  perform app.lead_outcome(app.me(), p);
  update app.alert set read_at = now() where ref = 'lead:' || (p ->> 'id') and read_at is null;
  return jsonb_build_object('ok', true, 'id', p ->> 'id');
end $$;
create function app.s_lead_box(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('sales', 'guest_support');
  return app.lead_box_report(30);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$when 'staff_do:lead_merge' then$o$, $n$when 'staff_do:lead_take' then return app.d_lead_take(p);
    when 'staff_do:lead_give_back' then return app.d_lead_give_back(p);
    when 'staff_do:lead_outcome' then return app.d_lead_outcome(p);
    when 'staff_read:lead_box' then return app.s_lead_box(p);
    when 'staff_do:lead_merge' then$n$);
select pg_temp.patch_fn('app.s_leads(jsonb)'::regprocedure, $o$'role_hint', x.role_hint,$o$, $n$'claim_until', x.claim_until, 'follow_up_at', x.follow_up_at, 'role_hint', x.role_hint,$n$);
select pg_temp.patch_fn('app.s_lead(jsonb)'::regprocedure, $o$'booking_number',$o$, $n$'typed', app.lead_typed_of(d.id), 'me', app.me(), 'booking_number',$n$);
-- the heat and the dashboard name the new sources
select pg_temp.patch_fn('app.lead_heat(app.lead)'::regprocedure, $o$case d.form when 'stay_request' then 30$o$, $n$case case when d.source in ('unfinished_form', 'phone_box') then d.source else d.form end when 'unfinished_form' then 12 when 'phone_box' then 20 when 'stay_request' then 30$n$);
select pg_temp.patch_fn('app.lead_heat(app.lead)'::regprocedure, $o$case d.form when 'stay_request' then 'Asked for a stay'$o$, $n$case case when d.source in ('unfinished_form', 'phone_box') then d.source else d.form end when 'unfinished_form' then 'Started a form and did not send it' when 'phone_box' then 'Left a number to see the photos' when 'stay_request' then 'Asked for a stay'$n$);
select pg_temp.patch_fn('app.dash_leads(timestamptz)'::regprocedure, $o$case d.form when 'stay_request'$o$, $n$case case when d.source in ('unfinished_form', 'phone_box') then d.source else d.form end when 'unfinished_form' then 'Forms not sent' when 'phone_box' then 'Phone box on the photos' when 'stay_request'$n$);
-- an application that was not sent is a lead to call, not an application to approve
select pg_temp.patch_fn('app.s_owners(jsonb)'::regprocedure, $o$d.form = 'owner_application' and$o$, $n$d.form = 'owner_application' and d.source <> 'unfinished_form' and$n$);
select pg_temp.patch_fn('app.s_partners(jsonb)'::regprocedure, $o$d.form in ('partner_application', 'concierge_partner') and$o$, $n$d.form in ('partner_application', 'concierge_partner') and d.source <> 'unfinished_form' and$n$);
-- one automatic email in all to a person who did not send their form: the Sales agent leaves these to a person
select pg_temp.patch_fn('app._agent_waits()'::regprocedure, $o$from app.lead d where d.status = 'new'$o$, $n$from app.lead d where d.source <> 'unfinished_form' and d.status = 'new'$n$);
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$from app.lead x where x.status in$o$, $n$from app.lead x where x.source <> 'unfinished_form' and x.status in$n$);
select pg_temp.patch_fn('app._agent_own(uuid, text, jsonb)'::regprocedure, $o$if d.email is null then raise exception 'This lead left no email address.$o$, $n$if d.source = 'unfinished_form' then raise exception 'This person did not send their form. A person has to call or write.'; end if;
      if d.email is null then raise exception 'This lead left no email address.$n$);
-- the To do about dates picked and not sent can now follow a phone number too
select pg_temp.patch_fn('app.abandoned_requests()'::regprocedure, $o$They wrote to us today, so answer that message and offer help with the dates.$o$, $n$They left their contact details today, so offer help with the dates.$n$);
-- a deleted account takes what was typed with it
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$delete from app.saved_place where customer_id = v;$o$, $n$delete from app.saved_place where customer_id = v;
  update app.lead set name = null, email = null, phone = null, message = null, detail = '{}'::jsonb where source in ('unfinished_form', 'phone_box') and (lower(email) = lower(v_email) or (email is null and phone = (select c.phone from app.customer c where c.id = v)));
  delete from app.lead_capture where account_id = v or email = lower(v_email);$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('lead_follow_rules', 'd_lead_take', 'd_lead_give_back', 'd_lead_outcome', 's_lead_box') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 171, applied_at = now();
