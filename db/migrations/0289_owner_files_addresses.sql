-- 0289_owner_files_addresses: an owner's ownership, insurance and licence files, checked by staff, with the day each ends; and street
-- addresses suggested from our own table (platform REQ-150). See docs/changes/0289-owner-files-addresses.md.
-- ported from carmacars: the owner documents a person approves or returns with a reason, and 2120 (addresses of Statistics Canada).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- an owner's files
create table app.owner_document (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references app.owner(id) on delete cascade,
  listing_id uuid references app.listing(id) on delete set null,
  kind text not null check (kind in ('ownership', 'insurance', 'licence')),
  storage_key text not null unique check (length(storage_key) between 8 and 300),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'application/pdf')),
  bytes integer not null check (bytes between 1 and 15000000),
  expires_on date,
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'returned')),
  reason text check (length(reason) <= 500),
  reviewed_by uuid references app.staff(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'returned' or reason is not null));
create index owner_document_owner on app.owner_document (owner_id, created_at desc);
create index owner_document_listing on app.owner_document (listing_id);
create index owner_document_reviewed_by on app.owner_document (reviewed_by);
create index owner_document_ends on app.owner_document (expires_on) where status = 'approved' and expires_on is not null;
alter table app.owner_document enable row level security;
revoke all on app.owner_document from public, anon, authenticated;
insert into app.setting (key, value, label, is_public) values ('owner_doc_expiry_days', '30', 'Days before an owner''s file ends to ask for a new one', false) on conflict (key) do nothing;
insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint)
  select 'owner_document', 'An owner sent a file to check', grp, who, tier, topic, true, false, 'Ownership, insurance or a licence of an owner.' from app.alert_rule where rule = 'listing_review' on conflict do nothing;

create function app.owner_doc_words(p_kind text) returns text language sql immutable as $$
  select case p_kind when 'ownership' then 'Proof of ownership' when 'insurance' then 'Insurance' else 'Licence or permit' end $$;
create function app.owner_doc_day(p text) returns date language plpgsql stable set search_path = app, pg_temp as $$
declare d date;
begin
  begin d := nullif(btrim(p), '')::date; exception when others then raise exception 'Choose the day the file ends.'; end;
  if d < (now() at time zone 'America/Toronto')::date then raise exception 'That day has passed. Use the file that is in force now.'; end if;
  return d;
end $$;
/* A newer approved file of the same kind for the same place that ends later, or never: then nobody has to ask for a new one. */
create function app.owner_doc_covered(d app.owner_document) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select from app.owner_document n where n.owner_id = d.owner_id and n.kind = d.kind and n.listing_id is not distinct from d.listing_id and n.status = 'approved' and n.id <> d.id
    and (n.expires_on > d.expires_on or (n.expires_on is null and n.created_at > d.created_at))) $$;

create function app.owner_files(p_session text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with o as (select * from app.owner_need(p_session))
  select jsonb_build_object('files', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'label', app.owner_doc_words(d.kind), 'listing', (select title from app.listing where id = d.listing_id), 'status', d.status, 'reason', d.reason,
      'expires_on', d.expires_on, 'ended', d.expires_on < (now() at time zone 'America/Toronto')::date, 'pdf', d.content_type = 'application/pdf', 'at', d.created_at) order by d.created_at desc), '[]'::jsonb) from app.owner_document d, o where d.owner_id = o.id),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title) order by l.created_at), '[]'::jsonb) from app.listing l, o where l.owner_id = o.id)) $$;
