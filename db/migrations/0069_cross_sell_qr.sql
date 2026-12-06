-- 0069 cross-sell QR (REQ-026): every property has a QR code that sends guests to car rentals, boat and jet ski rentals, tickets
-- and chauffeur service. A scan and a click are recorded against the property, so staff and the owner see which property sent
-- each customer. The partner addresses are Admin settings; an empty one falls back to this site's own services page.
-- Written new for Boook (no reference row covers it).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table app.referral_event (
  id         bigint generated always as identity primary key,
  listing_id uuid not null references app.listing (id) on delete cascade,
  kind       text not null check (kind in ('scan', 'click')),
  service    text check (service in ('cars', 'boats', 'tickets', 'chauffeur')),
  created_at timestamptz not null default now(),
  check ((kind = 'click') = (service is not null))
);
create index referral_event_listing on app.referral_event (listing_id, created_at desc);
create index referral_event_day on app.referral_event (created_at desc);
alter table app.referral_event enable row level security;
revoke all on app.referral_event from public, anon, authenticated;

insert into app.setting (key, value, label, is_public) values
  ('partner_cars_url',      '""', 'Where the car rentals QR choice sends guests (full https address). Empty: this site''s services page', false),
  ('partner_boats_url',     '""', 'Where the boat and jet ski rentals choice sends guests. Empty: this site''s services page', false),
  ('partner_tickets_url',   '""', 'Where the tickets choice sends guests. Empty: this site''s services page', false),
  ('partner_chauffeur_url', '""', 'Where the chauffeur choice sends guests. Empty: this site''s services page', false);

-- A scan of a property's QR code. One count per visitor key per property per hour; a bad slug is refused quietly.
create function app.referral_scan(p_slug text, p_key text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.listing;
begin
  select * into l from app.listing where slug = p_slug and category = 'property' and status = 'live' and not is_sample;
  if not found then return jsonb_build_object('ok', false); end if;
  if app.rate_check('qrscan:' || l.id || ':' || coalesce(p_key, ''), 1, '1 hour') then
    insert into app.referral_event (listing_id, kind) values (l.id, 'scan');
  end if;
  return jsonb_build_object('ok', true, 'title', l.title);
end $$;

-- A click on one of the four choices. Returns the partner address when the Admin set one.
create function app.referral_click(p_slug text, p_service text, p_key text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.listing; v_url text;
begin
  if p_service not in ('cars', 'boats', 'tickets', 'chauffeur') then raise exception 'That service is not available.'; end if;
  v_url := nullif(app.setting_text('partner_' || p_service || '_url'), '');
  if v_url is not null and v_url !~ '^https://[^\s]+$' then v_url := null; end if;
  select * into l from app.listing where slug = p_slug and category = 'property' and status = 'live' and not is_sample;
  if found and app.rate_check('qrclick:' || l.id || ':' || p_service || ':' || coalesce(p_key, ''), 3, '1 hour') then
    insert into app.referral_event (listing_id, kind, service) values (l.id, 'click', p_service);
  end if;
  return jsonb_build_object('url', v_url);
end $$;

-- What an owner sees for one of their properties: scans and clicks, last 30 days and all time.
create function app.owner_referrals(p_session text, p_listing uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare o app.owner := app.owner_need(p_session);
begin
  if not exists (select 1 from app.listing where id = p_listing and owner_id = o.id) then raise exception 'That property was not found.'; end if;
  return jsonb_build_object(
    'scans', (select count(*) from app.referral_event where listing_id = p_listing and kind = 'scan'),
    'scans30', (select count(*) from app.referral_event where listing_id = p_listing and kind = 'scan' and created_at > now() - interval '30 days'),
    'clicks', coalesce((select jsonb_object_agg(service, n) from (select service, count(*) n from app.referral_event where listing_id = p_listing and kind = 'click' group by 1) c), '{}'::jsonb));
end $$;

-- Staff desk: which property sent how many scans and clicks, last 30 days, busiest first.
create function app.s_referrals(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.clicks desc, r.scans desc, r.title), '[]'::jsonb) from (
    select l.slug, l.title,
      count(*) filter (where e.kind = 'scan')::integer as scans,
      count(*) filter (where e.kind = 'click')::integer as clicks,
      count(*) filter (where e.service = 'cars')::integer as cars,
      count(*) filter (where e.service = 'boats')::integer as boats,
      count(*) filter (where e.service = 'tickets')::integer as tickets,
      count(*) filter (where e.service = 'chauffeur')::integer as chauffeur
    from app.referral_event e join app.listing l on l.id = e.listing_id
    where e.created_at > now() - interval '30 days' group by l.slug, l.title order by 4 desc, 3 desc limit 300) r $$;

do $$
declare f text;
begin
  foreach f in array array['app.referral_scan(text,text)', 'app.referral_click(text,text,text)', 'app.owner_referrals(text,uuid)', 'app.s_referrals(jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:deposits'' then return app.s_deposits(p);', 'when ''staff_read:deposits'' then return app.s_deposits(p);
    when ''staff_read:referrals'' then return app.s_referrals(p);');
insert into app.hub_door_allow (call, name, area, label, path) values ('staff_read', 'referrals', 'work', 'QR referrals', '/staff/referrals');
update app.schema_marker set version = 69, applied_at = now();
