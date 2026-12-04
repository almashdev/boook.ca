-- 0060: the sitemap reads stored rows (REQ-148, REQ-167; ported from carmacars 5321_r50h2_sitemap_rows_stored.sql and
-- 5430_h65s_sitemap_index_stored.sql). docs/changes/0060_req148_sitemap_rows_stored.md.
-- app.sitemap_pages() builds every gated place page (app.seo_page for each type and place) on each call. The minute
-- tick now stores its rows every 10 minutes (app.sitemap_rows_refresh, job sitemap-rows) and the sitemap reads them
-- (app.sitemap_list_stored): the same rows, a few milliseconds. Before the first refresh, or when the last one is over an
-- hour old (the job failing), it reads them live; a failing job is a self-healing incident (0057), so no extra To do.
-- Only live pages are listed, as before: a live, real listing, and place pages that pass the quality gate.

create table app.sitemap_row (
  path    text primary key check (path ~ '^/[^ ]*$'),
  lastmod timestamptz
);
create table app.sitemap_row_state (
  id           boolean primary key default true check (id),
  refreshed_at timestamptz not null
);
alter table app.sitemap_row enable row level security;
alter table app.sitemap_row_state enable row level security;
revoke all on app.sitemap_row, app.sitemap_row_state from public, anon, authenticated;

-- the job: the live rows into the store; only changed rows are written
create function app.sitemap_rows_refresh() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  perform set_config('statement_timeout', '120s', true);
  create temp table if not exists _srs (path text primary key, lastmod timestamptz) on commit drop;
  truncate pg_temp._srs;
  -- a path the store would refuse (no leading slash, a space) is left out, so one bad page never stops the refresh
  insert into pg_temp._srs select s.path, s.lastmod from app.sitemap_pages() s where s.path ~ '^/[^ ]*$' on conflict (path) do nothing;
  delete from app.sitemap_row c where not exists (select 1 from pg_temp._srs x where x.path = c.path);
  insert into app.sitemap_row (path, lastmod) select path, lastmod from pg_temp._srs
    on conflict (path) do update set lastmod = excluded.lastmod where app.sitemap_row.lastmod is distinct from excluded.lastmod;
  insert into app.sitemap_row_state (id, refreshed_at) values (true, now()) on conflict (id) do update set refreshed_at = excluded.refreshed_at;
  select count(*) into n from app.sitemap_row;
  return n;
end $$;

-- the stored rows are fresh: refreshed within the hour (the job runs every 10 minutes)
create function app.sitemap_rows_fresh(p_now timestamptz default now()) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.sitemap_row_state st where st.refreshed_at > p_now - interval '1 hour') $$;

-- what the sitemap reads: the stored rows; live when they are missing or stale
create function app.sitemap_list_stored() returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not app.sitemap_rows_fresh() then return app.sitemap_list(); end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('path', path, 'lastmod', lastmod) order by path), '[]'::jsonb) from app.sitemap_row);
end $$;

revoke all on function app.sitemap_rows_refresh(), app.sitemap_rows_fresh(timestamptz), app.sitemap_list_stored() from public, anon, authenticated;
grant execute on function app.sitemap_rows_refresh(), app.sitemap_rows_fresh(timestamptz), app.sitemap_list_stored() to service_role;

update app.schema_marker set version = 60, applied_at = now();
