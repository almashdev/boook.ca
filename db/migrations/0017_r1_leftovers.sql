-- R1 leftovers: the full set of prize games, the shared phone line set by the hub, the break-glass admin, the public
-- read cache, the places gazetteer, cookie consent records, bug reports, client errors, owner steps and the call
-- pop-up read model.
-- ported from carmacars 0069, 0081, 0100 (games), 0533, 0534 (public read cache), 0095 (places), 0321 (owner steps).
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

-- ------------------------------------------------------------------ prize games
alter table app.game_prize add column short text;
update app.game_prize set short = case kind when 'percent' then value || '%' else '$' || value end;
alter table app.game_prize alter column short set not null;
alter table app.game_prize add constraint game_prize_short_len check (length(short) between 1 and 8);
alter table app.game_play add column game text check (game in ('wheel', 'scratch', 'blackjack', 'cups', 'plinko', 'pack', 'coin', 'dice', 'slots', 'drop', 'mystery'));
insert into app.setting (key, value, label, is_public) values
  ('game_kinds', '["wheel","scratch","blackjack","cups","plinko","pack","coin","dice","slots","drop","mystery"]', 'Prize games that are on, shown in turn (wheel, scratch, blackjack, cups, plinko, pack, coin, dice, slots, drop, mystery)', true);

drop function app.game_draw(text);
create function app.game_draw(p_visitor text, p_game text default null) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v app.game_play; v_prize app.game_prize; v_total integer; v_pick integer; v_kinds jsonb := coalesce(app.setting('game_kinds'), '[]'::jsonb);
  v_game text := case when v_kinds ? p_game then p_game end;
