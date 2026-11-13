-- Leads, to-dos, alerts and activity get the fields the staff portal and the hub contract read.
-- ported from carmacars 0017 (leads), 0118 (to-dos), 0235 (alert rules), 0800 (notes part), re-shaped onto the kit tables.
alter table app.lead drop constraint lead_status_check;
alter table app.lead add constraint lead_status_check check (status in ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'));
alter table app.lead
  add column form            text not null default 'contact',
  add column role_hint       text,
  add column market          text,
  add column detail          jsonb not null default '{}'::jsonb,
  add column customer_id     uuid references app.customer (id) on delete set null,
  add column booking_id      uuid references app.booking (id) on delete set null,
  add column updated_at      timestamptz not null default now(),
  add column last_contact_at timestamptz,
  add column next_step       text,
  add column value_cents     integer check (value_cents >= 0),
  add column hold_until      timestamptz,
  add column held_by         uuid references app.staff (id) on delete set null,
  add column unassigned_alerted_at timestamptz;
create index lead_owner on app.lead (owner_id);
create index lead_customer on app.lead (customer_id);
create index lead_booking on app.lead (booking_id);
create index lead_held_by on app.lead (held_by);
create index lead_created on app.lead (created_at desc, id);
create trigger lead_touch before update on app.lead for each row execute function app.touch_updated_at();

create table app.lead_note (
  id      uuid primary key default gen_random_uuid(),
  lead_id uuid not null references app.lead (id) on delete cascade,
  body    text not null check (length(body) between 1 and 2000),
  author  uuid references app.staff (id) on delete set null,
  via     text not null default 'portal',
  at      timestamptz not null default now()
);
create index lead_note_lead on app.lead_note (lead_id, at);
create index lead_note_author on app.lead_note (author);
alter table app.lead_note enable row level security;
revoke all on app.lead_note from public, anon, authenticated;

alter table app.todo
  add column kind              text not null default 'task',
  add column detail            text,
  add column role              text,
  add column assignee_staff_id uuid references app.staff (id) on delete set null,
  add column url               text,
  add column ref               text unique,          -- one open to-do per thing ("booking:<id>")
  add column closed_note       text,
  add column updated_at        timestamptz not null default now();
create index todo_open on app.todo (created_at desc) where done_at is null;
create index todo_assignee on app.todo (assignee_staff_id);
create index todo_updated on app.todo (updated_at, id);
create trigger todo_touch before update on app.todo for each row execute function app.touch_updated_at();

alter table app.alert add column ref text;
create unique index alert_once on app.alert (staff_id, code, ref) where ref is not null;
create index alert_created on app.alert (created_at desc, id);

alter table app.activity
  add column object_kind    text not null default 'site',
  add column object_id      text not null default '',
  add column actor_staff_id uuid references app.staff (id) on delete set null;
create index activity_actor_staff on app.activity (actor_staff_id);

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('stay_request_new',  'New stay request',               'requests', '{admin,guest_support,sales}',      'normal', 'requests', false, 'A guest asked for dates.'),
  ('request_waiting',   'Stay request waiting',           'requests', '{admin,guest_support}',            'normal', 'requests', false, 'A request has had no answer for a while.'),
  ('calendar_conflict', 'Dates clash on the calendar',    'calendar', '{admin,guest_support,operations}', 'urgent', 'calendar', false, 'A request overlaps a block or another stay.'),
  ('lead_new',          'New enquiry',                    'leads',    '{admin,sales}',                    'normal', 'leads',    false, 'Someone sent a form.'),
  ('lead_unassigned',   'Lead with no owner',             'leads',    '{admin,sales}',                    'urgent', 'leads',    false, 'A lead has waited without an owner.'),
  ('missed_call',       'Missed call',                    'phone',    '{admin,sales,guest_support}',      'normal', 'calls',    false, 'A caller did not reach anyone.'),
  ('site_health',       'Site health',                    'site',     '{admin}',                          'urgent', 'site',     true,  'Email, schema or job trouble.');

create function app.todo_open(p_kind text, p_title text, p_detail text, p_role text, p_url text, p_ref text, p_priority integer default 2, p_due date default null) returns uuid
language plpgsql security definer set search_path = app as $$
declare v uuid;
begin
  insert into app.todo (kind, title, detail, role, url, ref, priority, due, source)
  values (p_kind, p_title, p_detail, p_role, p_url, p_ref, p_priority, p_due, 'system')
  on conflict (ref) do nothing returning id into v;
  if v is not null then perform app.live_bump(array['todos']); end if;
  return v;
end $$;

-- One alert row per staff member the rule names. A ref makes it once per thing.
create function app.alert_raise(p_rule text, p_title text, p_body text, p_url text, p_ref text default null) returns integer
language plpgsql security definer set search_path = app as $$
declare r app.alert_rule; n integer;
begin
  select * into r from app.alert_rule where rule = p_rule and enabled;
  if not found then return 0; end if;
  insert into app.alert (staff_id, code, tier, title, body, url, grp, ref)
  select s.id, r.rule, r.tier, p_title, p_body, coalesce(p_url, '/staff'), r.grp, p_ref
  from app.staff s where s.active and (s.role = any (r.who) or (s.owner and 'admin' = any (r.who)))
  on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then perform app.live_bump(array['alerts', r.topic]); end if;
  return n;
end $$;

-- Activity lines are plain sentences with ids, never an email address or a phone number.
create function app.activity_add(p_verb text, p_object_kind text, p_object_id text, p_summary text, p_url text default null, p_actor uuid default null) returns void
language sql security definer set search_path = app as $$
  insert into app.activity (kind, summary, url, actor, object_kind, object_id, actor_staff_id)
  values (p_verb, p_summary, p_url, coalesce((select name from app.staff where id = p_actor), 'Website'), p_object_kind, p_object_id, p_actor);
  select app.live_bump(array['activity']) $$;

-- The to-do of a stay request closes itself when the request is answered.
create function app.booking_answered() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if old.status = 'requested' and new.status <> 'requested' then
    new.answered_at := coalesce(new.answered_at, now());
    update app.todo set done_at = now(), closed_note = 'Answered: ' || new.status where ref = 'booking:' || new.id and done_at is null;
    update app.alert set read_at = now() where ref = 'booking:' || new.id and read_at is null;
  end if;
  return new;
end $$;
create trigger booking_answered before update of status on app.booking for each row execute function app.booking_answered();

update app.schema_marker set version = 9, applied_at = now();
