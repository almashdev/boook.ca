-- 0211: every page a person can open is offered to search (almash REQ-134; owner, Dec 26: "offering every single page").
--   A place page (/rentals/<type>/<place>) needed 3 properties and 8 facts, a province or a town under /find needed 3 businesses, and a
--   business page needed 3 facts from its own site. Those gates are gone: each page with something real on it is in the sitemap.
--   Still out: sample listings, a page with nothing on it (404), and cars (they have their own pages).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.seo_page(text,text,text)'::regprocedure, '''indexable'', v_n >= v_min and jsonb_array_length(v_facts) >= v_min_facts and app.place_has_facts(v_place ->> ''city_id''), ', '');
select pg_temp.patch_fn('app.seo_page(text,text,text)'::regprocedure, '
  v_min integer := coalesce((app.setting(''seo_gate_min_properties''))::integer, 3);
  v_min_facts integer := coalesce((app.setting(''seo_gate_min_facts''))::integer, 8);', '');
select pg_temp.patch_fn('app.seo_gated_pages()'::regprocedure, 'where p.page is not null and (p.page ->> ''indexable'')::boolean', 'where p.page is not null');
delete from app.setting where key = 'seo_gate_min_properties';
delete from app.setting where key = 'seo_gate_min_facts';

create or replace function app.supply_sitemap() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with x as (
    select i.kind, b.slug, b.region, b.town_slug, b.updated_at from app.supply_item i join app.supply_business b on b.id = i.business_id
     where i.status = 'live' and i.kind <> 'car' and b.status = 'listed' and app.setting_bool('supply_on')),
  pages as (
    select '/find/b/' || slug path, max(updated_at) lastmod from x group by slug
    union all select '/find/' || app.supply_kind_path(k), (select max(updated_at) from x where x.kind = k) from unnest(array['stay', 'boat', 'jet_ski', 'chauffeur']) k
    union all select '/find/' || app.supply_kind_path(kind) || '/' || lower(region), max(updated_at) from x group by kind, region
    union all select '/find/' || app.supply_kind_path(kind) || '/' || lower(region) || '/' || town_slug, max(updated_at) from x where town_slug is not null group by kind, region, town_slug)
  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'lastmod', lastmod) order by path), '[]'::jsonb) from pages where path is not null $$;

update app.schema_marker set version = 211, applied_at = now();
