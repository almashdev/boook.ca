-- 0120 local businesses (almash REQ-119): small stays, boats, jet skis and chauffeurs across Canada. A business comes from open
-- map data (Overture Maps) or posts itself. One home a listing: its price, calendar and requests are only here; Ajar shows
-- it from app.supply_feed and sends the visitor to this site, so nothing is booked twice. No other company's cars: a car
-- comes from the partner fleet feed, or from its own owner (it waits for staff, and the partner approves it).
-- Written new for Boook (no reference row covers it).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- Marketing email goes through Amazon SES too (owner, Dec 5 2026). The old rule in the table made the answer to such a send
-- impossible to store, so the same email would have been sent again every minute.
alter table app.notification_outbox drop constraint if exists notification_outbox_marketing_not_ses;

-- Real listings only (owner, Dec 24): the sample listings are off for good. The rows stay, with any booking they carry.
update app.setting set value = 'false' where key = 'samples_visible';
insert into app.setting (key, value, label, is_public) values
  ('supply_on',             'true',   'Local businesses: show stays, boats and chauffeurs of other businesses on the site', false),
  ('supply_invites_on',     'false',  'Local businesses: email each one an invitation to claim its free page', false),
  ('supply_invite_daily',   '25',     'Local businesses: most invitations a day (start low, raise it slowly)', false),
  ('supply_invite_regions', '["ON"]', 'Local businesses: provinces that get invitations now, for example ["ON", "BC"]', false),
  ('supply_mail_address',   '""',     'Local businesses: our mailing address at the foot of each invitation (the law needs one; no invitation goes out without it)', false),
  ('supply_answer_hours',   '24',     'Local businesses: hours a business has to answer before we ask a similar one nearby', false),
  ('supply_ask_max',        '5',      'Local businesses: most businesses asked for one request', false);
insert into app.alert_rule (rule, label, grp, who, tier, topic) values
  ('supply_claim', 'A business claimed its page', 'leads', '{admin,sales}', 'normal', 'leads'),
  ('supply_post', 'A new listing waits for review', 'leads', '{admin,sales}', 'normal', 'leads'),
  ('supply_invites_stopped', 'Invitations stopped themselves', 'leads', '{admin}', 'urgent', 'leads')
  on conflict (rule) do nothing;

create table app.supply_business (
  id              uuid primary key default gen_random_uuid(),
  source          text not null check (source in ('overture', 'posted', 'ajar')),
  source_id       text,
  slug            text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,119}$'),
  name            text not null check (length(name) between 2 and 160),
  style           text not null default 'business' check (style ~ '^[a-z_]{2,40}$'),
  kinds           text[] not null check (cardinality(kinds) > 0 and kinds <@ array['stay', 'boat', 'jet_ski', 'chauffeur', 'car']),
  region          text not null check (region ~ '^[A-Z]{2}$'),
  town            text check (length(town) <= 80),
  town_slug       text check (town_slug ~ '^[a-z0-9-]{1,80}$'),
  lat             numeric(5, 2),                    -- about a kilometre: never the exact place
  lng             numeric(6, 2),
  website         text check (website ~ '^https?://[^\s<>"]{3,250}$'),
  status          text not null default 'listed' check (status in ('listed', 'held', 'blocked', 'removed')),   -- held: not sure it is real; blocked: hidden by staff, and no job shows it again
  offers          text[] not null default '{}',
  about           text check (length(about) <= 4000),    -- the business's own words, only after it claims its page
  -- private: never in a public read
  contact_email   text check (contact_email = lower(contact_email)),
  contact_phone   text,
  email_url       text,                             -- where the business publishes the address, and when it was seen there
  email_seen_at   timestamptz,
  no_solicit      boolean not null default false,   -- its site asks not to be written to: never invited
  site_state      text,
  site_checked_at timestamptz,
  release         text,
  customer_id     uuid references app.customer (id) on delete set null,
  claimed_at      timestamptz,
  invited_at      timestamptz,
  removed_reason  text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (source, source_id)
);
create index supply_business_place on app.supply_business (region, town_slug) where status = 'listed';
create index supply_business_near on app.supply_business (lat, lng) where status = 'listed';
create index supply_business_customer on app.supply_business (customer_id);
create index supply_business_site on app.supply_business (site_checked_at nulls first) where website is not null and customer_id is null;
create index supply_business_email on app.supply_business (contact_email) where contact_email is not null;
create trigger supply_business_touch before update on app.supply_business for each row execute function app.touch_updated_at();