begin
  if not coalesce((app.setting('game_enabled'))::boolean, false) or jsonb_array_length(v_kinds) = 0 then return null; end if;
  if p_visitor is null or length(p_visitor) < 8 then raise exception 'The game could not start. Reload the page and try again.'; end if;
  -- a prize won and not claimed is kept: the same visitor sees the same prize
  select * into v from app.game_play where visitor = p_visitor and claimed_at is null and expires_at > now() order by drawn_at desc limit 1;
  if not found then
    if not app.rate_limit('game:' || p_visitor, 6, interval '1 day') then raise exception 'You have played today. Come back tomorrow for another go.'; end if;
    select sum(weight) into v_total from app.game_prize where active;
    if coalesce(v_total, 0) = 0 then return null; end if;
    v_pick := floor(random() * v_total)::integer;
    select g.* into v_prize from (select p.*, sum(weight) over (order by id) as upto from app.game_prize p where active) g where g.upto > v_pick order by g.upto limit 1;
    insert into app.game_play (visitor, prize_id, code, expires_at, game)
    values (p_visitor, v_prize.id, 'BOOOK-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)), now() + make_interval(days => (app.setting('game_code_days'))::integer), v_game)
    returning * into v;
  elsif v_game is not null and v.game is distinct from v_game then
    update app.game_play set game = v_game where id = v.id;
  end if;
  select * into v_prize from app.game_prize where id = v.prize_id;
  return jsonb_build_object('play_id', v.id, 'game', coalesce(v_game, v.game, v_kinds ->> 0), 'games', v_kinds, 'expires_at', v.expires_at,
    'prize', jsonb_build_object('key', v_prize.id, 'short', v_prize.short, 'label', v_prize.label,
      'rare', v_prize.weight = (select min(weight) from app.game_prize where active) and (select count(*) from app.game_prize where active) > 1),
    'prizes', (select jsonb_agg(jsonb_build_object('key', id, 'short', short, 'label', label) order by weight desc, id) from app.game_prize where active));
end $$;

-- ------------------------------------------------------------------ the shared phone line
-- One line for every Almash business. The number is never typed here: the hub sets it (signed call or the tick's read
-- of the hub's settings). Until the hub provides it the Call, Text and WhatsApp buttons stay hidden.
update app.setting set label = 'Shared Almash phone line in E.164 form. Set by the hub, never typed here. Empty hides the Call, Text and WhatsApp buttons' where key = 'phone_e164';
create function app.hub_line_set(p_phone text) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_old jsonb;
begin
  if p_phone is not null and p_phone !~ '^\+[0-9]{8,15}$' then raise exception 'The line must be in E.164 form.'; end if;
  select value into v_old from app.setting where key = 'phone_e164';
  if v_old is distinct from coalesce(to_jsonb(p_phone), 'null'::jsonb) then
    update app.setting set value = coalesce(to_jsonb(p_phone), 'null'::jsonb), updated_at = now(), updated_by = null where key = 'phone_e164';
    insert into app.audit_log (actor, action, subject, detail) values ('hub', 'hub_line_set', 'phone_e164', jsonb_build_object('set', p_phone is not null));
    perform app.live_bump(array['settings']);
    return jsonb_build_object('changed', true);
  end if;
  return jsonb_build_object('changed', false);
end $$;
select pg_temp.patch_fn('app.d_setting_set(jsonb)'::regprocedure, 'begin
  update app.setting', 'begin
  if p ->> ''key'' = ''phone_e164'' then raise exception ''The phone line is shared by every Almash business and is set at the hub.''; end if;
  update app.setting');

-- ------------------------------------------------------------------ break-glass admin
-- A local account used only while the hub cannot be reached. The server checks the password and the code; the database
-- keeps the hash, counts tries, records every use and gives the one local staff row. Set up with scripts/break-glass.mjs.
alter table app.local_admin add column failed_tries integer not null default 0, add column locked_until timestamptz, add column last_used_at timestamptz, add column last_step bigint;
create function app.local_admin_read() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('enabled', enabled and password_hash is not null and totp_secret is not null, 'password_hash', password_hash, 'totp_secret', totp_secret,
    'locked', coalesce(locked_until > now(), false), 'last_step', last_step) from app.local_admin $$;
create function app.local_admin_set(p_hash text, p_totp text, p_enabled boolean) returns void language sql security definer set search_path = app as $$
  update app.local_admin set password_hash = p_hash, totp_secret = p_totp, enabled = p_enabled, failed_tries = 0, locked_until = null, updated_at = now();
  insert into app.audit_log (actor, action, subject) values ('server', 'local_admin_set', case when p_enabled then 'enabled' else 'disabled' end) $$;
-- p_ok false: one more failed try (five lock the account for 15 minutes). p_ok true: the session starts.
create function app.local_admin_result(p_ok boolean, p_sid text, p_step bigint default null) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_id constant uuid := '00000000-0000-4000-8000-00000000b00c'; a app.local_admin;
begin
  select * into a from app.local_admin for update;
  if not a.enabled or coalesce(a.locked_until > now(), false) then raise exception 'This sign-in is not available.' using errcode = '42501'; end if;
  if not p_ok then
    update app.local_admin set failed_tries = failed_tries + 1, locked_until = case when failed_tries + 1 >= 5 then now() + interval '15 minutes' end;
    insert into app.audit_log (actor, action, subject) values ('local_admin', 'break_glass_refused', 'sign_in');
    return jsonb_build_object('ok', false);
  end if;
  if p_step is not null and a.last_step is not null and p_step <= a.last_step then raise exception 'That code was already used. Wait for the next one.' using errcode = '42501'; end if;
  update app.local_admin set failed_tries = 0, locked_until = null, last_used_at = now(), last_step = coalesce(p_step, last_step);
  insert into app.staff (id, email, name, role, owner, active, last_sign_in_at) values (v_id, 'break-glass@boook.invalid', 'Break-glass admin', 'admin', true, true, now())
  on conflict (id) do update set active = true, last_sign_in_at = now();
  insert into app.audit_log (actor, action, subject, detail) values (v_id::text, 'break_glass_sign_in', 'local_admin', jsonb_build_object('sid', p_sid));
  perform app.alert_raise('site_health', 'Break-glass sign-in was used', 'The local admin account signed in while the hub could not be reached.', '/admin/staff', 'breakglass:' || p_sid);
  return jsonb_build_object('ok', true, 'staff_id', v_id);
end $$;

-- ------------------------------------------------------------------ public read cache
-- Rendered read models of the public site, keyed by name and stamped with the catalogue signature: a crawl reads one
-- row instead of rebuilding the page's joins. Dropped when the signature changes (a listing or a setting changed).
create table app.public_cache (
  key        text primary key check (length(key) between 1 and 200),
  signature  text not null,
  body       jsonb not null,
  built_at   timestamptz not null default now(),
  hits       bigint not null default 0
);
alter table app.public_cache enable row level security;
revoke all on app.public_cache from public, anon, authenticated;
create function app.cache_signature() returns text language sql stable security definer set search_path = app as $$
  select md5(app.catalogue_signature() || coalesce((select max(updated_at)::text from app.setting), '') || coalesce((select string_agg(id || active::text, ',' order by id) from app.city), '')) $$;
create function app.public_cache_get(p_key text) returns jsonb language plpgsql security definer set search_path = app as $$
declare v jsonb;
begin
  update app.public_cache set hits = hits + 1 where key = p_key and signature = app.cache_signature() returning body into v;
  return v;
end $$;
create function app.public_cache_put(p_key text, p_body jsonb) returns void language sql security definer set search_path = app as $$
  insert into app.public_cache as c (key, signature, body) values (p_key, app.cache_signature(), p_body)
  on conflict (key) do update set signature = excluded.signature, body = excluded.body, built_at = now(), hits = 0 where true $$;
create function app.public_cache_sweep() returns integer language sql security definer set search_path = app as $$
  with d as (delete from app.public_cache where signature <> app.cache_signature() or built_at < now() - interval '7 days' returning 1) select count(*)::integer from d $$;

-- ------------------------------------------------------------------ places gazetteer
-- Every city, neighbourhood and point of interest the search pages may name, loaded from db/places/*.json by
-- scripts/places/load.mjs for the regions where BOOOK has properties. A gazetteer row alone never makes a page: pages
-- still need real properties (the quality gate). It gives pages their nearby places and true local facts.
create table app.gazetteer (
  id         text primary key check (id ~ '^[a-z][a-z0-9-]{1,79}$'),
  kind       text not null check (kind in ('city', 'area', 'poi')),
  name       text not null,
  city_id    text not null,
  region     text not null,
  country    text not null default 'CA',
  lat        double precision not null check (lat between -90 and 90),
  lng        double precision not null check (lng between -180 and 180),
  poi_kind   text check (poi_kind in ('airport', 'transit', 'venue', 'hospital', 'campus', 'landmark', 'park')),
  aliases    text[] not null default '{}',
  loaded_at  timestamptz not null default now()
);
create index gazetteer_city on app.gazetteer (city_id, kind);
alter table app.gazetteer enable row level security;
revoke all on app.gazetteer from public, anon, authenticated;
create function app.km_between(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision) returns double precision language sql immutable as $$
  select 6371 * 2 * asin(sqrt(power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))) $$;
-- Loads one file's rows (replace by id). Cities and areas also become rows of app.city and app.area so a listing can
-- be placed in them; a new city starts with its pages on.
create function app.gazetteer_load(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare r jsonb; n integer := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    insert into app.gazetteer (id, kind, name, city_id, region, country, lat, lng, poi_kind, aliases)
    values (r ->> 'id', r ->> 'kind', r ->> 'name', r ->> 'city_id', r ->> 'region', coalesce(r ->> 'country', 'CA'), (r ->> 'lat')::double precision, (r ->> 'lng')::double precision, r ->> 'poi_kind',
            coalesce((select array_agg(a) from jsonb_array_elements_text(r -> 'aliases') a), '{}'))
    on conflict (id) do update set kind = excluded.kind, name = excluded.name, city_id = excluded.city_id, region = excluded.region, lat = excluded.lat, lng = excluded.lng, poi_kind = excluded.poi_kind, aliases = excluded.aliases, loaded_at = now();
    n := n + 1;
  end loop;
  insert into app.city (id, name, region, country) select id, name, region, country from app.gazetteer where kind = 'city' on conflict (id) do nothing;
  insert into app.area (id, city_id, name) select g.id, g.city_id, g.name from app.gazetteer g where g.kind = 'area' and exists (select from app.city c where c.id = g.city_id)
  on conflict (id) do nothing;
  return jsonb_build_object('loaded', n, 'cities', (select count(*) from app.gazetteer where kind = 'city'), 'areas', (select count(*) from app.gazetteer where kind = 'area'), 'pois', (select count(*) from app.gazetteer where kind = 'poi'));
end $$;
-- What is near a place: the closest neighbourhoods and points of interest with the distance in kilometres.
create function app.place_nearby(p_place text, p_limit integer default 6) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'name', x.name, 'poi_kind', x.poi_kind, 'km', round(x.km::numeric, 1)) order by x.km), '[]'::jsonb)
  from (select g.id, g.kind, g.name, g.poi_kind, app.km_between(o.lat, o.lng, g.lat, g.lng) as km
        from app.gazetteer o join app.gazetteer g on g.id <> o.id and g.kind in ('area', 'poi') and g.city_id = o.city_id
        where o.id = p_place order by 5 limit least(greatest(p_limit, 1), 20)) x $$;

-- ------------------------------------------------------------------ cookie notice, bug reports, client errors, owner steps
create table app.cookie_consent (
  id        bigint generated always as identity primary key,
  visitor   text not null check (length(visitor) between 8 and 64),
  choice    text not null check (choice in ('essential', 'all')),
  at        timestamptz not null default now()
);
create index cookie_consent_visitor on app.cookie_consent (visitor, at desc);
create table app.bug_report (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid references app.staff (id) on delete set null,
  page       text not null check (length(page) <= 500),
  body       text not null check (length(body) between 5 and 4000),
  status     text not null default 'open' check (status in ('open', 'fixed', 'closed')),
  created_at timestamptz not null default now(),
  closed_at  timestamptz
);
create index bug_report_staff on app.bug_report (staff_id);
create index bug_report_open on app.bug_report (created_at desc) where status = 'open';
create table app.client_error (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  path     text not null,
  message  text not null,
  visitor  text,
  count    integer not null default 1,
  day      date not null default current_date,
  unique (day, path, message)
);
create table app.owner_step (
  code       text primary key check (code ~ '^[a-z0-9_]{2,60}$'),
  title      text not null,
  detail     text not null,
  done_at    timestamptz,
  created_at timestamptz not null default now()
);
do $$
declare t text;
begin
  foreach t in array array['cookie_consent', 'bug_report', 'client_error', 'owner_step'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
insert into app.owner_step (code, title, detail) values
  ('server_slot', 'Server slot for Boook', 'Run the Almash new-business script for slug boook, then the first deploy.'),
  ('github_repo', 'GitHub repository and secrets', 'Create the repository, add the deploy key and the environment secrets listed in docs/handoff/OWNER_STEPS.md.'),
  ('dns', 'Point boook.ca at the server', 'Proxied A record in Cloudflare; Caddy issues the certificate.'),
  ('ses_domain', 'Verify boook.ca for email', 'SES domain identity, DKIM records and the bounce topic.'),
  ('stripe', 'Stripe account for Boook', 'One account for this business with restricted keys and the webhook address.'),
  ('hub_line', 'Shared phone line at the hub', 'Once the hub has the shared number it reaches this site by itself; nothing to type here.'),
  ('search_console', 'Connect Search Console', 'Admin, SEO, Connect; then submit the sitemap.'),
  ('turnstile', 'Turnstile keys', 'Create the widget for boook.ca and add the two keys to the server env file.');

create function app.cookie_choice(p_visitor text, p_choice text) returns void language sql security definer set search_path = app as $$
  insert into app.cookie_consent (visitor, choice) select p_visitor, p_choice
  where length(p_visitor) between 8 and 64 and p_choice in ('essential', 'all') and app.rate_limit('cookie:' || p_visitor, 10, interval '1 day') $$;
-- One row per page and message a day; the fifth of one kind in a day raises a site health alert.
create function app.client_error_add(p jsonb) returns void language plpgsql security definer set search_path = app as $$
declare v_count integer; v_path text := left(coalesce(p ->> 'path', '/'), 300); v_msg text := left(regexp_replace(coalesce(p ->> 'message', ''), '[^ -~]', '', 'g'), 300);
begin
  if length(v_msg) < 3 or v_path !~ '^/' or not app.rate_limit('cerr:' || coalesce(p ->> 'visitor', 'none'), 20, interval '1 hour') then return; end if;
  insert into app.client_error as e (path, message, visitor) values (v_path, v_msg, left(p ->> 'visitor', 64))
  on conflict (day, path, message) do update set count = e.count + 1, at = now() returning count into v_count;
  if v_count = 5 then perform app.alert_raise('site_health', 'A page keeps failing in browsers', 'Open Admin, Site health to see the error.', '/admin/health', 'cerr:' || current_date || ':' || md5(v_path || v_msg)); end if;
end $$;

create function app.d_bug_report(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid; v_body text := trim(coalesce(p ->> 'body', ''));
begin
  if length(v_body) < 5 or length(v_body) > 4000 then raise exception 'Say what went wrong in 5 to 4,000 characters.'; end if;
  insert into app.bug_report (staff_id, page, body) values (app.me(), left(coalesce(p ->> 'page', '/staff'), 500), v_body) returning id into v;
  perform app.todo_open('bug', 'Bug report from staff', left(v_body, 200), 'admin', '/admin/health', 'bug:' || v, 2);
  return jsonb_build_object('id', v);
end $$;
create function app.d_bug_close(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  update app.bug_report set status = case when p ->> 'status' = 'fixed' then 'fixed' else 'closed' end, closed_at = now() where id = (p ->> 'id')::uuid and status = 'open';
  if not found then raise exception 'That report is not open.'; end if;
  update app.todo set done_at = now() where ref = 'bug:' || (p ->> 'id') and done_at is null;
  return jsonb_build_object('id', p ->> 'id');
end $$;
create function app.d_owner_step(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  update app.owner_step set done_at = case when (p ->> 'done')::boolean then now() end where code = p ->> 'code';
  if not found then raise exception 'That step was not found.'; end if;
  return jsonb_build_object('code', p ->> 'code');
end $$;
-- Job results from the minute tick: a job that fails three times in a row raises a site health alert once a day.
create table app.job_run (
  name          text primary key,
  last_ok_at    timestamptz,
  last_error    text,
  last_error_at timestamptz,
  fails_in_row  integer not null default 0
);
alter table app.job_run enable row level security;
revoke all on app.job_run from public, anon, authenticated;
-- Site health in the database: what an Admin reads on one page and what the tick alerts on.
create function app.s_health(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'schema', (select version from app.schema_marker),
    'outbox', jsonb_build_object('queued', (select count(*) from app.notification_outbox where status = 'queued'), 'stale', (select count(*) from app.notification_outbox where status = 'queued' and send_after < now() - interval '30 minutes'),
      'failed_today', (select count(*) from app.notification_outbox where status = 'failed' and created_at >= current_date), 'sent_today', (select count(*) from app.notification_outbox where sent_at >= current_date)),
    'cache', jsonb_build_object('rows', (select count(*) from app.public_cache), 'hits', (select coalesce(sum(hits), 0) from app.public_cache)),
    'gazetteer', (select count(*) from app.gazetteer),
    'line_set', (select value <> 'null'::jsonb from app.setting where key = 'phone_e164'),
    'local_admin', (select jsonb_build_object('enabled', enabled and password_hash is not null, 'last_used_at', last_used_at) from app.local_admin),
    'client_errors', (select coalesce(jsonb_agg(jsonb_build_object('at', at, 'path', path, 'message', message, 'count', count) order by at desc), '[]'::jsonb) from (select * from app.client_error order by at desc limit 30) e),
    'bugs', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'page', b.page, 'body', b.body, 'status', b.status, 'created_at', b.created_at, 'by', (select name from app.staff where id = b.staff_id)) order by b.created_at desc), '[]'::jsonb) from (select * from app.bug_report order by created_at desc limit 50) b),
    'owner_steps', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'title', title, 'detail', detail, 'done_at', done_at) order by done_at nulls first, created_at, code), '[]'::jsonb) from app.owner_step),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'last_ok_at', last_ok_at, 'last_error', last_error, 'last_error_at', last_error_at) order by name), '[]'::jsonb) from app.job_run)) $$;

create function app.job_results(p jsonb) returns void language plpgsql security definer set search_path = app as $$
declare r jsonb; v_fails integer;
begin
  for r in select * from jsonb_array_elements(p) loop
    insert into app.job_run as j (name, last_ok_at, last_error, last_error_at, fails_in_row)
    values (r ->> 'name', case when (r ->> 'ok')::boolean then now() end, case when not (r ->> 'ok')::boolean then left(r ->> 'error', 300) end, case when not (r ->> 'ok')::boolean then now() end, case when (r ->> 'ok')::boolean then 0 else 1 end)
    on conflict (name) do update set last_ok_at = coalesce(excluded.last_ok_at, j.last_ok_at), last_error = coalesce(excluded.last_error, j.last_error), last_error_at = coalesce(excluded.last_error_at, j.last_error_at),
      fails_in_row = case when excluded.fails_in_row = 0 then 0 else j.fails_in_row + 1 end
    returning fails_in_row into v_fails;
    if v_fails = 3 then perform app.alert_raise('site_health', 'A scheduled job keeps failing', 'Job ' || (r ->> 'name') || ' failed three times in a row. Open Admin, Site health.', '/admin/health', 'job:' || (r ->> 'name') || ':' || current_date); end if;
  end loop;
end $$;
-- The stale guard: mail queued for more than 30 minutes raises one alert a day; the cache sweep runs with it.
create function app.tick_housekeeping() returns jsonb language plpgsql security definer set search_path = app as $$
declare n integer;
begin
  select count(*) into n from app.notification_outbox where status = 'queued' and send_after < now() - interval '30 minutes';
  if n > 0 then perform app.alert_raise('site_health', 'Email is waiting to go out', n || ' messages have waited more than 30 minutes. Open Admin, Site health.', '/admin/health', 'stale:' || current_date); end if;
  delete from app.client_error where at < now() - interval '30 days';
  delete from app.cookie_consent where at < now() - interval '13 months';
  return jsonb_build_object('stale', n, 'cache_swept', app.public_cache_sweep());
end $$;

-- ------------------------------------------------------------------ the hub call pop-up
-- What the hub's pop-up shows on its Boook tab: the call helper scripts with the settings tokens filled in, in the
-- kit's shape (situations with steps, questions with answers and keywords). Greetings never name the business.
create function app.fill_tokens(p text) returns text language plpgsql stable security definer set search_path = app as $$
declare k record; v text := p;
begin
  for k in select key, value #>> '{}' as val from app.setting where is_public and jsonb_typeof(value) in ('string', 'number', 'null') loop
    v := replace(v, '{{' || k.key || '}}', coalesce(k.val, 'ask a colleague, this is not set yet'));
  end loop;
  return v;
end $$;
create function app.api_call_scripts() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('brand', 'boook', 'label', 'Boook',
    'lanes', jsonb_build_object('operations', 'Stays in progress and the next 24 hours: check-in, access, cleaning, issues', 'guest_support', 'Requests, offers, changes and cancellations'),
    'situations', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'title', title, 'steps', (select jsonb_agg(app.fill_tokens(s)) from jsonb_array_elements_text(body -> 'steps') s)) order by title), '[]'::jsonb) from app.call_script where brand_id = 'boook' and kind = 'situation'),
    'faq', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'q', title, 'a', app.fill_tokens(body ->> 'a'), 'keywords', (select coalesce(string_agg(w, ' '), '') from jsonb_array_elements_text(body -> 'keywords') w)) order by title), '[]'::jsonb) from app.call_script where brand_id = 'boook' and kind = 'faq')) $$;

-- One short stamp of every live topic: a staff screen asks for it and reloads its data only when it changed.
create function app.live_state() returns text language sql stable security definer set search_path = app as $$
  select md5(coalesce(string_agg(topic || ':' || version, ',' order by topic), '')) from app.live_topic $$;

-- the door learns the new names
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''admin_read:staff'' then return app.s_staff(p);', 'when ''admin_read:staff'' then return app.s_staff(p);
    when ''admin_read:health'' then return app.s_health(p);
    when ''staff_do:bug_report'' then return app.d_bug_report(p);
    when ''admin_do:bug_close'' then return app.d_bug_close(p);
    when ''admin_do:owner_step'' then return app.d_owner_step(p);');

update app.schema_marker set version = 17, applied_at = now();
