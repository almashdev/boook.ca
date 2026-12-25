-- 0192 Photos are sent behind the person, many at once (almash REQ-112).
-- From here to the next numbered part: @almash/kit sql/uploads.sql.tmpl.
-- Uploads sent in the background (kit uploads): what was already stored for a key the device made, so a retry stores nothing
-- twice. After platform. One table behind the server role; storeOnce in @almash/kit/uploads/server calls the functions.
--   upload_claim(owner, place, key)          {"state":"new","try":n}, {"state":"busy"} or {"state":"done","answer":{...}}
--   upload_done(owner, place, key, answer)   keeps the answer; the first one kept wins and is given back
--   upload_release(owner, place, key, try)   the try failed: the next one starts clean
-- Owner is the account's id. A device keeps a file for 7 days, so a key is kept for 14. A try with no answer after 5 minutes
-- (the server stopped) may be taken over.
create table app.upload_receipt (
  owner      text not null check (length(owner) between 1 and 160 and owner !~ '[@[:space:]]'),
  place      text not null check (place ~ '^[a-z0-9][a-z0-9_-]{0,59}$'),
  key        uuid not null,
  tries      int not null default 1,
  claimed_at timestamptz not null default now(),
  answer     jsonb check (pg_column_size(answer) <= 8192),
  created_at timestamptz not null default now(),
  primary key (owner, place, key)
);
create index upload_receipt_created on app.upload_receipt (created_at);
alter table app.upload_receipt enable row level security;
revoke all on app.upload_receipt from public, anon, authenticated, service_role;
grant select on app.upload_receipt to service_role;

create function app.upload_claim(p_owner text, p_place text, p_key uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.upload_receipt;
begin
  delete from app.upload_receipt where created_at < now() - interval '14 days';
  insert into app.upload_receipt as u (owner, place, key) values (p_owner, p_place, p_key)
    on conflict (owner, place, key) do update set tries = u.tries + 1, claimed_at = now()
      where u.answer is null and u.claimed_at < now() - interval '5 minutes'
    returning * into r;
  if found then return jsonb_build_object('state', 'new', 'try', r.tries); end if;
  select * into r from app.upload_receipt where owner = p_owner and place = p_place and key = p_key;
  if r.answer is null then return jsonb_build_object('state', 'busy'); end if;
  return jsonb_build_object('state', 'done', 'answer', r.answer);
end $$;
create function app.upload_done(p_owner text, p_place text, p_key uuid, p_answer jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb;
begin
  update app.upload_receipt set answer = coalesce(answer, p_answer) where owner = p_owner and place = p_place and key = p_key returning answer into v;
  return coalesce(v, p_answer);
end $$;
create function app.upload_release(p_owner text, p_place text, p_key uuid, p_try int) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  delete from app.upload_receipt where owner = p_owner and place = p_place and key = p_key and answer is null and tries = p_try
$$;
revoke all on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) from public, anon, authenticated;
grant execute on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) to service_role;

-- ------------------------------------------------------------------ 1. this site's own part
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- The record that already holds a stored file: a try whose answer was lost after the save is not a refusal.
create function app.upload_known(p_key text) returns uuid language sql stable security definer set search_path = app, pg_temp as $$
  select id from app.stay_file where storage_key = p_key union all select id from app.listing_photo where storage_key = p_key
  union all select id from app.supply_photo where storage_key = p_key limit 1 $$;

-- Files that arrived before their save (a guest's ID, photos of a problem, evidence of a charge) wait on their receipt, place
-- 'stay-file'. Only the account that sent them can use them; `used` says a save already did.
create function app.upload_taken(p_owner text, p_keys jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', r.answer ->> 'key', 'content_type', r.answer ->> 'content_type', 'bytes', (r.answer ->> 'bytes')::integer,
      'used', exists (select from app.stay_file f where f.storage_key = r.answer ->> 'key')) order by k.n), '[]'::jsonb)
  from jsonb_array_elements_text(p_keys) with ordinality k(id, n)
  join app.upload_receipt r on r.owner = p_owner and r.place = 'stay-file' and r.key = k.id::uuid and r.answer is not null $$;

