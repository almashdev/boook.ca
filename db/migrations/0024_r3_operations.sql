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

-- R3 operations, first part: turnover jobs for crews (checklist and photos on a phone), the deposit review driven by
-- the crew's check-out photos, charges after the stay taken from the damage deposit hold, late check-out notices and
-- fee, guest ID before the check-in details open, and the ID purge after the stay.
-- ported from carmacars 0006 and 0008 (field jobs), 0020 (handover), 0130 and 0139 (condition reports, damages),
-- 0146 (returns and overdue), 0151 (deposit guard), 0155 (extra charges), 0331 (licence upload and review),
-- 0480 (data retention purge); re-written for stays: a turnover per check-out, guests not drivers, a hold not a charge.

-- ------------------------------------------------------------------ the crew role
-- Crews clean and check the place between stays. They reach only their turnover jobs (the door refuses the rest).
select pg_temp.patch_fn('app.api_staff_sync(jsonb)'::regprocedure, '(''admin'', ''sales'', ''guest_support'', ''operations'', ''finance'')', '(''admin'', ''sales'', ''guest_support'', ''operations'', ''finance'', ''crew'')');

-- ------------------------------------------------------------------ settings
insert into app.setting (key, value, label, is_public) values
  ('turnover_checklist', '["Strip every bed and make it with fresh linen", "Clean the bathrooms and restock towels", "Clean the kitchen, run and empty the dishwasher", "Empty every bin and take out garbage and recycling", "Vacuum and wash the floors", "Restock toilet paper, soap, coffee and basics", "Check every room for damage and anything left behind", "Lock up and leave the keys as found"]',
   'Turnover checklist when a listing sets none (a list of lines)', false),
  ('turnover_min_photos',          '4',     'Photos the crew must add before a turnover can be marked done', false),
  ('late_checkout_grace_minutes',  '30',    'Minutes after the check-out time before a guest still in the house gets the late check-out notice', false),
  ('late_checkout_fee_minutes',    '120',   'Minutes after the check-out time when the late check-out fee is added for Finance to charge', false),
  ('late_checkout_fee_cents',      '5000',  'Late check-out fee in cents (0 turns the fee off)', false),
  ('damage_capture_limit_cents',   '50000', 'Largest charge Finance can take from a deposit hold alone; above it an Admin decides', false),
  ('guest_id_required',            'true',  'Guests send a photo ID and staff approve it before the address and access code open', false),
  ('guest_id_reminder_days',       '7',     'Days before check-in when a guest who has not sent their ID is reminded', false),
  ('guest_id_purge_days',          '90',    'Days after check-out when guest ID photos are deleted (kept while a charge is open)', false);

alter table app.listing add column turnover_checklist text[] check (cardinality(turnover_checklist) <= 40);

