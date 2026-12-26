-- 0227 Documents to sign, gaps closed (REQ-112). A link to sign no longer stays in an email that was stopped or that failed, a deleted
-- account also withdraws what waited for the same person as a lead or a typed name, and the activity list links a document only
-- for the desk that may open it.
-- Test: db/tests/77_documents_to_sign.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 1. The link in these emails opens the document. It goes when the email is sent or stopped, whoever writes that. A failed one may be
-- sent again by itself for a day, so it keeps the link for that day and the minute job empties it after.
create function app.sign_mail_empty() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin new.html := ''; new.body_text := ''; return new; end $$;
create trigger zz_sign_mail_empty before insert or update on app.notification_outbox for each row
  when (new.status in ('sent', 'suppressed') and new.template like 'document\_%') execute function app.sign_mail_empty();
create index notification_outbox_sign_failed on app.notification_outbox (created_at) where status = 'failed' and template like 'document\_%';
select pg_temp.patch_fn('app.sign_notices_take(integer)'::regprocedure, $o$  for n in select * from app.sign_doc_notice$o$, $n$  update app.notification_outbox set html = '', body_text = ''
    where status = 'failed' and template like 'document\_%' and created_at <= now() - interval '1 day' and (html <> '' or body_text <> '');
  for n in select * from app.sign_doc_notice$n$);
update app.notification_outbox set html = '', body_text = ''
  where template like 'document\_%' and (status in ('sent', 'suppressed') or (status = 'failed' and created_at <= now() - interval '1 day')) and (html <> '' or body_text <> '');

-- 2. The same person under another name: a document sent to a lead, or to an address staff typed, follows the address the account proved.
-- Only an address that is proved: a stranger who types somebody's address must not withdraw their documents.
create function app.sign_doc_email_gone(p_email text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := gen_random_uuid();
begin
  update app.sign_doc_signer set party_kind = 'gone', party_id = v where signed_at is null and party_kind in ('lead', 'other') and email = lower(btrim(p_email));
  if found then perform app.sign_doc_party_gone('gone', v); end if;
end $$;
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$  perform app.sign_doc_party_gone('guest', v);$o$, $n$  perform app.sign_doc_email_gone(c.email) from app.customer c where c.id = v and c.email_verified;
  perform app.sign_doc_party_gone('guest', v);$n$);

-- 3. Every desk reads the activity list, but a document opens only for its own desk: for the others the line has no link.
create function app.sign_desk_url(p_url text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_url like '/staff/documents/%' and not exists (select 1 from app.sign_doc d join app.staff s on s.id = nullif(current_setting('app.staff_id', true), '')::uuid and s.active
    where d.id = substring(p_url from '^/staff/documents/([0-9a-f-]{36})$')::uuid and app.sign_doc_may(d.desk, case when s.owner then 'admin' else s.role::text end)) then null else p_url end $$;
select pg_temp.patch_fn('app.s_activity(jsonb)'::regprocedure, $o$kind, summary, url, actor from$o$, $n$kind, summary, app.sign_desk_url(url) as url, actor from$n$);

revoke all on function app.sign_mail_empty(), app.sign_doc_email_gone(text), app.sign_desk_url(text) from public, anon, authenticated;
grant execute on function app.sign_doc_email_gone(text), app.sign_desk_url(text) to service_role;
update app.schema_marker set version = 227, applied_at = now();
