-- The job that deletes the files of dropped listing photos failed on every run (REQ-119): the site sends the list of deleted files
-- as JSON and the function of 0120 took a text array. It takes JSON now.
drop function app.supply_files_gone(text[]);
create function app.supply_files_gone(p_done jsonb default '[]') returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  delete from app.supply_file_gone where storage_key in (select jsonb_array_elements_text(p_done));
  return (select coalesce(jsonb_agg(storage_key), '[]'::jsonb) from (select storage_key from app.supply_file_gone order by created_at limit 50) x);
end $$;
revoke all on function app.supply_files_gone(jsonb) from public, anon, authenticated;
grant execute on function app.supply_files_gone(jsonb) to service_role;

update app.schema_marker set version = 131, applied_at = now();
