-- 0107: planning the turnovers and the cupboard. A plan of the coming days (same-day turnovers marked, how long each place takes
-- worked out from past jobs, each person's load), a stock list per place with a To do when something runs low; and fixes from
-- the December security pass: crew open Check-ins and My pay (their pages were refused by the door), and see only their files.
-- Tests: db/tests/62_crew_supplies.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('turnover_default_minutes', '150', 'Minutes a turnover is planned for while no past one has been timed', false),
  ('crew_day_minutes', '480', 'Minutes of turnover work one person can do in a day; the plan warns above it', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ how long a turnover takes
-- The middle value (median) of the last 10 timed jobs of the place; with fewer than 3, of places with as many bedrooms; then of
-- every place; then the setting. A job started and finished in under 10 minutes or over 12 hours was not timed.
create function app.turnover_minutes(p_listing uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with t as (select t.listing_id, l.bedrooms, extract(epoch from t.done_at - t.started_at) / 60 as m, t.done_at from app.turnover t join app.listing l on l.id = t.listing_id
             where t.status = 'done' and t.started_at is not null and t.done_at - t.started_at between interval '10 minutes' and interval '12 hours' and t.done_at > now() - interval '1 year'),
  me as (select bedrooms from app.listing where id = p_listing),
  c as (select 1 as n, 'place' as basis, (select percentile_cont(0.5) within group (order by m) from (select m from t where listing_id = p_listing order by done_at desc limit 10) x) as v, (select least(count(*), 10) from t where listing_id = p_listing) as k
    union all select 2, 'size', (select percentile_cont(0.5) within group (order by m) from t where bedrooms = (select bedrooms from me)), (select count(*) from t where bedrooms = (select bedrooms from me))
    union all select 3, 'all', (select percentile_cont(0.5) within group (order by m) from t), (select count(*) from t))
  select coalesce((select jsonb_build_object('minutes', (ceil(v / 5) * 5)::integer, 'basis', basis, 'timed', k) from c where k >= 3 order by n limit 1),
    jsonb_build_object('minutes', (app.setting('turnover_default_minutes'))::integer, 'basis', 'setting', 'timed', 0)) $$;

-- The plan: one entry per turnover on the day the guest leaves (a late one stands on today). A crew member sees their own and the ones nobody took.
create function app.s_crew_plan(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; v_days integer := least(greatest(coalesce(nullif(p ->> 'days', '')::integer, 7), 1), 31); v_cap integer := coalesce((app.setting('crew_day_minutes'))::integer, 480); out jsonb;
begin
  perform app.need_role('operations', 'guest_support', 'crew');
  with j as materialized (
    select t.id, t.status, t.assignee_staff_id, s.name as assignee, l.title, l.location_label, l.bedrooms, k.number, k.check_out, greatest(k.check_out, v_today) as day, t.due_at, e.est,
      ((k.check_out + coalesce(l.check_out_time, app.setting_text('check_out_time'))::time) at time zone 'America/Toronto') as out_at,
      exists (select from app.booking b where b.listing_id = k.listing_id and b.id <> k.id and b.check_in = k.check_out and b.status in ('accepted', 'confirmed', 'checked_in')) as same_day
    from app.turnover t join app.booking k on k.id = t.booking_id join app.listing l on l.id = t.listing_id left join app.staff s on s.id = t.assignee_staff_id cross join lateral (select app.turnover_minutes(l.id) as est) e
    where t.status <> 'done' and k.status not in ('cancelled', 'declined') and k.check_out <= v_today + v_days - 1 and app.turnover_visible(t)),
  r as (select j.*, (est ->> 'minutes')::integer as minutes, (extract(epoch from due_at - greatest(out_at, case when day = v_today then now() else out_at end)) / 60)::integer as window_minutes from j)
  select jsonb_build_object('today', v_today, 'cap', v_cap, 'may_assign', current_setting('app.staff_owner', true) = 'true' or current_setting('app.staff_role', true) in ('admin', 'operations'),
    'crew', case when current_setting('app.staff_role', true) = 'crew' then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by x.name), '[]'::jsonb) from app.staff x where x.active and x.role in ('crew', 'operations')) end,
    'days', (select jsonb_agg(jsonb_build_object('day', d.d,
        'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'status', r.status, 'listing', r.title, 'location', r.location_label, 'number', r.number, 'check_out', r.check_out, 'late', r.check_out < v_today, 'out_at', r.out_at, 'due_at', r.due_at,
              'same_day', r.same_day, 'minutes', r.minutes, 'basis', r.est ->> 'basis', 'timed', (r.est ->> 'timed')::integer, 'tight', r.window_minutes < r.minutes, 'assignee_id', r.assignee_staff_id, 'assignee', r.assignee) order by r.due_at, r.title), '[]'::jsonb) from r where r.day = d.d),
        'load', (select coalesce(jsonb_agg(jsonb_build_object('name', w.who, 'jobs', w.c, 'minutes', w.m, 'over', w.id is not null and w.m > v_cap) order by w.id is null, w.who), '[]'::jsonb)
              from (select r.assignee_staff_id as id, coalesce(max(r.assignee), 'Nobody yet') as who, count(*) as c, sum(r.minutes) as m from r where r.day = d.d group by r.assignee_staff_id) w)) order by d.d)
      from (select v_today + g as d from generate_series(0, v_days - 1) g) d)) into out;
  return out;
