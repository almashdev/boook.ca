-- The store apps (iOS and Android): the devices that asked for phone alerts and the alerts waiting to go to them.
-- ported from carmacars 0390_native_apps (devices and the push queue), re-written for guests and staff of this site.
-- Nothing is sent until the Firebase service account is in the server env; alerts then go for the moments of a stay.
create table app.push_device (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid references app.customer (id) on delete cascade,
  staff_id    uuid references app.staff (id) on delete cascade,
  platform    text not null check (platform in ('ios', 'android')),
  token       text not null unique check (length(token) between 20 and 4096),
  created_at  timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  refused     integer not null default 0,
  check ((customer_id is null) <> (staff_id is null))
);
create index push_device_customer on app.push_device (customer_id);
create index push_device_staff on app.push_device (staff_id);
create table app.push_outbox (
  id         bigint generated always as identity primary key,
  device_id  uuid not null references app.push_device (id) on delete cascade,
  title      text not null check (length(title) between 1 and 120),
  body       text check (length(body) <= 240),
  url        text not null default '/' check (url ~ '^/[^ ]*$'),
  tag        text,
  status     text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  unique (device_id, tag)
);
create index push_outbox_due on app.push_outbox (created_at) where status = 'queued';
alter table app.push_device enable row level security;
alter table app.push_outbox enable row level security;
revoke all on app.push_device, app.push_outbox from public, anon, authenticated;

-- The app hands over its token for whoever is signed in: a guest (their session) or a staff member.
create function app.push_register(p_token text, p_platform text, p_session text default null, p_staff uuid default null) returns boolean
language plpgsql security definer set search_path = app as $$
declare v_customer uuid := case when p_session is not null then app.account_who(p_session) end;
  v_staff uuid := (select id from app.staff where id = p_staff and active);
begin
  if v_customer is null and v_staff is null then return false; end if;
  if p_platform not in ('ios', 'android') or length(coalesce(p_token, '')) not between 20 and 4096 then return false; end if;
  insert into app.push_device (customer_id, staff_id, platform, token) values (case when v_staff is null then v_customer end, v_staff, p_platform, p_token)
  on conflict (token) do update set customer_id = excluded.customer_id, staff_id = excluded.staff_id, platform = excluded.platform, last_seen_at = now(), refused = 0;
  return true;
end $$;
-- One alert per person and moment (the tag): queued for each of their devices.
create function app.push_queue(p_customer uuid, p_title text, p_body text, p_url text, p_tag text) returns integer language sql security definer set search_path = app as $$
  with q as (insert into app.push_outbox (device_id, title, body, url, tag) select d.id, left(p_title, 120), left(p_body, 240), p_url, p_tag from app.push_device d where d.customer_id = p_customer
             on conflict (device_id, tag) do nothing returning 1) select count(*)::integer from q $$;
create function app.push_due(p_limit integer default 100) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'token', d.token, 'platform', d.platform, 'payload', jsonb_build_object('title', o.title, 'body', o.body, 'url', o.url, 'tag', o.tag)) order by o.id), '[]'::jsonb)
  from (select * from app.push_outbox where status = 'queued' and created_at > now() - interval '1 day' order by id limit p_limit) o join app.push_device d on d.id = o.device_id $$;
-- gone: the app was removed, the device goes. refused three times in a row: the device goes. retry: left queued.
create function app.push_result(p jsonb) returns void language plpgsql security definer set search_path = app as $$
declare r jsonb; v_device uuid;
begin
  for r in select * from jsonb_array_elements(p) loop
    select device_id into v_device from app.push_outbox where id = (r ->> 'id')::bigint;
    if r ->> 'outcome' = 'sent' then update app.push_outbox set status = 'sent', sent_at = now() where id = (r ->> 'id')::bigint; update app.push_device set refused = 0 where id = v_device;
    elsif r ->> 'outcome' = 'gone' then delete from app.push_device where id = v_device;
    elsif r ->> 'outcome' = 'refused' then
      update app.push_outbox set status = 'failed' where id = (r ->> 'id')::bigint;
      update app.push_device set refused = refused + 1 where id = v_device;
      delete from app.push_device where id = v_device and refused >= 3;
    end if;
  end loop;
  delete from app.push_outbox where created_at < now() - interval '14 days';
end $$;
-- a deleted account takes its devices with it; stay emails carry the customer so the same moment can alert the phone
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
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, '  delete from app.customer_login where customer_id = v;', '  delete from app.customer_login where customer_id = v;
  delete from app.push_device where customer_id = v;');
select pg_temp.patch_fn('app.booking_mail(app.booking)'::regprocedure, '''booking_id'', k.id,', '''booking_id'', k.id, ''customer_id'', k.customer_id,');

update app.schema_marker set version = 23, applied_at = now();