-- A file no save ever used leaves the store: an ID after a day, the others once no phone keeps them any more; at once when the
-- account goes (p_owner). The job that deletes the files of dropped photos takes these too.
create function app.uploads_sweep(p_owner text default null) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  with gone as (delete from app.upload_receipt r where r.place = 'stay-file' and r.answer is not null
      and (r.owner = p_owner or (p_owner is null and r.created_at < now() - case when r.answer ->> 'key' like 'guest-id/%' then interval '1 day' else interval '8 days' end))
      and not exists (select from app.stay_file f where f.storage_key = r.answer ->> 'key') returning r.answer ->> 'key' as storage_key)
  insert into app.supply_file_gone (storage_key) select storage_key from gone on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, 'delete from app.saved_place where customer_id = v;', $n$delete from app.saved_place where customer_id = v;
  perform app.uploads_sweep(v::text);$n$);

-- May this account send files for this stay now? Asked before a file is stored; the save asks again.
create function app.account_file_ok(p_session text, p_number text, p_for text) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_customer uuid := app.account_who(p_session); k app.booking;
begin
  if v_customer is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  select * into k from app.booking where number = p_number and customer_id = v_customer;
  if k.id is null then raise exception 'That stay is not in your account.' using errcode = '42501'; end if;
  if p_for = 'id' then
    if k.status not in ('accepted', 'confirmed', 'checked_in') then raise exception 'Your ID is needed once the agreement is signed.'; end if;
    if exists (select from app.guest_id where booking_id = k.id and status = 'approved') then raise exception 'Your ID is already approved.'; end if;
  elsif p_for = 'issue' then
    if k.status not in ('confirmed', 'checked_in', 'checked_out') then raise exception 'Problems are reported for a confirmed stay.'; end if;
  else raise exception 'That kind of file is not known.';
  end if;
end $$;

