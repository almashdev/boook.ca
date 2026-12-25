-- 0200 The Live map asks who is on the site every few seconds (almash REQ-112).
-- From here to the marker: @almash/kit sql/live-map-now.sql.tmpl. It replaces app.live_map(jsonb) of 0125, unchanged but for the
-- small part: the same people, the second step, the same whole answer. The site before this one never asks for the part.

-- Open visits only (the index on last_seen), one per person, with the id of the pin the whole map gives them: the newest lead or
-- order of that visitor, else the visit. It shows nothing the whole map does not. `mark` moves when a lead or an order came in
-- (the newest and how many, each kind by itself, so a date in the future hides nothing): the page then reads the whole map.
create function app.live_map_now() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with
  mine as materialized (select m.id, m.kind, m.visitor, m.at from app.live_map_pins(((now() at time zone 'America/Toronto')::date - 6)::timestamp at time zone 'America/Toronto') m where m.kind in ('lead', 'order')),
  person as (select distinct on (x.visitor) x.* from app.visit_live x where x.ended_at is null and x.last_seen > now() - interval '2 minutes' order by x.visitor, x.last_seen desc),
  who as (select distinct on (m.visitor) m.visitor, m.kind, m.id from mine m where m.visitor in (select visitor from person) order by m.visitor, m.at desc nulls last, m.id),
  here as (
    select coalesce(w.kind || ':' || w.id, 'visit:' || p.id) as id, coalesce(w.kind, 'visitor') as kind, p.lat, p.lng, p.city, p.region, p.country, true as live, p.path, p.device, p.source,
      extract(epoch from now() - p.first_seen)::integer as seconds, p.last_seen as at
      from person p left join who w on w.visitor = p.visitor order by p.last_seen desc limit 600)
  select jsonb_build_object('at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'live_now', (select count(*) from person),
    'mark', coalesce((select string_agg(concat_ws(' ', q.kind, extract(epoch from q.at), q.n), ' ' order by q.kind) from (select kind, max(at) as at, count(distinct id) as n from mine group by kind) q), ''),
    'now', coalesce((select jsonb_agg(to_jsonb(here) order by at desc) from here), '[]'::jsonb))
$$;

-- live-map's staff read, with the small one in it: {by, aal, part?}
create or replace function app.live_map(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if p ->> 'aal' is distinct from 'aal2' then raise exception 'Confirm your second step to continue.' using errcode = '42501'; end if;
  if not exists (select 1 from app.staff s where s.id::text = p ->> 'by' and s.active and ((s.owner or s.role = 'admin') or s.role in ('sales', 'guest_support'))) then
    raise exception 'You do not have access.' using errcode = '42501';
  end if;
  if p ->> 'part' = 'now' then return app.live_map_now(); end if;
  return app.live_map_data();
end $$;

revoke all on function app.live_map_now(), app.live_map(jsonb) from public, anon, authenticated;
grant execute on function app.live_map_now(), app.live_map(jsonb) to service_role;

-- ------------------------------------------------------------------ pictures of a bug report that was never sent
-- They go out ahead of the report now (kit bug-report, 0192's receipts). One that no report names after eight days leaves the
-- store with the other files no save used. app.uploads_sweep of 0192, with the second part added.
create or replace function app.uploads_sweep(p_owner text default null) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  with gone as (delete from app.upload_receipt r where r.place = 'stay-file' and r.answer is not null
      and (r.owner = p_owner or (p_owner is null and r.created_at < now() - case when r.answer ->> 'key' like 'guest-id/%' then interval '1 day' else interval '8 days' end))
      and not exists (select from app.stay_file f where f.storage_key = r.answer ->> 'key') returning r.answer ->> 'key' as storage_key),
  shots as (delete from app.upload_receipt r where r.place = 'bug-shot' and p_owner is null and r.created_at < now() - interval '8 days'
      and r.answer #>> '{shot,path}' like 'bug-reports/%'
      and not exists (select from app.bug_report b where b.screenshots @> jsonb_build_array(jsonb_build_object('path', r.answer #>> '{shot,path}'))) returning r.answer #>> '{shot,path}' as storage_key)
  insert into app.supply_file_gone (storage_key) select storage_key from gone union select storage_key from shots on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

update app.schema_marker set version = 200, applied_at = now();
