-- R4 close: the staff assistant (floating, every staff role) and the Google Drive photo import for a property.
-- ported from carmacars f/assistant + s/assistant.ts (staff assistant) and s/drive-import.ts, mig 0760 (Drive import).
-- Both run through an adapter with a fake (src/integrations/llm, src/integrations/drive), so they work and are tested
-- before any key exists: without ANTHROPIC_API_KEY the assistant answers from the guides alone; without
-- GOOGLE_API_KEY the Drive import is refused in plain words.

insert into app.setting (key, value, label, is_public) values
  ('assistant', '{"on": true, "per_day": 60}', 'Staff assistant: on or off, and questions one person may ask a day', false),
  ('drive_import', '{"on": true, "max_photos": 40}', 'Drive photo import: on or off, and the most photos one import brings in', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ the staff assistant
create table app.assistant_ask (
  id        bigint generated always as identity primary key,
  staff_id  uuid not null references app.staff (id) on delete cascade,
  at        timestamptz not null default now(),
  route     text check (length(route) <= 120),
  question  text not null check (length(question) between 2 and 500),
  sources   text[] not null default '{}',
  provider  text not null check (provider in ('guides', 'llm')),
  helpful   boolean
);
create index assistant_ask_staff on app.assistant_ask (staff_id, at);
alter table app.assistant_ask enable row level security;
revoke all on app.assistant_ask from public, anon, authenticated;

-- the guide sections that best answer a question, for the staff portal (published guide text only)
create function app.assistant_sources(p_q text, p_limit integer default 3) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', y.slug, 'title', y.title, 'blurb', nullif(y.blurb, ''), 'text', left(y.body_md, 1500)) order by y.rank desc), '[]'::jsonb)
  from (select * from (select s.slug, s.title, s.blurb, s.body_md,
          ts_rank(to_tsvector('english', s.title || ' ' || coalesce(s.blurb, '') || ' ' || coalesce(s.body_md, '')), websearch_to_tsquery('english', left(coalesce(p_q, ''), 500))) as rank
        from app.guide_section s where s.portal = 'staff') x
  where x.rank > 0 order by x.rank desc limit greatest(1, least(coalesce(p_limit, 3), 5))) y $$;

-- one question: the daily cap, the log, and the sources to answer from
create function app.assistant_ask(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_staff uuid := nullif(p ->> 'staff_id', '')::uuid; v_q text := btrim(coalesce(p ->> 'question', '')); v_cfg jsonb := coalesce(app.setting('assistant'), '{}'::jsonb); v_src jsonb; v_id bigint;
begin
  if not coalesce((v_cfg ->> 'on')::boolean, true) then raise exception 'The assistant is switched off. Open the guide instead.'; end if;
  if not exists (select from app.staff where id = v_staff and active) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if length(v_q) < 2 then raise exception 'Write your question in a few words.'; end if;
  if (select count(*) from app.assistant_ask where staff_id = v_staff and at > now() - interval '1 day') >= coalesce((v_cfg ->> 'per_day')::integer, 60) then
    raise exception 'That is today''s limit of questions. The guide is always open.'; end if;
  v_src := app.assistant_sources(v_q, 3);
  insert into app.assistant_ask (staff_id, route, question, sources, provider)
  values (v_staff, left(nullif(p ->> 'route', ''), 120), left(v_q, 500), array(select e ->> 'slug' from jsonb_array_elements(v_src) e), case when (p ->> 'llm')::boolean then 'llm' else 'guides' end)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'sources', v_src);
end $$;
create function app.assistant_helpful(p jsonb) returns void language sql security definer set search_path = app as $$
  update app.assistant_ask set helpful = (p ->> 'helpful')::boolean where id = (p ->> 'id')::bigint and staff_id = (p ->> 'staff_id')::uuid $$;

-- Admin: what staff asked in the last 30 days and whether the answer helped (the guide gaps)
create function app.s_assistant(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('settings', app.setting('assistant'), 'asks', coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'by', s.name, 'route', a.route, 'question', a.question, 'sources', to_jsonb(a.sources),
    'provider', a.provider, 'helpful', a.helpful) order by a.at desc), '[]'::jsonb))
  from (select * from app.assistant_ask where at > now() - interval '30 days' order by at desc limit 200) a join app.staff s on s.id = a.staff_id $$;

