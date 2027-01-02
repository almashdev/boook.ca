-- 0305_last_tick: when the minute round last reported, so a daily job whose minute fell inside a release still runs (kit 0.139.0, REQ-112). See docs/changes.
create function app.heal_last_tick() returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$ select max(at) from app.heal_tick_run $$;
revoke all on function app.heal_last_tick() from public, anon, authenticated;
grant execute on function app.heal_last_tick() to service_role;

update app.schema_marker set version = 305, applied_at = now();