-- ------------------------------------------------------------------ tables
create table app.turnover (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null unique references app.booking (id) on delete cascade,   -- the stay that leaves
  listing_id  uuid not null references app.listing (id) on delete restrict,
  status      text not null default 'open' check (status in ('open', 'started', 'done')),
  due_at      timestamptz not null,                                                 -- the next check-in, or the day after
  assignee_staff_id uuid references app.staff (id) on delete set null,
  checklist   jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  damage_found boolean not null default false,
  notes       text check (length(notes) <= 2000),
  started_at  timestamptz,
  done_at     timestamptz,
  done_by     uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index turnover_listing on app.turnover (listing_id);
create index turnover_assignee on app.turnover (assignee_staff_id);
create index turnover_done_by on app.turnover (done_by);
create index turnover_open_due on app.turnover (due_at) where status <> 'done';

create table app.stay_file (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references app.booking (id) on delete cascade,
  turnover_id  uuid references app.turnover (id) on delete cascade,
  kind         text not null check (kind in ('checkout_photo', 'damage_photo', 'guest_id')),
  storage_key  text not null unique check (length(storage_key) between 8 and 300),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf')),
  bytes        integer not null check (bytes between 1 and 15000000),
  by_staff     uuid references app.staff (id) on delete set null,
  by_customer  uuid references app.customer (id) on delete set null,
  created_at   timestamptz not null default now(),
  purged_at    timestamptz,
  check ((kind = 'guest_id') = (turnover_id is null))
);
create index stay_file_booking on app.stay_file (booking_id, kind);
create index stay_file_turnover on app.stay_file (turnover_id);
create index stay_file_by_staff on app.stay_file (by_staff);
create index stay_file_by_customer on app.stay_file (by_customer);

create table app.stay_charge (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references app.booking (id) on delete cascade,
  kind         text not null check (kind in ('damage', 'late_check_out', 'cleaning', 'other')),
  amount_cents integer check (amount_cents > 0),            -- empty: the crew found damage; Finance sets the amount
  reason       text not null check (length(reason) between 3 and 500),
  status       text not null default 'proposed' check (status in ('proposed', 'captured', 'waived')),
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  decided_by   uuid references app.staff (id) on delete set null,
  decided_at   timestamptz,
  decision_note text check (length(decision_note) <= 500),
  payment_id   uuid references app.payment (id) on delete set null
);
create index stay_charge_booking on app.stay_charge (booking_id, status);
create index stay_charge_created_by on app.stay_charge (created_by);
create index stay_charge_decided_by on app.stay_charge (decided_by);
create index stay_charge_payment on app.stay_charge (payment_id);

create table app.guest_id (
  booking_id   uuid primary key references app.booking (id) on delete cascade,
  customer_id  uuid not null references app.customer (id) on delete cascade,
  status       text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  reason       text check (length(reason) <= 300),         -- why it was refused, shown to the guest
  submitted_at timestamptz not null default now(),
  reviewed_by  uuid references app.staff (id) on delete set null,
  reviewed_at  timestamptz
);
create index guest_id_customer on app.guest_id (customer_id);
create index guest_id_reviewed_by on app.guest_id (reviewed_by);
create index guest_id_waiting on app.guest_id (submitted_at) where status = 'submitted';

do $$
declare t text;
begin
  foreach t in array array['turnover', 'stay_file', 'stay_charge', 'guest_id'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('damage_found',     'Damage found at check-out',        'money',    '{admin,finance,operations}',       'urgent', 'money',    false, 'The crew found damage after a stay. Review the photos and decide the charge before releasing the hold.'),
  ('late_check_out',   'Guest still in after check-out',   'requests', '{admin,operations,guest_support}', 'urgent', 'requests', false, 'The check-out time has passed and the stay is not checked out.'),
  ('identity_review',  'Guest ID to review',               'requests', '{admin,guest_support,operations}', 'normal', 'requests', false, 'A guest sent their photo ID. Check it so the check-in details can open.'),
  ('turnover_late',    'Turnover not done in time',        'calendar', '{admin,operations}',               'urgent', 'calendar', false, 'A turnover is not done and the next guests arrive soon.');

-- ------------------------------------------------------------------ turnovers
-- When the place must be ready: the next stay's check-in at that listing, or the day after check-out when none is booked.
create function app.turnover_due(p_listing uuid, p_out date, p_booking uuid) returns timestamptz language sql stable security definer set search_path = app as $$
  select coalesce(
    (select min((k.check_in + coalesce(l.check_in_time, app.setting_text('check_in_time'))::time) at time zone 'America/Toronto')
       from app.booking k where k.listing_id = p_listing and k.id <> p_booking and k.check_in >= p_out and k.status in ('accepted', 'confirmed', 'checked_in')),
    ((p_out + 1) + coalesce(l.check_in_time, app.setting_text('check_in_time'))::time) at time zone 'America/Toronto')
  from app.listing l where l.id = p_listing $$;

create function app.turnover_make(p_booking uuid) returns uuid language plpgsql security definer set search_path = app as $$
declare k app.booking; v uuid; v_list text[];
begin
  select * into k from app.booking where id = p_booking;
  select coalesce(nullif(l.turnover_checklist, '{}'), array(select jsonb_array_elements_text(app.setting('turnover_checklist')))) into v_list from app.listing l where l.id = k.listing_id;
  insert into app.turnover (booking_id, listing_id, due_at, checklist)
  values (k.id, k.listing_id, app.turnover_due(k.listing_id, k.check_out, k.id), (select coalesce(jsonb_agg(jsonb_build_object('item', i, 'done', false) order by n), '[]'::jsonb) from unnest(v_list) with ordinality as u(i, n)))
  on conflict (booking_id) do nothing returning id into v;
  if v is not null then perform app.live_bump(array['turnovers']); end if;
  return v;
end $$;

-- A confirmed stay plans its turnover; a cancelled one drops a turnover nobody started.
create function app.booking_turnover() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.status in ('confirmed', 'checked_in', 'checked_out') then perform app.turnover_make(new.id);
  elsif new.status in ('cancelled', 'declined') then delete from app.turnover where booking_id = new.id and status = 'open';
  end if;
  return null;
end $$;
create trigger booking_turnover after insert or update of status on app.booking for each row when (new.status in ('confirmed', 'checked_in', 'checked_out', 'cancelled', 'declined')) execute function app.booking_turnover();
select app.turnover_make(id) from app.booking where status in ('confirmed', 'checked_in', 'checked_out');

-- a crew member sees jobs given to them or to nobody; Operations sees every job
create function app.turnover_visible(t app.turnover) returns boolean language sql stable set search_path = app as $$
  select current_setting('app.staff_role', true) <> 'crew' or t.assignee_staff_id is null or t.assignee_staff_id = app.me() $$;

create function app.s_turnovers(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'status', t.status, 'due_at', t.due_at, 'number', k.number, 'check_out', k.check_out, 'listing', l.title, 'location', l.location_label,
      'assignee', (select name from app.staff where id = t.assignee_staff_id), 'mine', t.assignee_staff_id = app.me(), 'damage_found', t.damage_found, 'done_at', t.done_at,
      'items', jsonb_array_length(t.checklist), 'ticked', (select count(*) from jsonb_array_elements(t.checklist) c where (c ->> 'done')::boolean),
      'photos', (select count(*) from app.stay_file f where f.turnover_id = t.id and f.purged_at is null)) order by t.status = 'done', t.due_at), '[]'::jsonb)
  from app.turnover t join app.booking k on k.id = t.booking_id join app.listing l on l.id = t.listing_id
  where app.turnover_visible(t) and (t.status <> 'done' or t.done_at > now() - interval '7 days')
    and (t.status <> 'open' or k.check_out <= (now() at time zone 'America/Toronto')::date + coalesce((p ->> 'days')::integer, 14)) $$;

