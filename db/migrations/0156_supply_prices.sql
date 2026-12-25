-- 0156 the price range on a town page (almash REQ-119): the lowest and highest price of one kind in one place, with the number
-- of listings that show one. Only from prices the listings carry, never an estimate: fewer than three prices give nothing.
create function app.supply_prices(p_kind text, p_region text default null, p_town text default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('unit', unit, 'n', n, 'low', low, 'high', high) order by n desc, unit), '[]'::jsonb) from (
    select i.price_unit unit, count(*) n, min(i.price_cents) low, max(i.price_cents) high
      from app.supply_item i join app.supply_business b on b.id = i.business_id
      where i.kind = p_kind and i.kind <> 'car' and i.status = 'live' and b.status = 'listed' and i.price_cents is not null and app.setting_bool('supply_on')
        and (p_region is null or b.region = p_region) and (p_town is null or b.town_slug = p_town)
      group by 1 having count(*) >= 3) x $$;
revoke all on function app.supply_prices(text, text, text) from public, anon, authenticated;
grant execute on function app.supply_prices(text, text, text) to service_role;
update app.schema_marker set version = 156, applied_at = now();
