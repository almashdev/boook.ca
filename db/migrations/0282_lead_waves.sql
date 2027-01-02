-- 0282_lead_waves: a new lead is offered to Sales in two timed waves, and Sales calls a lead before the first email or offer (almash REQ-150).
-- See docs/changes/0282-lead-waves.md. Test: db/tests/99_zzzzzzz_lead_work.sql.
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
  ('lead_waves', '{"on": false, "first": "salary", "minutes": 10}', 'New leads are offered to Sales in two waves', false),
  ('call_first', 'true', 'Sales call a lead before the first email or offer', false);

-- ---------------------------------------------------------------- two waves
/* 1 or 2. The first wave is the people with a salary or an hourly rate, or the people on commission alone, as the setting says. A wave with
   nobody in it is no wave: then everybody is first. */
create function app.lead_wave(p_staff uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  with s as (select x.id, (coalesce(y.monthly_salary_cents, 0) > 0 or coalesce(y.hourly_cents, 0) > 0) = ((app.setting('lead_waves') ->> 'first') = 'salary') as first
               from app.staff x left join app.staff_pay y on y.staff_id = x.id where x.active and x.role = 'sales' and not x.owner and not app.is_agent(x.id))
  select case when coalesce((app.setting('lead_waves') ->> 'on')::boolean, false) and exists (select from s where first) and exists (select from s where not first and id = p_staff) then 2 else 1 end $$;
/* When this person may take this lead: null is now. Only a lead nobody took or contacted waits. One that came back after a claim is open to all. */
create function app.lead_opens_at(p_staff uuid, l app.lead) returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select x.at from (select l.created_at + make_interval(mins => greatest(coalesce((app.setting('lead_waves') ->> 'minutes')::integer, 0), 0)) as at) x
   where x.at > now() and l.owner_id is null and l.status = 'new' and l.last_contact_at is null and l.booking_id is null and app.lead_wave(p_staff) = 2 $$;

-- every way to take a lead (the button, an outcome, an email, the owner list) ends in this one column
create function app.lead_wave_guard() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v timestamptz;
begin
  if old.owner_id is null and new.owner_id = app.me() then
    v := app.lead_opens_at(app.me(), old);
    if v is not null then raise exception 'This lead is open to you from % A colleague may take it before then.', app.clock_words(to_char(v at time zone 'America/Toronto', 'HH24:MI')) using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
create trigger lead_wave_guard before update of owner_id on app.lead for each row execute function app.lead_wave_guard();
select pg_temp.patch_fn('app.lead_take(uuid, jsonb)'::regprocedure, $o$and (l.email is not null or l.phone is not null)
     order by$o$, $n$and (l.email is not null or l.phone is not null) and app.lead_opens_at(p_staff, l) is null
     order by$n$);
select pg_temp.patch_fn('app.s_owners(jsonb)'::regprocedure, $o$in ('admin', 'sales') then d.phone end,$o$, $n$in ('admin', 'sales') and app.lead_opens_at(app.me(), d) is null then d.phone end,$n$);
-- until then the page names the person and nothing of how to reach them, as on the lead
select pg_temp.patch_fn('app.s_owners(jsonb)'::regprocedure, $o$'name', d.name, 'email', d.email,$o$, $n$'name', d.name, 'email', case when app.lead_opens_at(app.me(), d) is null then d.email end,$n$);
select pg_temp.patch_fn('app.s_owners(jsonb)'::regprocedure, $o$'detail', d.detail, 'message', d.message,$o$, $n$'detail', case when app.lead_opens_at(app.me(), d) is null then d.detail else '{}' end, 'message', case when app.lead_opens_at(app.me(), d) is null then d.message end,$n$);

-- the alert of a new lead goes to the first wave; the second gets it when the lead opens to them
select pg_temp.patch_fn('app.alert_raise(text, text, text, text, text)'::regprocedure, $o$(s.owner and 'admin' = any (r.who)))$o$, $n$(s.owner and 'admin' = any (r.who)))
    and not (s.role = 'sales' and p_ref like 'lead:%' and exists (select from app.lead l where l.id::text = split_part(p_ref, ':', 2) and app.lead_opens_at(s.id, l) is not null))$n$);
create function app.lead_waves_tell() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare v_mins integer := coalesce((app.setting('lead_waves') ->> 'minutes')::integer, 0); n integer;
begin
  if not coalesce((app.setting('lead_waves') ->> 'on')::boolean, false) then return 0; end if;
  insert into app.alert (staff_id, code, tier, title, body, url, grp, ref)
    select s.id, r.rule, r.tier, 'A lead is open to you now', 'Nobody took it yet. Open it and take it.', '/staff/leads/' || l.id, r.grp, 'lead:' || l.id
      from app.lead l, app.alert_rule r, app.staff s
     where r.rule = 'lead_new' and r.enabled and s.active and s.role = 'sales' and not s.owner and not app.is_agent(s.id) and l.owner_id is null and l.status = 'new' and l.last_contact_at is null and l.booking_id is null
       and l.created_at between now() - make_interval(mins => v_mins + 60) and now() - make_interval(mins => v_mins) and app.lead_wave(s.id) = 2
    on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then perform app.live_bump(array['alerts', 'leads']); end if;
  return n;