-- One row for each emailed claim link: a new one never ends an older one, and the account is made for the address it went to.
create table app.supply_link (
  token_hash  text primary key,
  business_id uuid not null references app.supply_business (id) on delete cascade,
  email       text not null check (email = lower(email)),
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index supply_link_business on app.supply_link (business_id);

create table app.supply_item (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references app.supply_business (id) on delete cascade,
  source_id    text unique,                         -- an item shown from Ajar's feed
  url          text check (url ~ '^https://[^\s<>"]+$'),   -- set: its home is there and requests go there
  kind         text not null check (kind in ('stay', 'boat', 'jet_ski', 'chauffeur', 'car')),
  title        text not null check (length(title) between 2 and 160),
  description  text check (length(description) <= 4000),
  price_cents  integer check (price_cents between 100 and 10000000),
  price_unit   text check (price_unit in ('night', 'hour', 'day', 'week', 'trip')),
  price_url    text,                                -- read on the business's own site there
  price_seen_at timestamptz,
  capacity     integer check (capacity between 1 and 500),
  single       boolean not null default false,      -- one booking at a time: an accepted request takes its dates
  details      jsonb not null default '{}'::jsonb,
  photos       text[] not null default '{}',        -- addresses on the home site, for an item from Ajar
  status       text not null default 'live' check (status in ('live', 'review', 'declined', 'hidden', 'removed')),   -- declined: staff asked for a change; hidden: the owner's own choice
  share_ok     boolean not null default false,      -- a car: the owner agreed to it going to the partner
  shared_at    timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check ((price_cents is null) = (price_unit is null))
);
create index supply_item_business on app.supply_item (business_id);
create index supply_item_kind on app.supply_item (kind, status);
create trigger supply_item_touch before update on app.supply_item for each row execute function app.touch_updated_at();

create table app.supply_photo (
  id           uuid primary key default gen_random_uuid(),
  item_id      uuid not null references app.supply_item (id) on delete cascade,
  storage_key  text not null,
  content_type text not null,
  bytes        integer not null,
  sort         integer not null default 0,
  created_at   timestamptz not null default now()
);
-- the files of dropped photos, for the job that deletes them from the store
create table app.supply_file_gone (storage_key text primary key, created_at timestamptz not null default now());
create index supply_photo_item on app.supply_photo (item_id, sort);

create table app.supply_request (
  id          uuid primary key default gen_random_uuid(),
  number      text not null unique default 'LR-' || nextval('app.booking_number'),
  customer_id uuid references app.customer (id) on delete set null,
  kind        text not null,
  name        text not null,
  email       text not null,
  phone       text,
  from_date   date not null,
  to_date     date not null,
  guests      integer check (guests between 1 and 500),
  message     text check (length(message) <= 2000),
  status      text not null default 'open' check (status in ('open', 'accepted', 'none', 'cancelled')),
  told_at     timestamptz,                          -- the visitor was told that nobody could
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (to_date >= from_date)
);
create index supply_request_open on app.supply_request (created_at) where status = 'open';
create index supply_request_customer on app.supply_request (customer_id);
create trigger supply_request_touch before update on app.supply_request for each row execute function app.touch_updated_at();

-- each business asked for a request: the first one the visitor chose, then the next nearest when nobody answers
create table app.supply_ask (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references app.supply_request (id) on delete cascade,
  item_id     uuid not null references app.supply_item (id) on delete cascade,
  answer      text check (answer in ('yes', 'no', 'late', 'taken')),
  note        text check (length(note) <= 1000),
  asked_at    timestamptz not null default now(),
  mailed_at   timestamptz,                          -- the business was told (or staff got a To do); empty: tried again
  answered_at timestamptz,
  unique (request_id, item_id)
);
create index supply_ask_item on app.supply_ask (item_id, asked_at desc);

-- the calendar of a one-at-a-time item: two bookings can never share a day
create table app.supply_hold (
  id         uuid primary key default gen_random_uuid(),
  item_id    uuid not null references app.supply_item (id) on delete cascade,
  request_id uuid references app.supply_request (id) on delete cascade,
  during     daterange not null check (not isempty(during)),
  created_at timestamptz not null default now(),
  constraint supply_hold_one exclude using gist (item_id with =, during with &&)
);
create index supply_hold_request on app.supply_hold (request_id);

do $$
declare t text;
begin
  foreach t in array array['supply_business', 'supply_link', 'supply_file_gone', 'supply_item', 'supply_photo', 'supply_request', 'supply_ask', 'supply_hold'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ small helpers
create function app.supply_slug(p text) returns text language sql immutable set search_path = app, pg_temp as $$
  select left(trim(both '-' from regexp_replace(lower(translate(coalesce(p, ''), 'ÀÁÂÃÄÅàáâãäåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÕÖòóôõöÙÚÛÜùúûüÇçÑñŸÿ''’', 'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNnYy')), '[^a-z0-9]+', '-', 'g')), 80) $$;
create function app.supply_kind_path(p text) returns text language sql immutable set search_path = app, pg_temp as $$ select case p when 'stay' then 'stays' when 'boat' then 'boats' when 'jet_ski' then 'jet-skis' when 'chauffeur' then 'chauffeurs' end $$;
-- a free page address: name and town, then a number
create function app.supply_new_slug(p_name text, p_town text) returns text language plpgsql stable set search_path = app, pg_temp as $$
declare v_base text := left(trim(both '-' from coalesce(nullif(app.supply_slug(p_name), ''), 'business') || '-' || app.supply_slug(p_town)), 100); v text; n integer := 1;
begin
  if length(v_base) < 2 then v_base := 'business'; end if;
  v := v_base;
  while exists (select 1 from app.supply_business where slug = v) loop n := n + 1; v := v_base || '-' || n; end loop;
  return v;
end $$;
-- May this business get an email it did not ask for? Canada's anti-spam law: only at an address that it publishes itself (seen
-- on its own site in the last 180 days), with no note against it there, and never after it said no.
create function app.supply_mailable(b app.supply_business) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select b.contact_email is not null and b.email_url is not null and b.email_seen_at > now() - interval '180 days' and not b.no_solicit and b.status = 'listed'
     and not exists (select 1 from app.email_suppression s where s.address = b.contact_email)
     and not exists (select 1 from app.contact_consent c where c.email = b.contact_email and c.brand_id = 'boook' and c.channel = 'email' and c.status = 'withdrawn')
     -- a no from any address we wrote to at this business is the business's no
     and not exists (select 1 from app.supply_link l where l.business_id = b.id and (exists (select 1 from app.email_suppression s where s.address = l.email)
       or exists (select 1 from app.contact_consent c where c.email = l.email and c.brand_id = 'boook' and c.channel = 'email' and c.status = 'withdrawn'))) $$;
create function app.supply_link_new(p_business uuid, p_email text, p_for interval) returns text language plpgsql security definer set search_path = app, pg_temp as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin insert into app.supply_link (token_hash, business_id, email, expires_at) values (app.token_hash(v), p_business, lower(p_email), now() + p_for); return v; end $$;
create function app.supply_host(p text) returns text language sql immutable set search_path = app, pg_temp as $$ select regexp_replace(lower(substring(p from '^https?://([^/:?#]+)')), '^www\.', '') $$;
-- The switch for every email to a business that has no account yet.
create function app.supply_mail_on() returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select app.setting_bool('supply_invites_on') and length(coalesce(app.setting_text('supply_mail_address'), '')) >= 10 $$;
create function app.supply_photo_urls(i app.supply_item) returns text[] language sql stable security definer set search_path = app, pg_temp as $$
  select case when i.url is not null then i.photos else coalesce((select array_agg('/api/supply-photo/' || p.id order by p.sort, p.created_at) from app.supply_photo p where p.item_id = i.id), '{}') end $$;

-- ------------------------------------------------------------------ the import (server job, one province or all)
-- p = {release, regions, rows: [LocalBusiness of the kit]}, called in batches; then app.supply_import_done. An unclaimed business is
-- refreshed; a claimed, removed or staff-hidden one is never touched.
create function app.supply_import(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; b app.supply_business; v_new integer := 0; v_same integer := 0; v_skip integer := 0; k text; v_kinds text[]; v_email text; v_status text;
begin
  for r in select * from jsonb_array_elements(p -> 'rows') loop
    v_kinds := array(select jsonb_array_elements_text(r -> 'kinds'));
    if 'car' = any (v_kinds) or cardinality(v_kinds) = 0 then v_skip := v_skip + 1; continue; end if;
    v_status := case when (r ->> 'listed')::boolean then 'listed' else 'held' end; v_email := lower(nullif(r ->> 'email', ''));
    select * into b from app.supply_business where source = 'overture' and source_id = r ->> 'id' for update;
    if found then
      if b.customer_id is not null or b.status in ('removed', 'blocked') then v_skip := v_skip + 1; update app.supply_business set release = p ->> 'release' where id = b.id; continue; end if;
      update app.supply_business set name = r ->> 'name', style = r ->> 'style', region = r ->> 'region', town = nullif(r ->> 'town', ''), town_slug = nullif(app.supply_slug(r ->> 'town'), ''),
        lat = (r ->> 'lat')::numeric, lng = (r ->> 'lng')::numeric, website = nullif(r ->> 'website', ''), contact_phone = nullif(r ->> 'phone', ''), release = p ->> 'release',
        -- a dead or sold address keeps it hidden until its own site answers again
        status = case when b.site_state in ('parked', 'moved') and b.website is not distinct from nullif(r ->> 'website', '') then 'held' else v_status end,
        site_checked_at = case when b.website is distinct from nullif(r ->> 'website', '') then null else b.site_checked_at end,
        contact_email = coalesce(case when b.email_url is not null and b.website is not distinct from nullif(r ->> 'website', '') then b.contact_email end, v_email),
        email_url = case when b.website is not distinct from nullif(r ->> 'website', '') then b.email_url end
      where id = b.id;
      v_same := v_same + 1; continue;
    end if;
    insert into app.supply_business (source, source_id, slug, name, style, kinds, region, town, town_slug, lat, lng, website, status, contact_email, contact_phone, release)
    values ('overture', r ->> 'id', app.supply_new_slug(r ->> 'name', r ->> 'town'), r ->> 'name', r ->> 'style', v_kinds, r ->> 'region', nullif(r ->> 'town', ''), nullif(app.supply_slug(r ->> 'town'), ''),
      (r ->> 'lat')::numeric, (r ->> 'lng')::numeric, nullif(r ->> 'website', ''), v_status, v_email, nullif(r ->> 'phone', ''), p ->> 'release') returning * into b;
    foreach k in array v_kinds loop insert into app.supply_item (business_id, kind, title) values (b.id, k, b.name); end loop;
    v_new := v_new + 1;
  end loop;
  return jsonb_build_object('new', v_new, 'same', v_same, 'skipped', v_skip);
end $$;
-- After the whole read of these provinces: a business that the release no longer has is hidden, not deleted.
create function app.supply_import_done(p_release text, p_regions text[]) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  update app.supply_business set status = 'held', removed_reason = 'not in the newest map data' where source = 'overture' and customer_id is null and status = 'listed' and region = any (p_regions) and release is distinct from p_release;
  get diagnostics n = row_count;
  return app.supply_counts() || jsonb_build_object('hidden_now', n);
end $$;
-- counts only: a job prints this in a public log
create function app.supply_counts() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('listed', count(*) filter (where status = 'listed'), 'held', count(*) filter (where status = 'held'), 'removed', count(*) filter (where status = 'removed'),
    'claimed', count(*) filter (where customer_id is not null), 'site_read', count(*) filter (where site_checked_at is not null), 'site_waiting', count(*) filter (where site_checked_at is null and website is not null and status = 'listed'),
    'email_published', count(*) filter (where email_url is not null), 'mailable', count(*) filter (where customer_id is null and app.supply_mailable(b)), 'invited', count(*) filter (where invited_at is not null),
    'by_region', (select coalesce(jsonb_object_agg(region, n), '{}') from (select region, count(*) n from app.supply_business where status = 'listed' group by 1) x),
    'by_kind', (select coalesce(jsonb_object_agg(kind, n), '{}') from (select i.kind, count(*) n from app.supply_item i join app.supply_business y on y.id = i.business_id where y.status = 'listed' and i.status = 'live' group by 1) x))
  from app.supply_business b $$;

-- the next sites to read, and what was read (the kit's readSite)
create function app.supply_sites_due(p_regions text[], p_limit integer) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'website', website, 'kind', kinds[1])), '[]'::jsonb) from (
    select id, website, kinds from app.supply_business where website is not null and customer_id is null and status in ('listed', 'held') and region = any (p_regions) and source = 'overture'
      and (site_checked_at is null or site_checked_at < now() - interval '60 days') order by status = 'listed' desc, site_checked_at nulls first, id limit least(p_limit, 500)) x $$;
