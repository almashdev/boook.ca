-- 0236 REQ-129: everything to book keeps the one order that ajar.rent has too, from the kit (sql/feed-order.sql.tmpl): nearest
-- first, sellers and kinds in turn, a price and a real photo count, six of a kind in a step of 25 km. Before, this list had an order
-- of its own ("Our order"): no turns between sellers, and a price did not count.
-- Newest first goes by the day, and inside a day by the same order: a night's import is not one block.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ===== kit sql/feed-order.sql.tmpl (0.106.0), as it is =====
create function app.feed_score(p_km double precision, p_turn bigint, p_priced boolean, p_photo boolean) returns double precision language sql immutable parallel safe
  return coalesce(p_km, 60) + 4 * (p_turn - 1) + case when p_priced then 0 else 10 end - case when p_photo then 10 else 0 end;
create function app.feed_step(p_score double precision, p_nth bigint) returns bigint language sql immutable parallel safe
  return greatest(floor((p_score + 10) / 25)::bigint, (p_nth - 1) / 6);
revoke all on function app.feed_score(double precision, bigint, boolean, boolean), app.feed_step(double precision, bigint) from public;
grant execute on function app.feed_score(double precision, bigint, boolean, boolean), app.feed_step(double precision, bigint) to service_role;

do $do$
declare f constant regprocedure := 'app.browse(jsonb)'::regprocedure;
begin
  perform set_config('check_function_bodies', 'off', true);   -- the changes only make sense together
  -- near what: Toronto, and in another province (or a chosen town) the town with the most places there
  perform pg_temp.patch_fn(f, $o$coalesce((p ->> 'lat')::double precision, 43.7); v_lng double precision := coalesce((p ->> 'lng')::double precision, -79.4);$o$, $n$(p ->> 'lat')::double precision; v_lng double precision := (p ->> 'lng')::double precision;$n$);
  perform pg_temp.patch_fn(f, $o$begin
  with x as materialized ($o$, $n$begin
  if (v_lat is null or v_lng is null) and (v_town is not null or v_region <> 'ON') then
    select avg(b.lat), avg(b.lng) into v_lat, v_lng from app.supply_business b where b.status = 'listed' and b.lat is not null and b.lng is not null and (v_region is null or b.region = v_region) and (v_town is null or b.town_slug = v_town)
      group by b.region, b.town_slug order by count(*) desc, b.town_slug limit 1;
  end if;
  if v_lat is null or v_lng is null then v_lat := 43.6532; v_lng := -79.3832; end if;
  with x as materialized ($n$);
  perform pg_temp.patch_fn(f, $o$ first, 0 far, 9 says, (e ->> 'at')::timestamptz made$o$, $n$ first, 0::double precision km, e ->> 'id' seller, (e ->> 'at')::timestamptz made$n$);
  perform pg_temp.patch_fn(f, $o$case when b.lat is null then 99 else least(99, (sqrt(power((b.lat - v_lat) * 111.2, 2) + power((b.lng - v_lng) * 111.2 * cos(radians(v_lat)), 2)) / 25)::integer)   -- steps of 25 km; flat is near enough to put a list in order
        end,
      cardinality(b.offers) + least(9, length(b.facts::text) / 20) + (i.price_cents is not null)::integer * 3, i.created_at$o$,
    $n$case when b.lat is null or b.lng is null then 6000 else sqrt(power((b.lat - v_lat) * 111.2, 2) + power((b.lng - v_lng) * 111.2 * cos(radians(v_lat)), 2)) end,   -- flat is near enough to put a list in order
      b.id::text, i.created_at$n$);
  perform pg_temp.patch_fn(f, $o$row_number() over (partition by kind order by first desc, photo and far <= 8 desc, far, photo desc, says desc, title, id) k$o$, $n$row_number() over (partition by seller order by price is null, photo desc, title, id) turn$n$);
  perform pg_temp.patch_fn(f, $o$  -- Our order: one of each kind in turn, twice, with those that have a photo within 200 km first; then by steps of 25 km, again one
  -- of each kind in turn. A step holds six of a kind, so that many cars in one town do not push everything else pages away.
  hit as materialized (select own.*, case when k <= 2 then 0 else 1 + greatest(far, (k - 1) / 6) end step from own),$o$,
    $n$  -- the one order (kit sql/feed-order.sql.tmpl): the same on ajar.rent
  scored as (select own.*, app.feed_score(km, turn, price is not null, photo) score from own),
  hit as materialized (select scored.*, app.feed_step(score, row_number() over (partition by kind order by score, first desc, id)) step from scored),$n$);
  perform pg_temp.patch_fn(f, $o$case when v_sort = 'new' then made end desc nulls last,
        step, rn, array_position(array['car', 'stay', 'boat', 'jet_ski', 'chauffeur'], kind), id) o
      from (select hit.*, row_number() over (partition by step, kind order by k) rn from hit) z$o$, $n$case when v_sort = 'new' then (made at time zone 'America/Toronto')::date end desc nulls last,
        step, rn, first desc, score, id) o
      from (select hit.*, row_number() over (partition by step, kind order by score, first desc, id) rn from hit) z$n$);
  perform set_config('check_function_bodies', 'on', true);
end $do$;

update app.schema_marker set version = 236, applied_at = now();
