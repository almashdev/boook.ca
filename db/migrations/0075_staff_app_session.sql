-- 0075 REQ-094: staff sign-in for the native app. The app never sees the hub: staff sign in on the site (hub SSO and the
-- second step, unchanged) and the signed-in browser hands the app a one-time code bound to a PKCE challenge. The app
-- trades the code for a bearer session whose hash is kept here, tied to the same hub session id (sid) as the cookie.
create table app.staff_app_code (
  code_hash  text primary key,
  challenge  text not null,
  staff_id   uuid not null references app.staff (id) on delete cascade,
  sid        text not null,
  role       text not null,
  aal        text not null,
  sfa        bigint not null,
  mv         integer not null,
  expires_at timestamptz not null,
  used_at    timestamptz
);
create table app.staff_app_session (
  token_hash text primary key,
  staff_id   uuid not null references app.staff (id) on delete cascade,
  sid        text not null,
  role       text not null,
  aal        text not null,
  sfa        bigint not null,
  mv         integer not null,
  checked_at timestamptz not null default now(),
  device     text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index staff_app_session_staff on app.staff_app_session (staff_id);
alter table app.staff_app_code enable row level security;
alter table app.staff_app_session enable row level security;
revoke all on app.staff_app_code, app.staff_app_session from public, anon, authenticated, service_role;

-- The code lives two minutes and works once.
create function app.staff_app_mint(p jsonb) returns void language sql security definer set search_path = app, pg_temp as $$
  delete from app.staff_app_code where expires_at < now() - interval '1 hour';
  insert into app.staff_app_code (code_hash, challenge, staff_id, sid, role, aal, sfa, mv, expires_at)
  values (p ->> 'code_hash', p ->> 'challenge', (p ->> 'staff_id')::uuid, p ->> 'sid', p ->> 'role', p ->> 'aal', (p ->> 'sfa')::bigint, (p ->> 'mv')::integer, now() + interval '2 minutes')
$$;

-- Trades a code and its PKCE challenge for a session (12 hours, like the site's cookie). Null when the code is wrong, used, expired or the person is no longer active.
create function app.staff_app_redeem(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.staff_app_code;
begin
  update app.staff_app_code set used_at = now()
   where code_hash = p ->> 'code_hash' and challenge = p ->> 'challenge' and used_at is null and expires_at > now()
   returning * into c;
  if not found then return null; end if;
  if not app.session_ok(c.sid, c.staff_id) then return null; end if;
  insert into app.staff_app_session (token_hash, staff_id, sid, role, aal, sfa, mv, device, expires_at)
  values (p ->> 'token_hash', c.staff_id, c.sid, c.role, c.aal, c.sfa, c.mv, left(p ->> 'device', 80), now() + interval '12 hours');
  insert into app.audit_log (actor, action, subject, detail) values (c.staff_id::text, 'sign_in', 'app', jsonb_build_object('sid', c.sid));
  return jsonb_build_object('staff_id', c.staff_id, 'role', c.role);
end $$;

-- The session behind a bearer token, only while it has not expired and the person and hub session are still good.
create function app.staff_app_open(p_token_hash text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('staff_id', s.staff_id, 'sid', s.sid, 'role', s.role, 'aal', s.aal, 'sfa', s.sfa, 'mv', s.mv, 'checked_at', extract(epoch from s.checked_at)::bigint, 'exp', extract(epoch from s.expires_at)::bigint, 'name', st.name)
    from app.staff_app_session s join app.staff st on st.id = s.staff_id
   where s.token_hash = p_token_hash and s.expires_at > now() and app.session_ok(s.sid, s.staff_id)
$$;
create function app.staff_app_touch(p jsonb) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.staff_app_session set checked_at = now(), sfa = (p ->> 'sfa')::bigint, role = p ->> 'role', mv = (p ->> 'mv')::integer where token_hash = p ->> 'token_hash'
$$;
create function app.staff_app_end(p_token_hash text) returns void language sql security definer set search_path = app, pg_temp as $$
  delete from app.staff_app_session where token_hash = p_token_hash
$$;
revoke all on function app.staff_app_mint(jsonb), app.staff_app_redeem(jsonb), app.staff_app_open(text), app.staff_app_touch(jsonb), app.staff_app_end(text) from public, anon, authenticated;
create index staff_app_code_staff on app.staff_app_code (staff_id);
update app.schema_marker set version = 75, applied_at = now();