end $$;

-- ------------------------------------------------------------------ supplies
create table app.supply_item (
  id         uuid primary key default gen_random_uuid(),
  listing_id uuid references app.listing (id) on delete cascade,   -- null: the shared store room
  name       text not null check (length(name) between 2 and 80),
  unit       text not null default 'pieces' check (length(unit) between 1 and 30),
  count      integer not null default 0 check (count between 0 and 100000),
  low_at     integer not null default 0 check (low_at between 0 and 100000),
  buy_note   text check (length(buy_note) <= 300),
  counted_at timestamptz,
  counted_by uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index supply_item_once on app.supply_item (coalesce(listing_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
create index supply_item_listing on app.supply_item (listing_id);
create index supply_item_counted_by on app.supply_item (counted_by);
alter table app.supply_item enable row level security;
revoke all on app.supply_item from public, anon, authenticated;
grant select on app.supply_item to service_role;

create function app.supply_place(i app.supply_item) returns text language sql stable set search_path = app, pg_temp as $$ select coalesce((select title from app.listing where id = i.listing_id), 'Store room') $$;
-- One open To do while an item is at or under its low level; it closes by itself when the count is above it or the item is gone.
create function app.supply_todo(p_id uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.supply_item; v_open uuid; v_text text;
begin
  select * into i from app.supply_item where id = p_id;
  select id into v_open from app.todo where kind = 'supply_low' and ref like 'supply:' || p_id || ':%' and done_at is null limit 1;
  if i.id is null or i.count > i.low_at then
    update app.todo set done_at = now(), closed_note = case when i.id is null then 'The item was removed' else 'Counted again: ' || i.count || ' ' || i.unit end where id = v_open;
  else
    v_text := i.count || ' ' || i.unit || ' left, the low level is ' || i.low_at || '.' || coalesce(' ' || i.buy_note, '');
    if v_open is not null then update app.todo set detail = v_text where id = v_open;
    else perform app.todo_open('supply_low', 'Reorder ' || i.name || ': ' || app.supply_place(i), v_text, 'operations', '/staff/supplies', 'supply:' || i.id || ':' || gen_random_uuid(), 2, (now() at time zone 'America/Toronto')::date); end if;
  end if;
  perform app.live_bump(array['todos']);
end $$;
create function app.s_supplies(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('operations', 'guest_support', 'crew');
  return jsonb_build_object('may_edit', current_setting('app.staff_owner', true) = 'true' or current_setting('app.staff_role', true) in ('admin', 'operations'),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title) order by l.title), '[]'::jsonb) from app.listing l where l.category = 'property' and not l.is_sample),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'listing_id', i.listing_id, 'place', app.supply_place(i), 'name', i.name, 'unit', i.unit, 'count', i.count, 'low_at', i.low_at, 'buy_note', i.buy_note, 'low', i.count <= i.low_at, 'counted_at', i.counted_at,
        'counted_by', (select name from app.staff where id = i.counted_by)) order by i.count <= i.low_at desc, app.supply_place(i), lower(i.name)), '[]'::jsonb) from app.supply_item i));
