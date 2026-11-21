-- The security audit against the 20-point checklist (docs/almash-port/security-checklist-reel.md,
-- docs/security/audit-2026-11.md). The fixes that live in the database:
--   20 and 2. One way to read an email address (app.email_norm: NFKC, trimmed, lower case, ASCII only, 254 at most).
--       Every table that keeps a person's address stores it that way (a guard trigger), and the sign-in link looks the
--       customer up by it, so look-alike addresses (fullwidth, Cyrillic) can never make a second account or a link.
--   12. Every security definer function that names a schema on its search path now names pg_temp last, so a temporary
--       table can never stand in for one of ours (Postgres searches pg_temp first when the path leaves it out).
--   Private files: the bucket for turnover photos, guest ID and evidence is made private here (before, it existed only
--       if someone made it by hand). STORAGE_BUCKET is boook-private (GO_LIVE).

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %', p_sig; end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- 20: one email reader
create function app.email_norm(p_email text) returns text language sql immutable set search_path = '' as $$
  select case when v is null or length(v) > 254 or v !~ '^[\x21-\x7e]+$' then '' else v end
    from (select lower(btrim(normalize(coalesce(p_email, ''), NFKC))) as v) x $$;

create function app.email_norm_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.email is not null and new.email is distinct from app.email_norm(new.email) then
    if app.email_norm(new.email) = '' then raise exception 'Enter a valid email address.' using errcode = '22023'; end if;
    new.email := app.email_norm(new.email);
  end if;
  return new;
end $$;
create trigger email_norm_guard before insert or update of email on app.customer for each row execute function app.email_norm_guard();
create trigger email_norm_guard before insert or update of email on app.lead for each row execute function app.email_norm_guard();
create trigger email_norm_guard before insert or update of email on app.partner for each row execute function app.email_norm_guard();
create trigger email_norm_guard before insert or update of email on app.chat_thread for each row execute function app.email_norm_guard();
create trigger email_norm_guard before insert or update of email on app.contact_consent for each row execute function app.email_norm_guard();

select pg_temp.patch_fn('app.account_link_start(text, text)'::regprocedure, 'where email = lower(trim(p_email)) and deleted_at is null', 'where email = app.email_norm(p_email) and deleted_at is null');

revoke all on function app.email_norm(text), app.email_norm_guard() from public, anon, authenticated;
grant execute on function app.email_norm(text), app.email_norm_guard() to service_role;

-- ---------------------------------------------------------------- 12: pg_temp last on every definer search path
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, substr(c, length('search_path=') + 1) as path
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(p.proconfig) c
     where n.nspname in ('app', 'public') and p.prosecdef and c like 'search_path=%'
       and c not like '%pg_temp%' and c not in ('search_path=""', 'search_path=')
       and not exists (select from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('alter function %s set search_path = %s, pg_temp', f.sig, f.path);
  end loop;
end $$;

-- ---------------------------------------------------------------- private files
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('boook-private', 'boook-private', false)
      on conflict (id) do update set public = false;
  end if;
exception when insufficient_privilege then
  raise warning 'storage.buckets is not writable by the migration role: make the bucket boook-private private by hand (docs/security/audit-2026-11.md).';
end $$;

update app.schema_marker set version = 45, applied_at = now();
