-- 0258 book by category (platform REQ-148): a guest picks a kind ("Cottage or cabin"), a place and days, and we pick the listing with
-- the lowest price that fits. The same list for the site, the app and staff. Test: db/tests/99_zzz_by_category.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- the kinds, in the order guests see them
create function app.pick_kinds() returns table (code text, label text, line text, kind text, n integer) language sql immutable set search_path = app, pg_temp as $$
  values ('hotel', 'Hotel or motel', 'A private room', 'stay', 1), ('cottage', 'Cottage or cabin', 'A place of your own', 'stay', 2), ('condo', 'Condo or apartment', 'A home in town', 'stay', 3),
    ('bnb', 'Bed and breakfast', 'A room with a host', 'stay', 4), ('boat', 'Motor boat or sailboat', 'For a day on the water', 'boat', 5), ('paddle', 'Canoe, kayak or paddleboard', 'You paddle', 'boat', 6),
    ('jet_ski', 'Jet ski', 'By the hour or the day', 'jet_ski', 7), ('driver', 'Car with a driver', 'You sit in the back', 'chauffeur', 8) $$;
-- Whether a listing is of that kind. What nobody stated is never guessed: a business with canoes and pontoons, or a motel with cabins, has
-- to say in the title which one the listing is.
create function app.pick_fits(p_code text, i app.supply_item, b app.supply_business) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select i.kind = (select k.kind from app.pick_kinds() k where k.code = p_code) and case p_code
    when 'hotel' then b.style in ('hotel', 'motel', 'inn')
    when 'cottage' then b.style in ('cottage', 'cabin') or (coalesce(b.facts -> 'homes', '[]') ?| array['cottage', 'cabin', 'chalet'] and (coalesce(b.style, '') not in ('hotel', 'motel', 'inn') and not b.facts -> 'homes' ? 'condo' or i.title ~* '\m(cottage|cabin|chalet)'))
    when 'condo' then coalesce(b.facts -> 'homes' ? 'condo', false) and (coalesce(b.style, '') not in ('hotel', 'motel', 'inn') and not b.facts -> 'homes' ?| array['cottage', 'cabin', 'chalet'] or i.title ~* '\m(condo|apartment)')
    when 'bnb' then b.style = 'bed_and_breakfast'
    when 'boat' then b.offers && array['pontoon', 'speedboat', 'fishing_boat', 'sailboat', 'yacht', 'houseboat'] and (not b.offers && array['canoe', 'kayak', 'paddleboard'] or i.title ~* '\m(pontoon|speed ?boat|motor ?boat|fishing boat|sail ?boat|yacht|house ?boat)')
    when 'paddle' then b.offers && array['canoe', 'kayak', 'paddleboard'] and (not b.offers && array['pontoon', 'speedboat', 'fishing_boat', 'sailboat', 'yacht', 'houseboat'] or i.title ~* '\m(canoe|kayak|paddle ?board|sup)')
    else true end $$;
-- One scale for "the lowest price": four hours count as a day, a week is seven.
create function app.pick_day_cents(p_cents integer, p_unit text) returns integer language sql immutable set search_path = app, pg_temp as $$
  select case p_unit when 'hour' then p_cents * 4 when 'week' then p_cents / 7 else p_cents end $$;

-- Every listing of a kind with a price that can take a request here, lowest price first. p = {where, from, to, guests}; where is 'near'
-- (two hours around Toronto, the start) or a province. Without days nothing is left out for them.
create function app.pick_items(p_code text, p jsonb default '{}') returns table (item_id uuid, slug text, price_cents integer, price_unit text, day_cents integer, n bigint)
language sql stable security definer set search_path = app, pg_temp as $$
  with q as (select coalesce(nullif(p ->> 'where', ''), 'near') w, nullif(p ->> 'from', '')::date f, coalesce(nullif(p ->> 'to', ''), nullif(p ->> 'from', ''))::date t, nullif(p ->> 'guests', '')::integer g)
  select i.id, b.slug, i.price_cents, i.price_unit, app.pick_day_cents(i.price_cents, i.price_unit),
      row_number() over (order by app.pick_day_cents(i.price_cents, i.price_unit), i.photos = '{}' and b.site_photos = '{}', b.customer_id is null, app.km_between(43.7, -79.4, b.lat::double precision, b.lng::double precision), i.id)
    from q cross join app.supply_item i join app.supply_business b on b.id = i.business_id
    where (select app.setting_bool('supply_on')) and i.status = 'live' and i.url is null and b.status = 'listed' and i.price_cents is not null
      and i.kind = (select k.kind from app.pick_kinds() k where k.code = p_code) and app.pick_fits(p_code, i, b)
      and case when q.w = 'near' then app.km_between(43.7, -79.4, b.lat::double precision, b.lng::double precision) <= 150 else b.region = q.w end
      and (q.g is null or coalesce(i.capacity, (b.facts ->> 'max_people')::integer, q.g) >= q.g)
      and (q.f is null or (app.supply_in_season(b.facts || i.details, q.f, greatest(q.f, q.t - (i.kind = 'stay')::integer))
        and (i.kind <> 'stay' or q.t - q.f >= coalesce(((b.facts || i.details) ->> 'min_nights')::integer, 1))
        and not exists (select from app.supply_hold o where o.item_id = i.id and o.during && daterange(q.f, q.t, case when i.kind = 'stay' and q.t > q.f then '[)' else '[]' end)))) $$;

