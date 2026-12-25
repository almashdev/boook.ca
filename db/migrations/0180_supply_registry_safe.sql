-- The registry import, safer before its first run (almash REQ-124). A renewed registration keeps its page. A lodge that also runs
-- a cruise is one page. A page that leaves the registry goes back to what it was, with none of the registry's facts. A read that
-- would hide more than one in ten of the pages is refused.
create or replace function app.supply_registry_import(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; b app.supply_business; v_reg jsonb; v_new integer := 0; v_join integer := 0; v_same integer := 0; v_skip integer := 0; v_site text; v_moved boolean; v_status text;
begin
  for r in select * from jsonb_array_elements(p -> 'rows') loop
    if not coalesce(r ->> 'kind' in ('stay', 'boat'), false) then v_skip := v_skip + 1; continue; end if;
    v_site := nullif(r ->> 'website', ''); v_status := case when (r ->> 'listed')::boolean then 'listed' else 'held' end;
    v_reg := jsonb_build_object('ok', (r ->> 'listed')::boolean, 'facts', coalesce(r -> 'facts', '{}'::jsonb), 'offers', coalesce(r -> 'offers', '[]'::jsonb));
    select * into b from app.supply_business where registry_id = r ->> 'id' for update;
    if not found then
      select * into b from app.supply_business where id = app.supply_twin(r, array[r ->> 'kind'], array['overture', 'posted', 'registry']) for update;
      if found then
        -- this read saw it already: another home of the same business. If not, its registration was renewed: it takes the new number.
        if b.registry_seen = p ->> 'release' then v_skip := v_skip + 1; continue; end if;
        v_join := v_join + 1;
      else
        -- a lodge that also runs a cruise is one page with both, never two pages on one website
        select * into b from app.supply_business where id = app.supply_twin(r, array['stay', 'boat'], array['overture', 'posted', 'registry']) for update;
        if found then
          if b.customer_id is null and b.status = 'listed' and (r ->> 'listed')::boolean then
            update app.supply_business set kinds = kinds || array[r ->> 'kind'] where id = b.id;
            insert into app.supply_item (business_id, kind, title) values (b.id, r ->> 'kind', b.name); v_join := v_join + 1;
          else v_skip := v_skip + 1; end if;
          continue;
        end if;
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
    v_reg := v_reg || jsonb_build_object('was', coalesce(b.registry ->> 'was', b.status));   -- as it stood before the registry: it goes back to that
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

create or replace function app.supply_registry_done(p_release text) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer; v_all integer;
begin
  select count(*) filter (where registry_seen is distinct from p_release), count(*) into n, v_all from app.supply_business where registry_id is not null and status = 'listed';
  if n > greatest(50, v_all / 10) then raise exception 'the registry lost % of % businesses at once: nothing imported', n, v_all; end if;
  update app.supply_business set status = 'held', ask = false, removed_reason = 'not in the newest registry' where source = 'registry' and customer_id is null and status in ('listed', 'held') and registry_seen is distinct from p_release and removed_reason is distinct from 'not in the newest registry';
  get diagnostics n = row_count;
  update app.supply_business b set registry_id = null, registry_seen = null, registry = '{}'::jsonb,
    status = case when b.customer_id is null and b.status = 'listed' and b.registry ->> 'was' = 'held' and not b.site_proof then 'held' else b.status end,
    -- its own website is read again, so that only its own facts stay
    facts = case when b.customer_id is null then (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(b.facts) x (k, v) where v is distinct from app.supply_registry_facts(b) -> k) else b.facts end,
    offers = case when b.customer_id is null then array(select x from unnest(b.offers) x where x <> all (app.supply_registry_offers(b))) else b.offers end,
    site_reader = case when b.customer_id is null then 0 else b.site_reader end
  where source <> 'registry' and registry_id is not null and registry_seen is distinct from p_release;
  return n;
end $$;
update app.schema_marker set version = 180, applied_at = now();
