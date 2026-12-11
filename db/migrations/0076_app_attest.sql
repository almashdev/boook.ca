-- 0076 REQ-094: app attestation for the native app's public forms. The phone proves it is the real BOOOK app on a real
-- device (Apple App Attest, Google Play Integrity) instead of the web bot check. Every proof is bound to a one-use nonce
-- this database hands out (5 minutes). An iPhone key is attested once and kept here with its counter, so a replayed
-- assertion is refused.
create table app.attest_nonce (
  nonce_hash text primary key,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index attest_nonce_expires on app.attest_nonce (expires_at);
create table app.attest_key (
  key_id       text primary key,
  public_key   text not null,
  counter      bigint not null default 0 check (counter >= 0),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
create index attest_key_last_used on app.attest_key (last_used_at);
alter table app.attest_nonce enable row level security;
alter table app.attest_key enable row level security;
revoke all on app.attest_nonce, app.attest_key from public, anon, authenticated, service_role;

insert into app.setting (key, value, label, is_public) values
  ('app_attest', '"auto"', 'App attestation on the app''s public forms: on, off, or auto (on on the live site, off elsewhere)', false);

-- A fresh nonce. The caller passes the random text; only its hash is kept. Old rows go on the way.
create function app.attest_nonce_issue(p_nonce text) returns void language sql security definer set search_path = app, pg_temp as $$
  delete from app.attest_nonce where expires_at < now() - interval '1 hour';
  insert into app.attest_nonce (nonce_hash, expires_at) values (encode(sha256(convert_to(p_nonce, 'UTF8')), 'hex'), now() + interval '5 minutes')
$$;

-- Uses a nonce once: true the first time while it is fresh, false after that, when it is old or when it never existed.
create function app.attest_nonce_use(p_nonce text) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.attest_nonce set used_at = now()
   where nonce_hash = encode(sha256(convert_to(p_nonce, 'UTF8')), 'hex') and used_at is null and expires_at > now();
  return found;
end $$;

-- An attested iPhone key: the public key and the counter at 0.
create function app.attest_key_save(p jsonb) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.attest_key (key_id, public_key) values (p ->> 'key_id', p ->> 'public_key') on conflict (key_id) do nothing
$$;
create function app.attest_key_get(p_key_id text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('public_key', public_key, 'counter', counter) from app.attest_key where key_id = p_key_id
$$;
-- Moves the counter up. False when the new counter is not higher (a replay).
create function app.attest_key_bump(p jsonb) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.attest_key set counter = (p ->> 'counter')::bigint, last_used_at = now()
   where key_id = p ->> 'key_id' and counter < (p ->> 'counter')::bigint;
  return found;
end $$;
revoke all on function app.attest_nonce_issue(text), app.attest_nonce_use(text), app.attest_key_save(jsonb), app.attest_key_get(text), app.attest_key_bump(jsonb) from public, anon, authenticated;
update app.schema_marker set version = 76, applied_at = now();