create function app.supply_site_result(p jsonb) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; n integer := 0; v_ok boolean;
begin
  for r in select * from jsonb_array_elements(p) loop
    v_ok := r ->> 'state' = 'ok';
    update app.supply_business set site_state = r ->> 'state', site_checked_at = now(), no_solicit = no_solicit or coalesce((r ->> 'noSolicit')::boolean, false),
      offers = case when v_ok then array(select jsonb_array_elements_text(r -> 'offers')) else offers end,
      contact_email = case when v_ok and r ->> 'email' is not null then r ->> 'email' else contact_email end,
      -- the address is taken as published only while the site still shows it
      email_url = case when v_ok then r ->> 'emailUrl' else email_url end, email_seen_at = case when v_ok and r ->> 'emailUrl' is not null then now() else email_seen_at end,
      status = case when r ->> 'state' in ('parked', 'moved') and status = 'listed' then 'held' else status end
    where id = (r ->> 'id')::uuid and customer_id is null;
    if not found then continue; end if;
    if v_ok then
      update app.supply_item set price_cents = (r #>> '{price,cents}')::integer, price_unit = r #>> '{price,unit}', price_url = r #>> '{price,url}', price_seen_at = case when r #>> '{price,cents}' is null then null else now() end
      where business_id = (r ->> 'id')::uuid;
      if (select kinds from app.supply_business where id = (r ->> 'id')::uuid) = array['boat'] and r -> 'offers' ? 'jet_ski' then
        update app.supply_business set kinds = array['boat', 'jet_ski'] where id = (r ->> 'id')::uuid;
        insert into app.supply_item (business_id, kind, title) select id, 'jet_ski', name from app.supply_business where id = (r ->> 'id')::uuid;
      end if;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ public reads (no address, phone or email in any of them)
create function app.supply_card(i app.supply_item, b app.supply_business) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', i.id, 'slug', b.slug, 'kind', i.kind, 'title', i.title, 'business', b.name, 'style', b.style, 'town', b.town, 'region', b.region, 'price_cents', i.price_cents, 'price_unit', i.price_unit,
    'offers', to_jsonb(b.offers[1:6]), 'photo', (app.supply_photo_urls(i))[1], 'claimed', b.customer_id is not null or b.source = 'ajar', 'url', i.url) $$;
-- p = {kind, region, town, lat, lng, page}. Claimed pages first, then the ones that say the most.
create function app.supply_list(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_kind text := p ->> 'kind'; v_region text := nullif(p ->> 'region', ''); v_town text := nullif(p ->> 'town', ''); v_lat double precision := (p ->> 'lat')::double precision; v_lng double precision := (p ->> 'lng')::double precision;
  v_page integer := greatest(1, least(coalesce((p ->> 'page')::integer, 1), 500)); v_size integer := greatest(1, least(coalesce((p ->> 'size')::integer, 24), 48)); v_total integer; v_items jsonb; v_name text;
begin
  if not app.setting_bool('supply_on') then return jsonb_build_object('total', 0, 'items', '[]'::jsonb, 'town', null); end if;
  select count(*), min(b.town) into v_total, v_name from app.supply_item i join app.supply_business b on b.id = i.business_id
    where i.kind = v_kind and i.status = 'live' and b.status = 'listed' and i.kind <> 'car' and (v_region is null or b.region = v_region) and (v_town is null or b.town_slug = v_town)
      and (v_lat is null or (b.lat between v_lat - 0.6 and v_lat + 0.6 and b.lng between v_lng - 0.9 and v_lng + 0.9));
  select coalesce(jsonb_agg(c), '[]'::jsonb) into v_items from (
    select app.supply_card(i, b) c from app.supply_item i join app.supply_business b on b.id = i.business_id
    where i.kind = v_kind and i.status = 'live' and b.status = 'listed' and i.kind <> 'car' and (v_region is null or b.region = v_region) and (v_town is null or b.town_slug = v_town)
      and (v_lat is null or (b.lat between v_lat - 0.6 and v_lat + 0.6 and b.lng between v_lng - 0.9 and v_lng + 0.9))
    order by (b.customer_id is not null) desc, case when v_lat is null then 0 else round(app.km_between(v_lat, v_lng, b.lat::double precision, b.lng::double precision)::numeric / 15) end,
      (i.price_cents is not null)::integer * 3 + cardinality(b.offers) desc, b.name, i.id
    limit v_size offset (v_page - 1) * v_size) x;
  return jsonb_build_object('total', v_total, 'items', v_items, 'town', v_name, 'pages', ceil(v_total::numeric / v_size));
end $$;
-- counts by province and by town: the hub pages, and which town pages are worth a search engine's visit (3 businesses)
create function app.supply_places(p_kind text, p_region text default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_region is null then
    (select coalesce(jsonb_agg(jsonb_build_object('region', region, 'n', n) order by n desc), '[]'::jsonb) from (select b.region, count(*) n from app.supply_item i join app.supply_business b on b.id = i.business_id
      where i.kind = p_kind and i.status = 'live' and b.status = 'listed' and app.setting_bool('supply_on') group by 1) x)
  else (select coalesce(jsonb_agg(jsonb_build_object('slug', town_slug, 'town', town, 'n', n) order by n desc, town), '[]'::jsonb) from (select b.town_slug, min(b.town) town, count(*) n from app.supply_item i join app.supply_business b on b.id = i.business_id
      where i.kind = p_kind and i.status = 'live' and b.status = 'listed' and b.region = p_region and b.town_slug is not null and app.setting_bool('supply_on') group by 1 order by 3 desc limit 300) x) end $$;
create function app.supply_rich(b app.supply_business) returns boolean language sql immutable set search_path = app, pg_temp as $$
  -- enough of its own on the page to be worth finding: managed by the business, or at least three facts from its own site
  select b.source <> 'ajar' and (b.customer_id is not null or cardinality(b.offers) >= 3) $$;
create function app.supply_page(p_slug text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', b.id, 'slug', b.slug, 'name', b.name, 'style', b.style, 'kinds', b.kinds, 'region', b.region, 'town', b.town, 'town_slug', b.town_slug, 'lat', b.lat, 'lng', b.lng, 'website', b.website,
    'offers', b.offers, 'about', b.about, 'claimed', b.customer_id is not null, 'rich', app.supply_rich(b), 'checked_at', b.site_checked_at, 'updated_at', b.updated_at, 'from_map', b.source = 'overture',
    'items', (select coalesce(jsonb_agg(app.supply_card(i, b) || jsonb_build_object('description', i.description, 'capacity', i.capacity, 'details', i.details, 'price_seen_at', i.price_seen_at, 'from_site', i.price_url is not null, 'photos', to_jsonb(app.supply_photo_urls(i)),
        'single', i.single, 'taken', (select coalesce(jsonb_agg(jsonb_build_array(lower(h.during), upper(h.during)) order by h.during), '[]'::jsonb) from app.supply_hold h where h.item_id = i.id and upper(h.during) >= current_date)) order by i.created_at), '[]'::jsonb)
      from app.supply_item i where i.business_id = b.id and i.status = 'live' and i.kind <> 'car'))
  from app.supply_business b where b.slug = p_slug and b.status = 'listed' and b.source <> 'ajar' and app.setting_bool('supply_on') $$;
create function app.supply_sitemap() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when not app.setting_bool('supply_on') then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('path', path, 'lastmod', lastmod) order by path), '[]'::jsonb) from (
    select '/find/b/' || b.slug path, b.updated_at lastmod from app.supply_business b where b.status = 'listed' and app.supply_rich(b) and exists (select 1 from app.supply_item i where i.business_id = b.id and i.status = 'live' and i.kind <> 'car')
    union all select '/find/' || app.supply_kind_path(i.kind), max(b.updated_at) from app.supply_item i join app.supply_business b on b.id = i.business_id where i.status = 'live' and i.kind <> 'car' and b.status = 'listed' group by i.kind
    union all select '/find/' || app.supply_kind_path(i.kind) || '/' || lower(b.region), max(b.updated_at) from app.supply_item i join app.supply_business b on b.id = i.business_id where i.status = 'live' and i.kind <> 'car' and b.status = 'listed' group by i.kind, b.region having count(*) >= 3
    union all select '/find/' || app.supply_kind_path(i.kind) || '/' || lower(b.region) || '/' || b.town_slug, max(b.updated_at) from app.supply_item i join app.supply_business b on b.id = i.business_id
      where i.status = 'live' and i.kind <> 'car' and b.status = 'listed' and b.town_slug is not null group by i.kind, b.region, b.town_slug having count(*) >= 3) x) end $$;

