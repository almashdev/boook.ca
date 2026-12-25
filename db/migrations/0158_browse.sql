-- 0158 one list of everything you can book (REQ-125): cars, boats, jet skis, stays and chauffeurs together, filtered, counted and
-- paged in one place. Cars (the partner's feed) and our own listings come in as p.extra, already public; local businesses are read
-- here. A fact nobody gave is never guessed: it is counted as "untold", and kept in the list only when the visitor asks for it.

-- The items with a photo to show, read once for the whole list. The same photos as app.supply_photo_urls, which works one item at a time.
create function app.supply_with_photo() returns setof uuid language sql stable security definer set search_path = app, pg_temp as $$
  select id from app.supply_item where photos <> '{}' union select item_id from app.supply_photo $$;

-- p = {extra, type, near, region, town, home[], beds, guests, has[], min, max, q, from, to, photo, open[], sort, page, size, lat, lng}
create function app.browse(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare
  v_type text := nullif(p ->> 'type', ''); v_near boolean := coalesce((p ->> 'near')::boolean, false); v_region text := nullif(p ->> 'region', ''); v_town text := nullif(p ->> 'town', '');
  v_home text[] := array(select jsonb_array_elements_text(coalesce(p -> 'home', '[]'::jsonb))); v_has text[] := array(select jsonb_array_elements_text(coalesce(p -> 'has', '[]'::jsonb)));
  v_open text[] := array(select jsonb_array_elements_text(coalesce(p -> 'open', '[]'::jsonb)));
  v_beds integer := nullif(p ->> 'beds', '')::integer; v_guests integer := nullif(p ->> 'guests', '')::integer; v_min integer := nullif(p ->> 'min', '')::integer * 100; v_max integer := nullif(p ->> 'max', '')::integer * 100;
  v_q text := nullif(app.supply_slug(p ->> 'q'), ''); v_from date := nullif(p ->> 'from', '')::date; v_to date := nullif(p ->> 'to', '')::date; v_photo boolean := coalesce((p ->> 'photo')::boolean, false);
  v_sort text := coalesce(p ->> 'sort', 'best'); v_size integer := greatest(1, least(coalesce((p ->> 'size')::integer, 24), 48)); v_page integer := greatest(1, least(coalesce((p ->> 'page')::integer, 1), 1000));
  v_lat double precision := coalesce((p ->> 'lat')::double precision, 43.7); v_lng double precision := coalesce((p ->> 'lng')::double precision, -79.4); v_on boolean := app.setting_bool('supply_on'); v jsonb;
begin
  with x as materialized (
    select e ->> 'id' id, null::uuid item, e ->> 'kind' kind, e ->> 'title' title, app.supply_slug(concat_ws(' ', e ->> 'title', e ->> 'words', e ->> 'town')) words, e ->> 'region' region, e ->> 'town' town, app.supply_slug(e ->> 'town') town_slug,
      coalesce((e ->> 'near')::boolean, false) near, (e ->> 'price_cents')::integer price, array(select jsonb_array_elements_text(coalesce(e -> 'homes', '[]'::jsonb))) homes, (e ->> 'beds')::integer beds,
      (e ->> 'guests')::integer guests, array(select jsonb_array_elements_text(coalesce(e -> 'has', '[]'::jsonb))) has, coalesce((e ->> 'photo')::boolean, false) photo, coalesce((e ->> 'taken')::boolean, false) taken,
      coalesce((e ->> 'first')::boolean, false) first, 0 far, 9 says, (e ->> 'at')::timestamptz made
    from jsonb_array_elements(coalesce(p -> 'extra', '[]'::jsonb)) e
    union all
    select i.id::text, i.id, i.kind, i.title, case when v_q is not null then app.supply_slug(concat_ws(' ', i.title, b.name, b.town)) end, b.region, b.town, b.town_slug,
      coalesce(b.lat between 43.1 and 44.3 and b.lng between -80.3 and -78.5, false), i.price_cents, case when i.kind <> 'stay' then '{}'::text[] else   -- what its own website says, and what the map files it under when that names a kind of place
        case when b.facts ? 'homes' then array(select jsonb_array_elements_text(b.facts -> 'homes')) else '{}'::text[] end
        || case when b.style in ('hotel', 'motel', 'inn', 'bed_and_breakfast', 'lodge', 'resort', 'cottage', 'cabin', 'hostel') and not coalesce(b.facts -> 'homes' ? b.style, false) then array[b.style] else '{}'::text[] end end, case when i.kind = 'stay' then (b.facts #>> '{bedrooms,to}')::integer end,
      coalesce(i.capacity, (b.facts ->> 'max_people')::integer), b.offers, h.id is not null,
      v_from is not null and (((b.facts ? 'season' or i.details ? 'season') and not app.supply_in_season(b.facts || i.details, v_from, greatest(v_from, coalesce(v_to, v_from) - (i.kind = 'stay')::integer)))
        or (i.kind = 'stay' and v_to - v_from < coalesce(((b.facts || i.details) ->> 'min_nights')::integer, 1))
        or exists (select from app.supply_hold o where o.item_id = i.id and o.during && daterange(v_from, coalesce(v_to, v_from), case when i.kind = 'stay' and v_to > v_from then '[)' else '[]' end))),
      b.customer_id is not null, case when b.lat is null then 99 else least(99, (sqrt(power((b.lat - v_lat) * 111.2, 2) + power((b.lng - v_lng) * 111.2 * cos(radians(v_lat)), 2)) / 25)::integer)   -- steps of 25 km; flat is near enough to put a list in order
        end,
      cardinality(b.offers) + least(9, length(b.facts::text) / 20) + (i.price_cents is not null)::integer * 3, i.created_at
    from app.supply_item i join app.supply_business b on b.id = i.business_id left join app.supply_with_photo() h(id) on h.id = i.id
    where v_on and i.status = 'live' and i.kind <> 'car' and b.status = 'listed'),
  -- each filter by itself, so that a choice can be counted with all the other filters in force
  t as materialized (select x.*, v_type is null or kind = v_type t_type,
      (v_region is null or region = v_region) and (not v_near or near) t_where, v_town is null or town_slug = v_town t_town,
      cardinality(v_home) = 0 or homes && v_home or ('home' = any (v_open) and kind = 'stay' and homes = '{}') t_home,
      v_beds is null or beds >= v_beds or ('beds' = any (v_open) and kind = 'stay' and beds is null) t_beds,
      v_guests is null or guests >= v_guests or ('guests' = any (v_open) and guests is null) t_guests,
      cardinality(v_has) = 0 or has @> v_has t_has,
      (v_min is null and v_max is null) or (price >= coalesce(v_min, 0) and price <= coalesce(v_max, 2147483647)) or ('price' = any (v_open) and price is null) t_price,
      (v_q is null or words like '%' || v_q || '%') and not taken and (not v_photo or photo) t_rest from x),
  own as (select t.*, row_number() over (partition by kind order by first desc, far, photo desc, says desc, title, id) k, row_number() over (partition by kind, photo order by first desc, far, says desc, title, id) kp
      from t where t_type and t_where and t_town and t_home and t_beds and t_guests and t_has and t_price and t_rest),
  -- Our order: two of each kind with a photo, then by steps of 25 km, and inside a step one of each kind in turn. A step holds
  -- six of a kind, so that many cars in one town do not push everything else pages away.
  hit as materialized (select own.*, case when photo and kp <= 2 then 0 else 1 + greatest(far, (k - 1) / 6) end step from own),
  pg as (select id, item, row_number() over (order by
        case v_sort when 'low' then price when 'high' then -price end nulls last, case when v_sort = 'new' then made end desc nulls last,
        step, rn, array_position(array['car', 'stay', 'boat', 'jet_ski', 'chauffeur'], kind), id) o
      from (select hit.*, row_number() over (partition by step, kind order by k) rn from hit) z order by o limit v_size offset (v_page - 1) * v_size)
  select jsonb_build_object('total', (select count(*) from hit),
    'items', (select coalesce(jsonb_agg(case when pg.item is null then jsonb_build_object('x', pg.id) else jsonb_build_object('c', (select app.supply_card(i, b) || jsonb_build_object('facts', b.facts, 'capacity', i.capacity) from app.supply_item i join app.supply_business b on b.id = i.business_id where i.id = pg.item)) end order by o), '[]'::jsonb) from pg),
    'all', (select count(*) from x), 'taken', (select count(*) from t where taken and t_type and t_where and t_town and t_home and t_beds and t_guests and t_has and t_price),
    'type', (select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) from (select kind, count(*) n from t where t_where and t_town and t_rest and (v_type is not null or (t_home and t_beds and t_guests and t_has and t_price)) group by 1) a),
    'region', (select coalesce(jsonb_object_agg(region, n), '{}'::jsonb) from (select region, count(*) n from t where region is not null and t_type and t_home and t_beds and t_guests and t_has and t_price and t_rest group by 1) a),
    'near', (select count(*) from t where near and t_type and t_home and t_beds and t_guests and t_has and t_price and t_rest),
    'towns', case when v_region is null and not v_near then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('slug', town_slug, 'town', town, 'n', n) order by town), '[]'::jsonb) from
      (select town_slug, min(town) town, count(*) n from t where town_slug <> '' and t_where and t_type and t_home and t_beds and t_guests and t_has and t_price and t_rest group by 1 order by 3 desc, 1 limit 150) a) end,
    'home', (select coalesce(jsonb_object_agg(h, n), '{}'::jsonb) from (select h, count(*) n from t, unnest(homes) h where t_type and t_where and t_town and t_beds and t_guests and t_has and t_price and t_rest group by 1) a),
    'beds', (select jsonb_object_agg(k, (select count(*) from t where beds >= k and t_type and t_where and t_town and t_home and t_guests and t_has and t_price and t_rest)) from unnest(array[1, 2, 3, 4]) k),
    'guests', (select jsonb_object_agg(k, (select count(*) from t where guests >= k and t_type and t_where and t_town and t_home and t_beds and t_has and t_price and t_rest)) from unnest(array[2, 4, 6, 8, 10, 15, 20]) k),
    'has', (select coalesce(jsonb_object_agg(h, n), '{}'::jsonb) from (select h, count(*) n from t, unnest(has) h where t_type and t_where and t_town and t_home and t_beds and t_guests and t_has and t_price and t_rest group by 1 order by 2 desc limit 40) a),
    'photo', (select count(*) from hit where photo),
    'untold', (select jsonb_build_object(
      'home', count(*) filter (where kind = 'stay' and homes = '{}' and t_beds and t_guests and t_price), 'beds', count(*) filter (where kind = 'stay' and beds is null and t_home and t_guests and t_price),
      'guests', count(*) filter (where guests is null and t_home and t_beds and t_price), 'price', count(*) filter (where price is null and t_home and t_beds and t_guests)) from t where t_type and t_where and t_town and t_has and t_rest)) into v;
  return v;
end $$;
revoke all on function app.supply_with_photo(), app.browse(jsonb) from public, anon, authenticated;
grant execute on function app.supply_with_photo(), app.browse(jsonb) to service_role;
update app.schema_marker set version = 158, applied_at = now();
