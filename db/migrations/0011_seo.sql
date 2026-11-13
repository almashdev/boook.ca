-- Place pages (type in place, and the monthly version), the quality gate, the sitemap list and the IndexNow queue.
-- ported from carmacars 0061_seo, 0095_local_seo_places (the place_hub pattern: one function, one JSON row), 0097 (IndexNow),
-- 2402_r40_seo_scope. Here the quality gate is ON: a page is indexed only with enough real properties and page facts.
create function app.place(p_place text) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', c.id, 'kind', 'city', 'name', c.name, 'city_id', c.id, 'city', c.name, 'region', c.region)
  from app.city c where c.id = p_place and c.active
  union all
  select jsonb_build_object('id', a.id, 'kind', 'area', 'name', a.name, 'city_id', c.id, 'city', c.name, 'region', c.region)
  from app.area a join app.city c on c.id = a.city_id where a.id = p_place and a.active and c.active
  limit 1 $$;

create function app.seo_page(p_type text, p_length text, p_place text) returns jsonb
language plpgsql stable security definer set search_path = app as $$
declare
  v_type app.property_type; v_place jsonb := app.place(p_place); v_rows jsonb; v_n integer; v_facts jsonb := '[]'::jsonb;
  v_min integer := coalesce((app.setting('seo_gate_min_properties'))::integer, 3);
  v_min_facts integer := coalesce((app.setting('seo_gate_min_facts'))::integer, 8);
  s record;
begin
  select * into v_type from app.property_type where id = p_type;
  if not found or v_place is null or (p_length is not null and p_length <> 'monthly') then return null; end if;
  select count(*)::integer as n, min(l.price_cents) as from_night, (percentile_cont(0.5) within group (order by l.price_cents))::integer as median_night,
         min(l.monthly_price_cents) as from_month, (percentile_cont(0.5) within group (order by l.monthly_price_cents))::integer as median_month,
         min(l.bedrooms) as bed_min, max(l.bedrooms) as bed_max, max(l.max_guests) as sleeps, max(l.updated_at) as lastmod,
         count(*) filter (where not exists (select from app.booking k where k.listing_id = l.id and k.status = 'confirmed' and k.check_in < current_date + 30 and k.check_out > current_date)
                            and not exists (select from app.calendar_block b where b.listing_id = l.id and b.start_date < current_date + 30 and b.end_date > current_date))::integer as open_30,
         count(*) filter (where not exists (select from app.booking k where k.listing_id = l.id and k.status = 'confirmed' and k.check_in < current_date + 90 and k.check_out > current_date)
                            and not exists (select from app.calendar_block b where b.listing_id = l.id and b.start_date < current_date + 90 and b.end_date > current_date))::integer as open_90,
         count(distinct l.area_id)::integer as areas,
         (select string_agg(a.x, ', ') from (select x from app.listing l2, unnest(l2.amenities) x
            where l2.category = 'property' and l2.status = 'live' and not l2.is_sample and l2.property_type = p_type
              and (l2.city_id = p_place or l2.area_id = p_place) group by x order by count(*) desc, x limit 5) a) as amenities
    into s
  from app.listing l
  where l.category = 'property' and l.status = 'live' and not l.is_sample and l.property_type = p_type
    and (l.city_id = p_place or l.area_id = p_place) and (p_length is null or l.monthly_price_cents is not null);
  v_n := s.n;
  if v_n = 0 then return null; end if;
  -- every fact is this page's own number; a missing one is left out, never filled
  v_facts := v_facts || jsonb_build_array(jsonb_build_array(v_type.plural || ' in ' || (v_place ->> 'name'), v_n::text));
  if p_length is null and s.from_night is not null then v_facts := v_facts || jsonb_build_array(jsonb_build_array('From, per night', '$' || round(s.from_night / 100.0))); end if;
  if p_length is null and s.median_night is not null then v_facts := v_facts || jsonb_build_array(jsonb_build_array('Typical night', '$' || round(s.median_night / 100.0))); end if;
  if s.from_month is not null then v_facts := v_facts || jsonb_build_array(jsonb_build_array('From, per month', '$' || round(s.from_month / 100.0))); end if;
  if s.median_month is not null then v_facts := v_facts || jsonb_build_array(jsonb_build_array('Typical month', '$' || round(s.median_month / 100.0))); end if;
  if s.bed_max is not null then v_facts := v_facts || jsonb_build_array(jsonb_build_array('Bedrooms', case when s.bed_min = s.bed_max then s.bed_max::text else s.bed_min || ' to ' || s.bed_max end)); end if;
  if s.sleeps is not null then v_facts := v_facts || jsonb_build_array(jsonb_build_array('Largest place sleeps', s.sleeps::text)); end if;
  v_facts := v_facts || jsonb_build_array(jsonb_build_array('Open for the next 30 days', s.open_30::text), jsonb_build_array('Open for the next 90 days', s.open_90::text));
  if s.areas > 0 then v_facts := v_facts || jsonb_build_array(jsonb_build_array('Neighbourhoods covered', s.areas::text)); end if;
  if s.amenities is not null then v_facts := v_facts || jsonb_build_array(jsonb_build_array('Most common amenities', s.amenities)); end if;
  select coalesce(jsonb_agg(app.listing_public(l) order by l.featured desc, l.price_cents, l.slug), '[]'::jsonb) into v_rows
  from app.listing l
  where l.category = 'property' and l.status = 'live' and not l.is_sample and l.property_type = p_type
    and (l.city_id = p_place or l.area_id = p_place) and (p_length is null or l.monthly_price_cents is not null);
  return jsonb_build_object('type', to_jsonb(v_type), 'place', v_place, 'length', p_length, 'count', v_n, 'facts', v_facts, 'properties', v_rows,
    'lastmod', s.lastmod, 'indexable', v_n >= v_min and jsonb_array_length(v_facts) >= v_min_facts,
    'path', '/rentals/' || p_type || case when p_length is null then '' else '/' || p_length end || '/' || p_place);