-- The kinds as tiles (kit src/by-category/model.ts): the price is the one the pick starts from.
create function app.kinds() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_agg(jsonb_build_object('code', k.code, 'label', k.label, 'line', k.line, 'open', x.item_id is not null, 'from_cents', x.price_cents,
      'per', case x.price_unit when 'hour' then 'an hour' else 'a ' || x.price_unit end, 'href', '/pick?kind=' || k.code) order by k.n)
    from app.pick_kinds() k left join lateral (select * from app.pick_items(k.code) where n = 1) x on true $$;

-- The pick: the page of the listing and which of its items, or null when nothing of the kind fits.
create function app.kind_pick(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v jsonb; f date; t date; v_today date := (now() at time zone 'America/Toronto')::date; v_kind text := (select kind from app.pick_kinds() where code = p ->> 'kind');
begin
  if v_kind is null then raise exception 'Pick a kind from the list.'; end if;
  begin f := (p ->> 'from')::date; t := coalesce(nullif(p ->> 'to', '')::date, f); exception when others then f := null; end;
  if f is null or f < v_today or t < f or t > v_today + 730 then raise exception 'Pick a first day from today on, and a last day after it.'; end if;
  if v_kind = 'stay' and t = f then raise exception 'Pick a check-out day after the check-in day.'; end if;
  select jsonb_build_object('slug', slug, 'item', item_id) into v from app.pick_items(p ->> 'kind', p || jsonb_build_object('from', f, 'to', t)) where n = 1;
  return v;
end $$;

-- ---------------------------------------------------------------- the request remembers the kind, so the next one is like the first
alter table app.supply_request add column pick text, add column pick_day_cents integer;
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, $o$  perform app.biz_lead_add(jsonb_build_object('business_id', b.id, 'item_id', i.id,$o$, $n$  if app.pick_fits(p ->> 'pick', i, b) and i.price_cents is not null then
    update app.supply_request set pick = p ->> 'pick', pick_day_cents = app.pick_day_cents(i.price_cents, i.price_unit) where id = r.id;
  end if;
  perform app.biz_lead_add(jsonb_build_object('business_id', b.id, 'item_id', i.id,$n$);
-- the same kind, at most a quarter dearer than what the guest saw; with none left a person helps (the To do is there already)
select pg_temp.patch_fn('app.supply_chase(boolean)'::regprocedure, 'where i.kind = r.kind and i.status = ''live''', 'where i.kind = r.kind and (r.pick is null or (app.pick_fits(r.pick, i, b) and app.pick_day_cents(i.price_cents, i.price_unit) * 4 <= r.pick_day_cents * 5)) and i.status = ''live''');
-- staff see that we picked it, and what the guest asked for
select pg_temp.patch_fn('app.s_supply(jsonb)'::regprocedure, 'select r.id, r.number, r.kind, r.from_date', 'select r.id, r.number, r.kind, (select k.label from app.pick_kinds() k where k.code = r.pick) pick, r.from_date');

-- ---------------------------------------------------------------- a kind always has something to book, or Sales hears
-- One To do for a kind with nothing to book, never a second while one is open, at most one a month; it closes by itself.
create function app.pick_watch() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare x jsonb; n integer := 0;
begin
  if not app.setting_bool('supply_on') then return 0; end if;
  for x in select e from jsonb_array_elements(app.kinds()) e loop
    if (x ->> 'open')::boolean then
      update app.todo set done_at = now(), closed_note = 'There is something to book again' where ref like 'kind-empty:' || (x ->> 'code') || ':%' and done_at is null;
    elsif not exists (select from app.todo where ref like 'kind-empty:' || (x ->> 'code') || ':%' and done_at is null) and app.todo_open('supply', 'Nothing to book under "' || (x ->> 'label') || '"', 'No listing of this kind with a price is live within two hours of Toronto. The site says so until there is one. Find one and add its price.', 'sales', '/staff/supply',
        'kind-empty:' || (x ->> 'code') || ':' || to_char(now() at time zone 'America/Toronto', 'YYYY-MM'), 2, null) is not null then n := n + 1;
    end if;
  end loop;
  return n;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('pick_kinds', 'pick_fits', 'pick_day_cents', 'pick_items', 'kinds', 'kind_pick', 'pick_watch') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 258, applied_at = now();