end $$;
create function app.d_supply_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := nullif(p ->> 'id', '')::uuid; v_name text := btrim(coalesce(p ->> 'name', '')); v_unit text := coalesce(nullif(btrim(p ->> 'unit'), ''), 'pieces'); v_place uuid := nullif(p ->> 'listing_id', '')::uuid; v_count integer; v_low integer;
begin
  perform app.need_role('operations');
  if length(v_name) not between 2 and 80 then raise exception 'Give the item a name of 2 to 80 characters.'; end if;
  if length(v_unit) > 30 then raise exception 'Use a shorter word for the unit.'; end if;
  if coalesce(p ->> 'low_at', '') !~ '^\d{1,5}$' or (v is null and coalesce(p ->> 'count', '') !~ '^\d{1,5}$') then raise exception 'Give the count and the low level as whole numbers.'; end if;
  v_low := (p ->> 'low_at')::integer; v_count := nullif(p ->> 'count', '')::integer;
  if v_place is not null and not exists (select from app.listing where id = v_place and category = 'property') then raise exception 'Pick a place from the list.'; end if;
  begin
    if v is null then insert into app.supply_item (listing_id, name, unit, count, low_at, buy_note, counted_at, counted_by) values (v_place, v_name, v_unit, v_count, v_low, left(nullif(btrim(p ->> 'buy_note'), ''), 300), now(), app.me()) returning id into v;
    else
      update app.supply_item set name = v_name, unit = v_unit, low_at = v_low, buy_note = left(nullif(btrim(p ->> 'buy_note'), ''), 300) where id = v;
      if not found then raise exception 'That item is gone. Refresh the page.'; end if;
    end if;
  exception when unique_violation then raise exception 'This place already has %.', v_name; end;
  perform app.supply_todo(v);
  return jsonb_build_object('id', v);
