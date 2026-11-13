-- Not a migration. On the Almash server the slim Supabase set creates these roles; a local or CI database runs this first.
do $$
begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
  if not exists (select from pg_roles where rolname = 'boook_app') then create role boook_app login password 'local-only' in role service_role; end if;
end $$;
