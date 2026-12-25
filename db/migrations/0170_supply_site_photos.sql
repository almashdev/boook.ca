-- Real pictures (almash REQ-129, owner Dec 25: "Add all the photos that they have"). A business page shows the photos of the
-- business's own website. We keep only their addresses: each photo loads from the business's own address, with a credit and a link
-- to the page it stands on. Its own upload comes first. "Remove my photos" works at once and a later read never brings them back.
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

-- addresses only: at most 30, https, nothing in them that could end an attribute
create function app.supply_photos_ok(p text[]) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select cardinality(p) <= 30 and not exists (select 1 from unnest(p) x where x is null or length(x) > 600 or x !~ '^https://[^\s<>"'']+$') $$;
alter table app.supply_business
  add column site_photos     text[] not null default '{}' check (app.supply_photos_ok(site_photos)),
  add column site_photos_url text check (length(site_photos_url) <= 300 and site_photos_url ~ '^https://[^\s<>"'']+$'),   -- the page they stand on
  add column photos_off      boolean not null default false,                                                              -- the business said no: never shown, never read again
  add constraint supply_business_photos_off check (not photos_off or site_photos = '{}');
alter table app.supply_item add column photo_from jsonb check (jsonb_typeof(photo_from) = 'object');                       -- {name, url} of the photos of an item from Ajar
insert into app.setting (key, value, label, is_public) values
  ('supply_site_photos', 'true', 'Local businesses: show the photos of a business''s own website, with a credit, until it adds its own', false);
update app.setting set value = '3' where key = 'supply_reader';   -- every website is read once more, now with its photos

-- ------------------------------------------------------------------ which photos a listing shows
-- The website's photos show what the business is about: only its first kind gets them, and any upload of its own ends them.
create function app.supply_site_shown(i app.supply_item, b app.supply_business) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select cardinality(b.site_photos) > 0 and i.url is null and i.kind = b.kinds[1] and app.supply_website(b) is not null and app.setting_bool('supply_site_photos')
     and not exists (select 1 from app.supply_photo p join app.supply_item x on x.id = p.item_id where x.business_id = b.id) $$;
create or replace function app.supply_photo_urls(i app.supply_item) returns text[] language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select array_agg('/api/supply-photo/' || p.id order by p.sort, p.created_at) from app.supply_photo p where p.item_id = i.id), case when i.url is not null then i.photos end,
    (select b.site_photos from app.supply_business b where b.id = i.business_id and app.supply_site_shown(i, b)), '{}') $$;
-- whose photos they are and the page they stand on; null for its own uploads
create function app.supply_photo_from(i app.supply_item) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when i.url is not null then case when cardinality(i.photos) > 0 then i.photo_from end
    else (select jsonb_build_object('name', b.name, 'url', coalesce(b.site_photos_url, b.website)) from app.supply_business b where b.id = i.business_id and app.supply_site_shown(i, b)) end $$;
