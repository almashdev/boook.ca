-- REQ-103 follow-up (CI smoke): turning a city off must take its place pages out of the sitemap at once. The sitemap reads
-- the stored rows (0060), refreshed every 10 minutes, so a city switched off just after a refresh stayed listed for up to
-- 10 minutes (the smoke caught it). A change to a city's active flag now marks the stored rows stale, so the sitemap reads
-- live until the next refresh stores the new rows. Additive: the previous image reads the same tables.
create function app.city_active_changed() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from app.sitemap_row_state where id;
  return null;
end $$;
revoke all on function app.city_active_changed() from public, anon, authenticated;
grant execute on function app.city_active_changed() to service_role;

create trigger city_active_changed after update of active on app.city
  for each statement execute function app.city_active_changed();

update app.schema_marker set version = 87, applied_at = now();