create function app.owner_file_add(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.owner := app.owner_need(p_session); l app.listing; v_kind text := p ->> 'kind'; v_end date := app.owner_doc_day(p ->> 'expires_on'); d app.owner_document; v_who text;
begin
  if v_kind is null or v_kind not in ('ownership', 'insurance', 'licence') then raise exception 'Choose what the file is.'; end if;
  if v_kind = 'insurance' and v_end is null then raise exception 'Choose the day the insurance ends. It is on the first page.'; end if;
  if nullif(p ->> 'listing_id', '') is not null then l := app.owner_listing(p_session, (p ->> 'listing_id')::uuid); end if;
  if (select count(*) from app.owner_document where owner_id = o.id) >= 60 then raise exception 'You have 60 files here. Remove one that is not needed first.'; end if;
  insert into app.owner_document (owner_id, listing_id, kind, storage_key, content_type, bytes, expires_on) values (o.id, l.id, v_kind, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, v_end) returning * into d;
  select name into v_who from app.customer where id = o.customer_id;
  perform app.todo_open('owner_document', 'Check a file of ' || coalesce(v_who, 'an owner') || ': ' || lower(app.owner_doc_words(v_kind)), 'Approve it, or send it back with what is missing.' || coalesce(' It is for ' || l.title || '.', ''), 'operations', '/staff/owners/' || o.id || '?on=' || d.id || '#files', 'ownerdoc:' || d.id, 2, (now() at time zone 'America/Toronto')::date + 1);
  perform app.alert_raise('owner_document', 'A file to check from ' || coalesce(v_who, 'an owner'), app.owner_doc_words(v_kind) || coalesce(' for ' || l.title, ''), '/staff/owners/' || o.id || '?on=' || d.id || '#files', 'ownerdoc:' || d.id);
  perform app.activity_add('added', 'owner', o.id::text, 'Owner sent a file: ' || lower(app.owner_doc_words(v_kind)) || coalesce(' for ' || l.title, ''), '/staff/owners/' || o.id || '?on=' || d.id || '#files');
  perform app.live_bump(array['owners']);
  return jsonb_build_object('id', d.id);
end $$;
/* An owner takes back a file that is not approved. An approved one stays on record. */
create function app.owner_file_remove(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.owner := app.owner_need(p_session); d app.owner_document;
begin
  delete from app.owner_document where id = (p ->> 'id')::uuid and owner_id = o.id and status <> 'approved' returning * into d;
  if not found then raise exception 'That file cannot be removed. An approved file stays on record.'; end if;
  insert into app.supply_file_gone (storage_key) values (d.storage_key) on conflict do nothing;
  insert into app.audit_log (actor, action, subject, detail) values ('customer', 'owner_document.removed', d.id::text, jsonb_build_object('kind', d.kind, 'owner_id', o.id));
  update app.todo set done_at = now(), closed_note = 'The owner took the file back' where ref = 'ownerdoc:' || d.id and done_at is null;
  update app.alert set read_at = now() where ref = 'ownerdoc:' || d.id and read_at is null;
  perform app.live_bump(array['owners', 'todos']);
  return jsonb_build_object('id', d.id);
end $$;
create function app.owner_file(p_session text, p_id uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('key', d.storage_key, 'content_type', d.content_type) from app.owner_document d where d.id = p_id and d.owner_id = (select id from app.owner_need(p_session)) $$;
create function app.s_owner_file(p_id uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.owner_document;
begin
  select * into d from app.owner_document where id = p_id;
  if not found then return null; end if;
  perform app.need_role('operations');
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'owner_document.view', d.id::text, jsonb_build_object('kind', d.kind));
  return jsonb_build_object('key', d.storage_key, 'content_type', d.content_type);
end $$;
create function app.d_owner_document_review(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare d app.owner_document; v_why text := nullif(btrim(p ->> 'reason'), ''); v_end date; v_customer uuid;
begin
  perform app.need_role('operations');
  select * into d from app.owner_document where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That file was not found.'; end if;
  select customer_id into v_customer from app.owner where id = d.owner_id;
  if p ->> 'decision' = 'approve' then
    if d.status = 'approved' then raise exception 'This file is approved already.'; end if;
    v_end := coalesce(app.owner_doc_day(p ->> 'expires_on'), d.expires_on);
    if v_end < (now() at time zone 'America/Toronto')::date then raise exception 'This file has ended. Send it back and ask for the one in force now.'; end if;
    if d.kind = 'insurance' and v_end is null then raise exception 'Choose the day the insurance ends.'; end if;
    update app.owner_document set status = 'approved', reason = null, expires_on = v_end, reviewed_by = app.me(), reviewed_at = now() where id = d.id returning * into d;
    -- the one before it that ends sooner is covered now: nobody asks for it again
    update app.todo t set done_at = now(), closed_note = 'A newer file is approved' from app.owner_document x where t.done_at is null and t.ref like 'ownerdocend:' || x.id || ':%' and x.owner_id = d.owner_id and x.kind = d.kind and app.owner_doc_covered(x);
  elsif p ->> 'decision' = 'return' then
    if length(coalesce(v_why, '')) < 5 then raise exception 'Write what is missing. The owner reads it.'; end if;
    update app.owner_document set status = 'returned', reason = left(v_why, 500), reviewed_by = app.me(), reviewed_at = now() where id = d.id returning * into d;
    update app.todo set done_at = now(), closed_note = 'The file was sent back' where ref like 'ownerdocend:' || d.id || ':%' and done_at is null;
    perform app.notice_add(v_customer, null, 'owner_document_returned', 'Please send your ' || lower(app.owner_doc_words(d.kind)) || ' again', v_why, '/owner/documents?on=' || d.id || '#files', false,
      jsonb_build_object('what', app.owner_doc_words(d.kind)), 'owner_document_returned:' || d.id || ':' || extract(epoch from now())::bigint);
  else raise exception 'Choose to approve it or to send it back.';
  end if;
  update app.todo set done_at = now() where ref = 'ownerdoc:' || d.id and done_at is null;
  update app.alert set read_at = now() where ref = 'ownerdoc:' || d.id and read_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'owner_document.' || d.status, d.id::text, jsonb_build_object('kind', d.kind, 'expires_on', d.expires_on, 'reason', v_why));
  perform app.activity_add(d.status, 'owner', d.owner_id::text, left(case d.status when 'approved' then 'Approved ' else 'Sent back ' end || lower(app.owner_doc_words(d.kind)) || case when v_why is null then '' else ': ' || v_why end, 500), '/staff/owners/' || d.owner_id || '?on=' || d.id || '#files', app.me());
  perform app.live_bump(array['owners', 'todos']);
  return jsonb_build_object('id', d.id);
end $$;
/* One To do for each approved file that ends soon, or ended, and has no newer one. Nobody outside the team is written to. */
create function app.owner_docs_ending() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; n integer := 0; v_days integer := coalesce(app.setting_int('owner_doc_expiry_days'), 30);
begin
  if v_days <= 0 then return 0; end if;
  for r in select d.*, c.name as who from app.owner_document d join app.owner o on o.id = d.owner_id and o.status <> 'ended' join app.customer c on c.id = o.customer_id
            where d.status = 'approved' and d.expires_on <= (now() at time zone 'America/Toronto')::date + v_days and not app.owner_doc_covered(d)
              and not exists (select from app.todo t where t.ref = 'ownerdocend:' || d.id || ':' || d.expires_on) order by d.expires_on limit 100 loop
    if app.todo_open('owner_document', app.owner_doc_words(r.kind) || ' of ' || coalesce(r.who, 'an owner') || ' ends on ' || to_char(r.expires_on, 'Mon FMDD, YYYY'), 'Ask the owner to send the new one on their Documents page.', 'operations',
      '/staff/owners/' || r.owner_id || '?on=' || r.id || '#files', 'ownerdocend:' || r.id || ':' || r.expires_on, 2, r.expires_on) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function app.owner_doc_words(text), app.owner_doc_day(text), app.owner_doc_covered(app.owner_document), app.owner_files(text), app.owner_file_add(text, jsonb), app.owner_file_remove(text, jsonb), app.owner_file(text, uuid),
  app.s_owner_file(uuid), app.d_owner_document_review(jsonb), app.owner_docs_ending() from public, anon, authenticated;
grant execute on function app.owner_doc_words(text), app.owner_doc_day(text), app.owner_doc_covered(app.owner_document), app.owner_files(text), app.owner_file_add(text, jsonb), app.owner_file_remove(text, jsonb), app.owner_file(text, uuid),
  app.s_owner_file(uuid), app.d_owner_document_review(jsonb), app.owner_docs_ending() to service_role;

select pg_temp.patch_fn('app.s_file(jsonb)'::regprocedure, $o$return app.s_supply_claim_doc((p ->> 'id')::uuid);$o$, $n$return coalesce(app.s_owner_file((p ->> 'id')::uuid), app.s_supply_claim_doc((p ->> 'id')::uuid));$n$);
select pg_temp.patch_fn('app.upload_known(text)'::regprocedure, $o$  union all select id from app.supply_photo$o$, $n$  union all select id from app.owner_document where storage_key = p_key
  union all select id from app.supply_photo$n$);
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$  perform app.uploads_sweep(v::text);$o$, $n$  perform app.uploads_sweep(v::text);
  -- an owner's files go with the account: the job that clears the store takes them next
  update app.todo t set done_at = now(), closed_note = 'The account was deleted' from app.owner_document d join app.owner w on w.id = d.owner_id where w.customer_id = v and t.done_at is null and (t.ref = 'ownerdoc:' || d.id or t.ref like 'ownerdocend:' || d.id || ':%');
  with gone as (delete from app.owner_document d using app.owner w where w.id = d.owner_id and w.customer_id = v returning d.storage_key) insert into app.supply_file_gone (storage_key) select storage_key from gone on conflict do nothing;$n$);
select pg_temp.patch_fn('app.carry_rounds(timestamptz, boolean)'::regprocedure, $o$  -- 1. a fee that is not the one the owner knows$o$, $n$  -- 0. an owner's file that ends soon: a To do for the team
  begin perform app.owner_docs_ending(); exception when others then v_bad := v_bad || to_jsonb('0: ' || sqlerrm); end;
  -- 1. a fee that is not the one the owner knows$n$);
select pg_temp.patch_fn('app.s_owner(jsonb)'::regprocedure, $o$    'stays', (select coalesce($o$, $n$    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'label', app.owner_doc_words(d.kind), 'listing', (select title from app.listing where id = d.listing_id), 'status', d.status, 'reason', d.reason, 'expires_on', d.expires_on,
        'pdf', d.content_type = 'application/pdf', 'at', d.created_at, 'reviewed_at', d.reviewed_at, 'by', (select name from app.staff where id = d.reviewed_by)) order by d.status <> 'waiting', d.created_at desc), '[]'::jsonb) from app.owner_document d where d.owner_id = o.id),
    'stays', (select coalesce($n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:payment_fix' then$o$, $n$    when 'staff_do:owner_document_review' then return app.d_owner_document_review(p);
    when 'staff_do:payment_fix' then$n$);

-- ---------------------------------------------------------------- street addresses from our own table
-- Canadian civic addresses of Statistics Canada's Open Database of Addresses (Open Government Licence, Canada), loaded by
-- scripts/addresses/load.mjs. Nothing typed leaves our server. Empty until it is loaded: then the field is a plain field.
create table app.ca_address (
  id bigint generated always as identity primary key,
  province text not null check (province ~ '^[A-Z]{2}$'),
  num text check (length(num) <= 20),
  street text not null check (length(street) between 1 and 120),
  unit text check (length(unit) <= 20),
  city text check (length(city) <= 80),
  postal text check (postal ~ '^[A-Z][0-9][A-Z] [0-9][A-Z][0-9]$'),
  lat real, lng real);
create table app.address_import (
  id integer generated always as identity primary key,
  provinces text[] not null default '{}',
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  counts jsonb not null default '{}'::jsonb,
  skipped jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz);
alter table app.ca_address enable row level security;
alter table app.address_import enable row level security;
revoke all on app.ca_address, app.address_import from public, anon, authenticated;
insert into app.setting (key, value, label, is_public) values ('address_db_cap_mb', '4000', 'Largest database size the address import may reach, in MB', false) on conflict (key) do nothing;
-- the search key: lower case, no accents, punctuation to spaces, street types and directions short. Immutable: the index is built on it
create function app.addr_norm(p text) returns text language sql immutable parallel safe as $$
  select btrim(regexp_replace(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
      ' ' || regexp_replace(lower(translate(coalesce(p, ''), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿÀÂÄÁÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝ', 'aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUY')), '[^a-z0-9]+', ' ', 'g') || ' ',
      ' street ', ' st ', 'g'), ' avenue ', ' ave ', 'g'), ' road ', ' rd ', 'g'), ' drive ', ' dr ', 'g'), ' boulevard ', ' blvd ', 'g'),
      ' crescent ', ' cres ', 'g'), ' court ', ' crt ', 'g'), ' place ', ' pl ', 'g'), ' lane ', ' ln ', 'g'), ' circle ', ' cir ', 'g'),
      ' terrace ', ' terr ', 'g'), ' highway ', ' hwy ', 'g'), ' north ', ' n ', 'g'), ' south ', ' s ', 'g'), ' east ', ' e ', 'g'),
      ' west ', ' w ', 'g')) $$;
