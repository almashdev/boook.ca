select test.suite('21 security audit');
-- 20 and 2: one email reader; look-alikes are folded or refused wherever an address is kept
select test.eq('fullwidth and upper case fold to plain ASCII', app.email_norm(' ＧＩＮＡ@Example.TEST '), 'gina@example.test');
select test.eq('a Cyrillic look-alike is refused', app.email_norm('g' || chr(1110) || 'na@example.test'), '');
select test.eq('an address past 254 characters is refused', app.email_norm(repeat('a', 250) || '@example.test'), '');
insert into app.customer (kind, name, email) values ('guest', 'Gina Audit', 'ＧＩＮＡ.audit@Example.test');
select test.eq('a customer address is stored folded', (select count(*) from app.customer where email = 'gina.audit@example.test'), 1::bigint);
select test.throws('a customer address with a look-alike letter is refused', $$insert into app.customer (kind, name, email) values ('guest', 'Gina Fake', 'g' || chr(1110) || 'na.audit@example.test')$$, 'valid email');
select test.throws('a fullwidth copy cannot make a second account', $$insert into app.customer (kind, name, email) values ('guest', 'Gina Twin', 'gina.audit@ｅｘａｍｐｌｅ.test')$$);
select test.ok('the sign-in link finds the account from a fullwidth address', app.account_link_start('ｇｉｎａ.audit@example.test') is not null);
select test.eq('every table that keeps a person''s address has the guard',
  (select count(*) from pg_trigger where tgname = 'email_norm_guard' and tgrelid in ('app.customer'::regclass, 'app.lead'::regclass, 'app.partner'::regclass, 'app.chat_thread'::regclass, 'app.contact_consent'::regclass)), 5::bigint);
-- 12: no temporary table can stand in for ours; no view shows rows past its reader's rights
select test.eq('every definer search path that names a schema names pg_temp last',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(p.proconfig) c
    where n.nspname in ('app', 'public') and p.prosecdef and c like 'search_path=%' and c not like '%pg_temp' and c not in ('search_path=""', 'search_path=')
      and not exists (select from pg_depend d where d.objid = p.oid and d.deptype = 'e')), 0::bigint);
select test.eq('every definer function in every schema pins its search path',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname not in ('pg_catalog', 'information_schema', 'auth', 'storage', 'test') and p.prosecdef
      and not exists (select from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 0::bigint);
select test.eq('every view runs as its reader', (select count(*) from pg_class c where c.relkind in ('v', 'm') and c.relnamespace in ('app'::regnamespace, 'public'::regnamespace)
  and not coalesce('security_invoker=true' = any (c.reloptions) or 'security_invoker=on' = any (c.reloptions), false)), 0::bigint);
select test.eq('no browser role may create objects in app or public',
  (select count(*) from pg_namespace n, unnest(array['anon', 'authenticated', 'service_role']) r where n.nspname in ('app', 'public') and has_schema_privilege(r, n.oid, 'create')), 0::bigint);
select test.eq('no table or view is granted to a browser role or PUBLIC',
  (select count(*) from information_schema.role_table_grants where table_schema in ('app', 'public') and grantee in ('anon', 'authenticated', 'PUBLIC')), 0::bigint);
select test.eq('no public function (outside extensions) is callable by a browser role',
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and not exists (select from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);
-- private files: the bucket is private wherever the storage service is installed
do $$ declare v boolean := true; begin
  if to_regclass('storage.buckets') is not null then execute $q$select not coalesce((select public from storage.buckets where id = 'boook-private'), true)$q$ into v; end if;
  perform test.ok('the private bucket is private (where the storage service is installed)', v);
end $$;