end $$;
create function app.d_supply_count(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := nullif(p ->> 'id', '')::uuid;
begin
  perform app.need_role('operations', 'guest_support', 'crew');
  if coalesce(p ->> 'count', '') !~ '^\d{1,5}$' then raise exception 'Give the count as a whole number.'; end if;
  update app.supply_item set count = (p ->> 'count')::integer, counted_at = now(), counted_by = app.me() where id = v;
  if not found then raise exception 'That item is gone. Refresh the page.'; end if;
  perform app.supply_todo(v);
  return jsonb_build_object('id', v);
end $$;
create function app.d_supply_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := nullif(p ->> 'id', '')::uuid;
begin
  perform app.need_role('operations');
  delete from app.supply_item where id = v;
  if not found then raise exception 'That item is gone. Refresh the page.'; end if;
  perform app.supply_todo(v);
  return jsonb_build_object('id', v);
end $$;
-- the low items stand in the daily summary of the people who buy them
select pg_temp.patch_fn('app.staff_day(uuid)'::regprocedure, $o$      union all select 10, 'Repairs due'$o$, $n$      union all select 11, 'Supplies to reorder', '/staff/supplies', array['admin', 'operations'], i.name || ', ' || app.supply_place(i) || ': ' || i.count || ' ' || i.unit || ' left', '/staff/supplies', lower(i.name)
        from app.supply_item i where i.count <= i.low_at
      union all select 10, 'Repairs due'$n$);

-- What waits for this person (new requests, chats and leads; for crew, jobs not started): the portal plays a soft sound when it goes up.
create function app.staff_waiting(p_staff uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case when s.role = 'crew' then (select count(*) from app.turnover t where t.status = 'open' and t.assignee_staff_id = s.id)
    else (select count(*) from app.booking k where k.status = 'requested' and not k.is_placeholder and s.role <> 'finance')
       + (select count(*) from app.chat_thread c where c.status = 'waiting' and s.role <> 'finance')
       + (select count(*) from app.lead d where d.status = 'new' and s.role in ('admin', 'sales', 'guest_support') and (s.role <> 'sales' or s.owner or d.owner_id is null or d.owner_id = s.id)) end::integer
  from app.staff s where s.id = p_staff and s.active $$;

-- ------------------------------------------------------------------ security pass, December 2026
-- Crew open a file only from a turnover they may see or a check-in visit; photos of a guest's problem or arrival are for the office.
select pg_temp.patch_fn('app.s_file(jsonb)'::regprocedure, $o$  if f.turnover_id is not null then$o$, $n$  if r = 'crew' and f.turnover_id is null and f.checkin_visit_id is null then raise exception 'Your role does not allow this.' using errcode = '42501'; end if;
  if f.turnover_id is not null then$n$);

-- Money and prizes: two requests at the same moment take turns, and the same amount sent twice within a minute counts once.
select pg_temp.patch_fn('app.refund_do(jsonb)'::regprocedure, $o$  select * into src from app.refund_source(k.id, v_amount);$o$, $n$  if exists (select from app.payment where booking_id = k.id and kind = 'refund' and amount_cents = v_amount and status <> 'failed' and created_at > now() - interval '1 minute') then
    raise exception 'A refund of % on this stay was just made. To send the same amount again, wait one minute.', app.money(v_amount); end if;
  select * into src from app.refund_source(k.id, v_amount);$n$);
select pg_temp.patch_fn('app.d_refund(jsonb)'::regprocedure, $o$where id = (p ->> 'id')::uuid;$o$, $n$where id = (p ->> 'id')::uuid for update;$n$);
select pg_temp.patch_fn('app.d_payment_manual(jsonb)'::regprocedure, $o$where id = (p ->> 'id')::uuid;$o$, $n$where id = (p ->> 'id')::uuid for update;$n$);
select pg_temp.patch_fn('app.d_payment_manual(jsonb)'::regprocedure, $o$  insert into app.payment ($o$, $n$  if exists (select from app.payment where booking_id = k.id and provider = 'manual' and kind = case when p ->> 'kind' = 'extra' then 'extra' else 'stay' end and method = p ->> 'method' and amount_cents = v_amount and status = 'succeeded' and created_at > now() - interval '1 minute') then
    raise exception 'A payment of % was just recorded on this stay. If the guest paid the same amount twice, wait one minute.', app.money(v_amount); end if;
  insert into app.payment ($n$);
select pg_temp.patch_fn('app.payment_start(text)'::regprocedure, $o$where id = o.booking_id;$o$, $n$where id = o.booking_id for update;$n$);
select pg_temp.patch_fn('app.d_offer_send(jsonb)'::regprocedure, $o$from app.game_play where code = v_code;$o$, $n$from app.game_play where code = v_code for update;$n$);
select pg_temp.patch_fn('app.game_draw(text,text)'::regprocedure, $o$  -- a prize won and not claimed is kept$o$, $n$  perform pg_advisory_xact_lock(hashtext('game:' || p_visitor));
  -- a prize won and not claimed is kept$n$);
-- A phone number alone never joins a form with an email address to a person who has another email, a stay or another name.
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, $o$from app.customer where phone = v_phone and deleted_at is null order by$o$, $n$from app.customer c where phone = v_phone and deleted_at is null
    and (v_email is null or (email is null and (name is null or lower(name) = lower(v_name)) and not exists (select from app.booking b where b.customer_id = c.id))) order by$n$);

do $$ declare f text; begin
  foreach f in array array['app.turnover_minutes(uuid)', 'app.s_crew_plan(jsonb)', 'app.supply_place(app.supply_item)', 'app.supply_todo(uuid)', 'app.s_supplies(jsonb)', 'app.d_supply_save(jsonb)', 'app.d_supply_count(jsonb)', 'app.d_supply_remove(jsonb)', 'app.staff_waiting(uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_read:pricing' then$o$, $n$    when 'staff_read:crew_plan' then return app.s_crew_plan(p);
    when 'staff_read:supplies' then return app.s_supplies(p);
    when 'staff_do:supply_save' then return app.d_supply_save(p);
    when 'staff_do:supply_count' then return app.d_supply_count(p);
    when 'staff_do:supply_remove' then return app.d_supply_remove(p);
    when 'staff_read:pricing' then$n$);
-- the crew's own pages: the plan and the counts are new; Check-ins and My pay were in their menu and refused here
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'my_day', 'my_day_email')$o$, $n$'my_day', 'my_day_email', 'crew_plan', 'supplies', 'supply_count', 'checkin_queue', 'checkin_visit', 'checkin', 'my_pay')$n$);

update app.schema_marker set version = 107, applied_at = now();