end $$;
select pg_temp.patch_fn('app.tick_minutely()'::regprocedure, $o$  delete from app.sso_jti$o$, $n$  perform app.lead_waves_tell();
  delete from app.sso_jti$n$);

-- ---------------------------------------------------------------- call first
alter table app.lead add column called_at timestamptz;
-- a lead somebody was in touch with before this rule is not asked about again
-- locks-ok: one plain update of the leads somebody was in touch with, right after the column is added; nothing slow comes before it
update app.lead set called_at = last_contact_at where last_contact_at is not null;
/* A phone number, no call yet, and the person has not written to us: the first step is a call. A try that nobody answered counts. */
create function app.lead_call_due(l app.lead) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(app.setting_bool('call_first'), false) and l.phone is not null and l.called_at is null and l.status in ('new', 'contacted', 'qualified', 'quoted')
    and not exists (select from app.inbound_mail m where m.lead_id = l.id or lower(m.from_address) = lower(l.email) and m.received_at > l.created_at)
    and not exists (select from app.chat_thread t where t.email = lower(l.email) and t.last_at > l.created_at)
    and not exists (select from app.phone_call c join app.phone_thread t on t.id = c.thread_id where t.phone = l.phone and c.started_at > l.created_at and (c.direction = 'out' or c.answered_at is not null)) $$;
/* Stops a Sales person who writes before the call. p_id as the email box names it: a lead, stay:<id>, or inbox:<conversation> with the address. */
create function app.lead_call_first(p_staff uuid, p_id text, p_to text default null) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.lead;
begin
  if not exists (select from app.staff s where s.id = p_staff and s.role = 'sales' and not s.owner) or app.is_agent(p_staff) then return; end if;
  if p_id like 'stay:%' then select * into l from app.lead x where x.booking_id = substr(p_id, 6)::uuid order by x.created_at desc limit 1;
  elsif p_id like 'inbox:%' then select * into l from app.lead x where lower(x.email) = lower(p_to) and x.status <> 'merged' order by x.created_at desc limit 1;
  else select * into l from app.lead x where x.id = p_id::uuid;
  end if;
  -- a lead of a colleague: the call is theirs to make and to save, so nobody else waits for it
  if l.id is not null and (l.owner_id is null or l.owner_id = p_staff) and app.lead_call_due(l) then
    raise exception 'Call first: this person left a phone number. Save on the lead what came of the call, also when nobody answered. Then you can write.' using errcode = 'P0001';
  end if;
end $$;
select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $o$  perform app.staff_words_check(v_subject$o$, $n$  perform app.lead_call_first(p_staff, v_id, v_to);
  perform app.staff_words_check(v_subject$n$);
select pg_temp.patch_fn('app.d_offer_send(jsonb)'::regprocedure, $o$  if not found then raise exception 'That request was not found.'; end if;
  if nullif(p ->> 'discount'$o$, $n$  if not found then raise exception 'That request was not found.'; end if;
  perform app.lead_call_first(app.me(), 'stay:' || k.id);
  if nullif(p ->> 'discount'$n$);
select pg_temp.patch_fn('app.lead_outcome(uuid, jsonb)'::regprocedure, $o$last_contact_at = now(), claim_until = null,$o$, $n$last_contact_at = now(), called_at = case when v_how in ('call', 'visit') then now() else called_at end, claim_until = null,$n$);

-- ---------------------------------------------------------------- what the pages read
-- the second wave sees the lead and when it opens, not how to reach the person
select pg_temp.patch_fn('app.s_leads(jsonb)'::regprocedure, $o$app.lead_heat(d) as heat from$o$, $n$app.lead_heat(d) as heat, app.lead_opens_at(app.me(), d) as opens_at from$n$);
select pg_temp.patch_fn('app.s_leads(jsonb)'::regprocedure, $o$'claim_until', x.claim_until,$o$, $n$'opens_at', x.opens_at, 'claim_until', x.claim_until,$n$);
select pg_temp.patch_fn('app.s_stay(jsonb)'::regprocedure, $o$    'role', current_setting('app.staff_role', true))$o$, $n$    'call_first', current_setting('app.staff_role', true) = 'sales' and coalesce((select (l.owner_id is null or l.owner_id = app.me()) and app.lead_call_due(l) from app.lead l where l.booking_id = k.id order by l.created_at desc limit 1), false),
    'role', current_setting('app.staff_role', true))$n$);
select pg_temp.patch_fn('app.s_lead(jsonb)'::regprocedure, $o$  from app.lead d where d.id$o$, $n$    || case when app.lead_opens_at(app.me(), d) is null then jsonb_build_object('opens_at', null, 'call_first', current_setting('app.staff_role', true) = 'sales' and app.lead_call_due(d)) else jsonb_build_object('opens_at', app.lead_opens_at(app.me(), d), 'call_first', false, 'email', null, 'phone', null, 'message', null, 'detail', '{}'::jsonb) end
  from app.lead d where d.id$n$);

do $$ declare f record; begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'app'::regnamespace and proname in ('lead_wave', 'lead_opens_at', 'lead_wave_guard', 'lead_waves_tell', 'lead_call_due', 'lead_call_first') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig); execute format('grant execute on function %s to service_role', f.sig); end loop;
end $$;

update app.schema_marker set version = 282, applied_at = now();
