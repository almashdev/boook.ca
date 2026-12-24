-- 0096 REQ-056: plain photo edits on a property's photos (turn, crop to the card shape, brighten) with Undo. The server
-- makes the edited picture with sharp; the uploaded file (storage_key) is never changed. edit_key is what is shown while
-- it is set. The same people who may add or remove a property's photos may edit them: its owner, and Operations or Admin.
-- Test: db/tests/58_photo_edit.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.listing_photo add column edit_key text unique check (length(edit_key) between 8 and 300);

-- the file an edit starts from: what is shown now
create function app.photo_edit_source(p_listing uuid, p_photo uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare f app.listing_photo;
begin
  select * into f from app.listing_photo where id = p_photo and listing_id = p_listing;
  if not found then raise exception 'That photo was not found.'; end if;
  return jsonb_build_object('key', coalesce(f.edit_key, case when f.std_status = 'done' then f.std_key end, f.storage_key));
end $$;
-- the server stored the edited picture under a new key; removed_key is the earlier edit, which nothing shows any more
create function app.photo_edit_save(p_listing uuid, p_photo uuid, p_from text, p_key text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_old text;
begin
  select edit_key into v_old from app.listing_photo where id = p_photo and listing_id = p_listing for update;
  if app.photo_edit_source(p_listing, p_photo) ->> 'key' is distinct from p_from then raise exception 'The photo changed meanwhile. Try again.'; end if;
  if p_key is null or p_key not like 'listings/' || p_listing || '/edit-%' then raise exception 'That file is not an edit of this property.'; end if;
  update app.listing_photo set edit_key = p_key where id = p_photo;
  return jsonb_build_object('removed_key', v_old);
end $$;
create function app.owner_photo_edit_source(p_session text, p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'listing_id')::uuid);
begin
  return app.photo_edit_source(l.id, (p ->> 'photo_id')::uuid);
end $$;
create function app.owner_photo_edit(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'listing_id')::uuid);
begin
  return app.photo_edit_save(l.id, (p ->> 'photo_id')::uuid, p ->> 'from', p ->> 'key');
end $$;
create function app.d_photo_edit_source(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('operations');
  return app.photo_edit_source((p ->> 'listing_id')::uuid, (p ->> 'photo_id')::uuid);
end $$;
create function app.d_photo_edit(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('operations');
  return app.photo_edit_save((p ->> 'listing_id')::uuid, (p ->> 'photo_id')::uuid, p ->> 'from', p ->> 'key');
end $$;
revoke all on function app.photo_edit_source(uuid,uuid), app.photo_edit_save(uuid,uuid,text,text), app.owner_photo_edit_source(text,jsonb), app.owner_photo_edit(text,jsonb), app.d_photo_edit_source(jsonb), app.d_photo_edit(jsonb) from public, anon, authenticated;
grant execute on function app.photo_edit_source(uuid,uuid), app.photo_edit_save(uuid,uuid,text,text), app.owner_photo_edit_source(text,jsonb), app.owner_photo_edit(text,jsonb), app.d_photo_edit_source(jsonb), app.d_photo_edit(jsonb) to service_role;

-- Undo drops the edit. "Use the original" and "Standardise again" drop it too, or they would change nothing on screen.
select pg_temp.patch_fn('app.photo_change(uuid,uuid,text)'::regprocedure, $o$if p_action in ('original', 'standard') then$o$,
  $n$if p_action in ('undo', 'original', 'standard') then
    select edit_key into v_key from app.listing_photo where id = p_photo and listing_id = p_listing for update;
    update app.listing_photo set edit_key = null where id = p_photo and listing_id = p_listing;
  end if;
  if p_action = 'undo' then
    if v_key is null then raise exception 'That photo has no edit to undo.'; end if;
    return jsonb_build_object('removed_key', v_key);
  end if;
  if p_action in ('original', 'standard') then$n$);
select pg_temp.patch_fn('app.photo_change(uuid,uuid,text)'::regprocedure, $o$return jsonb_build_object('ok', true);$o$, $n$return jsonb_build_object('ok', true, 'removed_key', v_key);$n$);
select pg_temp.patch_fn('app.photo_change(uuid,uuid,text)'::regprocedure, $o$return jsonb_build_object('removed_key', v_key);
end$o$, $n$return jsonb_build_object('removed_key', v_key, 'removed_edit', case when p_action = 'remove' then f.edit_key end, 'removed_std', case when p_action = 'remove' then f.std_key end);
end$n$);

create or replace function app.photo_get(p_id uuid, p_session text default null, p_staff uuid default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('key', coalesce(f.edit_key, case when f.std_status = 'done' then f.std_key end, f.storage_key),
    'content_type', case when f.edit_key is not null or (f.std_status = 'done' and f.std_key is not null) then 'image/jpeg' else f.content_type end, 'public', l.status = 'live')
  from app.listing_photo f join app.listing l on l.id = f.listing_id
  where f.id = p_id and (l.status = 'live' or (p_staff is not null and exists (select from app.staff s where s.id = p_staff and s.active))
    or (p_session is not null and l.owner_id = (select o.id from app.owner o where o.customer_id = app.account_who(p_session)))) $$;

-- An edited photo is shown, and its address changes with each edit so no browser keeps the old picture.
select pg_temp.patch_fn('app.listing_photos_sync()'::regprocedure,
  $o$jsonb_agg('/api/photos/' || p.id order by p.is_cover desc, p.sort, p.created_at) filter (where p.std_status in ('done', 'original'))$o$,
  $n$jsonb_agg('/api/photos/' || p.id || coalesce('?v=' || left(md5(p.edit_key), 8), '') order by p.is_cover desc, p.sort, p.created_at) filter (where p.std_status in ('done', 'original') or p.edit_key is not null)$n$);
-- the owner's and the staff screens learn which photos carry an edit
select pg_temp.patch_fn('app.owner_property(text,jsonb)'::regprocedure, $o$'cover', f.is_cover)$o$, $n$'cover', f.is_cover, 'edit', left(md5(f.edit_key), 8))$n$);
select pg_temp.patch_fn('app.s_listing_review(jsonb)'::regprocedure, $o$'cover', f.is_cover)$o$, $n$'cover', f.is_cover, 'edit', left(md5(f.edit_key), 8))$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_do:photo_change' then return app.d_photo_change(p);$o$,
  $n$when 'staff_do:photo_change' then return app.d_photo_change(p);
    when 'staff_read:photo_edit_source' then return app.d_photo_edit_source(p);
    when 'staff_do:photo_edit' then return app.d_photo_edit(p);$n$);

update app.schema_marker set version = 96, applied_at = now();
