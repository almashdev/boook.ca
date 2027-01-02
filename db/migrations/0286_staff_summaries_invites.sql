-- 0286_staff_summaries_invites: an evening and a weekly summary for each role beside the morning one, staff meetings, and calendar invites by email for
-- a confirmed stay, a check-in visit and a meeting, with their changes and cancellations (REQ-150). See docs/changes. Tests: db/tests/99_zzzzzzzz_summaries_invites.sql.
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
  ('staff_digest_evening', '{"on": false, "hour": 18}', 'End of day email for staff: on or off, and the hour it goes out (Toronto time). Each person can switch theirs off', false),
  ('staff_digest_weekly', '{"on": false, "weekday": 1, "hour": 8}', 'Weekly email for staff: on or off, the day (1 Monday to 7 Sunday) and the hour. Each person can switch theirs off', false),
  ('calendar_invites', '{"on": false}', 'Calendar invites by email for confirmed stays, check-in visits and staff meetings. Off: no new invite goes out; a change or a cancellation of one already sent still does', false)
on conflict (key) do nothing;
insert into app.admin_email_rule (template, mode, label) values ('staff_evening', 'now', 'Your end of day summary'), ('staff_weekly', 'now', 'Your weekly summary') on conflict (template) do nothing;
insert into app.mail_late (template, hours) values ('staff_evening', 10), ('staff_weekly', 24), ('new_places', 48) on conflict (template) do nothing;

-- ------------------------------------------------------------------ staff meetings
create table app.staff_meeting (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(btrim(title)) between 3 and 100),
  starts_at  timestamptz not null,
  minutes    integer not null default 30 check (minutes between 5 and 600),
  place      text check (char_length(place) <= 300),
  note       text check (char_length(note) <= 1000),
  status     text not null default 'on' check (status in ('on', 'cancelled')),
  created_by uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now()
);
create index staff_meeting_starts on app.staff_meeting (starts_at);
create index staff_meeting_created_by on app.staff_meeting (created_by);
create table app.staff_meeting_person (
  meeting_id uuid not null references app.staff_meeting (id) on delete cascade,
  staff_id   uuid not null references app.staff (id) on delete cascade,
  primary key (meeting_id, staff_id)
);
create index staff_meeting_person_staff on app.staff_meeting_person (staff_id);

create function app.s_meetings(p jsonb) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with who as (select current_setting('app.staff_role', true) as r, current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true' as adm)
  select jsonb_build_object('may_add', w.r <> 'crew', 'invites_on', coalesce((app.setting('calendar_invites') ->> 'on')::boolean, false), 'me', app.me(),
    'people', case when w.r <> 'crew' then (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role) order by s.name), '[]') from app.staff s where s.active and not app.is_agent(s.id)) else '[]' end,
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'starts_at', m.starts_at, 'day', (m.starts_at at time zone 'America/Toronto')::date, 'time', to_char(m.starts_at at time zone 'America/Toronto', 'HH24:MI'), 'minutes', m.minutes, 'place', m.place, 'note', m.note, 'mine', m.created_by = app.me() or w.adm,
        'by', (select name from app.staff where id = m.created_by), 'people', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name), '[]') from app.staff_meeting_person x join app.staff s on s.id = x.staff_id where x.meeting_id = m.id)) order by m.starts_at), '[]')
      from app.staff_meeting m where m.status = 'on' and m.starts_at + make_interval(mins => m.minutes) > now() and (w.adm or m.created_by = app.me() or exists (select from app.staff_meeting_person x where x.meeting_id = m.id and x.staff_id = app.me()))))
  from who w $$;
