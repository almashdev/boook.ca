-- 0283_call_booking: an owner or a partner who applied picks a time for a call from set weekly hours, with a confirmation, a reminder and a cancel email (almash REQ-150).
-- Off until an Admin sets the hours and switches it on. See docs/changes/0283-call-booking.md. Test: db/tests/99_zzzzzzz_lead_work.sql.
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
  ('call_booking', '{"on": false, "minutes": 20, "notice_hours": 4, "days_ahead": 14, "at_once": 1, "remind_hours": 3}', 'Owners and partners pick a time for a call', false),
  ('call_hours', '[{"day": "1", "from": "10:00", "until": "17:00"}, {"day": "2", "from": "10:00", "until": "17:00"}, {"day": "3", "from": "10:00", "until": "17:00"}, {"day": "4", "from": "10:00", "until": "17:00"}, {"day": "5", "from": "10:00", "until": "17:00"}]', 'Weekly hours for booked calls', false);
insert into app.alert_rule (rule, label, grp, who, tier, topic) values ('call_booked', 'A call is booked, cancelled or starts soon', 'leads', '{admin,sales}', 'normal', 'leads');

-- one row for a lead: the link, the time, and what was mailed about it
create table app.lead_meeting (
  id           uuid primary key default gen_random_uuid(),
  lead_id      uuid not null unique references app.lead (id) on delete cascade,
  token        text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  status       text not null default 'open' check (status in ('open', 'booked', 'cancelled', 'done')),
  slot_at      timestamptz,
  minutes      integer not null default 20 check (minutes between 5 and 180),
  booked_at    timestamptz,
  cancelled_by text check (cancelled_by in ('person', 'staff')),
  cancel_note  text check (length(cancel_note) <= 300),
  mailed       text,
  reminded_for timestamptz,
  told_for     timestamptz,
  link_sent_at timestamptz,
  created_at   timestamptz not null default now(),
  check (status <> 'booked' or slot_at is not null and booked_at is not null)
);
create index lead_meeting_booked on app.lead_meeting (slot_at) where status = 'booked';
alter table app.lead_meeting enable row level security;
revoke all on app.lead_meeting from public, anon, authenticated;
grant select on app.lead_meeting to service_role;

create function app.call_when(p_at timestamptz) returns text language sql immutable set search_path = app, pg_temp as $$
  select to_char(p_at at time zone 'America/Toronto', 'FMDy, Mon FMDD') || ' at ' || app.clock_words(to_char(p_at at time zone 'America/Toronto', 'HH24:MI')) $$;
/* The times that are open now: inside the weekly hours, after the notice, and with fewer calls than people who can take them. */
create function app.call_slots(p_except uuid default null) returns timestamptz[] language sql stable security definer set search_path = app, pg_temp as $$
  with c as (select greatest(coalesce((v ->> 'minutes')::integer, 20), 5) as mins, coalesce((v ->> 'notice_hours')::integer, 0) as notice, least(coalesce((v ->> 'days_ahead')::integer, 14), 60) as days, coalesce((v ->> 'at_once')::integer, 1) as n from (select app.setting('call_booking') as v) s),
  t as (select distinct g.at at time zone 'America/Toronto' as at, c.mins, c.n, c.notice from c
          cross join lateral generate_series(0, c.days) d cross join lateral (select (now() at time zone 'America/Toronto')::date + d as day) y
          join lateral jsonb_array_elements(app.setting('call_hours')) h on (h ->> 'day')::integer = extract(dow from y.day)
          cross join lateral generate_series(y.day + (h ->> 'from')::time, y.day + (h ->> 'until')::time - make_interval(mins => c.mins), make_interval(mins => c.mins)) g (at))
  select coalesce(array_agg(t.at order by t.at), '{}') from t where t.at > now() + make_interval(hours => t.notice)
    and (select count(*) from app.lead_meeting m where m.status = 'booked' and m.id is distinct from p_except and m.slot_at < t.at + make_interval(mins => t.mins) and m.slot_at + make_interval(mins => m.minutes) > t.at) < t.n $$;
