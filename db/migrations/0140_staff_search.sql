-- 0140 REQ-034: the staff search box (stays, guests, places, owners and leads in one read), the occupancy strip on the
-- calendar (arrivals, departures, in house, free tonight), and the crew's own menu opens again: check-in visits (0055)
-- and My pay (0036) let the crew in, but the door's crew list was never given their names, so both pages were refused.
-- Test: db/tests/59_staff_search.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- One box for every record. A stay is found by its number, its guest or its place; a guest, an owner or a lead by name,
-- email or phone. A phone is matched on its last 4 digits (the ones every list shows) or on 7 digits and more, never on
-- a few digits in between, and always comes back masked. Sales see only the leads they may open (app.lead_seen).
create function app.s_search(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare
  q text := lower(btrim(left(coalesce(p ->> 'q', ''), 80)));
  n text := regexp_replace(q, '\D', '', 'g');
  v_phone boolean := q ~ '^[0-9+() .-]+$' and (length(n) = 4 or length(n) >= 7);
  v_admin boolean := current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true';
begin
  if length(q) < 2 then return jsonb_build_object('q', q, 'stays', '[]'::jsonb, 'guests', '[]'::jsonb, 'places', '[]'::jsonb, 'owners', '[]'::jsonb, 'leads', '[]'::jsonb); end if;
  if length(n) = 11 and left(n, 1) = '1' then n := right(n, 10); end if;
  return jsonb_build_object('q', q,
    'stays', (select coalesce(jsonb_agg(to_jsonb(x) order by x.placed_at desc), '[]'::jsonb) from (
      select k.id, k.number, k.status, k.check_in, k.check_out, l.title as place, c.name as guest, k.placed_at
        from app.booking k join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id
       where position(q in lower(k.number)) > 0 or position(q in lower(coalesce(c.name, ''))) > 0 or position(q in lower(l.title)) > 0
          or (position('@' in q) > 0 and position(q in lower(coalesce(c.email, ''))) > 0)
          or (v_phone and regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') like case when length(n) = 4 then '%' || n else '%' || n || '%' end)
       order by k.placed_at desc limit 20) x),
    'guests', (select coalesce(jsonb_agg(to_jsonb(x) order by x.last_in desc), '[]'::jsonb) from (
      select c.id, c.name, app.mask_phone(c.phone) as phone, count(k.id) as stays, max(k.check_in) as last_in, (array_agg(k.id order by k.check_in desc))[1] as stay_id
        from app.customer c join app.booking k on k.customer_id = c.id
       where c.deleted_at is null and (position(q in lower(coalesce(c.name, ''))) > 0 or position(q in lower(coalesce(c.email, ''))) > 0
          or (v_phone and regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') like case when length(n) = 4 then '%' || n else '%' || n || '%' end))
       group by c.id order by max(k.check_in) desc limit 20) x),
    'places', (select coalesce(jsonb_agg(to_jsonb(x) order by x.title), '[]'::jsonb) from (
      select l.id, l.title, l.status, l.location_label as area, case when v_admin then '/admin/listings/' || l.id else '/staff/calendar?listing=' || l.id end as url
        from app.listing l where not l.is_sample and (position(q in lower(l.title)) > 0 or position(q in lower(coalesce(l.location_label, ''))) > 0 or position(q in lower(l.slug)) > 0)
       order by l.title limit 20) x),
    'owners', (select coalesce(jsonb_agg(to_jsonb(x) order by x.name), '[]'::jsonb) from (
      select o.id, c.name, o.company, o.status, app.mask_phone(c.phone) as phone, (select count(*) from app.listing l where l.owner_id = o.id) as places
        from app.owner o join app.customer c on c.id = o.customer_id
       where position(q in lower(coalesce(c.name, ''))) > 0 or position(q in lower(coalesce(o.company, ''))) > 0 or position(q in lower(coalesce(c.email, ''))) > 0
          or (v_phone and regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') like case when length(n) = 4 then '%' || n else '%' || n || '%' end)
       order by c.name limit 20) x),
    'leads', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
      select d.id, d.name, d.status, d.source, app.mask_phone(d.phone) as phone, d.created_at
        from app.lead d
       where d.merged_into is null and app.lead_seen(d.owner_id) and (position(q in lower(coalesce(d.name, ''))) > 0 or position(q in lower(coalesce(d.email, ''))) > 0
          or (v_phone and regexp_replace(coalesce(d.phone, ''), '\D', '', 'g') like case when length(n) = 4 then '%' || n else '%' || n || '%' end))
       order by d.created_at desc limit 20) x));
end $$;

-- Today at a glance, in Toronto time: who arrives, who leaves, who is in, and which live properties are free tonight.
create function app.s_occupancy(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with t as (select (now() at time zone 'America/Toronto')::date as d),
  k as (select b.id, b.number, b.status, b.check_in, b.check_out, l.title as place, c.name as guest
          from app.booking b join app.listing l on l.id = b.listing_id join app.customer c on c.id = b.customer_id
         where b.status in ('confirmed', 'checked_in', 'checked_out') and b.check_out >= (select d from t) - 400),
  places as (select l.id, l.title, jsonb_array_length(app.date_conflicts(l.id, t.d, t.d + 1)) = 0 as free
          from app.listing l, t where l.category = 'property' and l.status = 'live' and not l.is_sample)
  select jsonb_build_object('day', (select d from t),
    'arrivals', (select coalesce(jsonb_agg(to_jsonb(k) order by k.place), '[]'::jsonb) from k, t where k.check_in = t.d),
    'departures', (select coalesce(jsonb_agg(to_jsonb(k) order by k.place), '[]'::jsonb) from k, t where k.check_out = t.d),
    'in_house', (select coalesce(jsonb_agg(to_jsonb(k) order by k.check_out, k.place), '[]'::jsonb) from k where k.status = 'checked_in'),
    'free', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'place', x.title) order by x.title), '[]'::jsonb) from places x where x.free),
    'places', (select count(*) from places)) $$;
revoke all on function app.s_search(jsonb), app.s_occupancy(jsonb) from public, anon, authenticated;
grant execute on function app.s_search(jsonb), app.s_occupancy(jsonb) to service_role;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_read:today' then return app.s_today(p);$o$,
  $n$when 'staff_read:today' then return app.s_today(p);
    when 'staff_read:search' then return app.s_search(p);
    when 'staff_read:occupancy' then return app.s_occupancy(p);$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$if v_role = 'crew' and p_name not in ('whoami', $o$,
  $n$if v_role = 'crew' and p_name not in ('whoami', 'checkin_queue', 'checkin_visit', 'checkin', 'my_pay', $n$);

update app.schema_marker set version = 140, applied_at = now();
