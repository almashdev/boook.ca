-- More stays (almash REQ-124, owner Dec 25: "way more stuff on book"): businesses from a public tourism registry (Quebec, open
-- data, new every week). The registry holds only establishments with a valid registration, so it also proves that a business the
-- map was not sure of is open. The same business is never on the site twice: a registry row joins the one we have.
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

alter table app.supply_business drop constraint supply_business_source_check;
alter table app.supply_business add constraint supply_business_source_check check (source in ('overture', 'registry', 'posted', 'ajar'));
alter table app.supply_business
  add column registry_id   text,                    -- its number in the registry
  add column registry_seen text,                    -- the read that saw it last
  add column registry      jsonb not null default '{}'::jsonb check (jsonb_typeof(registry) = 'object');   -- {ok, facts, offers}: ok = the registry proves it
create unique index supply_business_registry on app.supply_business (registry_id) where registry_id is not null;
create index supply_business_named on app.supply_business (region, app.supply_slug(name));

-- the facts and extras of the registry; what the business's own website says goes over them
create function app.supply_registry_facts(b app.supply_business) returns jsonb language sql immutable set search_path = app, pg_temp as $$ select coalesce(b.registry -> 'facts', '{}'::jsonb) $$;
create function app.supply_registry_offers(b app.supply_business) returns text[] language sql immutable set search_path = app, pg_temp as $$ select array(select jsonb_array_elements_text(coalesce(b.registry -> 'offers', '[]'::jsonb))) $$;
-- the business we already have under another source: the same name in the same town (or within about 10 km), or the same web
-- address. Two homes with their own pages on one website stay two.
create function app.supply_twin(p jsonb, p_kinds text[], p_sources text[]) returns uuid language sql stable security definer set search_path = app, pg_temp as $$
  select b.id from app.supply_business b
  where b.source = any (p_sources) and b.region = p ->> 'region' and b.kinds && p_kinds
    and ((app.supply_slug(b.name) = app.supply_slug(p ->> 'name') and length(app.supply_slug(b.name)) > 3
          and (b.town_slug = app.supply_slug(p ->> 'town') or (abs(b.lat - (p ->> 'lat')::numeric) < 0.1 and abs(b.lng - (p ->> 'lng')::numeric) < 0.13)))
      or (p ->> 'website' <> '' and app.supply_host(b.website) = app.supply_host(p ->> 'website')
          and rtrim(regexp_replace(b.website, '^https?://(www\.)?', '', 'i'), '/') = rtrim(regexp_replace(p ->> 'website', '^https?://(www\.)?', '', 'i'), '/')
          and abs(b.lat - (p ->> 'lat')::numeric) < 0.3 and abs(b.lng - (p ->> 'lng')::numeric) < 0.4))
  order by b.customer_id is null, b.status <> 'listed', b.created_at, b.id limit 1 $$;