select pg_temp.patch_fn('app.supply_card(app.supply_item,app.supply_business)'::regprocedure, '''photo'', (app.supply_photo_urls(i))[1],', '''photo'', (app.supply_photo_urls(i))[1], ''photo_from'', app.supply_photo_from(i),');
-- the one list (0158): the same rule as supply_site_shown, read once for every item
create or replace function app.supply_with_photo() returns setof uuid language sql stable security definer set search_path = app, pg_temp as $$
  select id from app.supply_item where photos <> '{}' union select item_id from app.supply_photo
  union select i.id from app.supply_business b join app.supply_item i on i.business_id = b.id and i.kind = b.kinds[1] and i.url is null
    where (select app.setting_bool('supply_site_photos')) and b.site_photos <> '{}' and app.supply_website(b) is not null
      and not exists (select 1 from app.supply_photo p join app.supply_item x on x.id = p.item_id where x.business_id = b.id) $$;
-- a listing with a photo comes first in a list, also when it is the website's (plain columns: this runs for every row)
select pg_temp.patch_fn('app.supply_list(jsonb)'::regprocedure, 'exists (select 1 from app.supply_photo f where f.item_id = i.id))::integer * 4',
  'exists (select 1 from app.supply_photo f where f.item_id = i.id) or (cardinality(b.site_photos) > 0 and i.kind = b.kinds[1] and (select app.setting_bool(''supply_site_photos''))))::integer * 4');

-- the feed: photos are looked up for the 500 items of the page only, and at most 3 of a website's
create function app.supply_feed_photos(p_item uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('photos', to_jsonb(case when f is null then u else u[1:3] end), 'photo_from', f) from (select app.supply_photo_urls(i) u, app.supply_photo_from(i) f from app.supply_item i where i.id = p_item) x $$;
select pg_temp.patch_fn('app.supply_feed(text)'::regprocedure, 'to_jsonb(app.supply_photo_urls(i)) photos', '''[]''::jsonb photos');
select pg_temp.patch_fn('app.supply_feed(text)'::regprocedure, 'to_jsonb(p) || ''{"country": "CA", "home": "boook"}''::jsonb',
  'to_jsonb(p) || ''{"country": "CA", "home": "boook", "photo_from": null}''::jsonb || case when left(p.id, 1) = ''s'' then app.supply_feed_photos(substr(p.id, 2)::uuid) else ''{}''::jsonb end');
-- the feed from Ajar: whose photos an item shows, when it says so
select pg_temp.patch_fn('app.supply_ajar_sync(jsonb)'::regprocedure, 'price_cents, price_unit, photos) values', 'price_cents, price_unit, photo_from, photos) values');
select pg_temp.patch_fn('app.supply_ajar_sync(jsonb)'::regprocedure, 'then r ->> ''price_unit'' end,
        array(', 'then r ->> ''price_unit'' end,
        case when length(r #>> ''{photo_from,name}'') between 1 and 160 and length(r #>> ''{photo_from,url}'') <= 300 and r #>> ''{photo_from,url}'' ~ ''^https?://[^\s<>"'''']+$'' then jsonb_build_object(''name'', r #> ''{photo_from,name}'', ''url'', r #> ''{photo_from,url}'') end,
        array(');
select pg_temp.patch_fn('app.supply_ajar_sync(jsonb)'::regprocedure, 'photos = excluded.photos,', 'photos = excluded.photos, photo_from = excluded.photo_from,');

-- ------------------------------------------------------------------ what a read of the website changes
-- Several businesses on one website (a booking portal, a chain): the job reads only the page of each, and what an older reader took
-- from the portal's own pages goes now: its price, its email, what it offers. Seen live on Dec 25: 13 chalets with one price.
create index supply_business_host on app.supply_business (app.supply_host(website)) where website is not null;
create function app.supply_site_shared(p_id uuid, p_website text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.supply_business o where app.supply_host(o.website) = app.supply_host(p_website) and o.website is not null and o.id <> p_id and o.status <> 'removed') $$;
revoke all on function app.supply_site_shared(uuid, text) from public, anon, authenticated;
grant execute on function app.supply_site_shared(uuid, text) to service_role;
update app.supply_item i set price_cents = null, price_unit = null, price_url = null, price_seen_at = null, updated_at = now() from app.supply_business b
  where b.id = i.business_id and b.source = 'overture' and b.customer_id is null and i.price_url is not null and app.supply_site_shared(b.id, b.website);
update app.supply_business b set offers = '{}', facts = '{}'::jsonb, contact_email = case when b.email_url is null then b.contact_email end, email_url = null, site_reader = 0
  where b.source = 'overture' and b.customer_id is null and b.website is not null and app.supply_site_shared(b.id, b.website);
select pg_temp.patch_fn('app.supply_sites_due(text[],integer)'::regprocedure, 'select id, website, kinds from', 'select id, website, kinds, photos_off from');
select pg_temp.patch_fn('app.supply_sites_due(text[],integer)'::regprocedure, '''kind'', kinds[1])', '''kind'', kinds[1], ''photos'', not photos_off, ''shared'', app.supply_site_shared(id, website))');
-- a claimed page keeps being read while it shows photos of its website, for those photos only: a website that says no or was sold loses them
select pg_temp.patch_fn('app.supply_sites_due(text[],integer)'::regprocedure, 'website is not null and customer_id is null and', 'website is not null and (customer_id is null or site_photos <> ''{}'') and');
-- An address that is not a plain https one is left out. A site that is gone, closed, sold or says no loses its photos at once; one
-- with no answer keeps them until the second time in a row.
select pg_temp.patch_fn('app.supply_site_result(jsonb)'::regprocedure, 'v_ok boolean;', 'v_ok boolean; v_photos text[];');
select pg_temp.patch_fn('app.supply_site_result(jsonb)'::regprocedure, 'v_ok := r ->> ''state'' = ''ok'';', 'v_ok := r ->> ''state'' = ''ok'';
    v_photos := array(select x from jsonb_array_elements_text(case when v_ok and jsonb_typeof(r -> ''photos'') = ''array'' then r -> ''photos'' else ''[]''::jsonb end) with ordinality t (x, ord) where app.supply_photos_ok(array[x]) order by ord limit 30);');
select pg_temp.patch_fn('app.supply_site_result(jsonb)'::regprocedure, 'site_fails = case when r ->> ''state'' = ''down''', 'site_photos = case when photos_off then ''{}'' when r ->> ''state'' = ''down'' and site_fails < 1 then site_photos else v_photos end,
      site_photos_url = case when photos_off then null when r ->> ''state'' = ''down'' and site_fails < 1 then site_photos_url when cardinality(v_photos) > 0 and length(r ->> ''photos_url'') <= 300 and r ->> ''photos_url'' ~ ''^https://[^\s<>"'''']+$'' then r ->> ''photos_url'' end,
      site_fails = case when r ->> ''state'' = ''down''');
select pg_temp.patch_fn('app.supply_site_result(jsonb)'::regprocedure, 'if not found then continue; end if;', 'if not found then
      update app.supply_business set site_checked_at = now(), site_reader = coalesce((r ->> ''reader'')::smallint, 1), site_fails = case when r ->> ''state'' = ''down'' then least(site_fails + 1, 100) else 0 end,
        site_photos = case when r ->> ''state'' = ''down'' and site_fails < 1 then site_photos else v_photos end
      where id = (r ->> ''id'')::uuid and customer_id is not null and site_photos <> ''{}'';
      continue;
    end if;');
-- A second business comes in on the website of one that was read as its only one: what that read took may be the portal's, so it goes
-- and is read again.
create function app.supply_site_joined(p_id uuid, p_website text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid[] := array(select o.id from app.supply_business o where app.supply_host(o.website) = app.supply_host(p_website) and o.website is not null and o.id <> p_id and o.status <> 'removed' limit 2);
begin
  if cardinality(v) <> 1 then return; end if;
  update app.supply_item i set price_cents = null, price_unit = null, price_url = null, price_seen_at = null, updated_at = now() from app.supply_business b
    where b.id = v[1] and i.business_id = b.id and b.source = 'overture' and b.customer_id is null and i.price_url is not null;
  update app.supply_business b set offers = '{}', facts = '{}'::jsonb, contact_email = case when b.email_url is null then b.contact_email end, email_url = null, site_photos = '{}', site_photos_url = null, site_reader = 0
    where b.id = v[1] and b.source = 'overture' and b.customer_id is null;
end $$;
select pg_temp.patch_fn('app.supply_import(jsonb)'::regprocedure, 'returning * into b;', 'returning * into b;
    perform app.supply_site_joined(b.id, b.website);');
select pg_temp.patch_fn('app.supply_import(jsonb)'::regprocedure, 'v_same := v_same + 1; continue;', 'if b.website is distinct from nullif(r ->> ''website'', '''') then perform app.supply_site_joined(b.id, r ->> ''website''); end if;
      v_same := v_same + 1; continue;');
-- another website: the photos of the old one go
select pg_temp.patch_fn('app.supply_import(jsonb)'::regprocedure, 'then ''{}''::jsonb else b.facts end,', 'then ''{}''::jsonb else b.facts end,
        site_photos = case when b.website is distinct from nullif(r ->> ''website'', '''') then ''{}'' else b.site_photos end, site_photos_url = case when b.website is not distinct from nullif(r ->> ''website'', '''') then b.site_photos_url end,');
select pg_temp.patch_fn('app.supply_business_save(text,jsonb)'::regprocedure, 'website = nullif(p ->> ''website'', '''') where', 'website = nullif(p ->> ''website'', ''''),
    site_photos = case when website is distinct from nullif(p ->> ''website'', '''') then ''{}'' else site_photos end, site_photos_url = case when website is not distinct from nullif(p ->> ''website'', '''') then site_photos_url end where');
-- its own first photo ends the website's for good, also when it takes that photo off later
select pg_temp.patch_fn('app.supply_photo_add(text,jsonb)'::regprocedure, 'update app.supply_item set updated_at', 'perform app.supply_photos_stop(i.business_id);
  update app.supply_item set updated_at');
-- a listing of another kind never moves the business's first kind, and with it the photos
select pg_temp.patch_fn('app.supply_item_save(text,jsonb)'::regprocedure, 'kinds = array(select distinct unnest(kinds || v_kind))', 'kinds = case when v_kind = any (kinds) then kinds else kinds || v_kind end');

-- ------------------------------------------------------------------ "Remove my photos"
create function app.supply_photos_stop(p_business uuid) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  update app.supply_business set photos_off = true, site_photos = '{}', site_photos_url = null where id = p_business returning jsonb_build_object('id', id, 'name', name) $$;
-- The link in an email proves the business, as for app.supply_remove_use. Only its photos go: the page stays and so does the link.
create function app.supply_site_photos_off(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb := app.supply_photos_stop((select l.business_id from app.supply_link l where l.token_hash = app.token_hash(p_token) and l.expires_at > now()));
begin
  if v is null then raise exception 'This link has ended. Ask for a new one on the business page.'; end if;
  return v - 'id';
end $$;
-- the same from the business's own account, on the listing that shows them
create function app.supply_my_photos_off(p_session text, p_item uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.supply_item := app.supply_mine_item(p_session, p_item);
begin perform app.supply_photos_stop(i.business_id); end $$;
select pg_temp.patch_fn('app.d_supply_business(jsonb)'::regprocedure, 'when ''link'' then', 'when ''photos_off'' then perform app.supply_photos_stop(b.id);   -- the business asked staff
    when ''link'' then');
-- off the site at its own request, or an account deleted: no address of its photos stays either
select pg_temp.patch_fn('app.supply_remove_use(text)'::regprocedure, 'removed_reason = ''asked by the business'' where', 'removed_reason = ''asked by the business'', photos_off = true, site_photos = ''{}'', site_photos_url = null where');
select pg_temp.patch_fn('app.supply_owner_gone()'::regprocedure, 'removed_reason = ''account deleted'',', 'removed_reason = ''account deleted'', photos_off = true, site_photos = ''{}'', site_photos_url = null,');

-- ------------------------------------------------------------------ what the screens and emails read
-- does its page show photos of its own website now?
create function app.supply_has_site_photos(b app.supply_business) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.supply_item i where i.business_id = b.id and i.status = 'live' and app.supply_site_shown(i, b)) $$;
select pg_temp.patch_fn('app.supply_claim_view(text)'::regprocedure, '''removed'', b.status = ''removed'')', '''removed'', b.status = ''removed'', ''photos'', app.supply_has_site_photos(b), ''photos_off'', b.photos_off)');
select pg_temp.patch_fn('app.supply_claim_ask(text,text,text,text)'::regprocedure, '''name'', b.name)', '''name'', b.name, ''photos'', app.supply_has_site_photos(b))');
select pg_temp.patch_fn('app.supply_claim_ask(text,text,text,text)'::regprocedure, 'case when p_why = ''remove'' then ''Check a removal request: ''', 'case p_why when ''remove'' then ''Check a removal request: '' when ''photos'' then ''Check a request to remove photos: ''');
select pg_temp.patch_fn('app.d_supply_business(jsonb)'::regprocedure, '''email'', v_email, ''name'', b.name)', '''email'', v_email, ''name'', b.name, ''photos'', app.supply_has_site_photos(b))');
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, '''seen_url'', b.email_url)', '''seen_url'', b.email_url, ''photos'', app.supply_has_site_photos(b))');
select pg_temp.patch_fn('app.s_supply(jsonb)'::regprocedure, 'b.no_solicit, b.site_state from', 'b.no_solicit, b.site_state, cardinality(b.site_photos) site_photos, b.photos_off from');
select pg_temp.patch_fn('app.supply_mine(text)'::regprocedure, '''photos'', (select', '''site_photos'', case when app.supply_site_shown(i, b) then to_jsonb(b.site_photos) else ''[]''::jsonb end, ''photos'', (select');
-- counts only: a job prints this in a public log
select pg_temp.patch_fn('app.supply_counts()'::regprocedure, '''by_region'',', '''photos'', count(*) filter (where status = ''listed'' and site_photos <> ''{}''), ''photos_n'', coalesce(sum(cardinality(site_photos)) filter (where status = ''listed''), 0), ''photos_off'', count(*) filter (where photos_off),
    ''by_region'',');

do $$
declare f regprocedure;
begin
  foreach f in array array['app.supply_photos_ok(text[])', 'app.supply_site_shown(app.supply_item,app.supply_business)', 'app.supply_photo_from(app.supply_item)', 'app.supply_feed_photos(uuid)', 'app.supply_photos_stop(uuid)', 'app.supply_site_joined(uuid,text)',
    'app.supply_site_photos_off(text)', 'app.supply_my_photos_off(text,uuid)', 'app.supply_has_site_photos(app.supply_business)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 170, applied_at = now();
