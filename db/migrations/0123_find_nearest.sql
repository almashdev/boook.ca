-- Lists of local businesses (REQ-119): the ones that say the most first, then the nearest: to the place asked for, or to the
-- middle of what the page shows. With a point given, the rough distance (steps of 15 km) still comes before both. They were in letter order until their own sites were read.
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

select pg_temp.patch_fn('app.supply_list(jsonb)'::regprocedure, 'v_items jsonb; v_name text;', 'v_items jsonb; v_name text; v_mlat double precision; v_mlng double precision;');
select pg_temp.patch_fn('app.supply_list(jsonb)'::regprocedure, 'select count(*), min(b.town) into v_total, v_name', 'select count(*), min(b.town), coalesce(v_lat, percentile_cont(0.5) within group (order by b.lat::double precision)), coalesce(v_lng, percentile_cont(0.5) within group (order by b.lng::double precision)) into v_total, v_name, v_mlat, v_mlng');
select pg_temp.patch_fn('app.supply_list(jsonb)'::regprocedure, '(i.price_cents is not null)::integer * 3 + cardinality(b.offers) desc, b.name, i.id',
  '(cardinality(i.photos) > 0 or exists (select 1 from app.supply_photo f where f.item_id = i.id))::integer * 4 + (i.price_cents is not null)::integer * 3 + (b.website is not null)::integer + cardinality(b.offers) desc,
      app.km_between(v_mlat, v_mlng, b.lat::double precision, b.lng::double precision) nulls last, b.name, i.id');
update app.schema_marker set version = 123, applied_at = now();