create function app.s_turnover(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare t app.turnover;
begin
  select * into t from app.turnover where id = (p ->> 'id')::uuid;
  if not found or not app.turnover_visible(t) then return null; end if;
  return (select jsonb_build_object('id', t.id, 'status', t.status, 'due_at', t.due_at, 'checklist', t.checklist, 'damage_found', t.damage_found, 'notes', t.notes, 'started_at', t.started_at, 'done_at', t.done_at,
      'assignee_staff_id', t.assignee_staff_id, 'assignee', (select name from app.staff where id = t.assignee_staff_id), 'booking_id', k.id, 'number', k.number, 'booking_status', k.status,
      'check_out', k.check_out, 'check_out_time', coalesce(l.check_out_time, app.setting_text('check_out_time')), 'listing', l.title, 'location', l.location_label,
      'address', l.exact_address, 'access_code', l.access_code, 'access_notes', l.access_notes, 'min_photos', (app.setting('turnover_min_photos'))::integer,
      'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'at', f.created_at) order by f.created_at), '[]'::jsonb) from app.stay_file f where f.turnover_id = t.id and f.purged_at is null),
      'crew', case when current_setting('app.staff_role', true) <> 'crew' then (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role) order by s.name), '[]'::jsonb) from app.staff s where s.active and s.role in ('crew', 'operations')) end,
      'role', current_setting('app.staff_role', true))
    from app.booking k join app.listing l on l.id = k.listing_id where k.id = t.booking_id);
end $$;

