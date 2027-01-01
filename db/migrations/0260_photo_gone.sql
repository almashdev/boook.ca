-- 0260 REQ-129, REQ-140: a business photo that never comes is forgotten.
-- The full simulation found two businesses whose website no longer has the photos we hold an address of: their cards said "photos
-- coming soon" in the places kept for businesses with photos. The photo reader (kit 0.120.0, src/server/site-photo.ts) now says what
-- each website answered, counted once a day. Gone (404, 410) on three days, or no picture for any other reason on five days, all within two
-- weeks: the address is left out of the business, so its card takes its place among the ones without a photo. A website that is down for a
-- day or two loses nothing, and one good answer starts the count again. The address stays out for 90 days, also when the website is read again.
-- Test: db/tests/76_photo_gone.sql
create table app.supply_photo_bad (url text primary key check (length(url) <= 2000), points integer not null, first_at timestamptz not null default now(), last_at timestamptz not null default now(), gone_at timestamptz);
comment on table app.supply_photo_bad is 'Photo addresses of business websites that did not answer with a picture (0260)';
alter table app.supply_photo_bad enable row level security;
revoke all on app.supply_photo_bad from public, anon, authenticated;

-- every way photos are stored passes here: the website reader, the import, a claim
create function app.supply_photo_bad_out() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if cardinality(new.site_photos) > 0 and exists (select from app.supply_photo_bad g where g.url = any (new.site_photos) and g.gone_at > now() - interval '90 days') then
    new.site_photos := array(select u from unnest(new.site_photos) with ordinality s (u, n) where not exists (select from app.supply_photo_bad g where g.url = s.u and g.gone_at > now() - interval '90 days') order by n);
    if cardinality(new.site_photos) = 0 then new.site_photos_url := null; end if;
  end if;
  return new;
end $$;
revoke all on function app.supply_photo_bad_out() from public, anon, authenticated;
create trigger supply_business_photo_bad before insert or update of site_photos on app.supply_business for each row execute function app.supply_photo_bad_out();

create function app.supply_photo_said(p_url text, p_answer text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_gone boolean;
begin
  if p_answer = 'ok' then delete from app.supply_photo_bad where url = p_url; return; end if;
  if p_answer not in ('gone', 'refused') or not exists (select from app.supply_business where p_url = any (site_photos)) then return; end if;
  insert into app.supply_photo_bad as g (url, points) values (p_url, case p_answer when 'gone' then 5 else 3 end)
    on conflict (url) do update set last_at = now(), gone_at = case when g.first_at < now() - interval '14 days' then null else g.gone_at end,
      first_at = case when g.first_at < now() - interval '14 days' then now() else g.first_at end,
      points = case when g.first_at < now() - interval '14 days' then 0 else g.points end + case p_answer when 'gone' then 5 else 3 end
      where g.last_at < now() - interval '20 hours';
  update app.supply_photo_bad set gone_at = now() where url = p_url and points >= 15 and gone_at is null returning true into v_gone;
  if v_gone then update app.supply_business set site_photos = site_photos where p_url = any (site_photos); end if;
end $$;
revoke all on function app.supply_photo_said(text, text) from public, anon, authenticated;
grant execute on function app.supply_photo_said(text, text) to service_role;

update app.schema_marker set version = 260, applied_at = now();
