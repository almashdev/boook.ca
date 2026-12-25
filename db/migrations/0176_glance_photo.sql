-- 0176 (REQ-120): the Home Screen widget shows the public photo of the place beside a stay, a move or a turnover.
-- Only a photo stored by the site (0029 listing_photo) and only its address: photo_get still decides who may open it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.glance_photo(p_listing uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select l.images ->> 0 from app.listing l where l.id = p_listing and l.status = 'live' and l.images ->> 0 like '/api/photos/%' $$;
revoke all on function app.glance_photo(uuid) from public, anon, authenticated;
grant execute on function app.glance_photo(uuid) to service_role;

select pg_temp.patch_fn('app.glance_stays(uuid)'::regprocedure, $o$app.glance_from(t.out_at) as out_from,$o$, $n$app.glance_from(t.out_at) as out_from, app.glance_photo(k.listing_id) as pic,$n$);
select pg_temp.patch_fn('app.glance_owner(uuid)'::regprocedure, $o$select k.number, d.kind, d.at from$o$, $n$select k.number, d.kind, d.at, app.glance_photo(l.id) as pic from$n$);
select pg_temp.patch_fn('app.glance_owner(uuid)'::regprocedure, $o$'at', m.at) order by$o$, $n$'at', m.at, 'pic', m.pic) order by$n$);
select pg_temp.patch_fn('app.glance_facts(text)'::regprocedure, $o$t.assignee_staff_id is not null as mine
$o$, $n$t.assignee_staff_id is not null as mine, app.glance_photo(k.listing_id) as pic
$n$);

update app.schema_marker set version = 176, applied_at = now();