create function app.d_meeting_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := nullif(p ->> 'id', '')::uuid; m app.staff_meeting; v_at timestamptz; v_min integer; v_people uuid[];
begin
  perform app.need_role('sales', 'guest_support', 'operations', 'finance');
  if char_length(btrim(coalesce(p ->> 'title', ''))) not between 3 and 100 then raise exception 'The meeting needs a name of 3 to 100 letters.'; end if;
  begin v_at := ((p ->> 'day') || ' ' || (p ->> 'time'))::timestamp at time zone 'America/Toronto'; exception when others then raise exception 'Pick the day and the time again.'; end;
  if v_at is null or v_at < now() then raise exception 'Pick a time that is still to come.'; end if;
  v_min := coalesce(nullif(p ->> 'minutes', '')::integer, 30);
  if v_min not between 5 and 600 then raise exception 'A meeting takes 5 to 600 minutes.'; end if;
  if char_length(coalesce(p ->> 'place', '')) > 300 or char_length(coalesce(p ->> 'note', '')) > 1000 then raise exception 'The place or the note is too long.'; end if;
  select array_agg(distinct s.id) into v_people from app.staff s where s.active and not app.is_agent(s.id) and (s.id::text in (select jsonb_array_elements_text(case when jsonb_typeof(p -> 'people') = 'array' then p -> 'people' else '[]' end)) or s.id = app.me() and v is null);
  if coalesce(cardinality(v_people), 0) < 1 then raise exception 'Pick who comes.'; end if;
  if v is null then
    insert into app.staff_meeting (title, starts_at, minutes, place, note, created_by) values (btrim(p ->> 'title'), v_at, v_min, nullif(btrim(p ->> 'place'), ''), nullif(btrim(p ->> 'note'), ''), app.me()) returning id into v;
  else
    select * into m from app.staff_meeting where id = v for update;
    if m.id is null or m.status <> 'on' then raise exception 'That meeting is no longer here.'; end if;
    if m.created_by is distinct from app.me() then perform app.need_role('admin'); end if;
    update app.staff_meeting set title = btrim(p ->> 'title'), starts_at = v_at, minutes = v_min, place = nullif(btrim(p ->> 'place'), ''), note = nullif(btrim(p ->> 'note'), '') where id = v;
    delete from app.staff_meeting_person where meeting_id = v and staff_id <> all (v_people);
  end if;
  insert into app.staff_meeting_person (meeting_id, staff_id) select v, x from unnest(v_people) x on conflict do nothing;
  return jsonb_build_object('id', v);
