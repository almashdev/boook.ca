-- JSON forms of the two set-returning reads, so the server reads them the same way over either backend.
create function app.seo_gated_list() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'title', title, 'lastmod', lastmod) order by path), '[]'::jsonb) from app.seo_gated_pages() $$;
create function app.sitemap_list() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'lastmod', lastmod) order by path), '[]'::jsonb) from app.sitemap_pages() $$;
revoke all on function app.seo_gated_list(), app.sitemap_list() from public, anon, authenticated;
grant execute on function app.seo_gated_list(), app.sitemap_list() to service_role;

update app.schema_marker set version = 16, applied_at = now();