end $$;

-- Every place page that passes the gate, with its own content date. One query; the sitemap, the hub page and IndexNow read it.
create function app.seo_gated_pages() returns table (path text, title text, lastmod timestamptz)
language sql stable security definer set search_path = app as $$
  with real as (
    select l.property_type as t, l.city_id as place, l.monthly_price_cents, l.updated_at from app.listing l
    where l.category = 'property' and l.status = 'live' and not l.is_sample and l.property_type is not null and l.city_id is not null
    union all
    select l.property_type, l.area_id, l.monthly_price_cents, l.updated_at from app.listing l
    where l.category = 'property' and l.status = 'live' and not l.is_sample and l.property_type is not null and l.area_id is not null
  ), combos as (
    select t, place, null::text as len from real group by t, place
    union all
    select t, place, 'monthly' from real where monthly_price_cents is not null group by t, place
  )
  select p.page ->> 'path', (p.page -> 'type' ->> 'plural') || case when c.len is null then '' else ', monthly' end || ' in ' || (p.page -> 'place' ->> 'name'),
         (p.page ->> 'lastmod')::timestamptz
  from combos c cross join lateral (select app.seo_page(c.t, c.len, c.place) as page) p
  where p.page is not null and (p.page ->> 'indexable')::boolean
  order by 1 $$;

create function app.sitemap_pages() returns table (path text, lastmod timestamptz)
language sql stable security definer set search_path = app as $$
  select '/book/' || l.slug, l.updated_at from app.listing l where l.status = 'live' and not l.is_sample
  union all
  select g.path, g.lastmod from app.seo_gated_pages() g $$;

-- IndexNow: changed pages are queued and sent in batches by the minute tick. Only real, gated pages are ever queued.
create table app.indexnow_queue (
  id        bigint generated always as identity primary key,
  path      text not null check (path ~ '^/[^ ]*$'),
  queued_at timestamptz not null default now(),
  sent_at   timestamptz,
  outcome   text
);
create index indexnow_due on app.indexnow_queue (queued_at) where sent_at is null;
alter table app.indexnow_queue enable row level security;
revoke all on app.indexnow_queue from public, anon, authenticated;

create function app.indexnow_listing() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.is_sample or (new.status <> 'live' and (tg_op = 'INSERT' or old.status <> 'live')) then return new; end if;
  insert into app.indexnow_queue (path) values ('/book/' || new.slug);
  insert into app.indexnow_queue (path) select g.path from app.seo_gated_pages() g
  where g.path like '/rentals/' || coalesce(new.property_type, '') || '/%' and (g.path like '%/' || coalesce(new.city_id, '-') or g.path like '%/' || coalesce(new.area_id, '-'));
  return new;
end $$;
create trigger listing_indexnow after insert or update on app.listing for each row execute function app.indexnow_listing();

create function app.indexnow_due(p_limit integer default 100) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'path', q.path)), '[]'::jsonb)
  from (select id, path from app.indexnow_queue where sent_at is null order by queued_at limit p_limit) q $$;
create function app.indexnow_mark(p jsonb) returns void
language sql security definer set search_path = app as $$
  update app.indexnow_queue set sent_at = now(), outcome = p ->> 'outcome'
  where id in (select (jsonb_array_elements_text(p -> 'ids'))::bigint) $$;

update app.schema_marker set version = 11, applied_at = now();
