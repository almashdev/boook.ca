-- The catalogue: cities, areas, property types and listings. Properties are first-class; vehicles, boats, clubs and
-- events are experience categories. Written new for Boook (the vehicle catalogue it stands in for does not port).
-- Rule: the exact address is private. No public function returns it.
create extension if not exists btree_gist;

create table app.city (
  id      text primary key check (id ~ '^[a-z][a-z0-9-]{1,59}$'),
  name    text not null,
  region  text not null,
  country text not null default 'CA',
  active  boolean not null default true          -- off: its place pages leave the sitemap and answer 404, data stays
);
create table app.area (
  id      text primary key check (id ~ '^[a-z][a-z0-9-]{1,79}$'),
  city_id text not null references app.city (id) on delete cascade,
  name    text not null,
  active  boolean not null default true
);
create index area_city on app.area (city_id);
create table app.property_type (
  id      text primary key check (id ~ '^[a-z][a-z0-9-]{1,39}$'),
  label   text not null,
  plural  text not null,
  sort    integer not null default 100
);

create table app.listing (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,99}$'),
  category      text not null check (category in ('property', 'vehicle', 'boat', 'club', 'event')),
  status        text not null default 'live' check (status in ('draft', 'live', 'hidden')),
  is_sample     boolean not null default false,
  featured      boolean not null default false,
  available     boolean not null default true,
  title         text not null check (length(title) between 3 and 120),
  description   text not null default '',
  search_copy   text,
  location_label text not null,                    -- street or neighbourhood name only, shown publicly
  market        text not null default 'Toronto' check (market in ('Toronto', 'GTA', 'USA')),   -- the marketplace filter of the existing site
  city_id       text references app.city (id) on delete restrict,
  area_id       text references app.area (id) on delete set null,
  price_cents   integer not null check (price_cents >= 0),
  price_unit    text not null check (price_unit in ('night', 'day', 'evening', 'person', 'half-day', 'hour')),
  monthly_price_cents integer check (monthly_price_cents >= 0),
  max_guests    integer not null default 1 check (max_guests between 1 and 500),
  images        jsonb not null default '[]'::jsonb check (jsonb_typeof(images) = 'array'),
  property_type text references app.property_type (id) on delete restrict,
  bedrooms      integer check (bedrooms between 0 and 30),
  beds          integer check (beds between 0 and 60),
  baths         numeric(3, 1) check (baths between 0 and 30),
  amenities     text[] not null default '{}',
  house_rules   text,
  check_in_time  text check (check_in_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  check_out_time text check (check_out_time ~ '^[0-2][0-9]:[0-5][0-9]$'),
  exact_address text,                              -- private: only a guest with a paid, signed stay sees it
  owner_party   text not null default 'boook',     -- the owner record arrives with the owner portal
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (category <> 'property' or is_sample or property_type is not null)
);
create index listing_browse on app.listing (category, status, city_id);
create index listing_city on app.listing (city_id);
create index listing_area on app.listing (area_id);
create index listing_type on app.listing (property_type, city_id) where status = 'live' and not is_sample;

create function app.touch_updated_at() returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger listing_touch before update on app.listing for each row execute function app.touch_updated_at();

do $$
declare t text;
begin
  foreach t in array array['city', 'area', 'property_type', 'listing'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- The one public shape of a listing. exact_address is never in it.
create function app.listing_public(l app.listing) returns jsonb
language sql stable set search_path = app as $$
  select jsonb_build_object(
    'slug', l.slug, 'category', l.category, 'title', l.title, 'description', l.description, 'search_copy', l.search_copy,
    'location', l.location_label, 'market', l.market, 'city_id', l.city_id, 'city', (select name from app.city where id = l.city_id),
    'area_id', l.area_id, 'area', (select name from app.area where id = l.area_id),
    'price_cents', l.price_cents, 'price_unit', l.price_unit, 'monthly_price_cents', l.monthly_price_cents,
    'max_guests', l.max_guests, 'images', l.images, 'available', l.available, 'featured', l.featured, 'is_sample', l.is_sample,
    'property_type', l.property_type, 'property_type_label', (select label from app.property_type where id = l.property_type),
    'bedrooms', l.bedrooms, 'beds', l.beds, 'baths', l.baths, 'amenities', to_jsonb(l.amenities), 'house_rules', l.house_rules,
    'check_in_time', coalesce(l.check_in_time, app.setting_text('check_in_time')),
    'check_out_time', coalesce(l.check_out_time, app.setting_text('check_out_time')),
    'updated_at', l.updated_at)
$$;

-- Real listings come first; sample items show only while the setting is on, and are always labelled.
create function app.catalogue() returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(app.listing_public(l) order by l.is_sample, l.featured desc, l.created_at desc, l.slug), '[]'::jsonb)
  from app.listing l
  where l.status = 'live' and (not l.is_sample or coalesce((app.setting('samples_visible'))::boolean, false))
$$;

-- The fleet signature: changes whenever a public listing changes, so cached pages know to rebuild.
create function app.catalogue_signature() returns text
language sql stable security definer set search_path = app as $$
  select md5(coalesce(string_agg(l.slug || ':' || extract(epoch from l.updated_at)::text || ':' || l.status, ',' order by l.slug), '')
             || coalesce((select value::text from app.setting where key = 'samples_visible'), ''))
  from app.listing l $$;

update app.schema_marker set version = 7, applied_at = now();
