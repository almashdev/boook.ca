select test.suite('rls');
-- every table in app and public has row-level security on, and nothing is granted to browser roles
select test.eq('tables without row-level security', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('app', 'public') and c.relkind = 'r' and not c.relrowsecurity), 0::bigint);
select test.eq('table privileges held by anon, authenticated or public', (select count(*) from information_schema.role_table_grants
  where table_schema in ('app', 'public') and grantee in ('anon', 'authenticated', 'PUBLIC')), 0::bigint);
select test.eq('policies that are a plain true for writes', (select count(*) from pg_policies where schemaname in ('app', 'public') and cmd <> 'SELECT' and coalesce(qual, with_check) = 'true'), 0::bigint);
set role anon;
select test.eq('anon cannot read listings', test.visible('select 1 from app.listing'), -1::bigint);
select test.eq('anon cannot read leads', test.visible('select 1 from app.lead'), -1::bigint);
select test.throws('anon cannot call capture', $$select app.capture('{"form":"contact","name":"A","email":"a@example.test"}'::jsonb)$$, 'permission denied');
select test.throws('anon cannot call the door', $$select app.door(gen_random_uuid(), 'aal2', 'staff_read', 'whoami')$$, 'permission denied');
reset role;
set role authenticated;
select test.eq('authenticated cannot read customers', test.visible('select 1 from app.customer'), -1::bigint);
select test.throws('authenticated cannot read settings', $$select app.public_settings()$$, 'permission denied');
reset role;