create index ca_address_key on app.ca_address (app.addr_norm(coalesce(num, '') || ' ' || street || ' ' || coalesce(city, '')) text_pattern_ops);
create index ca_address_province on app.ca_address (province, id);
/* Suggestions for a typed start ("65 front st w"): one range of the index, one line for a building, six at most. */
create function app.address_search(p_q text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_q text := app.addr_norm(left(coalesce(p_q, ''), 120));
begin
  if length(v_q) < 4 or v_q !~ '^[0-9]' or v_q !~ '[a-z]' then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('label', concat_ws(', ', btrim(coalesce(x.num, '') || ' ' || x.street), x.city, btrim(x.province || ' ' || coalesce(x.postal, ''))),
      'city_id', (select c.id from app.city c where c.active and lower(c.name) = lower(x.city) limit 1)) order by x.k)
    from (select distinct on (k) y.* from (select a.*, app.addr_norm(coalesce(a.num, '') || ' ' || a.street || ' ' || coalesce(a.city, '')) as k from app.ca_address a
            where app.addr_norm(coalesce(a.num, '') || ' ' || a.street || ' ' || coalesce(a.city, '')) like v_q || '%' order by app.addr_norm(coalesce(a.num, '') || ' ' || a.street || ' ' || coalesce(a.city, '')) using ~<~ limit 600) y
          order by k, y.postal nulls last limit 6) x), '[]'::jsonb);