end $$;
create function app.d_meeting_cancel(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare m app.staff_meeting;
begin
  perform app.need_role('sales', 'guest_support', 'operations', 'finance');
  select * into m from app.staff_meeting where id = (p ->> 'id')::uuid for update;
  if m.id is null or m.status <> 'on' then raise exception 'That meeting is no longer here.'; end if;
  if m.created_by is distinct from app.me() then perform app.need_role('admin'); end if;
  update app.staff_meeting set status = 'cancelled' where id = m.id;
  return jsonb_build_object('id', m.id);
end $$;
select pg_temp.patch_fn('app.staff_day(uuid)'::regprocedure, $o$      union all select 11, 'Supplies to reorder'$o$, $n$      union all select 0, 'Meetings today', '/staff/meetings', array['admin', 'sales', 'guest_support', 'operations', 'finance', 'crew'], m.title || ', ' || to_char(m.starts_at at time zone 'America/Toronto', 'FMHH12:MI am'), '/staff/meetings?on=' || m.id, to_char(m.starts_at, 'YYYYMMDDHH24MI')
        from app.staff_meeting m join app.staff_meeting_person x on x.meeting_id = m.id and x.staff_id = s.id where m.status = 'on' and (m.starts_at at time zone 'America/Toronto')::date = v_day
      union all select 11, 'Supplies to reorder'$n$);

-- ------------------------------------------------------------------ the evening and the week, by role
alter table app.staff_digest_pref add column evening_off boolean not null default false, add column weekly_off boolean not null default false, add column visits_off boolean not null default false, add column evening_on date, add column weekly_on date;

-- Same rules as the morning: only what the role looks after, only parts with something in them, stay numbers and places, never a guest's name or contact.
create function app.staff_round(p_staff uuid, p_kind text, p_now timestamptz default now()) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare s app.staff; d date := (p_now at time zone 'America/Toronto')::date; v_from timestamptz; v_week boolean := p_kind = 'weekly'; v_since text := case when p_kind = 'weekly' then 'in the last 7 days' else 'today' end; v_a date; v_b date; v_soon text; out jsonb := '[]'::jsonb; r record;
begin
  select * into s from app.staff where id = p_staff and active;
  if not found or p_kind not in ('evening', 'weekly') then return out; end if;
  v_from := (case when v_week then d - 7 else d end)::timestamp at time zone 'America/Toronto';
  v_a := case when v_week then d else d + 1 end; v_b := case when v_week then d + 6 else d + 1 end; v_soon := case when v_week then 'in the next 7 days' else 'tomorrow' end;
  for r in
    with rows as (
      select 1 as n, 'Checked in ' || v_since as title, '/staff/now' as url, array['admin', 'guest_support', 'operations'] as who, k.number || ', ' || l.title as line, '/staff/requests/' || k.id as go, to_char(k.checked_in_at, 'YYYYMMDDHH24MI') as ord
        from app.booking k join app.listing l on l.id = k.listing_id where k.checked_in_at >= v_from and k.checked_in_at <= p_now and k.status <> 'cancelled'
      union all select 2, 'Checked out ' || v_since, '/staff/now', array['admin', 'guest_support', 'operations'], k.number || ', ' || l.title, '/staff/requests/' || k.id, to_char(k.checked_out_at, 'YYYYMMDDHH24MI')
        from app.booking k join app.listing l on l.id = k.listing_id where k.checked_out_at >= v_from and k.checked_out_at <= p_now
      union all select 3, 'Turnovers done ' || v_since, '/staff/turnovers', array['admin', 'operations', 'crew'], l.title, '/staff/turnovers/' || t.id, to_char(t.done_at, 'YYYYMMDDHH24MI')
        from app.turnover t join app.listing l on l.id = t.listing_id where t.status = 'done' and t.done_at >= v_from and t.done_at <= p_now and (s.role <> 'crew' or t.done_by = s.id or t.assignee_staff_id = s.id)
      union all select 4, 'Turnovers still to do', '/staff/turnovers', array['admin', 'operations', 'crew'], l.title || ', ready by ' || to_char(t.due_at at time zone 'America/Toronto', 'FMMon FMDD, FMHH12:MI am') || case when t.assignee_staff_id is null then ', nobody yet' else '' end, '/staff/turnovers/' || t.id, to_char(t.due_at, 'YYYYMMDDHH24MI')
        from app.turnover t join app.booking k on k.id = t.booking_id join app.listing l on l.id = t.listing_id where t.status <> 'done' and k.check_out <= d and k.status not in ('cancelled', 'declined') and (s.role <> 'crew' or t.assignee_staff_id = s.id or t.assignee_staff_id is null)
      union all select 5, 'Stays signed ' || v_since, '/staff/requests', array['admin', 'guest_support', 'sales'], k.number || ', ' || l.title || ', ' || app.money(coalesce(k.total_cents, k.estimate_cents)), '/staff/requests/' || k.id, to_char(k.signed_at, 'YYYYMMDDHH24MI')
        from app.booking k join app.listing l on l.id = k.listing_id where k.signed_at >= v_from and k.signed_at <= p_now and k.source <> 'owner' and k.status not in ('cancelled', 'declined')
      union all select 6, 'Requests waiting for an answer', '/staff/unanswered', array['admin', 'guest_support', 'sales'], k.number || ', ' || l.title || ', asked ' || to_char(k.placed_at at time zone 'America/Toronto', 'FMMon FMDD, FMHH12:MI am'), '/staff/requests/' || k.id, to_char(k.placed_at, 'YYYYMMDDHH24MISS')
        from app.booking k join app.listing l on l.id = k.listing_id where k.status = 'requested' and not k.is_placeholder
      union all select 7, 'Leads that came in ' || v_since || ' and are still open', '/staff/leads', array['admin', 'sales'], initcap(replace(x.form, '_', ' ')) || ', ' || replace(x.status, '_', ' ') || case when x.owner_id is null then ', nobody yet' else '' end, '/staff/leads/' || x.id, to_char(x.created_at, 'YYYYMMDDHH24MISS')
        from app.lead x where x.created_at >= v_from and x.created_at <= p_now and x.status in ('new', 'contacted', 'qualified', 'quoted') and (s.role <> 'sales' or s.owner or x.owner_id is null or x.owner_id = s.id)
      union all select 8, 'Payments received ' || v_since, '/staff/money', array['admin', 'finance'], k.number || ': ' || app.money(y.amount_cents), '/staff/requests/' || k.id, to_char(coalesce(y.settled_at, y.created_at), 'YYYYMMDDHH24MISS')
        from app.payment y join app.booking k on k.id = y.booking_id where y.kind = 'stay' and y.status = 'succeeded' and coalesce(y.settled_at, y.created_at) >= v_from and coalesce(y.settled_at, y.created_at) <= p_now
      union all select 9, 'Reviews ' || v_since, '/staff/reviews', array['admin', 'guest_support', 'operations', 'sales'], w.rating || case when w.rating = 1 then ' star, ' else ' stars, ' end || l.title, '/staff/reviews?on=' || w.id, w.rating || to_char(w.created_at, 'YYYYMMDDHH24MISS')
        from app.review w join app.listing l on l.id = w.listing_id where v_week and w.status = 'published' and w.created_at >= v_from and w.created_at <= p_now
      union all select 10, 'Repairs still open', '/staff/maintenance', array['admin', 'operations'], m.title || ', ' || l.title, '/staff/maintenance?on=' || m.id, to_char(m.due_on, 'YYYYMMDD')
        from app.maintenance_item m join app.listing l on l.id = m.listing_id where v_week and m.status not in ('done', 'cancelled')
      union all select 11, 'Tasks past their day', '/staff/tasks', array['admin', 'sales', 'guest_support', 'operations', 'finance'], t.title, coalesce(t.url, '/staff/tasks'), t.priority || to_char(t.due, 'YYYYMMDD')
        from app.todo t where t.done_at is null and t.due <= d and (t.snoozed_until is null or t.snoozed_until < p_now) and (t.assignee_staff_id = s.id or (t.assignee_staff_id is null and (t.role = s.role or s.role = 'admin')))
      union all select 12, 'Arriving ' || v_soon, '/staff/calendar', array['admin', 'guest_support', 'operations'], k.number || ', ' || l.title || case when v_week then ', ' || to_char(k.check_in, 'Dy FMMon FMDD') else '' end, '/staff/requests/' || k.id, to_char(k.check_in, 'YYYYMMDD') || k.number
        from app.booking k join app.listing l on l.id = k.listing_id where k.status = 'confirmed' and k.check_in between v_a and v_b
      union all select 13, 'Leaving ' || v_soon, '/staff/calendar', array['admin', 'guest_support', 'operations', 'crew'], case when s.role = 'crew' then '' else k.number || ', ' end || l.title || case when v_week then ', ' || to_char(k.check_out, 'Dy FMMon FMDD') else '' end, case when s.role = 'crew' then '/staff/turnovers' else '/staff/requests/' || k.id end, to_char(k.check_out, 'YYYYMMDD') || k.number
        from app.booking k join app.listing l on l.id = k.listing_id left join app.turnover t on t.booking_id = k.id where k.status in ('confirmed', 'checked_in') and k.check_out between v_a and v_b and (s.role <> 'crew' or t.assignee_staff_id = s.id or t.assignee_staff_id is null)
      union all select 14, 'Meetings ' || v_soon, '/staff/meetings', array['admin', 'sales', 'guest_support', 'operations', 'finance', 'crew'], m.title || ', ' || to_char(m.starts_at at time zone 'America/Toronto', 'FMMon FMDD, FMHH12:MI am'), '/staff/meetings?on=' || m.id, to_char(m.starts_at, 'YYYYMMDDHH24MI')
        from app.staff_meeting m join app.staff_meeting_person x on x.meeting_id = m.id and x.staff_id = s.id where m.status = 'on' and (m.starts_at at time zone 'America/Toronto')::date between v_a and v_b)
    select n, title, url, count(*)::integer as c, (array_agg(jsonb_build_array(line, go) order by ord))[1:5] as items from rows where s.role = any (who) group by n, title, url order by n
  loop
    out := out || jsonb_build_object('title', r.title, 'url', case when s.role = 'crew' and r.url = '/staff/calendar' then '/staff/turnovers' else r.url end, 'count', r.c, 'items', to_jsonb(r.items));
  end loop;
  return out;
end $$;
-- Whose summaries go out now. Marked before they are queued, so nobody gets two; a round with nothing in it sends nothing.
create function app.staff_rounds_due(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_at timestamp := p_now at time zone 'America/Toronto'; d date := v_at::date; h integer := extract(hour from v_at); e jsonb := coalesce(app.setting('staff_digest_evening'), '{}'); w jsonb := coalesce(app.setting('staff_digest_weekly'), '{}'); k text; s record; v jsonb; out jsonb := '[]'::jsonb;
begin
  foreach k in array array['evening', 'weekly'] loop
    continue when k = 'evening' and (not coalesce((e ->> 'on')::boolean, false) or h < coalesce((e ->> 'hour')::integer, 18));
    continue when k = 'weekly' and (not coalesce((w ->> 'on')::boolean, false) or extract(isodow from v_at) <> coalesce((w ->> 'weekday')::integer, 1) or h < coalesce((w ->> 'hour')::integer, 8));
    for s in select x.* from app.staff x left join app.staff_digest_pref f on f.staff_id = x.id where x.active and not app.is_agent(x.id)
               and case k when 'evening' then not coalesce(f.evening_off, false) and f.evening_on is distinct from d else not coalesce(f.weekly_off, false) and f.weekly_on is distinct from d end order by x.id for update of x skip locked loop
      insert into app.staff_digest_pref (staff_id, evening_on, weekly_on) values (s.id, case k when 'evening' then d end, case k when 'weekly' then d end)
        on conflict (staff_id) do update set evening_on = coalesce(excluded.evening_on, staff_digest_pref.evening_on), weekly_on = coalesce(excluded.weekly_on, staff_digest_pref.weekly_on);
      v := app.staff_round(s.id, k, p_now);
      if jsonb_array_length(v) > 0 then out := out || jsonb_build_object('kind', k, 'staff_id', s.id, 'email', s.email, 'name', s.name, 'day', d, 'parts', v); end if;
    end loop;
  end loop;
  return out;
end $$;
-- the My day page: the three emails and the invites for visits, each with this person's own switch
select pg_temp.patch_fn('app.s_my_day(jsonb)'::regprocedure, $o$jsonb_build_object('parts', app.staff_day(app.me()),$o$, $n$jsonb_build_object('emails', (select jsonb_build_array(
      jsonb_build_object('which', 'evening', 'all_on', coalesce((app.setting('staff_digest_evening') ->> 'on')::boolean, false), 'mine', not coalesce(f.evening_off, false), 'hour', coalesce((app.setting('staff_digest_evening') ->> 'hour')::integer, 18)),
      jsonb_build_object('which', 'weekly', 'all_on', coalesce((app.setting('staff_digest_weekly') ->> 'on')::boolean, false), 'mine', not coalesce(f.weekly_off, false), 'hour', coalesce((app.setting('staff_digest_weekly') ->> 'hour')::integer, 8), 'weekday', coalesce((app.setting('staff_digest_weekly') ->> 'weekday')::integer, 1)))
      || case when current_setting('app.staff_role', true) = 'operations' then jsonb_build_array(jsonb_build_object('which', 'visits', 'all_on', coalesce((app.setting('calendar_invites') ->> 'on')::boolean, false), 'mine', not coalesce(f.visits_off, false))) else '[]' end
      from (select 1) one left join app.staff_digest_pref f on f.staff_id = app.me()),
    'parts', app.staff_day(app.me()),$n$);
select pg_temp.patch_fn('app.d_my_day_email(jsonb)'::regprocedure, $o$begin
$o$, $n$declare v_off boolean := not coalesce((p ->> 'on')::boolean, true); v_which text := coalesce(nullif(p ->> 'which', ''), 'morning');
begin
  if v_which not in ('morning', 'evening', 'weekly', 'visits') then raise exception 'That email is not known.'; end if;
  if v_which <> 'morning' then
    insert into app.staff_digest_pref (staff_id) values (app.me()) on conflict do nothing;
    update app.staff_digest_pref set evening_off = case v_which when 'evening' then v_off else evening_off end, weekly_off = case v_which when 'weekly' then v_off else weekly_off end, visits_off = case v_which when 'visits' then v_off else visits_off end where staff_id = app.me();
    return jsonb_build_object('on', not v_off);
  end if;
$n$);

-- ------------------------------------------------------------------ calendar invites
-- One row for each person an event was sent to: what their calendar shows now. The minute job compares it with the event and sends the difference, so a
-- change is never missed, whichever screen made it.
create table app.calendar_invite (
  id         uuid primary key default gen_random_uuid(),
  token      text not null unique check (token ~ '^[a-f0-9]{64}$'),
  kind       text not null check (kind in ('stay', 'visit', 'meeting')),
  ref_id     uuid not null,
  to_address text not null check (to_address = lower(btrim(to_address))),
  to_name    text,
  is_staff   boolean not null,
  uid        text not null,
  sequence   integer not null default 0 check (sequence >= 0),
  method     text not null check (method in ('REQUEST', 'CANCEL')),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null check (ends_at > starts_at),
  summary    text not null,
  place      text not null default '',
  note       text not null default '',
  path       text not null,
  sent_at    timestamptz not null default now(),
  unique (kind, ref_id, to_address)
);
create index calendar_invite_open on app.calendar_invite (ends_at) where method = 'REQUEST';
alter table app.notification_outbox add column attachments jsonb check (jsonb_typeof(attachments) = 'array');
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$'template', o.template)$o$, $n$'template', o.template, 'attachments', o.attachments)$n$);

-- What should stand in people's calendars. `fresh`: a person who has no invite yet may still get one. The address and the door code are never in it: a
-- calendar is often shared. A stay that was checked out early or a visit that is done keeps its entry.
create function app.calendar_wanted(p_now timestamptz default now()) returns table (kind text, ref_id uuid, uid text, to_address text, to_name text, is_staff boolean, starts_at timestamptz, ends_at timestamptz, summary text, place text, note text, path text, fresh boolean)
language sql stable security definer set search_path = app, pg_temp as $$
  -- one entry for an address: somebody on the team who is the guest too gets the guest's
  select distinct on (w.kind, w.ref_id, w.to_address) * from (
    select 'stay', k.id, 'stay-' || k.number || '@boook.ca', lower(btrim(c.email)), c.name, false,
           (k.check_in + app.stay_time(k, true)::time) at time zone 'America/Toronto' as s, (k.check_out + app.stay_time(k, false)::time) at time zone 'America/Toronto' as e,
           'BOOOK stay: ' || l.title, l.location_label, 'Stay ' || k.number || '. The address and how to get in are on your stay page before check-in.', '/account/stays/' || k.number, k.status = 'confirmed' and k.check_in >= (p_now at time zone 'America/Toronto')::date
      from app.booking k join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id
     where k.status in ('confirmed', 'checked_in', 'checked_out', 'completed') and k.source <> 'owner' and not k.is_placeholder and k.check_out >= (p_now at time zone 'America/Toronto')::date and c.deleted_at is null and c.email is not null
    union all
    select 'visit', v.id, 'visit-' || v.id || '@boook.ca', a.email, a.name, a.staff, v.slot_at, v.slot_at + make_interval(mins => (select slot_minutes from app.checkin_setting)),
           'BOOOK check-in visit: ' || l.title, l.location_label, case when a.staff then 'Stay ' || k.number || '.' else 'Our team looks in to check all is well. To change the time, open your stay page.' end, case when a.staff then '/staff/checkins/' || v.id else '/account/stays/' || k.number end, v.status = 'booked'
      from app.checkin_visit v join app.booking k on k.id = v.booking_id join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id
      cross join lateral (select lower(btrim(c.email)) as email, c.name, false as staff where c.deleted_at is null and c.email is not null
                          union all select lower(s.email), s.name, true from app.staff s left join app.staff_digest_pref f on f.staff_id = s.id where s.active and s.role = 'operations' and not app.is_agent(s.id) and not coalesce(f.visits_off, false)) a
     where v.status in ('booked', 'done') and v.slot_at is not null
    union all
    select 'meeting', m.id, 'meeting-' || m.id || '@boook.ca', lower(s.email), s.name, true, m.starts_at, m.starts_at + make_interval(mins => m.minutes), m.title, coalesce(m.place, ''), coalesce(m.note, ''), '/staff/meetings?on=' || m.id, true
      from app.staff_meeting m join app.staff_meeting_person x on x.meeting_id = m.id join app.staff s on s.id = x.staff_id where m.status = 'on' and s.active
  ) w (kind, ref_id, uid, to_address, to_name, is_staff, starts_at, ends_at, summary, place, note, path, fresh) where w.ends_at > p_now and w.ends_at > w.starts_at
   order by w.kind, w.ref_id, w.to_address, w.is_staff, w.path, w.note, w.to_name $$;
-- what has to be sent now: a first invite (only while the switch is on), a change, a cancellation. Writes nothing.
create function app.calendar_due(p_limit integer default 30, p_now timestamptz default now()) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with w as materialized (select * from app.calendar_wanted(p_now)),
  d as (
    select jsonb_build_object('token', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'sequence', 0, 'method', 'REQUEST') || (to_jsonb(w) - 'fresh') as j
      from w where w.fresh and w.starts_at > p_now and coalesce((app.setting('calendar_invites') ->> 'on')::boolean, false) and app.email_may_send(w.to_address, 'transactional')
        and not exists (select from app.calendar_invite i where i.kind = w.kind and i.ref_id = w.ref_id and i.to_address = w.to_address)
    union all
    select jsonb_build_object('token', i.token, 'sequence', i.sequence + 1, 'method', 'REQUEST') || (to_jsonb(w) - 'fresh')
      from w join app.calendar_invite i on i.kind = w.kind and i.ref_id = w.ref_id and i.to_address = w.to_address
     where (i.method = 'CANCEL' and w.fresh and w.starts_at > p_now and coalesce((app.setting('calendar_invites') ->> 'on')::boolean, false)) or (i.method = 'REQUEST' and (i.starts_at, i.ends_at, i.summary, i.place, i.note) is distinct from (w.starts_at, w.ends_at, w.summary, w.place, w.note))
    union all
    select to_jsonb(i) - 'id' - 'sent_at' || jsonb_build_object('sequence', i.sequence + 1, 'method', 'CANCEL')
      from app.calendar_invite i where i.method = 'REQUEST' and i.ends_at > p_now and not exists (select from w where w.kind = i.kind and w.ref_id = i.ref_id and w.to_address = i.to_address)
        and not exists (select from app.booking k where i.kind = 'stay' and k.id = i.ref_id and k.status in ('checked_out', 'completed')))
  select coalesce(jsonb_agg(j), '[]') from (select j from d order by j ->> 'starts_at' limit p_limit) x $$;
-- The email with its file goes in the outbox and the row says so, in one step. False: somebody else sent this version already.
create function app.calendar_sent(p jsonb, p_subject text, p_html text, p_text text, p_files jsonb) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid; v_staff boolean := (p ->> 'is_staff')::boolean;
begin
  insert into app.calendar_invite as i (token, kind, ref_id, to_address, to_name, is_staff, uid, sequence, method, starts_at, ends_at, summary, place, note, path)
  values (p ->> 'token', p ->> 'kind', (p ->> 'ref_id')::uuid, p ->> 'to_address', p ->> 'to_name', v_staff, p ->> 'uid', (p ->> 'sequence')::integer, p ->> 'method', (p ->> 'starts_at')::timestamptz, (p ->> 'ends_at')::timestamptz, p ->> 'summary', p ->> 'place', p ->> 'note', p ->> 'path')
  on conflict (kind, ref_id, to_address) do update set to_name = excluded.to_name, sequence = excluded.sequence, method = excluded.method, starts_at = excluded.starts_at, ends_at = excluded.ends_at, summary = excluded.summary, place = excluded.place, note = excluded.note, sent_at = now()
    where i.sequence = excluded.sequence - 1 returning id into v;
  if v is null then return false; end if;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, template, dedupe_key, attachments)
  values (p ->> 'to_address', p_subject, p_html, p_text, case when v_staff then 'staff' else 'transactional' end, case when v_staff then 'staff_calendar_invite' else 'calendar_invite' end, 'calendar:' || v || ':' || (p ->> 'sequence'), p_files);
  return true;