-- ------------------------------------------------------------------ the feed to Ajar (kit supply, SupplyItem). Only listings whose home is here.
create function app.supply_feed(p_cursor text default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with x as (
    select 's' || i.id as id, i.kind, i.title, b.name business, b.town, b.region, b.lat, b.lng, i.price_cents, i.price_unit, to_jsonb(app.supply_photo_urls(i)) photos, '/find/b/' || b.slug path, b.customer_id is not null claimed, greatest(i.updated_at, b.updated_at) updated_at
      from app.supply_item i join app.supply_business b on b.id = i.business_id where i.status = 'live' and i.kind <> 'car' and i.url is null and b.source <> 'ajar' and b.status = 'listed' and app.setting_bool('supply_on')
    union all
    select 'l' || l.id, case l.category when 'boat' then 'boat' else 'stay' end, l.title, 'BOOOK', coalesce(c.name, l.location_label), 'ON', null, null, nullif(l.price_cents, 0), case when l.price_cents > 0 then l.price_unit end,
      l.images, '/book/' || l.slug, true, l.updated_at
      from app.listing l left join app.city c on c.id = l.city_id where l.status = 'live' and not l.is_sample and l.category in ('property', 'boat') and l.market <> 'USA'),
  pg as (select * from x where p_cursor is null or id collate "C" > p_cursor collate "C" order by id collate "C" limit 501),
  pg500 as (select * from pg order by id collate "C" limit 500)
  select jsonb_build_object('v', 1, 'items', (select coalesce(jsonb_agg(to_jsonb(p) || '{"country": "CA", "home": "boook"}'::jsonb order by id collate "C"), '[]'::jsonb) from pg500 p),
    'next', case when (select count(*) from pg) > 500 then (select max(id collate "C") from pg500) end) $$;
-- Ajar's own members' stays, boats, jet skis and chauffeurs, shown here and booked there. p = every item of a complete read.
create function app.supply_ajar_sync(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; v_b uuid; n integer := 0; v_gone integer; v_bad integer := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    if r ->> 'home' is distinct from 'ajar' or r ->> 'url' !~ '^https://ajar\.rent/' or r ->> 'kind' not in ('stay', 'boat', 'jet_ski', 'chauffeur') or r ->> 'region' !~ '^[A-Z]{2}$' then continue; end if;
    begin     -- one odd item is left out, never the whole read
    insert into app.supply_business (source, source_id, slug, name, kinds, region, town, town_slug, lat, lng)
      values ('ajar', r ->> 'id', app.supply_new_slug('ajar ' || (r ->> 'title'), r ->> 'town'), r ->> 'business', array[r ->> 'kind'], r ->> 'region', nullif(r ->> 'town', ''), nullif(app.supply_slug(r ->> 'town'), ''), (r ->> 'lat')::numeric, (r ->> 'lng')::numeric)
      on conflict (source, source_id) do update set name = excluded.name, kinds = excluded.kinds, region = excluded.region, town = excluded.town, town_slug = excluded.town_slug, lat = excluded.lat, lng = excluded.lng,
        status = case when app.supply_business.status in ('removed', 'blocked') then app.supply_business.status else 'listed' end returning id into v_b;
    insert into app.supply_item (business_id, source_id, url, kind, title, price_cents, price_unit, photos) values (v_b, r ->> 'id', r ->> 'url', r ->> 'kind', r ->> 'title',
        case when r ->> 'price_unit' in ('night', 'hour', 'day', 'week', 'trip') then (r ->> 'price_cents')::integer end, case when r ->> 'price_unit' in ('night', 'hour', 'day', 'week', 'trip') and r ->> 'price_cents' is not null then r ->> 'price_unit' end,
        array(select jsonb_array_elements_text(coalesce(r -> 'photos', '[]'::jsonb))))
      on conflict (source_id) do update set url = excluded.url, kind = excluded.kind, title = excluded.title, price_cents = excluded.price_cents, price_unit = excluded.price_unit, photos = excluded.photos, status = 'live';
    n := n + 1;
    exception when check_violation or not_null_violation or numeric_value_out_of_range or invalid_text_representation then v_bad := v_bad + 1;
    end;
  end loop;
  update app.supply_business set status = 'held' where source = 'ajar' and status = 'listed' and source_id not in (select x ->> 'id' from jsonb_array_elements(p) x);
  get diagnostics v_gone = row_count;
  return jsonb_build_object('shown', n, 'hidden', v_gone, 'odd', v_bad);
end $$;

-- ------------------------------------------------------------------ invitations
-- The next invitations: at most the daily cap, only in the chosen provinces, one per email address, ever.
create function app.supply_invites_take(p_limit integer default 5) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.supply_business; v_token text; v_out jsonb := '[]'::jsonb; v_left integer; v_sent integer; v_bad integer;
begin
  if not app.supply_mail_on() then return v_out; end if;
  perform pg_advisory_xact_lock(hashtext('supply_invites'));
  -- more than 3 in 100 of the last 30 days' invitations bounced, or anyone complained: stop, tell the Admins
  select count(*), count(*) filter (where s.reason = 'bounce') into v_sent, v_bad from app.supply_business x left join app.email_suppression s on s.address = x.contact_email where x.invited_at > now() - interval '30 days';
  if (v_bad >= 3 and v_bad * 100 > v_sent * 3) or exists (select 1 from app.supply_business x join app.email_suppression s on s.address = x.contact_email and s.reason = 'complaint' where x.invited_at > now() - interval '30 days') then
    update app.setting set value = 'false' where key = 'supply_invites_on';
    perform app.alert_raise('supply_invites_stopped', 'Invitations stopped themselves', v_bad || ' of ' || v_sent || ' invitations bounced, or someone marked one as spam. Check the list before you switch them on again.', '/staff/supply', 'supply-stop:' || current_date);
    return v_out;
  end if;
  select greatest(0, app.setting_int('supply_invite_daily') - count(*))::integer into v_left from app.supply_business where invited_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto';
  for b in select * from app.supply_business x where x.customer_id is null and x.invited_at is null and x.source = 'overture' and app.setting('supply_invite_regions') ? x.region and app.supply_mailable(x)
      and not exists (select 1 from app.supply_business o where o.contact_email = x.contact_email and o.invited_at is not null)
      and exists (select 1 from app.supply_item i where i.business_id = x.id and i.status = 'live')
      order by cardinality(x.offers) desc, x.id limit least(v_left, p_limit) for update skip locked loop
    if exists (select 1 from app.supply_business o where o.contact_email = b.contact_email and o.invited_at is not null) then continue; end if;
    v_token := app.supply_link_new(b.id, b.contact_email, interval '180 days');
    update app.supply_business set invited_at = now() where id = b.id;
    v_out := v_out || jsonb_build_object('id', b.id, 'to', b.contact_email, 'name', b.name, 'slug', b.slug, 'token', v_token, 'kind', b.kinds[1], 'region', b.region, 'seen_url', b.email_url);
  end loop;
  return v_out;
end $$;
-- the email could not be queued: the business waits for a later run
create function app.supply_invite_undo(p_business uuid) returns void language sql security definer set search_path = app, pg_temp as $$ update app.supply_business set invited_at = null where id = p_business and customer_id is null $$;

-- ------------------------------------------------------------------ claim or remove
-- The link in an email: what it opens. Reading it changes nothing.
create function app.supply_claim_view(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('name', b.name, 'slug', b.slug, 'town', b.town, 'region', b.region, 'claimed', b.customer_id is not null, 'removed', b.status = 'removed') from app.supply_link l join app.supply_business b on b.id = l.business_id where l.token_hash = app.token_hash(p_token) and l.expires_at > now() $$;
-- The button on that page. The link went to the business's own address, so holding it proves who they are: the account is for that
-- address, whatever the page holds by now.
create function app.supply_claim_use(p_token text, p_via text default 'web') returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.supply_business; v_c uuid; v_email text; v_session text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select b2.* into b from app.supply_business b2 where b2.id = (select l.business_id from app.supply_link l where l.token_hash = app.token_hash(p_token) and l.expires_at > now()) for update;
  select l.email into v_email from app.supply_link l where l.token_hash = app.token_hash(p_token);
  if b.id is null or v_email is null then raise exception 'This link has ended. Ask for a new one on the business page.'; end if;
  if b.status = 'removed' then raise exception 'This page was removed at your request. Write to us to bring it back.'; end if;
  if b.status = 'blocked' then raise exception 'Our team is checking this page. Write to us and we help you.'; end if;
  if b.customer_id is not null then raise exception 'This page is already claimed. Sign in with your email address.'; end if;
  insert into app.customer (kind, name, email, email_verified) values ('partner', b.name, v_email, true) on conflict (email) where email is not null and deleted_at is null do update set email_verified = true returning id into v_c;
  update app.supply_business set customer_id = v_c, claimed_at = now(), status = 'listed', removed_reason = null where id = b.id;
  delete from app.supply_link where business_id = b.id;
  insert into app.customer_session (token_hash, customer_id, expires_at, via) values (app.token_hash(v_session), v_c, now() + interval '30 days', case when p_via = 'app' then 'app' else 'web' end);
  perform app.alert_raise('supply_claim', b.name || ' claimed its page', 'Say hello and help them add photos and prices.', '/staff/supply', 'claim:' || b.id);
  return jsonb_build_object('session', v_session, 'business_id', b.id);
end $$;
create function app.supply_remove_use(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.supply_business; v_email text;
begin
  select l.email into v_email from app.supply_link l where l.token_hash = app.token_hash(p_token) and l.expires_at > now();
  update app.supply_business set status = 'removed', removed_reason = 'asked by the business' where id = (select l.business_id from app.supply_link l where l.token_hash = app.token_hash(p_token) and l.expires_at > now()) and customer_id is null returning * into b;
  if not found then raise exception 'This link has ended. Ask for a new one on the business page.'; end if;
  perform app.unsubscribe(v_email);
  if b.contact_email is distinct from v_email and b.contact_email is not null then perform app.unsubscribe(b.contact_email); end if;
  return jsonb_build_object('name', b.name);
end $$;
-- "Is this your business?" on its page. An address on the business's own domain, or the one it publishes, gets the link at once;
-- any other goes to staff. The answer on screen is the same, so nobody learns which address we hold.
create function app.supply_claim_ask(p_slug text, p_email text, p_why text, p_rate_key text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.supply_business; v_email text := lower(trim(p_email)); v_host text;
begin
  if v_email !~ '^[^\s@]+@[^\s@]+\.[a-z]{2,}$' then raise exception 'Type your email address.'; end if;
  if not app.rate_limit('supply-claim:' || coalesce(p_rate_key, 'none'), 6, interval '1 hour') then raise exception 'That is a lot of tries. Wait an hour, then try again.' using errcode = 'P0429'; end if;
  select * into b from app.supply_business where slug = p_slug and source <> 'ajar' for update;
  if not found then raise exception 'That page was not found.'; end if;
  if b.customer_id is not null then return null; end if;
  v_host := app.supply_host(b.website);
  -- a web address that several businesses share (a chain, a web host) proves nothing about this one
  if b.website ~ '~' or exists (select 1 from app.supply_business o where o.id <> b.id and app.supply_host(o.website) = v_host) then v_host := null; end if;
  if (v_email = b.contact_email and b.email_url is not null) or (v_host is not null and split_part(v_email, '@', 2) = v_host and b.site_state = 'ok') then
    if not app.rate_limit('supply-claim-to:' || b.id || ':' || v_email, 4, interval '1 day') then return null; end if;
    return jsonb_build_object('token', app.supply_link_new(b.id, v_email, interval '2 days'), 'email', v_email, 'name', b.name);
  end if;
  perform app.todo_open('supply', case when p_why = 'remove' then 'Check a removal request: ' else 'Check a claim: ' end || b.name, v_email || ' says this is their business. Call the number on its own website before you say yes.', 'sales', '/staff/supply?q=' || b.slug, 'supply-claim:' || b.id || ':' || v_email, 2, current_date + 1);
  return null;
end $$;

-- ------------------------------------------------------------------ the business's own account
create function app.supply_join(p_email text, p_name text, p_rate_key text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text := lower(trim(p_email));
begin
  if v_email !~ '^[^\s@]+@[^\s@]+\.[a-z]{2,}$' then raise exception 'Type your email address.'; end if;
  if not app.rate_limit('supply-join:' || coalesce(p_rate_key, 'none'), 6, interval '1 hour') then raise exception 'That is a lot of tries. Wait an hour, then try again.' using errcode = 'P0429'; end if;
  insert into app.customer (kind, name, email) values ('partner', nullif(left(trim(p_name), 120), ''), v_email) on conflict (email) where email is not null and deleted_at is null do nothing;
  return app.account_link_start(v_email, null);
end $$;
create function app.supply_need(p_session text) returns uuid language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v uuid := app.account_who(p_session);
begin if v is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if; return v; end $$;
create function app.supply_mine_item(p_session text, p_item uuid) returns app.supply_item language plpgsql stable security definer set search_path = app, pg_temp as $$
declare i app.supply_item; v uuid := app.supply_need(p_session);
begin
  select i2.* into i from app.supply_item i2 join app.supply_business b on b.id = i2.business_id where i2.id = p_item and b.customer_id = v and i2.status <> 'removed' and b.status <> 'removed';
  if not found then raise exception 'That listing was not found.'; end if;
  return i;
end $$;
create function app.supply_mine(p_session text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v uuid := app.supply_need(p_session);
begin
  return jsonb_build_object(
    'businesses', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'slug', b.slug, 'name', b.name, 'town', b.town, 'region', b.region, 'website', b.website, 'about', b.about, 'status', b.status,
      'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'description', i.description, 'price_cents', i.price_cents, 'price_unit', i.price_unit, 'capacity', i.capacity, 'single', i.single, 'status', case when b.status = 'blocked' and i.status = 'live' then 'blocked' else i.status end, 'details', i.details, 'share_ok', i.share_ok,
          'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', ph.id) order by ph.sort, ph.created_at), '[]'::jsonb) from app.supply_photo ph where ph.item_id = i.id),
          'holds', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'from', lower(h.during), 'to', upper(h.during) - 1, 'booked', h.request_id is not null) order by h.during), '[]'::jsonb) from app.supply_hold h where h.item_id = i.id and upper(h.during) >= current_date)) order by i.created_at desc), '[]'::jsonb)
        from app.supply_item i where i.business_id = b.id and i.status <> 'removed')) order by b.created_at desc), '[]'::jsonb) from app.supply_business b where b.customer_id = v and b.status <> 'removed'),
    -- a visitor's name, email and phone are shown only after the business says yes
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('ask_id', a.id, 'number', r.number, 'item', i.title, 'from', r.from_date, 'to', r.to_date, 'guests', r.guests, 'message', r.message, 'asked_at', a.asked_at, 'answer', a.answer, 'open', a.answer is null and r.status = 'open',
        'contact', case when a.answer = 'yes' then jsonb_build_object('name', r.name, 'email', r.email, 'phone', r.phone) end) order by a.asked_at desc), '[]'::jsonb)
      from (select a2.* from app.supply_ask a2 join app.supply_item i2 on i2.id = a2.item_id join app.supply_business b2 on b2.id = i2.business_id where b2.customer_id = v order by a2.asked_at desc limit 200) a
      join app.supply_request r on r.id = a.request_id join app.supply_item i on i.id = a.item_id));