-- p = {release, rows: [RegistryRow of the kit]}, called in batches; then app.supply_registry_done
create function app.supply_registry_import(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; b app.supply_business; v_reg jsonb; v_new integer := 0; v_join integer := 0; v_same integer := 0; v_skip integer := 0; v_site text; v_moved boolean; v_status text;
begin
  for r in select * from jsonb_array_elements(p -> 'rows') loop
    if not coalesce(r ->> 'kind' in ('stay', 'boat'), false) then v_skip := v_skip + 1; continue; end if;
    v_site := nullif(r ->> 'website', ''); v_status := case when (r ->> 'listed')::boolean then 'listed' else 'held' end;
    v_reg := jsonb_build_object('ok', (r ->> 'listed')::boolean, 'facts', coalesce(r -> 'facts', '{}'::jsonb), 'offers', coalesce(r -> 'offers', '[]'::jsonb));
    select * into b from app.supply_business where registry_id = r ->> 'id' for update;
    if not found then
      select * into b from app.supply_business where id = app.supply_twin(r, array[r ->> 'kind'], array['overture', 'posted']) and registry_id is null for update;
      if found then v_join := v_join + 1;
      -- one that has its registry number already is another home of the same business
      elsif app.supply_twin(r, array[r ->> 'kind'], array['overture', 'posted', 'registry']) is not null then v_skip := v_skip + 1; continue;
      else
        insert into app.supply_business (source, source_id, slug, name, style, kinds, region, town, town_slug, lat, lng, website, status, ask, contact_phone, facts, offers, registry_id, registry_seen, registry)
        values ('registry', r ->> 'id', app.supply_new_slug(r ->> 'name', r ->> 'town'), r ->> 'name', r ->> 'style', array[r ->> 'kind'], r ->> 'region', r ->> 'town', nullif(app.supply_slug(r ->> 'town'), ''), (r ->> 'lat')::numeric, (r ->> 'lng')::numeric,
          v_site, v_status, coalesce((r ->> 'ask')::boolean, false), nullif(r ->> 'phone', ''), v_reg -> 'facts', array(select jsonb_array_elements_text(v_reg -> 'offers')), r ->> 'id', p ->> 'release', v_reg) returning * into b;
        perform app.supply_site_joined(b.id, b.website);
        insert into app.supply_item (business_id, kind, title) values (b.id, r ->> 'kind', b.name);
        v_new := v_new + 1; continue;
      end if;
    else v_same := v_same + 1; end if;
    -- a claimed page belongs to its owner, and a hidden or removed one stays so: only the number is kept
    if b.customer_id is not null or b.status in ('removed', 'blocked') then update app.supply_business set registry_id = r ->> 'id', registry_seen = p ->> 'release' where id = b.id; continue; end if;
    if b.source <> 'registry' then v_site := b.website; end if;   -- the map keeps its own address
    v_moved := b.website is distinct from v_site;
    update app.supply_business set registry_id = r ->> 'id', registry_seen = p ->> 'release', registry = v_reg,
      name = case when source = 'registry' then r ->> 'name' else name end, website = v_site, contact_phone = case when source = 'registry' then nullif(r ->> 'phone', '') else contact_phone end,
      ask = case when source = 'registry' then coalesce((r ->> 'ask')::boolean, false) else ask end,
      facts = (v_reg -> 'facts') || case when v_moved then '{}'::jsonb else facts end,
      offers = array(select x from (select unnest(case when v_moved then '{}' else offers end) x union select jsonb_array_elements_text(v_reg -> 'offers')) u order by x),
      site_checked_at = case when not v_moved then site_checked_at end, site_fails = case when v_moved then 0 else site_fails end, site_state = case when not v_moved then site_state end, site_proof = site_proof and not v_moved,
      site_photos = case when v_moved then '{}' else site_photos end, site_photos_url = case when not v_moved then site_photos_url end, email_url = case when not v_moved then email_url end, contact_email = case when not v_moved then contact_email end,
      -- a dead or sold address, or one that gave no answer twice with no phone to call, keeps it hidden
      status = case when not v_moved and (coalesce(site_state in ('parked', 'moved', 'gone', 'closed'), false) or (site_fails >= 2 and contact_phone is null)) then 'held'
        when (r ->> 'listed')::boolean or (ask and site_proof and not v_moved) then 'listed' when source = 'registry' then 'held' else status end,
      removed_reason = null
    where id = b.id;
    if v_moved and v_site is not null then perform app.supply_site_joined(b.id, v_site); end if;
  end loop;
  return jsonb_build_object('new', v_new, 'joined', v_join, 'same', v_same, 'skipped', v_skip);
end $$;
-- After the whole read: one that the registry no longer has is hidden, not deleted. One from the map only loses its registry facts.
create function app.supply_registry_done(p_release text) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  update app.supply_business set status = 'held', ask = false, removed_reason = 'not in the newest registry' where source = 'registry' and customer_id is null and status in ('listed', 'held') and registry_seen is distinct from p_release and removed_reason is distinct from 'not in the newest registry';
  get diagnostics n = row_count;
  update app.supply_business set registry_id = null, registry_seen = null, registry = '{}'::jsonb where source <> 'registry' and registry_id is not null and registry_seen is distinct from p_release;
  return n;
end $$;
revoke all on function app.supply_registry_facts(app.supply_business), app.supply_registry_offers(app.supply_business), app.supply_twin(jsonb, text[], text[]), app.supply_registry_import(jsonb), app.supply_registry_done(text) from public, anon, authenticated;
grant execute on function app.supply_registry_facts(app.supply_business), app.supply_registry_offers(app.supply_business), app.supply_twin(jsonb, text[], text[]), app.supply_registry_import(jsonb), app.supply_registry_done(text) to service_role;

-- the map's import keeps what the registry proves, and brings in no second page for a registry business
select pg_temp.patch_fn('app.supply_import(jsonb)'::regprocedure, 'when b.website is distinct from nullif(r ->> ''website'', '''') then v_status when b.site_state', 'when b.website is distinct from nullif(r ->> ''website'', '''') then case when (b.registry ->> ''ok'')::boolean then ''listed'' else v_status end when b.site_state');
select pg_temp.patch_fn('app.supply_import(jsonb)'::regprocedure, 'and b.site_proof then ''listed'' else v_status end', 'and b.site_proof or (b.registry ->> ''ok'')::boolean then ''listed'' else v_status end');
select pg_temp.patch_fn('app.supply_import(jsonb)'::regprocedure, 'then ''{}''::jsonb else b.facts end', 'then app.supply_registry_facts(b) else b.facts end');
select pg_temp.patch_fn('app.supply_import(jsonb)'::regprocedure, 'insert into app.supply_business (', 'if app.supply_twin(r, v_kinds, array[''registry'']) is not null then v_skip := v_skip + 1; continue; end if;
    insert into app.supply_business (');
-- its own website is read, it may be invited, and its phone shows when it has no website, all as for a business from the map
select pg_temp.patch_fn('app.supply_sites_due(text[],integer)'::regprocedure, 'source = ''overture''', 'source in (''overture'', ''registry'')');
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'x.source = ''overture''', 'x.source in (''overture'', ''registry'')');
select pg_temp.patch_fn('app.supply_public_phone(app.supply_business)'::regprocedure, 'b.source = ''overture''', 'b.source in (''overture'', ''registry'')');
select pg_temp.patch_fn('app.supply_site_joined(uuid,text)'::regprocedure, 'b.source = ''overture''', 'b.source in (''overture'', ''registry'')');
select pg_temp.patch_fn('app.supply_site_joined(uuid,text)'::regprocedure, 'set offers = ''{}'', facts = ''{}''::jsonb,', 'set offers = app.supply_registry_offers(b), facts = app.supply_registry_facts(b),');
select pg_temp.patch_fn('app.supply_site_result(jsonb)'::regprocedure, 'then r -> ''facts'' else facts end', 'then coalesce(registry -> ''facts'', ''{}''::jsonb) || (r -> ''facts'') else facts end');
select pg_temp.patch_fn('app.supply_site_result(jsonb)'::regprocedure, 'then array(select jsonb_array_elements_text(r -> ''offers''))', 'then array(select x from (select jsonb_array_elements_text(r -> ''offers'') x union select jsonb_array_elements_text(coalesce(registry -> ''offers'', ''[]''::jsonb))) u order by x)');
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, '''from_map'', b.source = ''overture''', '''from_map'', b.source in (''overture'', ''registry''), ''registry'', b.registry <> ''{}''');
select pg_temp.patch_fn('app.supply_counts()'::regprocedure, '''removed'',', '''registry'', count(*) filter (where status = ''listed'' and registry_id is not null), ''registry_only'', count(*) filter (where status = ''listed'' and source = ''registry''), ''removed'',');
update app.schema_marker set version = 178, applied_at = now();