create function app.call_booking_on() returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((app.setting('call_booking') ->> 'on')::boolean, false) $$;
/* The link of this lead, made when it is asked for. Null: switched off, not an owner or a partner, closed, or no time is open. */
create function app.lead_meeting_token(p_lead uuid) returns text language plpgsql security definer set search_path = app, pg_temp as $$
declare v text;
begin
  if not app.call_booking_on() or cardinality(app.call_slots()) = 0 or not exists (select from app.lead l where l.id = p_lead and l.status in ('new', 'contacted', 'qualified', 'quoted')
     and l.source <> 'unfinished_form' and (l.form in ('owner_application', 'partner_application', 'concierge_partner', 'partner_lead') or l.role_hint in ('property_owner', 'vehicle_owner'))) then return null; end if;
  insert into app.lead_meeting as m (lead_id) values (p_lead) on conflict (lead_id) do update set lead_id = excluded.lead_id returning m.token into v;
  return v;
end $$;
-- tells the person who has the lead, or everybody who takes leads
create function app.lead_meeting_tell(l app.lead, p_title text, p_body text, p_ref text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if l.owner_id is null then perform app.alert_raise('call_booked', p_title, p_body, '/staff/leads/' || l.id, p_ref); return; end if;
  insert into app.alert (staff_id, code, tier, title, body, url, grp, ref) select s.id, r.rule, r.tier, p_title, p_body, '/staff/leads/' || l.id, r.grp, p_ref
    from app.staff s, app.alert_rule r where s.id = l.owner_id and s.active and r.rule = 'call_booked' and r.enabled on conflict do nothing;
  perform app.live_bump(array['alerts', 'leads']);
end $$;
create function app.lead_meeting_todo(l app.lead, p_title text, p_due date) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.lead_todo(l.id, left(p_title, 160));
  update app.todo set due = p_due where ref = 'lead:' || l.id and done_at is null;
end $$;

/* The page behind the link. It shows the first name and the end of the number: whoever has the link wrote them. */
create function app.call_page(p_token text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare m app.lead_meeting; l app.lead; v_slots timestamptz[]; v_open boolean;
begin
  select * into m from app.lead_meeting where token = p_token;
  if m.id is null then return null; end if;
  select * into l from app.lead where id = m.lead_id;
  v_open := app.call_booking_on() and l.status in ('new', 'contacted', 'qualified', 'quoted');
  v_slots := case when v_open then app.call_slots(m.id) else '{}' end;
  return jsonb_build_object('name', split_part(btrim(coalesce(l.name, '')), ' ', 1), 'booked_at', case when m.status = 'booked' then m.slot_at end, 'over', m.status = 'done' or m.status = 'booked' and m.slot_at <= now(), 'cancelled', m.status = 'cancelled', 'minutes', case when m.status = 'booked' then m.minutes else (app.setting('call_booking') ->> 'minutes')::integer end,
    'phone', case when l.phone is not null then right(l.phone, 4) end, 'open', v_open, 'seq', case when m.status = 'booked' then greatest(0, extract(epoch from m.booked_at - m.created_at))::integer end, 'about', case when l.form in ('partner_application', 'concierge_partner') then 'partner' else 'owner' end, 'slots', to_jsonb(v_slots));
end $$;
create function app.call_book(p_token text, p_slot timestamptz, p_phone text default null, p_rate_key text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare m app.lead_meeting; l app.lead; v_was timestamptz; v_phone text := nullif(btrim(p_phone), '');
begin
  if p_rate_key is not null and not app.rate_limit('callbook:' || p_rate_key, 20, interval '1 hour') then raise exception 'Too many tries. Wait an hour.' using errcode = 'P0429'; end if;
  perform pg_advisory_xact_lock(hashtextextended('app.call_book', 0));
  select * into m from app.lead_meeting where token = p_token for update;
  if m.id is null then raise exception 'This link is not valid any more.'; end if;
  select * into l from app.lead where id = m.lead_id for update;
  if not app.call_booking_on() or l.status not in ('new', 'contacted', 'qualified', 'quoted') then raise exception 'Calls cannot be booked here any more. Reply to our email and we answer you there.'; end if;
  if m.status = 'booked' and m.slot_at = p_slot then return app.call_page(p_token); end if;
  if p_slot is null or not p_slot = any (app.call_slots(m.id)) then raise exception 'This time was just taken. Pick another one.'; end if;
  if l.phone is null then
    if v_phone is null or v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'Type the phone number we call.'; end if;
    update app.lead set phone = v_phone where id = l.id returning * into l;
  end if;
  v_was := case when m.status = 'booked' then m.slot_at end;
  update app.lead_meeting set status = 'booked', slot_at = p_slot, minutes = (app.setting('call_booking') ->> 'minutes')::integer, booked_at = now(), cancelled_by = null, cancel_note = null where id = m.id returning * into m;
  update app.lead set follow_up_at = null, claim_until = null where id = l.id;
  perform app.lead_say(l.id, null, case when v_was is null then 'They booked a call for ' else 'They moved the call to ' end || app.call_when(p_slot));
  perform app.lead_meeting_todo(l, 'Call ' || coalesce(nullif(btrim(l.name), ''), 'this lead') || ' on ' || app.call_when(p_slot) || ': they booked this time', (p_slot at time zone 'America/Toronto')::date);
  perform app.lead_meeting_tell(l, case when v_was is null then 'A call is booked for ' else 'A booked call moved to ' end || app.call_when(p_slot), 'Open the lead and read it before you call.', 'callmeet:' || m.id || ':' || extract(epoch from p_slot)::bigint);
  return app.call_page(p_token);
end $$;
create function app.lead_meeting_end(m app.lead_meeting, p_by text, p_note text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead;
begin
  update app.lead_meeting set status = 'cancelled', cancelled_by = p_by, cancel_note = nullif(left(btrim(p_note), 300), '') where id = m.id;
  select * into l from app.lead where id = m.lead_id;
  perform app.lead_say(l.id, case when p_by = 'staff' then app.me() end, case p_by when 'staff' then 'Cancelled the call of ' else 'They cancelled the call of ' end || app.call_when(m.slot_at) || coalesce(' ' || nullif(btrim(p_note), ''), ''));
  if l.status in ('new', 'contacted', 'qualified', 'quoted') then
    perform app.lead_meeting_todo(l, 'Contact ' || coalesce(nullif(btrim(l.name), ''), 'this lead') || ': the booked call was cancelled', (now() at time zone 'America/Toronto')::date);
    if p_by = 'person' then perform app.lead_meeting_tell(l, 'They cancelled the call of ' || app.call_when(m.slot_at), 'They can pick another time with the same link.', 'callmeet:' || m.id || ':off' || extract(epoch from m.slot_at)::bigint); end if;
  end if;
end $$;
create function app.call_cancel(p_token text, p_rate_key text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare m app.lead_meeting;
begin
  if p_rate_key is not null and not app.rate_limit('callbook:' || p_rate_key, 20, interval '1 hour') then raise exception 'Too many tries. Wait an hour.' using errcode = 'P0429'; end if;
  select * into m from app.lead_meeting where token = p_token for update;
  if m.id is null then raise exception 'This link is not valid any more.'; end if;
  if m.status = 'booked' and m.slot_at > now() then perform app.lead_meeting_end(m, 'person', null); end if;
  return app.call_page(p_token);
end $$;

-- ---------------------------------------------------------------- staff
create function app.d_lead_meeting(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.lead; m app.lead_meeting; v_token text;
begin
  perform app.need_role('sales', 'guest_support');
  select * into l from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id) for update;
  if l.id is null or app.lead_opens_at(app.me(), l) is not null then raise exception 'That lead was not found.'; end if;
  if p ->> 'act' = 'cancel' then
    select * into m from app.lead_meeting where lead_id = l.id and status = 'booked' and slot_at > now() for update;
    if m.id is null then raise exception 'No call is booked with this person.'; end if;
    perform app.lead_meeting_end(m, 'staff', p ->> 'note');
    return jsonb_build_object('ok', true);
  end if;
  if p ->> 'act' is distinct from 'link' then raise exception 'Choose what to do with the call.'; end if;
  if not app.call_booking_on() then raise exception 'Booked calls are switched off. An Admin turns them on in Settings.'; end if;
  if l.email is null then raise exception 'This lead left no email address.'; end if;
  perform app.lead_call_first(app.me(), l.id::text);
  if app.only_person_writes(l.email, l.phone) or not app.email_may_send(l.email, 'transactional') then raise exception 'Email to this address does not go out. Reach them another way.'; end if;
  v_token := app.lead_meeting_token(l.id);
  if v_token is null then raise exception 'No time is open, or this lead is not an owner or a partner.'; end if;
  -- the button pressed twice is one email: the second answer carries no link, so nothing is sent
  update app.lead_meeting set link_sent_at = now() where lead_id = l.id and (link_sent_at is null or link_sent_at < now() - interval '2 minutes');
  if not found then return jsonb_build_object('ok', true, 'again', true); end if;
  perform app.lead_say(l.id, app.me(), 'Sent a link to pick a time for a call.');
  update app.lead set last_contact_at = now(), owner_id = coalesce(owner_id, app.me()), status = case when status = 'new' then 'contacted' else status end where id = l.id;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true, 'to', l.email, 'name', l.name, 'token', v_token);
end $$;
create function app.s_lead_meetings(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('sales', 'guest_support');
  return jsonb_build_object('on', app.call_booking_on(), 'open', cardinality(app.call_slots()), 'calls', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'lead_id', l.id, 'name', l.name, 'form', l.form, 'slot_at', m.slot_at, 'minutes', m.minutes, 'owner', (select name from app.staff where id = l.owner_id)) order by m.slot_at), '[]'::jsonb)
    from app.lead_meeting m join app.lead l on l.id = m.lead_id where m.status = 'booked' and app.lead_seen(l.owner_id)));
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:lead_take' then$o$, $n$    when 'staff_do:lead_meeting' then return app.d_lead_meeting(p);
    when 'staff_read:lead_meetings' then return app.s_lead_meetings(p);
    when 'staff_do:lead_take' then$n$);