end $$;
-- the import (scripts/addresses/load.mjs, with the database owner's connection for COPY)
create function app.address_import_begin(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v integer;
begin
  insert into app.address_import (provinces) values (coalesce(array(select jsonb_array_elements_text(p -> 'provinces')), '{}')) returning id into v;
  return jsonb_build_object('id', v, 'db_bytes', pg_database_size(current_database()), 'cap_bytes', app.setting_int('address_db_cap_mb')::bigint * 1024 * 1024);
end $$;
create function app.address_import_mark(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('mark', (select coalesce(max(id), 0) from app.ca_address where province = upper(p ->> 'province'))) $$;
create function app.address_import_prune(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  delete from app.ca_address where id between (p ->> 'from')::bigint and (p ->> 'to')::bigint and province = upper(p ->> 'province');
  get diagnostics n = row_count;
  return jsonb_build_object('n', n);
end $$;
create function app.address_import_finish(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  with u as (update app.address_import set status = case when p ->> 'status' = 'failed' then 'failed' else 'done' end, counts = coalesce(p -> 'counts', '{}'::jsonb), skipped = coalesce(p -> 'skipped', '{}'::jsonb), finished_at = now()
             where id = (p ->> 'id')::integer returning 1) select jsonb_build_object('ok', exists (select from u)) $$;
revoke all on function app.addr_norm(text), app.address_search(text), app.address_import_begin(jsonb), app.address_import_mark(jsonb), app.address_import_prune(jsonb), app.address_import_finish(jsonb) from public, anon, authenticated;
grant execute on function app.addr_norm(text), app.address_search(text), app.address_import_begin(jsonb), app.address_import_mark(jsonb), app.address_import_prune(jsonb), app.address_import_finish(jsonb) to service_role;

update app.schema_marker set version = 289, applied_at = now();
