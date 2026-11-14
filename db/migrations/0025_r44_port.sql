-- Put at the top of any migration that changes a function in place. Migrations are history (spec section 4): an applied
-- migration is never edited, so a change to a function is a new migration that wraps or patches it. patch_fn stops the
-- migration when the old text is not found, so a change another migration made to the same function is noticed instead
-- of overwritten.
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

-- A new function that must be callable by the same roles as the one it replaces.
create function pg_temp.copy_grants(p_new regprocedure, p_old regprocedure) returns void
language plpgsql as $$
declare g text;
begin
  execute format('revoke all on function %s from public, anon, authenticated', p_new);
  foreach g in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(g, p_old, 'execute') then execute format('grant execute on function %s to %I', p_new, g); end if;
  end loop;
end $$;

-- 0025: what the reference platform's release 44 changed that applies to Boook (ported in shape from the reference platform's 2790:
-- Sales reads only their own leads, and "which cars are free"; here which places are free for given nights, and the
-- staff read models through the door, since staff reach the data only that way). A Sales person sees the leads they own
-- and the open pool they may take, never a lead someone else owns; they may give a lead only to themselves. Calls go out
-- on the shared line in the hub's browser phone (kit 0.1.4 requestHubCall): s_lead_call reads the number on the server.

create function app.lead_seen(p_owner uuid) returns boolean language sql stable set search_path = app, pg_temp as $$
  select current_setting('app.staff_role', true) is distinct from 'sales' or current_setting('app.staff_owner', true) = 'true' or p_owner is null or p_owner = app.me() $$;

select pg_temp.patch_fn('app.s_leads(jsonb)'::regprocedure, $o$from app.lead d where (p ->> 'status' is null or d.status = p ->> 'status')$o$,
  $n$from app.lead d where (p ->> 'status' is null or d.status = p ->> 'status') and app.lead_seen(d.owner_id)$n$);
select pg_temp.patch_fn('app.s_lead(jsonb)'::regprocedure, $o$from app.lead d where d.id = (p ->> 'id')::uuid $o$, $n$from app.lead d where d.id = (p ->> 'id')::uuid and app.lead_seen(d.owner_id) $n$);
select pg_temp.patch_fn('app.d_lead_assign(jsonb)'::regprocedure, $o$  perform app.need_role('sales', 'guest_support');
  if not exists$o$, $n$  perform app.need_role('sales', 'guest_support');
  if current_setting('app.staff_role', true) = 'sales' and current_setting('app.staff_owner', true) is distinct from 'true' and (v_staff is distinct from app.me()
     or not exists (select from app.lead where id = (p ->> 'id')::uuid and (owner_id is null or owner_id = app.me()))) then
    raise exception 'Sales take an open lead for themselves; an Admin or Guest support gives leads to others.' using errcode = '42501';
  end if;
  if not exists$n$);
select pg_temp.patch_fn('app.d_lead_note(jsonb)'::regprocedure, $o$if not exists (select from app.lead where id = (p ->> 'id')::uuid) then$o$,
  $n$if not exists (select from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id)) then$n$);
select pg_temp.patch_fn('app.d_lead_status(jsonb)'::regprocedure, $o$last_contact_at = case when v_to = 'new' then last_contact_at else now() end where id = (p ->> 'id')::uuid;$o$,
  $n$last_contact_at = case when v_to = 'new' then last_contact_at else now() end where id = (p ->> 'id')::uuid and app.lead_seen(owner_id);$n$);
select pg_temp.patch_fn('app.d_lead_hold(jsonb)'::regprocedure, $o$select * into d from app.lead where id = (p ->> 'id')::uuid for update;$o$,
  $n$select * into d from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id) for update;$n$);
-- the hub reads leads for the person looking: only_owner for a Sales actor (their own and the open pool)
select pg_temp.patch_fn('app.api_leads(jsonb)'::regprocedure, $o$where (p ->> 'status' is null or d.status = p ->> 'status') and (p ->> 'assignee' is null or d.owner_id::text = p ->> 'assignee')$o$,
  $n$where (p ->> 'status' is null or d.status = p ->> 'status') and (p ->> 'assignee' is null or d.owner_id::text = p ->> 'assignee')
      and (p ->> 'only_owner' is null or d.owner_id is null or d.owner_id::text = p ->> 'only_owner')$n$);
-- A Call: the number of a lead (Sales: only one they own), read on the server; the browser never sends one.
create function app.s_lead_call(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare d app.lead;
begin
  perform app.need_role('sales', 'guest_support');
  select * into d from app.lead where id = (p ->> 'id')::uuid and app.lead_seen(owner_id);
  if d.id is null then raise exception 'That lead was not found.'; end if;
  if current_setting('app.staff_role', true) = 'sales' and current_setting('app.staff_owner', true) is distinct from 'true' and d.owner_id is distinct from app.me() then
    raise exception 'Take the lead first, then call.';
  end if;
  if d.phone is null then raise exception 'There is no phone number to call.'; end if;
  return jsonb_build_object('phone', d.phone, 'name', d.name, 'about', jsonb_build_object('kind', 'lead', 'id', d.id));
end $$;

-- Which places are free: for a check-in and a check-out, every live listing free or not, with the reason (a stay, a
-- block on the calendar or a listing site feed) and the next check-in with the same nights free in the next 120 days.
-- The booking's own rule (app.date_conflicts). No guest is named.
create function app.s_availability(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_in date; v_out date; v_n integer;
begin
  begin v_in := (p ->> 'from')::date; v_out := (p ->> 'to')::date; exception when others then v_in := null; end;
  if v_in is null or v_out is null or v_out <= v_in then raise exception 'Choose a check-in and a check-out after it.'; end if;
  if v_out - v_in > 60 then raise exception 'Choose at most 60 nights.'; end if;
  v_n := v_out - v_in;
  return (select coalesce(jsonb_agg(x order by (x ->> 'free')::boolean desc, x ->> 'title'), '[]'::jsonb) from (
    select jsonb_build_object('id', l.id, 'slug', l.slug, 'title', l.title, 'category', l.category, 'free', jsonb_array_length(c.c) = 0,
      'reason', case when jsonb_array_length(c.c) = 0 then null
                     when exists (select from jsonb_array_elements(c.c) e where e ->> 'kind' = 'booking') then 'stay'
                     when exists (select from jsonb_array_elements(c.c) e where (e ->> 'feed')::boolean) then 'feed' else 'block' end,
      'next_free', case when jsonb_array_length(c.c) = 0 then null else (select min(s::date) from generate_series(v_in + 1, v_in + 120, interval '1 day') s
                        where jsonb_array_length(app.date_conflicts(l.id, s::date, s::date + v_n)) = 0) end) as x
      from app.listing l, lateral (select app.date_conflicts(l.id, v_in, v_out) as c) c
     where l.status = 'live' and not l.is_sample and (nullif(p ->> 'category', '') is null or l.category = p ->> 'category')
     limit 300) y);
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_read:lead' then return app.s_lead(p);$o$,
  $n$    when 'staff_read:lead' then return app.s_lead(p);
    when 'staff_read:lead_call' then return app.s_lead_call(p);
    when 'staff_read:availability' then return app.s_availability(p);$n$);

revoke all on function app.lead_seen(uuid), app.s_lead_call(jsonb), app.s_availability(jsonb) from public, anon, authenticated;
update app.schema_marker set version = 25, applied_at = now();
