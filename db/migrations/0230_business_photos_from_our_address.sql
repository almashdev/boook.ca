-- 0230: a business's photo is served from our own address, so no page, app or feed shows the business's web address
-- (REQ-140; the shared route is kit supply/photo-cache). Test: db/tests/74_supplier_leads.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.own_photo(p_item uuid, p_n integer, p_url text) returns text language sql immutable set search_path = app, pg_temp as $$
  select '/media/site/' || p_item || '/' || p_n || '?v=' || left(md5(p_url), 8) $$;
-- a partner item shows only photos the partner serves itself; a business's website photos go out under our address
select pg_temp.patch_fn('app.supply_photo_urls(app.supply_item)'::regprocedure, $o$case when i.url is not null then i.photos end$o$,
  $n$case when i.url is not null then array(select u from unnest(i.photos) u where u like 'https://ajar.rent/%') end$n$);
select pg_temp.patch_fn('app.supply_photo_urls(app.supply_item)'::regprocedure, $o$select b.site_photos from app.supply_business b$o$,
  $n$select array(select app.own_photo(i.id, (s.n - 1)::integer, s.u) from unnest(b.site_photos) with ordinality s (u, n) order by s.n) from app.supply_business b$n$);
select pg_temp.patch_fn('app.supply_photo_from(app.supply_item)'::regprocedure, $o$case when cardinality(i.photos) > 0 then$o$, $n$case when cardinality(app.supply_photo_urls(i)) > 0 then$n$);

-- the address the server reads the file from, only while the photo may be shown ("Remove my photos" ends it at once)
create function app.supply_photo_source(p_item uuid, p_n integer) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select b.site_photos[p_n + 1] from app.supply_item i join app.supply_business b on b.id = i.business_id
   where i.id = p_item and p_n between 0 and 99 and i.status in ('live', 'review') and b.status = 'listed' and app.setting_bool('supply_on') and app.supply_site_shown(i, b) $$;
revoke all on function app.own_photo(uuid, integer, text) from public, anon, authenticated;
revoke all on function app.supply_photo_source(uuid, integer) from public, anon, authenticated;
grant execute on function app.own_photo(uuid, integer, text) to service_role;
grant execute on function app.supply_photo_source(uuid, integer) to service_role;

update app.schema_marker set version = 230, applied_at = now();