end $$;
-- the same event behind the link in the email, for a mail app that does not read the file
create function app.calendar_file(p_token text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$ select to_jsonb(i) - 'id' from app.calendar_invite i where i.token = p_token $$;
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$  delete from app.campaign_send where email = lower(btrim(v_email));$o$, $n$  delete from app.campaign_send where email = lower(btrim(v_email));
  delete from app.calendar_invite where to_address = lower(btrim(v_email)) and not is_staff;$n$);

-- ------------------------------------------------------------------ what goes out by itself: each with its switch and how many people it is for
create function app.s_send_switches(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('admin');
  return (select jsonb_agg(jsonb_build_object('key', k.key, 'on', coalesce((app.setting(k.key) ->> 'on')::boolean, false), 'people', k.people, 'more', k.more) order by k.n) from (
    select 1 as n, 'marketing_sends' as key, (select count(*) from app.marketing_people('everyone')) as people, 0 as more
    union all select 2, 'new_places_digest', (select count(*) from app.marketing_people('subscribers')), (select count(*)::integer from app.new_places())
    union all select 3, 'staff_digest_evening', (select count(*) from app.staff s left join app.staff_digest_pref f on f.staff_id = s.id where s.active and not app.is_agent(s.id) and not coalesce(f.evening_off, false)), 0
    union all select 4, 'staff_digest_weekly', (select count(*) from app.staff s left join app.staff_digest_pref f on f.staff_id = s.id where s.active and not app.is_agent(s.id) and not coalesce(f.weekly_off, false)), 0
    union all select 5, 'calendar_invites', (select count(distinct w.to_address) from app.calendar_wanted() w where w.fresh and w.starts_at > now() and not exists (select from app.calendar_invite i where i.kind = w.kind and i.ref_id = w.ref_id and i.to_address = w.to_address)), 0) k);
end $$;
create function app.d_send_switch(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('admin');
  if app.is_agent(app.me()) then raise exception 'Only a person switches emails on or off.' using errcode = '42501'; end if;
  if coalesce(p ->> 'key', '') not in ('marketing_sends', 'new_places_digest', 'staff_digest_evening', 'staff_digest_weekly', 'calendar_invites') or p ->> 'on' is null then raise exception 'That switch is not known.'; end if;
  if p ->> 'key' in ('marketing_sends', 'new_places_digest') and (p ->> 'on')::boolean and app.marketing_block() is not null then raise exception '%', app.marketing_block(); end if;
  update app.setting set value = value || jsonb_build_object('on', (p ->> 'on')::boolean), updated_at = now(), updated_by = app.me() where key = p ->> 'key';
  return jsonb_build_object('key', p ->> 'key', 'on', (p ->> 'on')::boolean);
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'admin_do:campaign_stop' then return app.d_campaign_stop(p);$o$, $n$    when 'admin_do:campaign_stop' then return app.d_campaign_stop(p);
    when 'staff_read:send_switches' then return app.s_send_switches(p);
    when 'admin_do:send_switch' then return app.d_send_switch(p);
    when 'staff_read:meetings' then return app.s_meetings(p);
    when 'staff_do:meeting_save' then return app.d_meeting_save(p);
    when 'staff_do:meeting_cancel' then return app.d_meeting_cancel(p);$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'my_day', 'my_day_email',$o$, $n$'my_day', 'my_day_email', 'meetings',$n$);

do $$ declare t text; f regprocedure; begin
  foreach t in array array['staff_meeting', 'staff_meeting_person', 'calendar_invite'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on app.%I to service_role', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('s_meetings', 'd_meeting_save', 'd_meeting_cancel', 'staff_round', 'staff_rounds_due', 'calendar_wanted', 'calendar_due', 'calendar_sent', 'calendar_file', 's_send_switches', 'd_send_switch') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 286, applied_at = now();
