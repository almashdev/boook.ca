-- 0055: monthly check-in visits for long stays and the owner step pipeline (round 4).
-- From CarmaCars 4000 to 4002 (check-ins) and 4510 to 4513 (the owner pipeline), through the kit templates
-- sql/checkins.sql.tmpl and sql/steps.sql.tmpl (kit 0.1.8, copied below unchanged), then wired for BOOOK:
--   check-ins  a stay of 28 nights or more (confirmed or checked in) gets a visit about every 30 days: the guest is asked,
--              never required and never charged, to pick a time on their stay page; Operations (or the crew) visit with
--              the property checklist and at least four photos; damage found opens a repair for Operations. Notices to
--              the guest in BOOOK branding (reminder, one follow-up, booked), a To do for Operations on the day.
--   owners     one pipeline per owner's property: the property details, photos, the management agreement sent (Sales)
--              and signed (owner), sent for review (owner), checked and published (Operations). The owner is told
--              when it is their turn (BOOOK branded notice, Your property), staff get a To do on theirs, a stage that
--              waits longer than the stall days alerts the Admins and Sales, and the owner hears when the place is live.
--              Sales and Operations see the board; Sales nudge (once a day); an Admin marks a stage done or not needed.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- ================================================================== kit sql/checkins.sql.tmpl
-- Monthly check-in visits for long rentals (kit checkins; reference platform release 50, 4000 to 4002). A guest or renter
-- on a long rental (min_nights, 28 by default) is asked, never required and never charged, to let the team look in about
-- once a month: the condition, damage, and whether maintenance is due. What the kit keeps:
--   app.checkin_setting   one row: on by default, min_nights, interval_days (30), lead_days (5: the reminder and the window
--                         either side of the due day), slot_minutes, day_start and day_end (Toronto hours), slot_capacity,
--                         photo_min, the checklist items (wording an Admin may change) and the place words
--   app.checkin_visit     one row a visit: the booking (the business's own id), its number in the stay, the due day, status
--                         (due, booked, done, skipped, cancelled), the picked time and who picked it, the checklist answers,
--                         the photos (storage keys built by the server), damage found, notes, who did it
-- Functions (the server role alone; each business calls them through its own door and sends the notices in its brand):
--   app.checkin_plan(booking, start, end, on)  the visits of a stay: one every interval_days from the start, while it ends
--                                              at least 2 days later; a changed stay cancels what no longer fits
--   app.checkin_slots(visit)                   the free times in the visit's window
--   app.checkin_book(visit, at, by)            a time is picked (by 'guest' or 'staff')
--   app.checkin_complete(visit, staff, p)      the checklist (every item answered, photo_min photos)
--   app.checkin_skip(visit, staff, reason)     not needed this month
--   app.checkin_sweep()                        reminders (lead_days ahead), one follow-up on the due day, today's list;
--                                              returns the notices to send, each once
--   app.checkin_queue()                        staff: booked, due, overdue, and done in the last 30 days
--   app.checkin_read(booking)                  a stay's visits and the free times of the next one
create table app.checkin_setting (
  id            boolean primary key default true check (id),
  enabled       boolean not null default true,
  min_nights    int not null default 28 check (min_nights between 7 and 365),
  interval_days int not null default 30 check (interval_days between 7 and 120),
  lead_days     int not null default 5 check (lead_days between 1 and 30),
  slot_minutes  int not null default 30 check (slot_minutes in (15, 20, 30, 45, 60)),
  day_start     int not null default 10 check (day_start between 6 and 20),
  day_end       int not null default 18 check (day_end between 8 and 22 and day_end > day_start),
  slot_capacity int not null default 2 check (slot_capacity between 1 and 10),
  photo_min     int not null default 4 check (photo_min between 0 and 12),
  checklist     text[] not null default array['General condition is good', 'No new damage', 'Nothing needs maintenance'] check (cardinality(checklist) between 1 and 20),
  place_text    text not null default 'At the place of the rental' check (char_length(place_text) between 3 and 200),
  updated_at    timestamptz not null default now()
);
insert into app.checkin_setting default values;

create table app.checkin_visit (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null,
  seq           int not null check (seq >= 1),
  due_on        date not null,
  status        text not null default 'due' check (status in ('due', 'booked', 'done', 'skipped', 'cancelled')),
  slot_at       timestamptz,
  picked_by     text check (picked_by in ('guest', 'staff')),
  reminded_at   timestamptz,
  followup_at   timestamptz,
  today_at      timestamptz,
  checklist     jsonb check (checklist is null or jsonb_typeof(checklist) = 'object'),
  photos        text[] not null default '{}' check (cardinality(photos) <= 20),
  damage_found  boolean,
  notes         text check (char_length(notes) <= 2000),
  done_at       timestamptz,
  done_by       uuid,
  closed_reason text check (char_length(closed_reason) <= 200),
  created_at    timestamptz not null default now(),
  unique (booking_id, seq),
  check (status <> 'booked' or slot_at is not null),
  check (status <> 'done' or done_at is not null)
);
create index checkin_visit_status_idx on app.checkin_visit (status, due_on);
create index checkin_visit_slot_idx on app.checkin_visit (slot_at) where status = 'booked';
create index checkin_visit_done_by_idx on app.checkin_visit (done_by);
alter table app.checkin_setting enable row level security;
alter table app.checkin_visit enable row level security;
revoke all on app.checkin_setting, app.checkin_visit from public, anon, authenticated;

create function app._checkin_window(v app.checkin_visit, s app.checkin_setting) returns tstzrange
language sql stable set search_path = pg_catalog, pg_temp as $$
  select tstzrange(((v.due_on - s.lead_days)::timestamp) at time zone 'America/Toronto', ((v.due_on + s.lead_days + 1)::timestamp) at time zone 'America/Toronto')
$$;

create function app.checkin_plan(p_booking uuid, p_start timestamptz, p_end timestamptz, p_on boolean default true) returns int
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.checkin_setting; d date; k int := 0; v_start date := (p_start at time zone 'America/Toronto')::date; v_end date := (p_end at time zone 'America/Toronto')::date;
begin
  select * into s from app.checkin_setting;
  if not p_on or not s.enabled or v_end - v_start < s.min_nights then
    update app.checkin_visit set status = 'cancelled', closed_reason = 'The stay is not a long one any more' where booking_id = p_booking and status in ('due', 'booked');
    return 0;
  end if;
  loop
    k := k + 1;
    d := v_start + k * s.interval_days;
    exit when d > v_end - 2 or k > 24;
    insert into app.checkin_visit (booking_id, seq, due_on) values (p_booking, k, d)
    on conflict (booking_id, seq) do update set due_on = excluded.due_on, status = case when app.checkin_visit.status = 'cancelled' then 'due' else app.checkin_visit.status end,
      closed_reason = case when app.checkin_visit.status = 'cancelled' then null else app.checkin_visit.closed_reason end
      where app.checkin_visit.status in ('due', 'cancelled');
  end loop;
  update app.checkin_visit set status = 'cancelled', slot_at = null, closed_reason = 'The stay ends before this visit' where booking_id = p_booking and seq >= k and status in ('due', 'booked');
  return (select count(*) from app.checkin_visit where booking_id = p_booking and status in ('due', 'booked'))::int;
end $$;

create function app.checkin_slots(p_visit uuid) returns timestamptz[]
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare s app.checkin_setting; v app.checkin_visit; w tstzrange; d date; t timestamptz; v_out timestamptz[] := '{}';
begin
  select * into s from app.checkin_setting;
  select * into v from app.checkin_visit where id = p_visit;
  if v.id is null or v.status not in ('due', 'booked') then return v_out; end if;
  w := app._checkin_window(v, s);
  for d in select generate_series(greatest(v.due_on - s.lead_days, (now() at time zone 'America/Toronto')::date), v.due_on + s.lead_days, interval '1 day')::date loop
    for t in select generate_series(((d + make_time(s.day_start, 0, 0))::timestamp) at time zone 'America/Toronto',
                                    ((d + make_time(s.day_end, 0, 0))::timestamp) at time zone 'America/Toronto' - make_interval(mins => s.slot_minutes),
                                    make_interval(mins => s.slot_minutes)) loop
      if t > now() + interval '2 hours' and t <@ w
         and (select count(*) from app.checkin_visit x where x.status = 'booked' and x.slot_at = t and x.id <> v.id) < s.slot_capacity then
        v_out := v_out || t;
      end if;
    end loop;
  end loop;
  return v_out;
end $$;

create function app.checkin_book(p_visit uuid, p_at timestamptz, p_by text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v app.checkin_visit;
begin
  if p_by not in ('guest', 'staff') then raise exception 'Not a known person.' using errcode = '22023'; end if;
  select * into v from app.checkin_visit where id = p_visit for update;
  if v.id is null or v.status not in ('due', 'booked') then raise exception 'This check-in is not open.' using errcode = 'P0002'; end if;
  if not (p_at = any (app.checkin_slots(p_visit))) then raise exception 'That time is not free. Pick another.' using errcode = '22023'; end if;
  update app.checkin_visit set status = 'booked', slot_at = p_at, picked_by = p_by, today_at = null where id = p_visit returning * into v;
  return to_jsonb(v);
end $$;

create function app.checkin_complete(p_visit uuid, p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.checkin_setting; v app.checkin_visit; v_photos text[]; i text;
begin
  select * into s from app.checkin_setting;
  select * into v from app.checkin_visit where id = p_visit for update;
  if v.id is null or v.status not in ('due', 'booked') then raise exception 'This check-in is not open.' using errcode = 'P0002'; end if;
  if jsonb_typeof(p -> 'checklist') is distinct from 'object' then raise exception 'Answer every checklist item.' using errcode = '22023'; end if;
  foreach i in array s.checklist loop
    if jsonb_typeof(p -> 'checklist' -> i) is distinct from 'boolean' then raise exception 'Answer every checklist item: %', i using errcode = '22023'; end if;
  end loop;
  select coalesce(array_agg(x), '{}') into v_photos from jsonb_array_elements_text(coalesce(p -> 'photos', '[]')) x;
  if cardinality(v_photos) < s.photo_min then raise exception 'Add at least % photos.', s.photo_min using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_photos) x where x !~ '^[a-z0-9][a-z0-9/_.-]{5,200}$' or x like '%..%') then raise exception 'A photo was not uploaded here.' using errcode = '22023'; end if;
  update app.checkin_visit set status = 'done', done_at = now(), done_by = p_staff, checklist = p -> 'checklist', photos = v_photos,
    damage_found = coalesce((p ->> 'damage_found')::boolean, false), notes = nullif(btrim(coalesce(p ->> 'notes', '')), '') where id = p_visit returning * into v;
  return to_jsonb(v);
end $$;

create function app.checkin_skip(p_visit uuid, p_staff uuid, p_reason text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say why it is skipped.' using errcode = '22023'; end if;
  update app.checkin_visit set status = 'skipped', closed_reason = btrim(p_reason), done_by = p_staff where id = p_visit and status in ('due', 'booked');
  if not found then raise exception 'This check-in is not open.' using errcode = 'P0002'; end if;
end $$;

-- The notices due now, each returned once: reminder (lead_days before, no time picked), followup (the due day, still no
-- time), today (a booked visit today, for staff). The business sends them in its brand.
create function app.checkin_sweep() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.checkin_setting; v_today date := (now() at time zone 'America/Toronto')::date; v_out jsonb := '[]'; r app.checkin_visit;
begin
  select * into s from app.checkin_setting;
  if not s.enabled then return v_out; end if;
  for r in update app.checkin_visit set reminded_at = now() where status = 'due' and reminded_at is null and due_on - s.lead_days <= v_today and due_on >= v_today returning * loop
    v_out := v_out || jsonb_build_object('kind', 'reminder', 'visit', r.id, 'booking', r.booking_id, 'due_on', r.due_on);
  end loop;
  for r in update app.checkin_visit set followup_at = now() where status = 'due' and followup_at is null and reminded_at is not null and due_on <= v_today and due_on + s.lead_days >= v_today returning * loop
    v_out := v_out || jsonb_build_object('kind', 'followup', 'visit', r.id, 'booking', r.booking_id, 'due_on', r.due_on);
  end loop;
  for r in update app.checkin_visit set today_at = now() where status = 'booked' and today_at is null and (slot_at at time zone 'America/Toronto')::date = v_today returning * loop
    v_out := v_out || jsonb_build_object('kind', 'today', 'visit', r.id, 'booking', r.booking_id, 'slot_at', r.slot_at);
  end loop;
  return v_out;
end $$;

create function app.checkin_queue() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('settings', (select to_jsonb(s) from app.checkin_setting s),
    'visits', coalesce((select jsonb_agg(to_jsonb(v) || jsonb_build_object('bucket',
        case when v.status = 'done' then 'done' when v.status = 'booked' then 'booked'
             when v.due_on + (select lead_days from app.checkin_setting) < (now() at time zone 'America/Toronto')::date then 'overdue' else 'due' end)
        order by coalesce(v.slot_at, v.due_on::timestamptz))
      from app.checkin_visit v
     where v.status in ('due', 'booked') and v.due_on - (select lead_days from app.checkin_setting) <= (now() at time zone 'America/Toronto')::date + 7
        or (v.status = 'done' and v.done_at > now() - interval '30 days')), '[]'))
$$;

create function app.checkin_read(p_booking uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('settings', (select jsonb_build_object('enabled', s.enabled, 'interval_days', s.interval_days, 'checklist', s.checklist, 'photo_min', s.photo_min, 'place_text', s.place_text) from app.checkin_setting s),
    'visits', coalesce((select jsonb_agg(to_jsonb(v) order by v.seq) from app.checkin_visit v where v.booking_id = p_booking), '[]'),
    'next', (select to_jsonb(v) || jsonb_build_object('slots', to_jsonb(app.checkin_slots(v.id))) from app.checkin_visit v
              where v.booking_id = p_booking and v.status in ('due', 'booked') order by v.seq limit 1))
$$;

create function app.checkin_settings_save(p jsonb) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.checkin_setting set
    enabled = coalesce((p ->> 'enabled')::boolean, enabled), min_nights = coalesce((p ->> 'min_nights')::int, min_nights),
    interval_days = coalesce((p ->> 'interval_days')::int, interval_days), lead_days = coalesce((p ->> 'lead_days')::int, lead_days),
    slot_minutes = coalesce((p ->> 'slot_minutes')::int, slot_minutes), day_start = coalesce((p ->> 'day_start')::int, day_start),
    day_end = coalesce((p ->> 'day_end')::int, day_end), slot_capacity = coalesce((p ->> 'slot_capacity')::int, slot_capacity),
    photo_min = coalesce((p ->> 'photo_min')::int, photo_min), place_text = coalesce(nullif(btrim(p ->> 'place_text'), ''), place_text),
    checklist = coalesce((select array_agg(btrim(x)) from jsonb_array_elements_text(p -> 'checklist') x where btrim(x) <> ''), checklist), updated_at = now()
  where id;
end $$;

revoke all on function app._checkin_window(app.checkin_visit, app.checkin_setting), app.checkin_plan(uuid, timestamptz, timestamptz, boolean), app.checkin_slots(uuid),
  app.checkin_book(uuid, timestamptz, text), app.checkin_complete(uuid, uuid, jsonb), app.checkin_skip(uuid, uuid, text), app.checkin_sweep(), app.checkin_queue(),
  app.checkin_read(uuid), app.checkin_settings_save(jsonb) from public, anon, authenticated;
grant execute on function app._checkin_window(app.checkin_visit, app.checkin_setting), app.checkin_plan(uuid, timestamptz, timestamptz, boolean), app.checkin_slots(uuid), app.checkin_book(uuid, timestamptz, text),
  app.checkin_complete(uuid, uuid, jsonb), app.checkin_skip(uuid, uuid, text), app.checkin_sweep(), app.checkin_queue(), app.checkin_read(uuid), app.checkin_settings_save(jsonb) to service_role;
grant select, insert, update, delete on app.checkin_setting, app.checkin_visit to service_role;

-- ================================================================== kit sql/steps.sql.tmpl
-- The owner or supplier step pipeline (kit steps; reference platform release 50, 4510 to 4513): onboarding as one
-- guided pipeline per subject (a property, a listing, a supplier), with one next action for the right person, nudges,
-- stall alerts and an Admin override. Built for marketplaces with owners or listers.
--   app.step_flow      one row a pipeline: its title, on, the days a stage may wait before it stalls (3)
--   app.step_def       the stages of a flow in order, with who acts (owner, sales, ops, admin), the action in the owner's
--                      and in staff's words, what to bring, where, the expected time and the call script (wording an Admin
--                      may change: a table, not code)
--   app.step_pipeline  one row a subject: its owner, the stage and since when, who was told, nudges, stalled
--   app.step_override  an Admin marks a stage done or not needed (or takes that back), with a note; audited by the business
-- The business answers what is true with its own function, defined after this template:
--   app.step_facts(flow text, subject uuid) returns jsonb
--     {"owner_id": uuid, "name": "the subject's name", "owner_name": "...", "codes": {"<code>": {"done": bool, "needed": bool,
--      "items": [{"label": "...", "done": bool}], "href": "/where/to/act"}}}
--   app.step_subjects(flow text) returns setof uuid      the subjects in the pipeline now
-- Functions (the server role alone, through the business's door):
--   app.step_track(flow, subject)        every stage done, current, later or not needed; the current one's actor, action,
--                                        blockers (its items not done) and days in stage
--   app.step_sweep()                     every flow: the pipeline rows kept current; returns the notices to send, each
--                                        once: your_turn (the owner), staff_turn (a To do for sales, ops or an Admin),
--                                        stalled (the Admins, after stall_days), listed (every stage done)
--   app.step_board(flow)                 every subject by stage, days in stage, the next action and whose it is
--   app.step_nudge(flow, subject, by)    a nudge was sent (the business sends it); counted
--   app.step_override_set(flow, subject, code, status, note, by)
create table app.step_flow (
  flow        text primary key check (flow ~ '^[a-z][a-z_]{2,30}$'),
  title       text not null check (char_length(title) between 3 and 80),
  enabled     boolean not null default true,
  stall_days  int not null default 3 check (stall_days between 1 and 60),
  updated_at  timestamptz not null default now()
);
create table app.step_def (
  flow          text not null references app.step_flow on delete cascade,
  code          text not null check (code ~ '^[a-z][a-z_]{1,30}$'),
  label         text not null check (char_length(label) between 3 and 80),
  sort          int not null,
  actor         text not null check (actor in ('owner', 'sales', 'ops', 'admin')),
  owner_action  text not null check (char_length(owner_action) between 3 and 300),
  staff_action  text not null check (char_length(staff_action) between 3 and 300),
  bring         text check (char_length(bring) <= 300),
  where_text    text check (char_length(where_text) <= 300),
  expected      text not null check (char_length(expected) between 3 and 80),
  call_script   text not null check (char_length(call_script) between 10 and 600),
  updated_at    timestamptz not null default now(),
  primary key (flow, code),
  unique (flow, sort)
);
create table app.step_pipeline (
  flow           text not null references app.step_flow on delete cascade,
  subject_id     uuid not null,
  owner_id       uuid,
  stage          text,
  actor          text check (actor in ('owner', 'sales', 'ops', 'admin')),
  since          timestamptz not null default now(),
  told_stage     text,
  stalled_stage  text,
  nudges         int not null default 0,
  last_nudge_at  timestamptz,
  done_at        timestamptz,
  updated_at     timestamptz not null default now(),
  primary key (flow, subject_id)
);
create index step_pipeline_owner_idx on app.step_pipeline (owner_id);
create index step_pipeline_stage_idx on app.step_pipeline (flow, stage, since);
create table app.step_override (
  flow        text not null,
  subject_id  uuid not null,
  code        text not null,
  status      text not null check (status in ('done', 'not_needed')),
  note        text not null check (char_length(btrim(note)) between 3 and 300),
  by_staff    uuid,
  at          timestamptz not null default now(),
  primary key (flow, subject_id, code),
  foreign key (flow, code) references app.step_def on delete cascade
);
create index step_override_code_idx on app.step_override (flow, code);
create index step_override_by_idx on app.step_override (by_staff);
alter table app.step_flow enable row level security;
alter table app.step_def enable row level security;
alter table app.step_pipeline enable row level security;
alter table app.step_override enable row level security;
revoke all on app.step_flow, app.step_def, app.step_pipeline, app.step_override from public, anon, authenticated;

set local check_function_bodies = off;

create function app.step_track(p_flow text, p_subject uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare f app.step_flow; fx jsonb; d app.step_def; o app.step_override; c jsonb; st text; cur app.step_def; stages jsonb := '[]'; n_done int := 0; n_all int := 0; p app.step_pipeline;
  v_items jsonb; v_block jsonb;
begin
  select * into f from app.step_flow where flow = p_flow;
  if f.flow is null then raise exception 'No such pipeline.' using errcode = 'P0002'; end if;
  fx := app.step_facts(p_flow, p_subject);
  if fx is null then raise exception 'No such subject.' using errcode = 'P0002'; end if;
  select * into p from app.step_pipeline where flow = p_flow and subject_id = p_subject;
  for d in select * from app.step_def where flow = p_flow order by sort loop
    c := coalesce(fx -> 'codes' -> d.code, '{}');
    select * into o from app.step_override where flow = p_flow and subject_id = p_subject and code = d.code;
    v_items := coalesce(c -> 'items', '[]');
    st := case when o.status = 'not_needed' or (o.status is null and (c ->> 'needed')::boolean is false) then 'not_needed'
               when o.status = 'done' or coalesce((c ->> 'done')::boolean, false) then 'done'
               when cur.code is null then 'current' else 'todo' end;
    if st = 'current' then cur := d; end if;
    if st <> 'not_needed' then n_all := n_all + 1; end if;
    if st = 'done' then n_done := n_done + 1; end if;
    select coalesce(jsonb_agg(i ->> 'label'), '[]') into v_block from jsonb_array_elements(v_items) i where st = 'current' and not coalesce((i ->> 'done')::boolean, false);
    stages := stages || jsonb_build_object('code', d.code, 'label', d.label, 'state', st, 'actor', d.actor, 'owner_action', d.owner_action, 'staff_action', d.staff_action,
      'bring', d.bring, 'where', d.where_text, 'expected', d.expected, 'call_script', d.call_script, 'items', v_items, 'href', c ->> 'href', 'blockers', v_block,
      'override', case when o.status is not null then jsonb_build_object('status', o.status, 'note', o.note, 'at', o.at) end);
  end loop;
  return jsonb_build_object('flow', p_flow, 'title', f.title, 'subject_id', p_subject, 'name', fx ->> 'name', 'owner_id', fx ->> 'owner_id', 'owner_name', fx ->> 'owner_name',
    'stages', stages, 'stage', cur.code, 'actor', cur.actor, 'done', n_done, 'total', n_all, 'stall_days', f.stall_days,
    'since', coalesce(case when p.stage is not distinct from cur.code then p.since end, now()),
    'days_in_stage', coalesce(case when p.stage is not distinct from cur.code then floor(extract(epoch from now() - p.since) / 86400)::int end, 0),
    'nudges', coalesce(p.nudges, 0), 'last_nudge_at', p.last_nudge_at);
end $$;

create function app.step_sweep() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f app.step_flow; s uuid; t jsonb; p app.step_pipeline; v_out jsonb := '[]'; v_stage text; v_actor text;
begin
  for f in select * from app.step_flow where enabled loop
    for s in select x from app.step_subjects(f.flow) x loop
      t := app.step_track(f.flow, s);
      v_stage := t ->> 'stage'; v_actor := t ->> 'actor';
      select * into p from app.step_pipeline where flow = f.flow and subject_id = s for update;
      if p.flow is null then
        insert into app.step_pipeline (flow, subject_id, owner_id, stage, actor) values (f.flow, s, (t ->> 'owner_id')::uuid, v_stage, v_actor) returning * into p;
      elsif p.stage is distinct from v_stage then
        update app.step_pipeline set stage = v_stage, actor = v_actor, since = now(), stalled_stage = null, updated_at = now(),
          owner_id = (t ->> 'owner_id')::uuid, done_at = case when v_stage is null then now() end where flow = f.flow and subject_id = s returning * into p;
      end if;
      if v_stage is null then
        if p.told_stage is distinct from '__listed' then
          update app.step_pipeline set told_stage = '__listed' where flow = f.flow and subject_id = s;
          v_out := v_out || jsonb_build_object('kind', 'listed', 'flow', f.flow, 'subject', s, 'owner_id', t ->> 'owner_id', 'name', t ->> 'name');
        end if;
        continue;
      end if;
      if p.told_stage is distinct from v_stage then
        update app.step_pipeline set told_stage = v_stage where flow = f.flow and subject_id = s;
        v_out := v_out || jsonb_build_object('kind', case when v_actor = 'owner' then 'your_turn' else 'staff_turn' end, 'flow', f.flow, 'subject', s,
          'owner_id', t ->> 'owner_id', 'name', t ->> 'name', 'stage', v_stage, 'actor', v_actor,
          'action', (select case when v_actor = 'owner' then x ->> 'owner_action' else x ->> 'staff_action' end from jsonb_array_elements(t -> 'stages') x where x ->> 'code' = v_stage));
      end if;
      if p.since < now() - make_interval(days => f.stall_days) and p.stalled_stage is distinct from v_stage then
        update app.step_pipeline set stalled_stage = v_stage where flow = f.flow and subject_id = s;
        v_out := v_out || jsonb_build_object('kind', 'stalled', 'flow', f.flow, 'subject', s, 'owner_id', t ->> 'owner_id', 'name', t ->> 'name', 'stage', v_stage, 'actor', v_actor,
          'days', floor(extract(epoch from now() - p.since) / 86400)::int);
      end if;
    end loop;
  end loop;
  return v_out;
end $$;

create function app.step_board(p_flow text) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('flow', f.flow, 'title', f.title, 'stall_days', f.stall_days,
    'stages', coalesce((select jsonb_agg(jsonb_build_object('code', d.code, 'label', d.label, 'actor', d.actor, 'expected', d.expected, 'call_script', d.call_script) order by d.sort) from app.step_def d where d.flow = f.flow), '[]'),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('subject_id', p.subject_id, 'owner_id', p.owner_id, 'stage', p.stage, 'actor', p.actor, 'since', p.since,
        'days_in_stage', floor(extract(epoch from now() - p.since) / 86400)::int, 'stalled', p.stage is not null and p.since < now() - make_interval(days => f.stall_days),
        'nudges', p.nudges, 'last_nudge_at', p.last_nudge_at, 'done_at', p.done_at,
        'next_action', (select case when d.actor = 'owner' then d.owner_action else d.staff_action end from app.step_def d where d.flow = p.flow and d.code = p.stage))
        order by p.stage is null, p.since) from app.step_pipeline p where p.flow = f.flow), '[]'))
  from app.step_flow f where f.flow = p_flow
$$;

create function app.step_nudge(p_flow text, p_subject uuid, p_by uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare p app.step_pipeline;
begin
  select * into p from app.step_pipeline where flow = p_flow and subject_id = p_subject for update;
  if p.flow is null or p.stage is null then raise exception 'Nothing is waiting on this one.' using errcode = 'P0002'; end if;
  if p.actor <> 'owner' then raise exception 'It is the team''s turn, not the owner''s.' using errcode = '22023'; end if;
  if p.last_nudge_at > now() - interval '20 hours' then raise exception 'A nudge went out in the last day. Wait before sending another.' using errcode = '22023'; end if;
  update app.step_pipeline set nudges = nudges + 1, last_nudge_at = now(), updated_at = now() where flow = p_flow and subject_id = p_subject returning * into p;
  return app.step_track(p_flow, p_subject) || jsonb_build_object('nudged_by', p_by);
end $$;

create function app.step_override_set(p_flow text, p_subject uuid, p_code text, p_status text, p_note text, p_by uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.step_def where flow = p_flow and code = p_code) then raise exception 'No such stage.' using errcode = 'P0002'; end if;
  if p_status is null then
    delete from app.step_override where flow = p_flow and subject_id = p_subject and code = p_code;
  else
    if p_status not in ('done', 'not_needed') then raise exception 'A stage is marked done or not needed.' using errcode = '22023'; end if;
    if char_length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'Write why (it is kept with the stage).' using errcode = '22023'; end if;
    insert into app.step_override (flow, subject_id, code, status, note, by_staff) values (p_flow, p_subject, p_code, p_status, btrim(p_note), p_by)
    on conflict (flow, subject_id, code) do update set status = excluded.status, note = excluded.note, by_staff = excluded.by_staff, at = now();
  end if;
  return app.step_track(p_flow, p_subject);
end $$;

revoke all on function app.step_track(text, uuid), app.step_sweep(), app.step_board(text), app.step_nudge(text, uuid, uuid),
  app.step_override_set(text, uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function app.step_track(text, uuid), app.step_sweep(), app.step_board(text), app.step_nudge(text, uuid, uuid),
  app.step_override_set(text, uuid, text, text, text, uuid) to service_role;
grant select, insert, update, delete on app.step_flow, app.step_def, app.step_pipeline, app.step_override to service_role;

-- ================================================================== BOOOK: check-ins
update app.checkin_setting set place_text = 'At the property', photo_min = 4,
  checklist = array['The place is clean and tidy', 'No new damage', 'Smoke and CO alarms work', 'No leaks, taps and drains are fine', 'Appliances and heating work', 'The number of guests matches the stay'];

alter table app.stay_file add column checkin_visit_id uuid references app.checkin_visit (id) on delete cascade;
create index stay_file_checkin on app.stay_file (checkin_visit_id) where checkin_visit_id is not null;
alter table app.stay_file drop constraint stay_file_kind_check;
alter table app.stay_file add constraint stay_file_kind_check check (kind in ('checkout_photo', 'damage_photo', 'guest_id', 'arrival_photo', 'issue_photo', 'charge_upload', 'checkin_photo'));
alter table app.stay_file add constraint stay_file_checkin_check check ((kind = 'checkin_photo') = (checkin_visit_id is not null));
create index checkin_visit_booking_idx on app.checkin_visit (booking_id);
alter table app.checkin_visit add constraint checkin_visit_booking_fk foreign key (booking_id) references app.booking (id) on delete cascade;
alter table app.checkin_visit add constraint checkin_visit_done_by_fk foreign key (done_by) references app.staff (id) on delete set null;

select pg_temp.patch_fn('app.notify_type_of(text)'::regprocedure, $o$    when p_code ~ '^check_in_soon|^check_out_due' then 'reminders'$o$,
  $n$    when p_code ~ '^check_in_soon|^check_out_due|^checkin_visit' then 'reminders'$n$);

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('checkin_visit_today', 'Check-in visits today', 'operations', '{admin,operations}', 'normal', 'operations', false, 'A long stay''s monthly visit is booked for today.'),
  ('owner_stage_stalled', 'Owner onboarding stalled', 'owners', '{admin,sales}', 'normal', 'owners', false, 'An owner''s property has waited too long at one step.');

-- The stays that get visits, kept in step with the bookings (a stay moved, shortened or cancelled changes its visits).
create function app.checkins_tick() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k record; n jsonb; v_out int := 0; c app.customer; b app.booking; l app.listing; v_title text;
begin
  for k in select bk.id, bk.check_in, bk.check_out, bk.status from app.booking bk
            where bk.check_out >= current_date - 1 and (bk.status in ('confirmed', 'checked_in') or exists (select 1 from app.checkin_visit v where v.booking_id = bk.id and v.status in ('due', 'booked'))) loop
    perform app.checkin_plan(k.id, (k.check_in::timestamp) at time zone 'America/Toronto', (k.check_out::timestamp) at time zone 'America/Toronto', k.status in ('confirmed', 'checked_in'));
  end loop;
  for n in select x from jsonb_array_elements(app.checkin_sweep()) x loop
    select * into b from app.booking where id = (n ->> 'booking')::uuid;
    select * into c from app.customer where id = b.customer_id;
    select * into l from app.listing where id = b.listing_id;
    v_title := l.title;
    if n ->> 'kind' = 'reminder' then
      perform app.notice_add(c.id, null, 'checkin_visit_due', 'Your monthly check-in: pick a time',
        'You are staying a while at ' || v_title || ', so our team looks in about once a month to check all is well and fix anything that needs it. It takes about 15 minutes and costs nothing. Pick a time that suits you.',
        '/account/stays/' || b.number, false, jsonb_build_object('place', v_title, 'due', n ->> 'due_on'), 'checkin_visit_due:' || (n ->> 'visit'));
      v_out := v_out + 1;
    elsif n ->> 'kind' = 'followup' then
      perform app.notice_add(c.id, null, 'checkin_visit_followup', 'A time for your monthly check-in',
        'Your monthly check-in at ' || v_title || ' is due. Pick a time on your stay page, or reply and we find one with you.',
        '/account/stays/' || b.number, false, jsonb_build_object('place', v_title), 'checkin_visit_followup:' || (n ->> 'visit'));
      v_out := v_out + 1;
    elsif n ->> 'kind' = 'today' then
      perform app.todo_open('checkin_visit', 'Check-in visit at ' || v_title || ' today', 'Monthly check-in for stay ' || b.number || ' at ' || to_char((n ->> 'slot_at')::timestamptz at time zone 'America/Toronto', 'HH12:MI am') || '.',
        'operations', '/staff/checkins/' || (n ->> 'visit'), 'checkin_visit:' || (n ->> 'visit'), 2, current_date);
      perform app.alert_raise('checkin_visit_today', 'Check-in visit today: ' || v_title, 'Stay ' || b.number, '/staff/checkins/' || (n ->> 'visit'), 'checkin_visit_today:' || (n ->> 'visit'));
      v_out := v_out + 1;
    end if;
  end loop;
  return jsonb_build_object('notices', v_out);
end $$;

-- Staff: the queue and one visit (Operations, guest support, the crew).
create function app.s_checkin_queue(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare q jsonb;
begin
  perform app.need_role('operations', 'guest_support', 'crew');
  q := app.checkin_queue();
  return q || jsonb_build_object('visits', coalesce((select jsonb_agg(v || jsonb_build_object('number', b.number, 'listing', l.title, 'location', l.location_label, 'guest', split_part(c.name, ' ', 1)) order by ord)
    from jsonb_array_elements(q -> 'visits') with ordinality as x(v, ord) join app.booking b on b.id = (v ->> 'booking_id')::uuid join app.listing l on l.id = b.listing_id join app.customer c on c.id = b.customer_id), '[]'));
end $$;

create function app.s_checkin_visit(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v app.checkin_visit; b app.booking; l app.listing;
begin
  perform app.need_role('operations', 'guest_support', 'crew');
  select * into v from app.checkin_visit where id = (p ->> 'id')::uuid;
  if v.id is null then return null; end if;
  select * into b from app.booking where id = v.booking_id;
  select * into l from app.listing where id = b.listing_id;
  return to_jsonb(v) || jsonb_build_object('number', b.number, 'booking_id', b.id, 'check_in', b.check_in, 'check_out', b.check_out, 'guests', b.guests,
    'listing', l.title, 'location', l.location_label, 'address', case when current_setting('app.staff_role', true) in ('admin', 'operations', 'crew') or current_setting('app.staff_owner', true) = 'true' then l.exact_address end,
    'guest', (select split_part(c.name, ' ', 1) from app.customer c where c.id = b.customer_id),
    'settings', (select jsonb_build_object('checklist', s.checklist, 'photo_min', s.photo_min, 'place_text', s.place_text) from app.checkin_setting s),
    'slots', to_jsonb(app.checkin_slots(v.id)),
    'files', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'at', f.created_at) order by f.created_at) from app.stay_file f where f.checkin_visit_id = v.id and f.purged_at is null), '[]'));
end $$;

create function app.d_checkin(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v app.checkin_visit; b app.booking; r jsonb; v_keys jsonb;
begin
  perform app.need_role('operations', 'guest_support', 'crew');
  select * into v from app.checkin_visit where id = (p ->> 'id')::uuid;
  if v.id is null then raise exception 'That check-in was not found.'; end if;
  select * into b from app.booking where id = v.booking_id;
  case p ->> 'op'
    when 'book' then
      r := app.checkin_book(v.id, (p ->> 'at')::timestamptz, 'staff');
      perform app.notice_add(b.customer_id, null, 'checkin_visit_booked', 'Your monthly check-in is booked',
        'Our team comes by on ' || to_char((p ->> 'at')::timestamptz at time zone 'America/Toronto', 'FMDay, FMMonth FMDD "at" FMHH12:MI am') || '. It takes about 15 minutes.',
        '/account/stays/' || b.number, false, '{}'::jsonb, 'checkin_visit_booked:' || v.id || ':' || (p ->> 'at'));
    when 'file' then
      if v.status not in ('due', 'booked') then raise exception 'This check-in is closed.'; end if;
      if (p ->> 'key') !~ '^checkins/' then raise exception 'That file was not uploaded here.'; end if;
      insert into app.stay_file (booking_id, kind, storage_key, content_type, bytes, by_staff, checkin_visit_id)
      values (v.booking_id, 'checkin_photo', p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, app.me(), v.id);
      r := jsonb_build_object('ok', true);
    when 'complete' then
      select coalesce(jsonb_agg(storage_key order by created_at), '[]') into v_keys from app.stay_file where checkin_visit_id = v.id and purged_at is null;
      r := app.checkin_complete(v.id, app.me(), jsonb_build_object('checklist', p -> 'checklist', 'photos', v_keys, 'damage_found', p -> 'damage_found', 'notes', p ->> 'notes'));
      if coalesce((p ->> 'damage_found')::boolean, false) or exists (select 1 from jsonb_each(p -> 'checklist') e where e.value = 'false'::jsonb) then
        perform app.todo_open('checkin_problem', 'Check-in found a problem at ' || (select title from app.listing where id = b.listing_id), coalesce(nullif(p ->> 'notes', ''), 'See the checklist and photos.'),
          'operations', '/staff/checkins/' || v.id, 'checkin_problem:' || v.id, 1, current_date);
      end if;
      perform app.activity_add('checked', 'booking', b.id::text, 'Monthly check-in visit done for ' || b.number, '/staff/checkins/' || v.id, app.me());
    when 'skip' then
      perform app.checkin_skip(v.id, app.me(), p ->> 'reason');
      r := jsonb_build_object('ok', true);
    else raise exception 'That is not a check-in action.';
  end case;
  perform app.live_bump(array['operations']);
  return r;
end $$;

create function app.d_checkin_settings(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('admin');
  perform app.checkin_settings_save(p);
  return (select to_jsonb(s) from app.checkin_setting s);
end $$;

-- The guest: their stay's visits and the free times; picking one.
create function app.account_checkin(p_session text, p_number text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.checkin_read(k.id) from app.booking k where k.customer_id = app.account_who(p_session) and k.number = p_number $$;
create function app.account_checkin_pick(p_session text, p_number text, p_visit uuid, p_at timestamptz) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; r jsonb;
begin
  select * into k from app.booking where customer_id = app.account_who(p_session) and number = p_number;
  if k.id is null or not exists (select 1 from app.checkin_visit where id = p_visit and booking_id = k.id) then raise exception 'That stay was not found.'; end if;
  r := app.checkin_book(p_visit, p_at, 'guest');
  perform app.notice_add(k.customer_id, null, 'checkin_visit_booked', 'Your monthly check-in is booked',
    'Our team comes by on ' || to_char(p_at at time zone 'America/Toronto', 'FMDay, FMMonth FMDD "at" FMHH12:MI am') || '. It takes about 15 minutes. Change it on your stay page if you need to.',
    '/account/stays/' || k.number, false, '{}'::jsonb, 'checkin_visit_booked:' || p_visit || ':' || p_at);
  perform app.activity_add('booked', 'booking', k.id::text, 'The guest picked a time for the monthly check-in of ' || k.number, '/staff/checkins/' || p_visit, null);
  return r;
end $$;

-- ================================================================== BOOOK: the owner step pipeline
insert into app.step_flow (flow, title, stall_days) values ('owner', 'Owner onboarding', 3);
insert into app.step_def (flow, code, label, sort, actor, owner_action, staff_action, bring, where_text, expected, call_script) values
  ('owner', 'details', 'Property details', 1, 'owner', 'Add the street address, a description of 80 characters or more and your nightly price', 'Help the owner add the address, description and price', null, 'Your owner account, Properties', 'About 15 minutes',
   'Hi {{first_name}}, it''s {{agent}} from BOOOK. I can see you started adding {{place}}. Shall we finish the details together now? It takes about fifteen minutes.'),
  ('owner', 'photos', 'Photos', 2, 'owner', 'Add at least five real photos of the place', 'Help the owner add five real photos, or book a photo visit', 'Clear photos of every room, in daylight', 'Your owner account, the property page', 'About 20 minutes',
   'Hi {{first_name}}, {{agent}} from BOOOK. {{place}} needs five real photos before it can go live. Would a photo visit from our team help?'),
  ('owner', 'agreement_sent', 'Agreement sent', 3, 'sales', 'BOOOK sends your management agreement. Nothing to do on your side yet.', 'Send the management agreement', null, 'Staff, the owner''s page', 'Within 1 business day',
   'Hi {{first_name}}, {{agent}} from BOOOK. I am sending your management agreement for {{place}} today. Any question about the fee before I do?'),
  ('owner', 'agreement_signed', 'Agreement signed', 4, 'owner', 'Read and sign your management agreement online', 'Remind the owner to sign the management agreement', null, 'Your owner account, Agreements', 'About 5 minutes',
   'Hi {{first_name}}, {{agent}} from BOOOK. Your agreement for {{place}} is waiting for your signature. It takes about five minutes online.'),
  ('owner', 'submitted', 'Sent for review', 5, 'owner', 'Press Send for review on the property page', 'Ask the owner to send the property for review', null, 'Your owner account, the property page', 'One click',
   'Hi {{first_name}}, {{agent}} from BOOOK. {{place}} looks ready: press Send for review on its page and our team checks it.'),
  ('owner', 'published', 'Checked and live', 6, 'ops', 'Our team checks the place and publishes it. Nothing to do on your side.', 'Check the property and publish it', null, 'Staff, Listings to review', 'Within 2 business days',
   'Hi {{first_name}}, {{agent}} from BOOOK. Our team is checking {{place}} now; it goes live once that is done.');

create function app.step_subjects(p_flow text) returns setof uuid language sql stable security definer set search_path = app, pg_temp as $$
  select l.id from app.listing l join app.owner o on o.id = l.owner_id where p_flow = 'owner' and not l.is_sample and o.status <> 'ended' $$;

create function app.step_facts(p_flow text, p_subject uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('owner_id', o.id, 'name', l.title, 'owner_name', c.name, 'codes', jsonb_build_object(
    'details', jsonb_build_object('done', coalesce(l.exact_address, '') <> '' and length(coalesce(l.description, '')) >= 80 and l.price_cents > 0, 'href', '/owner/properties/' || l.id,
      'items', jsonb_build_array(jsonb_build_object('label', 'The street address', 'done', coalesce(l.exact_address, '') <> ''),
        jsonb_build_object('label', 'A description of 80 characters or more', 'done', length(coalesce(l.description, '')) >= 80),
        jsonb_build_object('label', 'The nightly price', 'done', l.price_cents > 0))),
    'photos', jsonb_build_object('done', (select count(*) from app.listing_photo p where p.listing_id = l.id) >= (app.setting('listing_min_photos'))::integer, 'href', '/owner/properties/' || l.id,
      'items', jsonb_build_array(jsonb_build_object('label', (select count(*) from app.listing_photo p where p.listing_id = l.id) || ' of ' || (app.setting('listing_min_photos'))::text || ' photos', 'done',
        (select count(*) from app.listing_photo p where p.listing_id = l.id) >= (app.setting('listing_min_photos'))::integer))),
    'agreement_sent', jsonb_build_object('done', exists (select 1 from app.party_agreement a where a.owner_id = o.id and a.status in ('sent', 'signed') and (a.listing_id = l.id or a.listing_id is null)), 'href', '/staff/owners/' || o.id),
    'agreement_signed', jsonb_build_object('done', exists (select 1 from app.party_agreement a where a.owner_id = o.id and a.status = 'signed' and (a.listing_id = l.id or a.listing_id is null)), 'href', '/owner/agreements'),
    'submitted', jsonb_build_object('done', l.review in ('submitted', 'approved') or l.status = 'live', 'href', '/owner/properties/' || l.id),
    'published', jsonb_build_object('done', l.review = 'approved' and l.status = 'live', 'href', '/staff/listings')))
  from app.listing l join app.owner o on o.id = l.owner_id join app.customer c on c.id = o.customer_id where l.id = p_subject $$;

-- The sweep's notices in BOOOK's words: the owner's turn, the team's To do, a stall, the place live.
create function app.owner_stages_tick() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare n jsonb; o app.owner; v_role text; v_out int := 0;
begin
  for n in select x from jsonb_array_elements(app.step_sweep()) x loop
    select * into o from app.owner where id = (n ->> 'owner_id')::uuid;
    if n ->> 'kind' = 'your_turn' then
      perform app.notice_add(o.customer_id, null, 'owner_property_step', 'Your next step for ' || (n ->> 'name'), (n ->> 'action') || '.',
        '/owner/properties/' || (n ->> 'subject'), false, jsonb_build_object('place', n ->> 'name'), 'owner_step:' || (n ->> 'subject') || ':' || (n ->> 'stage'));
    elsif n ->> 'kind' = 'staff_turn' then
      v_role := case n ->> 'actor' when 'sales' then 'sales' when 'ops' then 'operations' else 'admin' end;
      perform app.todo_open('owner_stage', (n ->> 'action') || ': ' || (n ->> 'name'), 'Owner onboarding, ' || (n ->> 'stage') || '.', v_role, '/staff/owners/' || o.id, 'owner_stage:' || (n ->> 'subject') || ':' || (n ->> 'stage'), 2, current_date + 1);
    elsif n ->> 'kind' = 'stalled' then
      perform app.alert_raise('owner_stage_stalled', 'Owner onboarding waiting ' || (n ->> 'days') || ' days: ' || (n ->> 'name'), 'Stuck at ' || (n ->> 'stage') || '.', '/staff/owners/' || o.id, 'owner_stalled:' || (n ->> 'subject') || ':' || (n ->> 'stage'));
      perform app.todo_open('owner_stage_stalled', 'Call the owner of ' || (n ->> 'name'), 'Waiting ' || (n ->> 'days') || ' days at ' || (n ->> 'stage') || '. Use the call script on the owner board.', 'sales', '/staff/owners/' || o.id, 'owner_stalled:' || (n ->> 'subject') || ':' || (n ->> 'stage'), 1, current_date);
    elsif n ->> 'kind' = 'listed' then
      perform app.notice_add(o.customer_id, null, 'owner_property_live', (n ->> 'name') || ' is live', 'Guests can now find and book ' || (n ->> 'name') || '. You see every stay and your share in your owner account.',
        '/owner/properties/' || (n ->> 'subject'), false, jsonb_build_object('place', n ->> 'name'), 'owner_live:' || (n ->> 'subject'));
    end if;
    v_out := v_out + 1;
  end loop;
  return jsonb_build_object('notices', v_out);
end $$;

-- Staff: the board (Sales, Operations), one property's track, a nudge (Sales, guest support), an override (Admin).
create function app.s_owner_board(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare b jsonb;
begin
  perform app.need_role('sales', 'operations', 'guest_support');
  b := app.step_board('owner');
  return b || jsonb_build_object('agent', (select split_part(s.name, ' ', 1) from app.staff s where s.id = app.me()), 'rows', coalesce((select jsonb_agg(r || jsonb_build_object('place', l.title, 'owner', c.name, 'first_name', split_part(c.name, ' ', 1), 'owner_page', '/staff/owners/' || o.id) order by ord)
    from jsonb_array_elements(b -> 'rows') with ordinality x(r, ord) join app.listing l on l.id = (r ->> 'subject_id')::uuid join app.owner o on o.id = l.owner_id join app.customer c on c.id = o.customer_id), '[]'));
end $$;
create function app.s_owner_track(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('sales', 'operations', 'guest_support');
  return app.step_track('owner', (p ->> 'listing_id')::uuid);
end $$;
create function app.d_owner_nudge(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare t jsonb; o app.owner; s jsonb;
begin
  perform app.need_role('sales', 'guest_support');
  t := app.step_nudge('owner', (p ->> 'listing_id')::uuid, app.me());
  select * into o from app.owner where id = (t ->> 'owner_id')::uuid;
  select x into s from jsonb_array_elements(t -> 'stages') x where x ->> 'code' = t ->> 'stage';
  perform app.notice_add(o.customer_id, null, 'owner_property_nudge', 'A reminder for ' || (t ->> 'name'), (s ->> 'owner_action') || '. ' || coalesce('Where: ' || (s ->> 'where') || '. ', '') || 'Reply to this email if anything is in the way.',
    '/owner/properties/' || (p ->> 'listing_id'), false, jsonb_build_object('place', t ->> 'name'), 'owner_nudge:' || (p ->> 'listing_id') || ':' || (t ->> 'nudges'));
  perform app.activity_add('nudged', 'owner', o.id::text, 'Owner nudged about ' || (s ->> 'label'), '/staff/owners/' || o.id, app.me());
  return t;
end $$;
create function app.d_owner_stage_override(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare t jsonb;
begin
  perform app.need_role('admin');
  t := app.step_override_set('owner', (p ->> 'listing_id')::uuid, p ->> 'code', nullif(p ->> 'status', ''), p ->> 'note', app.me());
  perform app.activity_add('overrode', 'listing', p ->> 'listing_id', 'Owner onboarding stage ' || (p ->> 'code') || ' set to ' || coalesce(nullif(p ->> 'status', ''), 'automatic') || ': ' || coalesce(p ->> 'note', ''), '/staff/owners', app.me());
  return t;
end $$;
-- The owner: their property's track.
create function app.owner_stages(p_session text, p_listing uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare o app.owner;
begin
  o := app.owner_need(p_session);
  if not exists (select 1 from app.listing where id = p_listing and owner_id = o.id) then raise exception 'That property was not found.'; end if;
  return app.step_track('owner', p_listing) - 'nudges' - 'last_nudge_at';
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_do:agreement_remind'' then return app.d_agreement_remind(p);', 'when ''staff_do:agreement_remind'' then return app.d_agreement_remind(p);
    when ''staff_read:checkin_queue'' then return app.s_checkin_queue(p);
    when ''staff_read:checkin_visit'' then return app.s_checkin_visit(p);
    when ''staff_do:checkin'' then return app.d_checkin(p);
    when ''admin_do:checkin_settings'' then return app.d_checkin_settings(p);
    when ''staff_read:owner_board'' then return app.s_owner_board(p);
    when ''staff_read:owner_track'' then return app.s_owner_track(p);
    when ''staff_do:owner_nudge'' then return app.d_owner_nudge(p);
    when ''admin_do:owner_stage_override'' then return app.d_owner_stage_override(p);');

do $$
declare f text;
begin
  foreach f in array array['app.checkins_tick()', 'app.s_checkin_queue(jsonb)', 'app.s_checkin_visit(jsonb)', 'app.d_checkin(jsonb)', 'app.d_checkin_settings(jsonb)',
    'app.account_checkin(text, text)', 'app.account_checkin_pick(text, text, uuid, timestamptz)', 'app.step_subjects(text)', 'app.step_facts(text, uuid)', 'app.owner_stages_tick()',
    'app.s_owner_board(jsonb)', 'app.s_owner_track(jsonb)', 'app.d_owner_nudge(jsonb)', 'app.d_owner_stage_override(jsonb)', 'app.owner_stages(text, uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 55, applied_at = now();