-- ------------------------------------------------------------------ Drive photo import
create table app.drive_import (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references app.listing (id) on delete cascade,
  folder_id   text not null check (folder_id ~ '^[A-Za-z0-9_-]{10,100}$'),
  status      text not null default 'queued' check (status in ('queued', 'working', 'done', 'failed')),
  found       integer not null default 0 check (found >= 0),
  imported    integer not null default 0 check (imported >= 0),
  skipped     integer not null default 0 check (skipped >= 0),
  error       text check (length(error) <= 300),
  by_staff    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index drive_import_listing on app.drive_import (listing_id, created_at);
create index drive_import_by_staff on app.drive_import (by_staff);
create index drive_import_queued on app.drive_import (created_at) where status in ('queued', 'working');
alter table app.drive_import enable row level security;
revoke all on app.drive_import from public, anon, authenticated;

-- the folder id from a Drive link (folders/<id>, open?id=<id>, or the bare id)
create function app.drive_folder_id(p_link text) returns text language sql immutable as $$
  select coalesce(substring(p_link from 'folders/([A-Za-z0-9_-]{10,100})'), substring(p_link from '[?&]id=([A-Za-z0-9_-]{10,100})'), substring(btrim(p_link) from '^([A-Za-z0-9_-]{10,100})$')) $$;

create function app.d_drive_import(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_folder text := app.drive_folder_id(coalesce(p ->> 'link', '')); v uuid; v_cfg jsonb := coalesce(app.setting('drive_import'), '{}'::jsonb);
begin
  perform app.need_role('operations');
  if not coalesce((v_cfg ->> 'on')::boolean, true) then raise exception 'The Drive import is switched off in Settings.'; end if;
  if not exists (select from app.listing where id = (p ->> 'listing_id')::uuid) then raise exception 'That property was not found.'; end if;
  if v_folder is null then raise exception 'Paste the link of a shared Google Drive folder.'; end if;
  if exists (select from app.drive_import where listing_id = (p ->> 'listing_id')::uuid and status in ('queued', 'working')) then raise exception 'An import for this property is already running.'; end if;
  insert into app.drive_import (listing_id, folder_id, by_staff) values ((p ->> 'listing_id')::uuid, v_folder, app.me()) returning id into v;
  perform app.activity_add('queued', 'listing', p ->> 'listing_id', 'Drive photo import queued', '/staff/owners/listing/' || (p ->> 'listing_id'), app.me());
  return jsonb_build_object('id', v, 'folder_id', v_folder);
end $$;

-- the tick takes one import at a time
create function app.drive_import_take() returns jsonb language plpgsql security definer set search_path = app as $$
declare d app.drive_import;
begin
  update app.drive_import set status = 'working' where id = (select id from app.drive_import where status = 'queued' or (status = 'working' and created_at < now() - interval '30 minutes')
    order by created_at limit 1 for update skip locked) returning * into d;
  if d.id is null then return null; end if;
  return jsonb_build_object('id', d.id, 'listing_id', d.listing_id, 'folder_id', d.folder_id, 'max', coalesce((app.setting('drive_import') ->> 'max_photos')::integer, 40),
    'have', (select count(*) from app.listing_photo where listing_id = d.listing_id));
end $$;
-- one photo the server fetched, checked by its bytes and stored: added in order, the first becomes the cover
create function app.drive_import_photo(p jsonb) returns void language plpgsql security definer set search_path = app as $$
declare d app.drive_import;
begin
  select * into d from app.drive_import where id = (p ->> 'id')::uuid and status = 'working';
  if d.id is null then raise exception 'That import is not running.'; end if;
  insert into app.listing_photo (listing_id, storage_key, content_type, bytes, sort, is_cover, by_staff)
  values (d.listing_id, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, coalesce((select max(sort) + 1 from app.listing_photo where listing_id = d.listing_id), 0),
          not exists (select from app.listing_photo where listing_id = d.listing_id), d.by_staff);
  update app.drive_import set imported = imported + 1 where id = d.id;
end $$;
create function app.drive_import_end(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare d app.drive_import;
begin
  update app.drive_import di set status = case when nullif(p ->> 'error', '') is null then 'done' else 'failed' end, found = coalesce((p ->> 'found')::integer, di.found), skipped = coalesce((p ->> 'skipped')::integer, di.skipped),
    error = left(nullif(p ->> 'error', ''), 300), done_at = now() where di.id = (p ->> 'id')::uuid returning di.* into d;
  if d.id is null then return null; end if;
  perform app.activity_add(d.status, 'listing', d.listing_id::text, 'Drive photo import ' || case when d.status = 'done' then 'brought in ' || d.imported || ' photos' else 'failed: ' || coalesce(d.error, '') end,
    '/staff/owners/listing/' || d.listing_id, d.by_staff);
  perform app.live_bump(array['listings']);
  return jsonb_build_object('listing_id', d.listing_id, 'imported', d.imported, 'status', d.status, 'email', (select email from app.staff where id = d.by_staff),
    'listing', (select title from app.listing where id = d.listing_id), 'error', d.error);
end $$;
create function app.s_drive_imports(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'status', d.status, 'found', d.found, 'imported', d.imported, 'skipped', d.skipped, 'error', d.error, 'at', d.created_at, 'done_at', d.done_at) order by d.created_at desc), '[]'::jsonb)
  from (select * from app.drive_import where listing_id = (p ->> 'listing_id')::uuid order by created_at desc limit 10) d $$;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %', p_sig; end if;
  execute replace(v_def, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:whoami'' then', 'when ''admin_read:assistant'' then return app.s_assistant(p);
    when ''staff_read:drive_imports'' then return app.s_drive_imports(p);
    when ''staff_do:drive_import'' then return app.d_drive_import(p);
    when ''staff_read:whoami'' then');

update app.schema_marker set version = 40, applied_at = now();