create function app.d_turnover_assign(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.turnover; s app.staff;
begin
  perform app.need_role('operations');
  select * into s from app.staff where id = nullif(p ->> 'staff_id', '')::uuid and active and role in ('crew', 'operations', 'admin');
  if not found and nullif(p ->> 'staff_id', '') is not null then raise exception 'Pick a crew member who is active.'; end if;
  update app.turnover set assignee_staff_id = s.id where id = (p ->> 'id')::uuid and status <> 'done' returning * into t;
  if not found then raise exception 'That turnover is done or gone.'; end if;
  perform app.activity_add('assigned', 'turnover', t.id::text, 'Turnover given to ' || coalesce(s.name, 'nobody'), '/staff/turnovers/' || t.id, app.me());
  perform app.live_bump(array['turnovers']);
  return jsonb_build_object('id', t.id, 'email', s.email, 'name', s.name, 'listing', (select title from app.listing where id = t.listing_id), 'due_at', t.due_at);
end $$;

-- The same effects as staff pressing "Guest has checked out", used when the crew starts on the check-out day.
create function app.stay_check_out(p_booking uuid) returns void language plpgsql security definer set search_path = app as $$
declare k app.booking;
begin
  update app.booking set status = 'checked_out', checked_out_at = now() where id = p_booking and status in ('confirmed', 'checked_in') returning * into k;
  if not found then return; end if;
  if exists (select from app.payment where booking_id = k.id and kind = 'deposit_hold' and status = 'held') then
    perform app.todo_open('deposit', 'Review and release the deposit hold on ' || k.number, 'The guest has checked out. Release the hold once the crew''s check-out photos are in.', 'finance', '/staff/requests/' || k.id, 'deposit:' || k.id, 2, current_date);
    perform app.alert_raise('deposit_due', 'Deposit hold to release: ' || k.number, 'The guest has checked out.', '/staff/requests/' || k.id, 'deposit:' || k.id);
  end if;
  perform app.activity_add('checked_out', 'booking', k.id::text, 'Guest checked out: ' || k.number, '/staff/requests/' || k.id, app.me());
end $$;

create function app.d_turnover_start(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.turnover; k app.booking;
begin
  perform app.need_role('crew', 'operations');
  select * into t from app.turnover where id = (p ->> 'id')::uuid for update;
  if not found or not app.turnover_visible(t) then raise exception 'That turnover is not yours.'; end if;
  if t.status = 'done' then raise exception 'That turnover is already done.'; end if;
  select * into k from app.booking where id = t.booking_id;
  if k.check_out > (now() at time zone 'America/Toronto')::date then raise exception 'The guests leave on %. Start the turnover on that day.', k.check_out; end if;
  perform app.stay_check_out(k.id);
  update app.turnover set status = 'started', started_at = coalesce(started_at, now()), assignee_staff_id = coalesce(assignee_staff_id, app.me()) where id = t.id;
  perform app.live_bump(array['turnovers', 'requests', 'calendar']);
  return jsonb_build_object('id', t.id);
end $$;

create function app.d_turnover_check(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.turnover; i integer := (p ->> 'i')::integer;
begin
  perform app.need_role('crew', 'operations');
  select * into t from app.turnover where id = (p ->> 'id')::uuid for update;
  if not found or not app.turnover_visible(t) then raise exception 'That turnover is not yours.'; end if;
  if t.status <> 'started' then raise exception 'Start the turnover first.'; end if;
  if i is null or i < 0 or i >= jsonb_array_length(t.checklist) then raise exception 'That checklist line is not known.'; end if;
  update app.turnover set checklist = jsonb_set(checklist, array[i::text, 'done'], to_jsonb(coalesce((p ->> 'done')::boolean, true))) where id = t.id;
  perform app.live_bump(array['turnovers']);
  return jsonb_build_object('id', t.id);
end $$;

-- The server stored the photo (type read from its bytes, key made by the server); this records it on the job.
create function app.d_turnover_file(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.turnover; v uuid;
begin
  perform app.need_role('crew', 'operations');
  select * into t from app.turnover where id = (p ->> 'turnover_id')::uuid;
  if not found or not app.turnover_visible(t) then raise exception 'That turnover is not yours.'; end if;
  if t.status <> 'started' then raise exception 'Start the turnover first.'; end if;
  if (select count(*) from app.stay_file where turnover_id = t.id) >= 60 then raise exception 'This turnover has 60 photos already.'; end if;
  insert into app.stay_file (booking_id, turnover_id, kind, storage_key, content_type, bytes, by_staff)
  values (t.booking_id, t.id, case when p ->> 'kind' = 'damage_photo' then 'damage_photo' else 'checkout_photo' end, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, app.me()) returning id into v;
  perform app.live_bump(array['turnovers']);
  return jsonb_build_object('id', v);
end $$;

create function app.d_turnover_done(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.turnover; k app.booking; v_damage boolean := coalesce((p ->> 'damage')::boolean, false); v_note text := nullif(trim(p ->> 'notes'), ''); v_photos integer;
begin
  perform app.need_role('crew', 'operations');
  select * into t from app.turnover where id = (p ->> 'id')::uuid for update;
  if not found or not app.turnover_visible(t) then raise exception 'That turnover is not yours.'; end if;
  if t.status <> 'started' then raise exception 'Start the turnover first.'; end if;
  if exists (select from jsonb_array_elements(t.checklist) c where not (c ->> 'done')::boolean) then raise exception 'Tick every line of the checklist first.'; end if;
  select count(*) into v_photos from app.stay_file where turnover_id = t.id and purged_at is null;
  if v_photos < (app.setting('turnover_min_photos'))::integer then raise exception 'Add at least % photos of the place first (% so far).', (app.setting('turnover_min_photos'))::integer, v_photos; end if;
  if v_damage and (v_note is null or length(v_note) < 5) then raise exception 'Say what is damaged and where.'; end if;
  if v_damage and not exists (select from app.stay_file where turnover_id = t.id and kind = 'damage_photo') then raise exception 'Add a photo of the damage.'; end if;
  update app.turnover set status = 'done', done_at = now(), done_by = app.me(), damage_found = v_damage, notes = left(v_note, 2000) where id = t.id returning * into t;
  select * into k from app.booking where id = t.booking_id;
  if v_damage then
    insert into app.stay_charge (booking_id, kind, reason, created_by) values (k.id, 'damage', left(v_note, 500), app.me());
    perform app.todo_open('damage', 'Damage found after ' || k.number || ': decide the charge', left(v_note, 300), 'finance', '/staff/requests/' || k.id, 'damage:' || k.id, 1, current_date);
    perform app.alert_raise('damage_found', 'Damage found after ' || k.number, left(v_note, 300), '/staff/requests/' || k.id, 'damage:' || k.id);
  end if;
  perform app.activity_add('done', 'turnover', t.id::text, 'Turnover done after ' || k.number || case when v_damage then ', damage found' else '' end, '/staff/turnovers/' || t.id, app.me());
  perform app.live_bump(array['turnovers', 'requests', 'money']);
  return jsonb_build_object('id', t.id, 'damage', v_damage);
end $$;

-- ------------------------------------------------------------------ charges after the stay, from the deposit hold
create function app.d_charge_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v uuid; v_cents integer := round(nullif(p ->> 'amount', '')::numeric * 100)::integer;
begin
  perform app.need_role('operations', 'guest_support', 'finance');
  select * into k from app.booking where id = (p ->> 'id')::uuid;
  if not found or k.status not in ('checked_in', 'checked_out', 'completed') then raise exception 'Charges after the stay are for a stay that has started.'; end if;
  if coalesce(p ->> 'kind', '') not in ('damage', 'late_check_out', 'cleaning', 'other') then raise exception 'Pick what the charge is for.'; end if;
  if v_cents is not null and v_cents <= 0 then raise exception 'The amount must be more than zero.'; end if;
  if length(coalesce(trim(p ->> 'reason'), '')) < 3 then raise exception 'Give the reason the guest will read.'; end if;
  insert into app.stay_charge (booking_id, kind, amount_cents, reason, created_by) values (k.id, p ->> 'kind', v_cents, left(trim(p ->> 'reason'), 500), app.me()) returning id into v;
  perform app.todo_open('charge', 'Charge to decide on ' || k.number, left(trim(p ->> 'reason'), 300), 'finance', '/staff/requests/' || k.id, 'charge:' || v, 2, current_date);
  perform app.activity_add('proposed', 'booking', k.id::text, 'Charge proposed on ' || k.number, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
  return jsonb_build_object('id', v);
end $$;

-- Finance takes a charge from the hold (the rest of the hold is let go at the provider) or waives it. Nobody decides a
-- charge they proposed; above the limit only an Admin decides.
create function app.d_charge_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare c app.stay_charge; k app.booking; h app.payment; v_cents integer := round(nullif(p ->> 'amount', '')::numeric * 100)::integer; v_pay uuid;
  v_admin boolean := current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true';
begin
  perform app.need_role('finance');
  select * into c from app.stay_charge where id = (p ->> 'charge_id')::uuid for update;
  if not found or c.status <> 'proposed' then raise exception 'That charge is already decided.'; end if;
  if c.created_by = app.me() and not v_admin then raise exception 'Someone else decides a charge you proposed.'; end if;
  select * into k from app.booking where id = c.booking_id;
  if p ->> 'decision' = 'waive' then
    update app.stay_charge set status = 'waived', decided_by = app.me(), decided_at = now(), decision_note = left(nullif(trim(p ->> 'note'), ''), 500) where id = c.id;
    update app.todo set done_at = now() where ref in ('charge:' || c.id, 'damage:' || k.id) and done_at is null and not exists (select from app.stay_charge x where x.booking_id = k.id and x.status = 'proposed');
    perform app.activity_add('waived', 'booking', k.id::text, 'Charge waived on ' || k.number, '/staff/requests/' || k.id, app.me());
    perform app.live_bump(array['money', 'requests']);
    return jsonb_build_object('waived', true);
  end if;
  if p ->> 'decision' <> 'capture' then raise exception 'Choose to charge or to waive.'; end if;
  v_cents := coalesce(v_cents, c.amount_cents);
  if v_cents is null or v_cents <= 0 then raise exception 'Set the amount to charge.'; end if;
  if v_cents > (app.setting('damage_capture_limit_cents'))::integer and not v_admin then raise exception 'Charges above % are decided by an Admin.', app.money((app.setting('damage_capture_limit_cents'))::integer); end if;
  select * into h from app.payment where booking_id = k.id and kind = 'deposit_hold' and status = 'held' order by created_at desc limit 1 for update;
  if not found then raise exception 'There is no open deposit hold on this stay to charge.'; end if;
  if v_cents > h.amount_cents then raise exception 'The hold is %. A charge cannot be more than the hold.', app.money(h.amount_cents); end if;
  update app.payment set status = 'captured', captured_cents = v_cents, settled_at = now(), created_by = coalesce(created_by, app.me()) where id = h.id;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, payment_intent, note, created_by, settled_at)
  values (k.id, 'extra', 'card', v_cents, 'succeeded', h.provider, 'capture:' || h.id, h.payment_intent, left('From the damage deposit: ' || c.reason, 500), app.me(), now()) returning id into v_pay;
  update app.stay_charge set status = 'captured', amount_cents = v_cents, decided_by = app.me(), decided_at = now(), decision_note = left(nullif(trim(p ->> 'note'), ''), 500), payment_id = v_pay where id = c.id;
  update app.todo set done_at = now() where ref in ('charge:' || c.id, 'damage:' || k.id, 'deposit:' || k.id) and done_at is null;
  perform app.activity_add('captured', 'booking', k.id::text, app.money(v_cents) || ' taken from the deposit hold on ' || k.number, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
  return app.booking_mail(k) || jsonb_build_object('provider', h.provider, 'payment_intent', h.payment_intent, 'capture_cents', v_cents, 'amount', app.money(v_cents), 'hold', app.money(h.amount_cents),
    'reason', c.reason, 'charge_id', c.id);
end $$;

-- The hold is released only after the crew's check-out photos are in and every charge is decided.
select pg_temp.patch_fn('app.d_deposit_release(jsonb)'::regprocedure, '  select * into k from app.booking where id = y.booking_id;', '  select * into k from app.booking where id = y.booking_id;
  if exists (select from app.turnover t where t.booking_id = k.id and t.status <> ''done'') then raise exception ''The turnover is not done yet. Release the hold once the crew''''s check-out photos are in.''; end if;
  if exists (select from app.stay_charge c where c.booking_id = k.id and c.status = ''proposed'') then raise exception ''Decide the open charges on this stay first (charge or waive).''; end if;');

-- ------------------------------------------------------------------ guest ID
select pg_temp.patch_fn('app.checkin_details(uuid)'::regprocedure, 'and now() < (k.check_out::timestamp at time zone ''America/Toronto'') + interval ''1 day''', 'and now() < (k.check_out::timestamp at time zone ''America/Toronto'') + interval ''1 day''
    and (not coalesce((app.setting(''guest_id_required''))::boolean, true) or exists (select from app.guest_id g where g.booking_id = k.id and g.status = ''approved''))');

-- The guest sends their ID from their account; the server stored the files. Earlier files of a refused ID go at once.
create function app.account_id_submit(p_session text, p_number text, p_files jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_customer uuid := app.account_who(p_session); k app.booking; f jsonb; v_old jsonb;
begin
  if v_customer is null then raise exception 'Sign in again to send your ID.' using errcode = '42501'; end if;
  select * into k from app.booking where number = p_number and customer_id = v_customer;
  if not found then raise exception 'That stay is not in your account.' using errcode = '42501'; end if;
  if k.status not in ('accepted', 'confirmed', 'checked_in') then raise exception 'Your ID is needed once the agreement is signed.'; end if;
  if exists (select from app.guest_id where booking_id = k.id and status = 'approved') then raise exception 'Your ID is already approved.'; end if;
  if jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) not between 1 and 2 then raise exception 'Send the front of your ID, and the back if it has one.'; end if;
  select coalesce(jsonb_agg(storage_key), '[]'::jsonb) into v_old from app.stay_file where booking_id = k.id and kind = 'guest_id' and purged_at is null;
  update app.stay_file set purged_at = now() where booking_id = k.id and kind = 'guest_id' and purged_at is null;
  for f in select * from jsonb_array_elements(p_files) loop
    insert into app.stay_file (booking_id, kind, storage_key, content_type, bytes, by_customer) values (k.id, 'guest_id', f ->> 'key', f ->> 'content_type', (f ->> 'bytes')::integer, v_customer);
  end loop;
  insert into app.guest_id (booking_id, customer_id) values (k.id, v_customer)
  on conflict (booking_id) do update set status = 'submitted', reason = null, submitted_at = now(), reviewed_by = null, reviewed_at = null;
  perform app.todo_open('identity', 'Check the guest ID on ' || k.number, 'The guest sent their photo ID.', 'guest_support', '/staff/requests/' || k.id, 'id:' || k.id, 1, current_date);
  perform app.alert_raise('identity_review', 'Guest ID to check: ' || k.number, 'The check-in details open once it is approved.', '/staff/requests/' || k.id, 'id:' || k.id || ':' || extract(epoch from now())::bigint);
  perform app.live_bump(array['requests']);
  return jsonb_build_object('old_keys', v_old);
end $$;

create function app.d_id_review(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare g app.guest_id; k app.booking; v_ok boolean := coalesce((p ->> 'approve')::boolean, false); v_reason text := nullif(trim(p ->> 'reason'), '');
begin
  perform app.need_role('guest_support', 'operations');
  if not v_ok and (v_reason is null or length(v_reason) < 5) then raise exception 'Tell the guest why the ID cannot be accepted.'; end if;
  update app.guest_id set status = case when v_ok then 'approved' else 'rejected' end, reason = case when v_ok then null else left(v_reason, 300) end, reviewed_by = app.me(), reviewed_at = now()
  where booking_id = (p ->> 'id')::uuid and status = 'submitted' returning * into g;
  if not found then raise exception 'There is no ID waiting on this stay.'; end if;
  select * into k from app.booking where id = g.booking_id;
  update app.todo set done_at = now() where ref = 'id:' || k.id and done_at is null;
  perform app.activity_add(case when v_ok then 'approved' else 'refused' end, 'booking', k.id::text, 'Guest ID ' || case when v_ok then 'approved' else 'refused' end || ' on ' || k.number, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests']);
  return app.booking_mail(k) || jsonb_build_object('approved', v_ok, 'reason', v_reason);
end $$;

create function app.s_id_queue(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('booking_id', k.id, 'number', k.number, 'check_in', k.check_in, 'listing', l.title, 'guest', c.name, 'submitted_at', g.submitted_at) order by k.check_in, g.submitted_at), '[]'::jsonb)
  from app.guest_id g join app.booking k on k.id = g.booking_id join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id
  where g.status = 'submitted' $$;

-- A stored file for staff: guest ID only to the roles that check it; turnover photos to the crew on that job and staff.
create function app.s_file(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare f app.stay_file; t app.turnover; r text := current_setting('app.staff_role', true);
begin
  select * into f from app.stay_file where id = (p ->> 'id')::uuid and purged_at is null;
  if not found then return null; end if;
  if f.kind = 'guest_id' and r not in ('admin', 'guest_support', 'operations', 'finance') then raise exception 'Your role does not allow this.' using errcode = '42501'; end if;
  if f.turnover_id is not null then
    select * into t from app.turnover where id = f.turnover_id;
    if not app.turnover_visible(t) then raise exception 'Your role does not allow this.' using errcode = '42501'; end if;
  end if;
  return jsonb_build_object('key', f.storage_key, 'content_type', f.content_type);
end $$;

-- What staff see of operations on one stay: the turnover, the charges, the hold left and the guest ID.
create function app.stay_ops(p_booking uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'turnover', (select jsonb_build_object('id', t.id, 'status', t.status, 'due_at', t.due_at, 'damage_found', t.damage_found, 'notes', t.notes, 'assignee', (select name from app.staff where id = t.assignee_staff_id),
                   'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind) order by f.created_at), '[]'::jsonb) from app.stay_file f where f.turnover_id = t.id and f.purged_at is null))
                 from app.turnover t where t.booking_id = p_booking),
    'charges', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'amount_cents', c.amount_cents, 'reason', c.reason, 'status', c.status, 'at', c.created_at, 'mine', c.created_by = app.me(),
                   'by', (select name from app.staff where id = c.created_by), 'decided_by', (select name from app.staff where id = c.decided_by), 'note', c.decision_note) order by c.created_at), '[]'::jsonb)
                from app.stay_charge c where c.booking_id = p_booking),
    'hold_cents', (select amount_cents from app.payment where booking_id = p_booking and kind = 'deposit_hold' and status = 'held' order by created_at desc limit 1),
    'capture_limit_cents', (app.setting('damage_capture_limit_cents'))::integer,
    'guest_id', (select jsonb_build_object('status', g.status, 'reason', g.reason, 'submitted_at', g.submitted_at, 'reviewed_at', g.reviewed_at, 'by', (select name from app.staff where id = g.reviewed_by),
                   'files', (select coalesce(jsonb_agg(f.id order by f.created_at), '[]'::jsonb) from app.stay_file f where f.booking_id = p_booking and f.kind = 'guest_id' and f.purged_at is null))
                 from app.guest_id g where g.booking_id = p_booking),
    'id_required', coalesce((app.setting('guest_id_required'))::boolean, true)) $$;
select pg_temp.patch_fn('app.s_stay(jsonb)'::regprocedure, '''checkin_open'', app.checkin_details(k.id) is not null,', '''checkin_open'', app.checkin_details(k.id) is not null, ''ops'', app.stay_ops(k.id),');

-- What the guest sees beyond the stay itself: whether their ID is needed and charges taken after the stay.
create function app.account_stay_ops(p_session text, p_number text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'id_required', coalesce((app.setting('guest_id_required'))::boolean, true) and k.status in ('accepted', 'confirmed', 'checked_in'),
    'id_status', g.status, 'id_reason', g.reason,
    'charges', (select coalesce(jsonb_agg(jsonb_build_object('kind', c.kind, 'amount_cents', c.amount_cents, 'reason', c.reason, 'at', c.decided_at) order by c.decided_at), '[]'::jsonb) from app.stay_charge c where c.booking_id = k.id and c.status = 'captured'))
  from app.booking k left join app.guest_id g on g.booking_id = k.id
  where k.number = p_number and k.customer_id = app.account_who(p_session) $$;

-- ------------------------------------------------------------------ the operations tick
-- Late check-out notices and fee, the ID reminder, turnover deadlines kept fresh and turnovers running late.
create function app.tick_operations() returns jsonb language plpgsql security definer set search_path = app as $$
declare k record; v_mails jsonb := '[]'::jsonb; t record; v_fee integer := (app.setting('late_checkout_fee_cents'))::integer;
begin
  for k in select b.*, (b.check_out + coalesce(l.check_out_time, app.setting_text('check_out_time'))::time) at time zone 'America/Toronto' as out_at
           from app.booking b join app.listing l on l.id = b.listing_id where b.status = 'checked_in' and b.check_out <= (now() at time zone 'America/Toronto')::date loop
    if now() > k.out_at + make_interval(mins => (app.setting('late_checkout_grace_minutes'))::integer) then
      insert into app.booking_moment (booking_id, moment) values (k.id, 'late_check_out') on conflict do nothing;
      if found then
        v_mails := v_mails || (app.booking_mail((select b from app.booking b where b.id = k.id)) || jsonb_build_object('mail', 'late_check_out_notice', 'fee', case when v_fee > 0 then app.money(v_fee) end));
        perform app.alert_raise('late_check_out', 'Guest still in after check-out: ' || k.number, 'The check-out time has passed. Call the guest, then check the stay out.', '/staff/requests/' || k.id, 'late:' || k.id);
      end if;
    end if;
    if v_fee > 0 and now() > k.out_at + make_interval(mins => (app.setting('late_checkout_fee_minutes'))::integer) then
      insert into app.booking_moment (booking_id, moment) values (k.id, 'late_check_out_fee') on conflict do nothing;
      if found then
        insert into app.stay_charge (booking_id, kind, amount_cents, reason) values (k.id, 'late_check_out', v_fee, 'Late check-out');
        perform app.todo_open('charge', 'Late check-out fee on ' || k.number, 'Charge it from the deposit hold or waive it.', 'finance', '/staff/requests/' || k.id, 'late_fee:' || k.id, 2, current_date);
        v_mails := v_mails || (app.booking_mail((select b from app.booking b where b.id = k.id)) || jsonb_build_object('mail', 'late_check_out_fee', 'amount', app.money(v_fee)));
      end if;
    end if;
  end loop;
  if coalesce((app.setting('guest_id_required'))::boolean, true) then
    for k in select b.* from app.booking b where b.status in ('accepted', 'confirmed') and b.check_in >= current_date
             and b.check_in <= (now() at time zone 'America/Toronto')::date + (app.setting('guest_id_reminder_days'))::integer
             and not exists (select from app.guest_id g where g.booking_id = b.id and g.status in ('submitted', 'approved')) loop
      insert into app.booking_moment (booking_id, moment) values (k.id, 'guest_id_needed') on conflict do nothing;
      if found then v_mails := v_mails || (app.booking_mail((select b from app.booking b where b.id = k.id)) || jsonb_build_object('mail', 'guest_id_needed')); end if;
    end loop;
  end if;
  update app.turnover x set due_at = app.turnover_due(x.listing_id, b.check_out, b.id) from app.booking b
  where b.id = x.booking_id and x.status <> 'done' and x.due_at is distinct from app.turnover_due(x.listing_id, b.check_out, b.id);
  for t in select x.id, b.number from app.turnover x join app.booking b on b.id = x.booking_id where x.status <> 'done' and x.due_at < now() + interval '2 hours' loop
    perform app.alert_raise('turnover_late', 'Turnover after ' || t.number || ' is not done', 'The next guests arrive within two hours.', '/staff/turnovers/' || t.id, 'turnlate:' || t.id);
  end loop;
  return jsonb_build_object('mails', v_mails);
end $$;

-- Guest ID photos are deleted a set time after check-out, unless a charge on the stay is still open.
create function app.id_purge_due(p_limit integer default 50) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'key', f.storage_key)), '[]'::jsonb) from (
    select f.id, f.storage_key from app.stay_file f join app.booking k on k.id = f.booking_id
    where f.kind = 'guest_id' and f.purged_at is null
      and (k.status in ('cancelled', 'declined') or k.check_out + (app.setting('guest_id_purge_days'))::integer < (now() at time zone 'America/Toronto')::date)
      and not exists (select from app.stay_charge c where c.booking_id = k.id and c.status = 'proposed')
    order by f.created_at limit p_limit) f $$;
create function app.files_purged(p_ids uuid[]) returns void language sql security definer set search_path = app as $$
  update app.stay_file set purged_at = now() where id = any (p_ids) and purged_at is null $$;

-- ------------------------------------------------------------------ the door
-- A crew member reaches only the turnover calls (and their own alerts and bug reports).
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, '  perform set_config(''app.staff_owner'', v_owner::text, true);', '  perform set_config(''app.staff_owner'', v_owner::text, true);
  if v_role = ''crew'' and p_name not in (''whoami'', ''turnovers'', ''turnover'', ''turnover_start'', ''turnover_check'', ''turnover_file'', ''turnover_done'', ''file'', ''alerts'', ''alerts_read'', ''bug_report'') then
    raise exception ''Your role does not allow this.'' using errcode = ''42501'';
  end if;');
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:stay'' then return app.s_stay(p);', 'when ''staff_read:stay'' then return app.s_stay(p);
    when ''staff_read:turnovers'' then return app.s_turnovers(p);
    when ''staff_read:turnover'' then return app.s_turnover(p);
    when ''staff_read:file'' then return app.s_file(p);
    when ''staff_read:id_queue'' then return app.s_id_queue(p);
    when ''staff_do:turnover_assign'' then return app.d_turnover_assign(p);
    when ''staff_do:turnover_start'' then return app.d_turnover_start(p);
    when ''staff_do:turnover_check'' then return app.d_turnover_check(p);
    when ''staff_do:turnover_file'' then return app.d_turnover_file(p);
    when ''staff_do:turnover_done'' then return app.d_turnover_done(p);
    when ''staff_do:charge_add'' then return app.d_charge_add(p);
    when ''staff_do:charge_decide'' then return app.d_charge_decide(p);
    when ''staff_do:id_review'' then return app.d_id_review(p);');

update app.schema_marker set version = 24, applied_at = now();