end $$;
-- staff look at a new listing, and again after its owner made the change they asked for
create function app.supply_review(p_item uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.supply_item; b app.supply_business;
begin
  select * into i from app.supply_item where id = p_item; select * into b from app.supply_business where id = i.business_id;
  update app.todo set done_at = null, closed_note = null where ref = 'supply-item:' || i.id and done_at is not null;
  perform app.todo_open('supply', case when i.kind = 'car' then 'Send an owner''s car to the partner: ' else 'Review a new listing: ' end || i.title, b.name || ', ' || coalesce(b.town, b.region) || '. Check that it is real, then publish it or say what to change.', 'sales', '/staff/supply', 'supply-item:' || i.id, 1, current_date);
  perform app.alert_raise('supply_post', 'New listing to review', i.title || ' in ' || coalesce(b.town, b.region) || '.', '/staff/supply', 'supply-item:' || i.id);
end $$;
-- p = {id?, business_id?, business, website, kind, town, region, title, description, price_cents, price_unit, capacity, single, share_ok, details}
create function app.supply_item_save(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_c uuid := app.supply_need(p_session); i app.supply_item; b app.supply_business; v_kind text := p ->> 'kind'; v_new boolean := false; v_title text := trim(p ->> 'title'); v_price integer := (p ->> 'price_cents')::integer; v_unit text := nullif(p ->> 'price_unit', '');
begin
  if length(coalesce(v_title, '')) < 5 then raise exception 'Give the listing a title of at least 5 letters.'; end if;
  if v_price is null then v_unit := null; elsif v_unit is null then raise exception 'Pick what the price is for: a night, an hour, a day, a week or a trip.'; end if;
  if v_price is not null and v_price not between 100 and 10000000 then raise exception 'Check the price.'; end if;
  if p ->> 'id' is not null then
    i := app.supply_mine_item(p_session, (p ->> 'id')::uuid);
    update app.supply_item set title = left(v_title, 160), description = nullif(left(trim(p ->> 'description'), 4000), ''), price_cents = v_price, price_unit = v_unit, price_url = null, price_seen_at = null, capacity = (p ->> 'capacity')::integer,
      single = coalesce((p ->> 'single')::boolean, false), details = coalesce(p -> 'details', details), status = case when status = 'declined' then 'review' else status end where id = i.id returning * into i;
    if i.status = 'review' then perform app.supply_review(i.id); end if;
  else
    if v_kind not in ('stay', 'boat', 'jet_ski', 'chauffeur', 'car') or v_kind is null then raise exception 'Pick what you are listing.'; end if;
    if v_kind = 'car' and not coalesce((p ->> 'share_ok')::boolean, false) then raise exception 'Cars on this site are rented through our partner CarmaCars.ca. Tick the box to agree that we send them your car for approval.'; end if;
    if not app.rate_limit('supply-post:' || v_c, 30, interval '1 day') then raise exception 'You can add 30 listings a day. Please go on tomorrow, or write to us to add a whole fleet.' using errcode = 'P0429'; end if;
    if p ->> 'business_id' is not null then
      select * into b from app.supply_business where id = (p ->> 'business_id')::uuid and customer_id = v_c and status <> 'removed';
      if not found then raise exception 'That business was not found.'; end if;
      update app.supply_business set kinds = array(select distinct unnest(kinds || v_kind)) where id = b.id;
    else
      if length(coalesce(trim(p ->> 'business'), '')) < 2 then raise exception 'Type the name people should see: your business, or your first name.'; end if;
      if coalesce(p ->> 'region', '') not in ('ON', 'QC', 'BC', 'AB', 'MB', 'SK', 'NS', 'NB', 'PE', 'NL', 'YT', 'NT', 'NU') or length(coalesce(trim(p ->> 'town'), '')) < 2 then raise exception 'Type the town and pick the province.'; end if;
      if nullif(p ->> 'website', '') is not null and p ->> 'website' !~ '^https?://[^\s<>"]{3,250}$' then raise exception 'Type the website with https:// in front, or leave it empty.'; end if;
      insert into app.supply_business (source, slug, name, style, kinds, region, town, town_slug, website, customer_id, claimed_at, contact_email)
        select 'posted', app.supply_new_slug(p ->> 'business', p ->> 'town'), left(trim(p ->> 'business'), 160), 'owner', array[v_kind], p ->> 'region', left(trim(p ->> 'town'), 80), nullif(app.supply_slug(p ->> 'town'), ''), nullif(p ->> 'website', ''), v_c, now(), c.email from app.customer c where c.id = v_c returning * into b;
      -- the middle of the town, from the businesses already there: near enough for "close to me"
      update app.supply_business x set (lat, lng) = (select round(avg(y.lat), 2), round(avg(y.lng), 2) from app.supply_business y where y.town_slug = x.town_slug and y.region = x.region and y.lat is not null) where x.id = b.id;
    end if;
    insert into app.supply_item (business_id, kind, title, description, price_cents, price_unit, capacity, single, share_ok, details, status)
      values (b.id, v_kind, left(v_title, 160), nullif(left(trim(p ->> 'description'), 4000), ''), v_price, v_unit, (p ->> 'capacity')::integer, coalesce((p ->> 'single')::boolean, true), v_kind = 'car', coalesce(p -> 'details', '{}'::jsonb), 'review') returning * into i;
    v_new := true;
    perform app.supply_review(i.id);
  end if;
  return jsonb_build_object('id', i.id, 'new', v_new, 'status', i.status, 'kind', i.kind);
end $$;
create function app.supply_business_save(p_session text, p jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.supply_need(p_session);
begin
  if length(coalesce(trim(p ->> 'name'), '')) < 2 then raise exception 'Type the business name.'; end if;
  if nullif(p ->> 'website', '') is not null and p ->> 'website' !~ '^https?://[^\s<>"]{3,250}$' then raise exception 'Type the website with https:// in front, or leave it empty.'; end if;
  update app.supply_business set name = left(trim(p ->> 'name'), 160), about = nullif(left(trim(p ->> 'about'), 4000), ''), website = nullif(p ->> 'website', '') where id = (p ->> 'id')::uuid and customer_id = v and status <> 'removed';
  if not found then raise exception 'That business was not found.'; end if;
end $$;
-- p_do: hide, show, remove
create function app.supply_item_state(p_session text, p_item uuid, p_do text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.supply_item := app.supply_mine_item(p_session, p_item);
begin
  if p_do = 'show' and i.status <> 'hidden' then raise exception '%', case i.status when 'declined' then 'Make the change we asked for and save it: then we look again.' else 'We are still checking this listing.' end; end if;
  if p_do not in ('hide', 'show', 'remove') then raise exception 'That action is not available.'; end if;
  if p_do = 'hide' and i.status <> 'live' then raise exception 'This listing is not on the site now.'; end if;
  update app.supply_item set status = case p_do when 'hide' then 'hidden' when 'show' then 'live' else 'removed' end where id = i.id;
end $$;
create function app.supply_hold_add(p_session text, p_item uuid, p_from date, p_to date) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.supply_item := app.supply_mine_item(p_session, p_item);
begin
  if p_from is null or p_to is null or p_to < p_from or p_from < current_date - 1 or p_to > current_date + 1100 then raise exception 'Pick a first and a last day, from today on.'; end if;
  insert into app.supply_hold (item_id, during) values (i.id, daterange(p_from, p_to, '[]'));
exception when exclusion_violation then raise exception 'Some of these days are already taken.';
end $$;
create function app.supply_hold_drop(p_session text, p_hold uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.supply_need(p_session);
begin
  delete from app.supply_hold h using app.supply_item i, app.supply_business b where h.id = p_hold and h.request_id is null and i.id = h.item_id and b.id = i.business_id and b.customer_id = v;
  if not found then raise exception 'Those days are booked, or already free.'; end if;
end $$;
create function app.supply_photo_add(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.supply_item := app.supply_mine_item(p_session, (p ->> 'item_id')::uuid); v uuid;
begin
  if (select count(*) from app.supply_photo where item_id = i.id) >= 20 then raise exception 'A listing can have 20 photos.'; end if;
  insert into app.supply_photo (item_id, storage_key, content_type, bytes, sort) values (i.id, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, coalesce((select max(sort) + 1 from app.supply_photo where item_id = i.id), 0)) returning id into v;
  update app.supply_item set updated_at = now() where id = i.id;
  return jsonb_build_object('id', v);
end $$;
create function app.supply_photo_gone() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin insert into app.supply_file_gone (storage_key) values (old.storage_key) on conflict do nothing; return old; end $$;
create trigger supply_photo_gone after delete on app.supply_photo for each row execute function app.supply_photo_gone();
-- the files to delete from the store now; p_done are the ones deleted since the last call
create function app.supply_files_gone(p_done text[] default '{}') returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from app.supply_file_gone where storage_key = any (p_done);
  return (select coalesce(jsonb_agg(storage_key), '[]'::jsonb) from (select storage_key from app.supply_file_gone order by created_at limit 50) x);
end $$;
create function app.supply_photo_drop(p_session text, p_photo uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.supply_need(p_session);
begin
  delete from app.supply_photo ph using app.supply_item i, app.supply_business b where ph.id = p_photo and i.id = ph.item_id and b.id = i.business_id and b.customer_id = v;
end $$;
-- public once the listing is live; before that for its owner and staff
create function app.supply_photo_get(p_id uuid, p_session text default null, p_staff uuid default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('key', ph.storage_key, 'content_type', ph.content_type, 'public', i.status = 'live' and b.status = 'listed' and i.kind <> 'car')
  from app.supply_photo ph join app.supply_item i on i.id = ph.item_id join app.supply_business b on b.id = i.business_id
  where ph.id = p_id and ((i.status = 'live' and b.status = 'listed' and i.kind <> 'car') or (b.customer_id = app.account_who(p_session)) or exists (select 1 from app.staff s where s.id = p_staff and s.active)) $$;

-- ------------------------------------------------------------------ requests
-- One business is asked at a time. Who gets the email: the account, or the published address when emails to businesses are on
-- (p_open: the server has their sending address). A business with no account gets at most 5 a day; staff call it about the rest.
create function app.supply_ask_mail(p_ask uuid, p_open boolean default true) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.supply_ask; r app.supply_request; i app.supply_item; b app.supply_business; v_token text; v_to text;
begin
  select * into a from app.supply_ask where id = p_ask; select * into r from app.supply_request where id = a.request_id; select * into i from app.supply_item where id = a.item_id; select * into b from app.supply_business where id = i.business_id for update;
  if b.customer_id is not null then select email into v_to from app.customer where id = b.customer_id and deleted_at is null;
  elsif p_open and app.supply_mail_on() and app.supply_mailable(b) and app.rate_limit('supply-ask-to:' || b.id, 5, interval '1 day') then
    v_to := b.contact_email; v_token := app.supply_link_new(b.id, v_to, interval '180 days');
    update app.supply_business set invited_at = coalesce(invited_at, now()) where id = b.id;
  end if;
  if v_to is null then
    perform app.todo_open('supply', 'Call ' || b.name || ' about request ' || r.number, 'They have no account and no email we may use. Dates: ' || r.from_date || ' to ' || r.to_date || '. Find the number on their website.', 'sales', '/staff/supply?q=' || b.slug, 'supply-ask:' || a.id, 1, current_date);
    update app.supply_ask set mailed_at = now() where id = a.id;
    return null;
  end if;
  return jsonb_build_object('ask_id', a.id, 'to', v_to, 'name', b.name, 'claimed', b.customer_id is not null, 'token', v_token, 'item', i.title, 'number', r.number, 'from', r.from_date, 'to_date', r.to_date, 'guests', r.guests, 'message', case when b.customer_id is not null then r.message end, 'seen_url', b.email_url, 'region', b.region);
end $$;
-- the email is in the outbox: it is not tried again
create function app.supply_mailed(p_id uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.supply_ask set mailed_at = now() where id = p_id;
  if not found then update app.supply_request set told_at = now() where id = p_id; end if;
end $$;
create function app.supply_request_new(p jsonb, p_rate_key text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.supply_item; b app.supply_business; r app.supply_request; v_c uuid; v_ask uuid; v_email text := lower(trim(p ->> 'email')); v_from date; v_to date;
begin
  if not app.rate_limit('supply-req:' || coalesce(p_rate_key, 'none'), 8, interval '1 hour') then raise exception 'That is a lot of requests. Wait an hour, then try again.' using errcode = 'P0429'; end if;
  begin v_from := (p ->> 'from')::date; v_to := coalesce(nullif(p ->> 'to', '')::date, v_from); exception when others then raise exception 'Pick the dates again.'; end;
  if v_from is null or v_from < (now() at time zone 'America/Toronto')::date or v_to < v_from or v_to > current_date + 730 then raise exception 'Pick a first day from today on, and a last day after it.'; end if;
  if length(coalesce(trim(p ->> 'name'), '')) < 2 then raise exception 'Type your name.'; end if;
  if coalesce(v_email, '') !~ '^[^\s@]+@[^\s@]+\.[a-z]{2,}$' then raise exception 'Type your email address, so the answer reaches you.'; end if;
  select i2.* into i from app.supply_item i2 join app.supply_business b2 on b2.id = i2.business_id where i2.id = (p ->> 'item_id')::uuid and i2.status = 'live' and i2.kind <> 'car' and i2.url is null and b2.status = 'listed' and app.setting_bool('supply_on');
  if not found then raise exception 'This listing is not available any more.'; end if;
  select * into b from app.supply_business where id = i.business_id;
  if i.kind = 'stay' and v_to = v_from then raise exception 'Pick a check-out day after the check-in day.'; end if;
  if i.single and exists (select 1 from app.supply_hold h where h.item_id = i.id and h.during && (case when i.kind = 'stay' then daterange(v_from, v_to) else daterange(v_from, v_to, '[]') end)) then raise exception 'Those dates are taken. Pick other dates.'; end if;
  insert into app.customer (kind, name, email, phone) values ('guest', left(trim(p ->> 'name'), 120), v_email, nullif(p ->> 'phone', '')) on conflict (email) where email is not null and deleted_at is null do nothing;
  select id into v_c from app.customer where email = v_email and deleted_at is null;
  insert into app.supply_request (customer_id, kind, name, email, phone, from_date, to_date, guests, message)
    values (v_c, i.kind, left(trim(p ->> 'name'), 120), v_email, nullif(p ->> 'phone', ''), v_from, v_to, (p ->> 'guests')::integer, nullif(left(trim(p ->> 'message'), 2000), '')) returning * into r;
  insert into app.supply_ask (request_id, item_id) values (r.id, i.id) returning id into v_ask;
  perform app.activity_add('placed', 'supply_request', r.id::text, 'Request ' || r.number || ' for ' || i.title, '/staff/supply', null);
  return jsonb_build_object('number', r.number, 'item', i.title, 'business', b.name, 'claimed', b.customer_id is not null, 'ask_id', v_ask);
end $$;
create function app.supply_answer(p_session text, p_ask uuid, p_yes boolean, p_note text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.supply_need(p_session); a app.supply_ask; r app.supply_request; i app.supply_item; b app.supply_business;
begin
  select a2.* into a from app.supply_ask a2 join app.supply_item i2 on i2.id = a2.item_id join app.supply_business b2 on b2.id = i2.business_id where a2.id = p_ask and b2.customer_id = v;
  if not found then raise exception 'That request was not found.'; end if;
  select * into r from app.supply_request where id = a.request_id for update;      -- two businesses cannot both say yes
  select * into a from app.supply_ask where id = a.id for update;
  if r.status <> 'open' or a.answer in ('yes', 'no', 'taken') then raise exception 'This request is already answered.'; end if;
  select * into i from app.supply_item where id = a.item_id; select * into b from app.supply_business where id = i.business_id;
  if p_yes then
    if i.single then
      begin insert into app.supply_hold (item_id, request_id, during) values (i.id, r.id, case when i.kind = 'stay' then daterange(r.from_date, r.to_date) else daterange(r.from_date, r.to_date, '[]') end);
      exception when exclusion_violation then raise exception 'Those dates are taken on your calendar. Free them first, or say no.'; end;
    end if;
    update app.supply_request set status = 'accepted' where id = r.id;
    update app.supply_ask set answer = 'taken', answered_at = now() where request_id = r.id and id <> a.id and (answer is null or answer = 'late');
  end if;
  update app.supply_ask set answer = case when p_yes then 'yes' else 'no' end, note = nullif(left(trim(p_note), 1000), ''), answered_at = now() where id = a.id;
  return jsonb_build_object('yes', p_yes, 'number', r.number, 'to', r.email, 'name', r.name, 'item', i.title, 'business', b.name, 'website', b.website, 'slug', b.slug, 'from', r.from_date, 'to_date', r.to_date, 'guests', r.guests, 'note', nullif(left(trim(p_note), 1000), ''),
    'business_email', (select email from app.customer where id = v));
end $$;
-- Every few minutes: an unanswered or refused request goes to the next nearest business of the same kind, up to the limit; then the
-- visitor is told that nobody could.
create function app.supply_chase(p_open boolean default true) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.supply_request; v_last app.supply_ask; v_first app.supply_business; c record; v_next uuid; v_hours integer := greatest(1, app.setting_int('supply_answer_hours')); v_max integer := app.setting_int('supply_ask_max');
  v_open boolean := p_open and app.supply_mail_on(); v_today date := (now() at time zone 'America/Toronto')::date;
begin
  for r in select q.* from app.supply_request q where q.status = 'open' and not exists (select 1 from app.supply_ask a where a.request_id = q.id and a.answer is null and a.asked_at > now() - make_interval(hours => v_hours))
      order by q.created_at limit 20 for update skip locked loop
    select * into v_last from app.supply_ask where request_id = r.id order by asked_at desc, id limit 1;
    update app.supply_ask set answer = 'late' where id = v_last.id and answer is null;       -- a late yes still counts while the request is open
    v_next := null;
    if r.from_date >= v_today and (select count(*) from app.supply_ask where request_id = r.id) < v_max then
      select b.* into v_first from app.supply_ask a join app.supply_item i on i.id = a.item_id join app.supply_business b on b.id = i.business_id where a.request_id = r.id order by a.asked_at, a.id limit 1;
      -- nearest first, and the email rules are read one business at a time until one may be asked
      for c in select i.id, b as biz from app.supply_item i join app.supply_business b on b.id = i.business_id
          where i.kind = r.kind and i.status = 'live' and i.url is null and b.status = 'listed' and b.lat between v_first.lat - 0.9 and v_first.lat + 0.9 and b.lng between v_first.lng - 1.3 and v_first.lng + 1.3
            and (b.customer_id is not null or (v_open and b.email_url is not null and not b.no_solicit)) and b.id not in (select i3.business_id from app.supply_ask a3 join app.supply_item i3 on i3.id = a3.item_id where a3.request_id = r.id)
            and not (i.single and exists (select 1 from app.supply_hold h where h.item_id = i.id and h.during && (case when i.kind = 'stay' then daterange(r.from_date, r.to_date) else daterange(r.from_date, r.to_date, '[]') end)))
            and (r.guests is null or i.capacity is null or i.capacity >= r.guests)
          order by app.km_between(v_first.lat::double precision, v_first.lng::double precision, b.lat::double precision, b.lng::double precision), b.customer_id is not null desc, i.id loop
        if (c.biz).customer_id is not null or app.supply_mailable(c.biz) then v_next := c.id; exit; end if;
      end loop;
    end if;
    if v_next is not null then insert into app.supply_ask (request_id, item_id, asked_at) values (r.id, v_next, clock_timestamp());
    else
      update app.supply_request set status = 'none' where id = r.id;
      perform app.todo_open('supply', 'Nobody could take request ' || r.number, 'Dates: ' || r.from_date || ' to ' || r.to_date || '. Help the visitor find another one.', 'sales', '/staff/supply', 'supply-none:' || r.id, 1, current_date);
    end if;
  end loop;
  -- what to email now: the new ones, and any earlier one whose email could not be queued
  return jsonb_build_object(
    'asks', (select coalesce(jsonb_agg(x.id), '[]'::jsonb) from (select a.id from app.supply_ask a join app.supply_request q on q.id = a.request_id where a.mailed_at is null and a.answer is null and q.status = 'open' and (a.asked_at >= now() or a.asked_at < now() - interval '2 minutes') order by a.asked_at limit 40) x),
    'none', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'to', x.email, 'name', x.name, 'number', x.number, 'kind', x.kind)), '[]'::jsonb) from (select * from app.supply_request where status = 'none' and told_at is null order by created_at limit 40) x));
end $$;
create index supply_ask_unmailed on app.supply_ask (asked_at) where mailed_at is null;
create index supply_request_untold on app.supply_request (created_at) where status = 'none' and told_at is null;

-- ------------------------------------------------------------------ staff desk
create function app.s_supply(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_q text := nullif(trim(p ->> 'q'), ''); v_open boolean := app.setting_bool('supply_invites_on');
begin
  perform app.need_role('admin', 'sales', 'guest_support', 'operations');
  return jsonb_build_object('counts', app.supply_counts(), 'invites_on', v_open, 'mail_ready', app.supply_mail_on(),
    'review', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'title', i.title, 'description', i.description, 'business', b.name, 'town', b.town, 'region', b.region, 'website', b.website, 'price_cents', i.price_cents, 'price_unit', i.price_unit, 'at', i.created_at, 'details', i.details,
        'photos', to_jsonb(app.supply_photo_urls(i))) order by i.created_at desc), '[]'::jsonb) from app.supply_item i join app.supply_business b on b.id = i.business_id where i.status = 'review'),
    'requests', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select r.id, r.number, r.kind, r.from_date, r.to_date, r.guests, r.status, r.created_at, (select count(*) from app.supply_ask a where a.request_id = r.id) asked,
        (select b.name from app.supply_ask a join app.supply_item i on i.id = a.item_id join app.supply_business b on b.id = i.business_id where a.request_id = r.id order by a.asked_at desc limit 1) business from app.supply_request r order by r.created_at desc limit 50) x),
    'found', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select b.id, b.slug, b.name, b.style, b.town, b.region, b.status, b.website, b.source, b.customer_id is not null claimed, b.invited_at, b.no_solicit, b.site_state from app.supply_business b
        where case when v_q is null then b.customer_id is not null else b.slug = v_q or b.name ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%' end order by b.claimed_at desc nulls last, b.name limit 50) x));
end $$;
create function app.d_supply_item(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.supply_item; b app.supply_business; v_note text := nullif(trim(p ->> 'note'), '');
begin
  perform app.need_role('admin', 'sales', 'operations');
  if p ->> 'do' = 'decline' and v_note is null then raise exception 'Tell the owner what to change, in a sentence.'; end if;
  if p ->> 'do' not in ('publish', 'decline') then raise exception 'That action is not available.'; end if;
  update app.supply_item set status = case p ->> 'do' when 'publish' then 'live' else 'declined' end where id = (p ->> 'id')::uuid and status = 'review' returning * into i;
  if not found then raise exception 'That listing is already answered.'; end if;
  select * into b from app.supply_business where id = i.business_id;
  update app.todo set done_at = now(), closed_note = p ->> 'do' where ref = 'supply-item:' || i.id and done_at is null;
  return jsonb_build_object('to', (select email from app.customer where id = b.customer_id and deleted_at is null), 'name', b.name, 'title', i.title, 'slug', b.slug, 'kind', i.kind, 'published', p ->> 'do' = 'publish', 'note', v_note);
end $$;
-- p = {id, do: hide | show | remove | link, email}
create function app.d_supply_business(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.supply_business; v_email text := lower(nullif(trim(p ->> 'email'), ''));
begin
  perform app.need_role('admin', 'sales', 'operations');
  select * into b from app.supply_business where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That business was not found.'; end if;
  case p ->> 'do'
    when 'hide' then
      if b.status = 'removed' then raise exception 'This page is already off the site.'; end if;
      update app.supply_business set status = 'blocked', removed_reason = 'hidden by staff' where id = b.id;
    when 'show' then
      if b.status = 'removed' and b.removed_reason is distinct from 'removed by staff' then raise exception 'The business asked us to take this page off. It stays off.'; end if;
      update app.supply_business set status = 'listed', removed_reason = null where id = b.id;
    when 'remove' then update app.supply_business set status = 'removed', removed_reason = 'removed by staff' where id = b.id; if b.contact_email is not null and b.customer_id is null then perform app.unsubscribe(b.contact_email); end if;
    when 'link' then
      -- staff spoke to the business and it asked for the link: sent to the address it gave
      if b.customer_id is not null then raise exception 'This page is already claimed.'; end if;
      if v_email is null or v_email !~ '^[^\s@]+@[^\s@]+\.[a-z]{2,}$' then raise exception 'Type the email address the business gave you.'; end if;
      return jsonb_build_object('token', app.supply_link_new(b.id, v_email, interval '7 days'), 'email', v_email, 'name', b.name);
    else raise exception 'That action is not available.';
  end case;
  return jsonb_build_object('id', b.id);
end $$;

-- the sender tells an invitation from other mail by its template (its own From address)
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, '''unsubscribeUrl'', o.unsubscribe_url)', '''unsubscribeUrl'', o.unsubscribe_url, ''template'', o.template)');
-- a deleted account takes its listings off the site
create function app.supply_owner_gone() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update app.supply_business set status = 'removed', removed_reason = 'account deleted', contact_email = null, contact_phone = null, about = null where customer_id = new.id;
    update app.supply_item set status = 'removed', title = 'Deleted', description = null, details = '{}' where business_id in (select id from app.supply_business where customer_id = new.id);
    delete from app.supply_photo where item_id in (select i.id from app.supply_item i join app.supply_business b on b.id = i.business_id where b.customer_id = new.id);
    update app.supply_request set name = 'Deleted', email = 'deleted@deleted.invalid', phone = null, message = null, status = case when status = 'open' then 'cancelled' else status end where customer_id = new.id;
  end if;
  return new;
end $$;
create trigger customer_supply_gone after update of deleted_at on app.customer for each row execute function app.supply_owner_gone();

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and (p.proname like 'supply\_%' or p.proname in ('s_supply', 'd_supply_item', 'd_supply_business')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:referrals'' then return app.s_referrals(p);', 'when ''staff_read:referrals'' then return app.s_referrals(p);
    when ''staff_read:supply'' then return app.s_supply(p);
    when ''staff_do:supply_item'' then return app.d_supply_item(p);
    when ''staff_do:supply_business'' then return app.d_supply_business(p);');
insert into app.hub_door_allow (call, name, area, label, path) values ('staff_read', 'supply', 'work', 'Local businesses', '/staff/supply');
update app.schema_marker set version = 120, applied_at = now();