-- A report of a problem goes out at once; its photos join it when they have arrived (6 a report).
create function app.account_issue_photos(p_session text, p_issue uuid, p_files jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.stay_issue; f jsonb; v_who uuid := app.account_who(p_session);
begin
  select * into i from app.stay_issue where id = p_issue and customer_id = v_who for update;
  if i.id is null then raise exception 'That report was not found.'; end if;
  if (select count(*) from app.stay_file where issue_id = i.id) + jsonb_array_length(p_files) > 6 then raise exception 'A report can have 6 photos.'; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if f ->> 'key' !~ '^issues/' then raise exception 'The photo did not arrive. Try again.'; end if;
    insert into app.stay_file (booking_id, issue_id, kind, storage_key, content_type, bytes, by_customer) values (i.booking_id, i.id, 'issue_photo', f ->> 'key', f ->> 'content_type', (f ->> 'bytes')::integer, v_who);
  end loop;
  perform app.live_bump(array['requests', 'issues']);
  return jsonb_build_object('id', i.id);
end $$;

-- the page knows which photo of the visit an upload became
select pg_temp.patch_fn('app.d_checkin(jsonb)'::regprocedure, $o$      r := jsonb_build_object('ok', true);
    when 'complete' then$o$, $n$      select jsonb_build_object('ok', true, 'id', id) into r from app.stay_file where storage_key = p ->> 'key';
    when 'complete' then$n$);

-- ------------------------------------------------------------------ 2. photos keep the order they were picked in
-- Three go up at once, so they can arrive in another order. `picked` (when it was picked, from the device) puts one photo before
-- those the same person picked later. A choice of cover or a move by hand ends that for the place.
alter table app.listing_photo add column picked bigint;
alter table app.supply_photo add column picked bigint;

create function app.listing_photo_put(p_listing uuid, p jsonb, p_staff uuid, p_customer uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid; v_picked bigint := (p ->> 'picked')::bigint; v_sort integer; v_cover app.listing_photo;
begin
  perform 1 from app.listing where id = p_listing for update;   -- one at a time: one cover, no place twice
  if p_customer is not null and (select count(*) from app.listing_photo where listing_id = p_listing) >= 60 then raise exception 'A property can have 60 photos.'; end if;
  select min(sort) into v_sort from app.listing_photo where listing_id = p_listing and picked > v_picked and by_staff is not distinct from p_staff and by_customer is not distinct from p_customer;
  if v_sort is null then select coalesce(max(sort) + 1, 0) into v_sort from app.listing_photo where listing_id = p_listing;
  else update app.listing_photo set sort = sort + 1 where listing_id = p_listing and sort >= v_sort; end if;
  select * into v_cover from app.listing_photo where listing_id = p_listing and is_cover;
  if v_cover.picked > v_picked and v_cover.by_staff is not distinct from p_staff and v_cover.by_customer is not distinct from p_customer then
    update app.listing_photo set is_cover = false where id = v_cover.id; v_cover := null;
  end if;
  insert into app.listing_photo (listing_id, storage_key, content_type, bytes, sort, is_cover, by_customer, by_staff, picked)
  values (p_listing, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, v_sort, v_cover.id is null, p_customer, p_staff, v_picked) returning id into v;
  return jsonb_build_object('id', v);
end $$;

create or replace function app.owner_photo_add(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'listing_id')::uuid);
begin
  return app.listing_photo_put(l.id, p, null, app.account_who(p_session));
end $$;
create or replace function app.d_photo_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('operations');
  if not exists (select from app.listing where id = (p ->> 'listing_id')::uuid) then raise exception 'That listing was not found.'; end if;
  return app.listing_photo_put((p ->> 'listing_id')::uuid, p, app.me(), null);
end $$;
select pg_temp.patch_fn('app.photo_change(uuid,uuid,text)'::regprocedure, $o$  if p_action = 'cover' then$o$, $n$  if p_action in ('cover', 'up', 'down') then update app.listing_photo set picked = null where listing_id = p_listing and picked is not null; end if;
  if p_action = 'cover' then$n$);

create or replace function app.supply_photo_add(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.supply_item := app.supply_mine_item(p_session, (p ->> 'item_id')::uuid); v uuid; v_picked bigint := (p ->> 'picked')::bigint; v_sort integer;
begin
  perform 1 from app.supply_item where id = i.id for update;
  if (select count(*) from app.supply_photo where item_id = i.id) >= 20 then raise exception 'A listing can have 20 photos.'; end if;
  select min(sort) into v_sort from app.supply_photo where item_id = i.id and picked > v_picked;
  if v_sort is null then select coalesce(max(sort) + 1, 0) into v_sort from app.supply_photo where item_id = i.id;
  else update app.supply_photo set sort = sort + 1 where item_id = i.id and sort >= v_sort; end if;
  insert into app.supply_photo (item_id, storage_key, content_type, bytes, sort, picked) values (i.id, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, v_sort, v_picked) returning id into v;
  perform app.supply_photos_stop(i.business_id);
  update app.supply_item set updated_at = now() where id = i.id;
  return jsonb_build_object('id', v);
end $$;

revoke all on function app.upload_known(text), app.upload_taken(text, jsonb), app.uploads_sweep(text), app.account_file_ok(text, text, text), app.account_issue_photos(text, uuid, jsonb),
  app.listing_photo_put(uuid, jsonb, uuid, uuid) from public, anon, authenticated;
grant execute on function app.upload_known(text), app.upload_taken(text, jsonb), app.uploads_sweep(text), app.account_file_ok(text, text, text), app.account_issue_photos(text, uuid, jsonb) to service_role;

update app.schema_marker set version = 192, applied_at = now();