select pg_temp.patch_fn('app.s_lead(jsonb)'::regprocedure, $o$'typed', app.lead_typed_of(d.id),$o$, $n$'typed', app.lead_typed_of(d.id), 'calls_on', app.call_booking_on() and (d.form in ('owner_application', 'partner_application', 'concierge_partner', 'partner_lead') or d.role_hint in ('property_owner', 'vehicle_owner')),
    'meeting', (select jsonb_build_object('status', m.status, 'slot_at', m.slot_at, 'minutes', m.minutes, 'cancelled_by', m.cancelled_by) from app.lead_meeting m where m.lead_id = d.id and m.slot_at is not null),$n$);

-- ---------------------------------------------------------------- what follows the lead
-- a booked call is the next step: until then no claim ends and no other reminder opens
select pg_temp.patch_fn('app.lead_follow_rules()'::regprocedure, $o$  return new;$o$, $n$  if (new.claim_until is not null or new.follow_up_at is not null) and exists (select from app.lead_meeting m where m.lead_id = new.id and m.status = 'booked' and m.slot_at > now()) then new.claim_until := null; new.follow_up_at := null; end if;
  return new;$n$);
-- the call took place, or was tried
select pg_temp.patch_fn('app.lead_outcome(uuid, jsonb)'::regprocedure, $o$  perform app.lead_say(l.id, p_staff, (case v_how$o$, $n$  if v_how in ('call', 'visit') then update app.lead_meeting set status = 'done' where lead_id = l.id and status = 'booked' and slot_at < now() + interval '15 minutes'; end if;
  perform app.lead_say(l.id, p_staff, (case v_how$n$);
create function app.lead_meeting_follows() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare m app.lead_meeting; k app.lead;
begin
  -- the call goes with the person: a link nobody used, or a call that is over, makes room for a booked one
  if new.status = 'merged' and new.merged_into is not null then
    select * into m from app.lead_meeting where lead_id = new.id and status = 'booked' and slot_at > now();
    if m.id is not null then delete from app.lead_meeting where lead_id = new.merged_into and not (status = 'booked' and slot_at > now()); end if;
    if not exists (select from app.lead_meeting where lead_id = new.merged_into) then
      update app.lead_meeting set lead_id = new.merged_into where lead_id = new.id;
      if m.id is not null then
        update app.lead set claim_until = null, follow_up_at = null where id = new.merged_into returning * into k;
        perform app.lead_todo(new.id, null);
        perform app.lead_meeting_todo(k, 'Call ' || coalesce(nullif(btrim(k.name), ''), 'this lead') || ' on ' || app.call_when(m.slot_at) || ': they booked this time', (m.slot_at at time zone 'America/Toronto')::date);
      end if;
      return null;
    end if;
  end if;
  for m in select * from app.lead_meeting where lead_id = new.id and status = 'booked' and slot_at > now() loop
    if new.status = 'spam' then update app.lead_meeting set status = 'cancelled', cancelled_by = 'staff', mailed = 'cancelled' where id = m.id;
    else perform app.lead_meeting_end(m, 'staff', null); end if;
  end loop;
  return null;
end $$;
create trigger lead_meeting_follows after update of status on app.lead for each row when (new.status in ('merged', 'lost', 'spam') and new.status is distinct from old.status) execute function app.lead_meeting_follows();
-- an account that is deleted: its booked call goes, also on a lead that has only the email or the number, with the To do that names the person
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$  delete from app.contact_consent where email = v_email;$o$, $n$  with gone as (delete from app.lead_meeting where lead_id in (select l.id from app.lead l where l.customer_id = v or lower(l.email) = lower(v_email)
      or l.email is null and l.phone = (select c.phone from app.customer c where c.id = v)) returning lead_id)
    delete from app.todo where ref in (select 'lead:' || lead_id from gone);
  delete from app.contact_consent where email = v_email;$n$);
-- the form's answer carries the link, so the person picks a time at once
select pg_temp.patch_fn('app.capture(jsonb, text, text)'::regprocedure, $o$return jsonb_build_object('lead_id', v_lead,$o$, $n$return jsonb_build_object('lead_id', v_lead, 'call_token', app.lead_meeting_token(v_lead),$n$);

-- ---------------------------------------------------------------- the emails, once for each time
create function app.call_mails() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; v_hours integer := coalesce((app.setting('call_booking') ->> 'remind_hours')::integer, 0);
begin
  -- a quarter of an hour before: the person who calls, with the To do open again when it was closed
  for r in select m.id, m.slot_at, m.lead_id from app.lead_meeting m where m.status = 'booked' and m.slot_at between now() and now() + interval '15 minutes' and m.told_for is distinct from m.slot_at for update skip locked loop
    update app.lead_meeting set told_for = r.slot_at where id = r.id;
    perform app.lead_meeting_todo(l, 'Call ' || coalesce(nullif(btrim(l.name), ''), 'this lead') || ' on ' || app.call_when(r.slot_at) || ': they booked this time', (r.slot_at at time zone 'America/Toronto')::date),
      app.lead_meeting_tell(l, 'You have a call ' || app.call_when(r.slot_at), 'They wait for your call. Open the lead.', 'callmeet:' || r.id || ':soon' || extract(epoch from r.slot_at)::bigint) from app.lead l where l.id = r.lead_id;
  end loop;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'to', x.email, 'name', x.name, 'token', x.token, 'slot_at', x.slot_at, 'minutes', x.minutes, 'phone', right(x.phone, 4), 'by', x.cancelled_by, 'note', x.cancel_note, 'once', x.id || ':' || x.kind || ':' || extract(epoch from x.booked_at)::bigint || ':' || extract(epoch from x.slot_at)::bigint)), '[]'::jsonb) from (
    select m.*, l.email, l.name, l.phone, case when m.status = 'cancelled' then 'cancelled' when m.mailed is distinct from extract(epoch from m.slot_at)::bigint::text then 'booked' else 'reminder' end as kind
      from app.lead_meeting m join app.lead l on l.id = m.lead_id
     where l.email is not null and app.email_may_send(l.email, 'transactional') and m.slot_at > now() and (m.status = 'booked' and m.mailed is distinct from extract(epoch from m.slot_at)::bigint::text
         or m.status = 'cancelled' and m.mailed is not null and m.mailed <> 'cancelled'
         or m.status = 'booked' and v_hours > 0 and m.reminded_for is distinct from m.slot_at and m.slot_at - make_interval(hours => v_hours) between m.booked_at and now())
     order by m.slot_at limit 50) x);
end $$;
create function app.call_mail_done(p_id uuid, p_kind text, p_slot timestamptz) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.lead_meeting set mailed = case p_kind when 'booked' then extract(epoch from p_slot)::bigint::text when 'cancelled' then 'cancelled' else mailed end, reminded_for = case when p_kind = 'reminder' then p_slot else reminded_for end where id = p_id $$;

do $$ declare f record; begin
  for f in select oid::regprocedure as sig from pg_proc where pronamespace = 'app'::regnamespace and proname in ('call_when', 'call_slots', 'call_booking_on', 'lead_meeting_token', 'lead_meeting_tell', 'lead_meeting_todo', 'call_page', 'call_book', 'lead_meeting_end', 'call_cancel', 'd_lead_meeting', 's_lead_meetings', 'lead_meeting_follows', 'call_mails', 'call_mail_done') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig); execute format('grant execute on function %s to service_role', f.sig); end loop;
end $$;

update app.schema_marker set version = 283, applied_at = now();
