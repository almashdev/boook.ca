-- A new name in the registry reaches the title of the listing too, unless somebody changed that title (almash REQ-124).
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
select pg_temp.patch_fn('app.supply_registry_import(jsonb)'::regprocedure, 'if v_moved and v_site is not null then perform', 'if b.source = ''registry'' and b.name <> r ->> ''name'' then update app.supply_item set title = r ->> ''name'' where business_id = b.id and title = b.name; end if;
    if v_moved and v_site is not null then perform');
update app.schema_marker set version = 184, applied_at = now();
