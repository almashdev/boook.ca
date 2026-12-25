-- Complete listing pages (REQ-122). What an owner can state about a listing (times, shortest booking, season, house rules), how full a
-- page is, how a business answers, and whether we know its free days. Unknown stays unknown: nothing here fills a gap with a guess.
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

-- What its owner typed, as the same facts a business's own website gives (0132), so one set of words shows both; plus the house rules.
create function app.supply_details(p jsonb, p_kind text) returns jsonb language plpgsql immutable set search_path = app, pg_temp as $$
declare
  v jsonb := '{}'::jsonb; v_key text; v_text text; v_min text := nullif(trim(p ->> 'min'), ''); v_from text := nullif(p ->> 'season_from', ''); v_to text := nullif(p ->> 'season_to', '');
begin
  if p_kind = 'stay' then
    foreach v_key in array array['checkin', 'checkout'] loop
      v_text := nullif(p ->> v_key, '');
      if v_text is null then continue; end if;
      if v_text !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Pick the check-in and check-out times from the list.'; end if;
      v := v || jsonb_build_object(v_key, v_text);
    end loop;
  end if;
  if v_min is not null then
    if v_min !~ '^[0-9]{1,3}$' or v_min::integer not between 1 and (case when p_kind = 'stay' then 365 else 72 end) then
      raise exception '%', case when p_kind = 'stay' then 'Type the shortest stay as a number of nights, from 1 to 365.' else 'Type the shortest booking as a number of hours, from 1 to 72.' end;
    end if;
    v := v || jsonb_build_object(case when p_kind = 'stay' then 'min_nights' else 'min_hours' end, v_min::integer);
  end if;
  if (v_from is null) <> (v_to is null) then raise exception 'Pick the first and the last month of the season, or leave both empty.'; end if;
  if v_from is not null then
    if v_from !~ '^([1-9]|1[0-2])$' or v_to !~ '^([1-9]|1[0-2])$' then raise exception 'Pick the months of the season from the list.'; end if;
    v := v || case when v_from = '1' and v_to = '12' then '{"year_round": true}'::jsonb else jsonb_build_object('season', jsonb_build_object('from', v_from::integer, 'to', v_to::integer)) end;
  end if;
  v_text := nullif(left(trim(p ->> 'rules'), 2000), '');
  if v_text is not null then v := v || jsonb_build_object('rules', v_text); end if;
  return v;
end $$;

-- Every day asked for falls in the months its owner stated (October to April runs over the new year). No season stated: true.
create function app.supply_in_season(p_details jsonb, p_first date, p_last date) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select coalesce(bool_and(case when s.a <= s.b then m.n between s.a and s.b else m.n >= s.a or m.n <= s.b end), true)
  from (select (p_details #>> '{season,from}')::integer a, (p_details #>> '{season,to}')::integer b) s, lateral (select extract(month from d)::integer n from generate_series(date_trunc('month', p_first::timestamp), p_last::timestamp, interval '1 month') d) m
  where s.a is not null and s.b is not null
$$;

-- How full a page is: seven things a visitor looks for, each there or not. The missing ones come back in the order that helps most.
create function app.supply_complete(i app.supply_item, b app.supply_business) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with x (n, k, there) as (values
    (1, 'photos', cardinality(app.supply_photo_urls(i)) >= 3),
    (2, 'price', i.price_cents is not null),
    (3, 'description', length(coalesce(i.description, '')) >= 60),
    (4, 'capacity', i.capacity is not null),
    (5, 'times', case when i.kind = 'stay' then (b.facts || i.details) ?& array['checkin', 'checkout'] else (b.facts || i.details) ?| array['min_hours', 'season', 'year_round', 'hours'] end),
    (6, 'rules', i.details ? 'rules'),
    (7, 'about', length(coalesce(b.about, '')) >= 30))
  select jsonb_build_object('pct', round(100.0 * count(*) filter (where there) / count(*))::integer, 'missing', coalesce(jsonb_agg(k order by n) filter (where not there), '[]'::jsonb)) from x $$;

-- The middle time to a yes or a no, over the last ten answers here. Fewer than three answers say nothing yet.
create function app.supply_answers(p_business uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when count(*) >= 3 then jsonb_build_object('n', count(*), 'hours', greatest(1, round((percentile_cont(0.5) within group (order by extract(epoch from y.took)) / 3600)::numeric))::integer) end
  from (select a.answered_at - a.asked_at as took from app.supply_ask a join app.supply_item i on i.id = a.item_id
        where i.business_id = p_business and a.answer in ('yes', 'no') and a.answered_at is not null order by a.answered_at desc limit 10) y $$;

revoke all on function app.supply_details(jsonb, text), app.supply_in_season(jsonb, date, date), app.supply_complete(app.supply_item, app.supply_business), app.supply_answers(uuid) from public, anon, authenticated;
grant execute on function app.supply_details(jsonb, text), app.supply_in_season(jsonb, date, date), app.supply_complete(app.supply_item, app.supply_business), app.supply_answers(uuid) to service_role;

-- the public page: since when, how it answers, and if its calendar is kept here (one of a kind, or its owner closed days)
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, '''from_map'', b.source = ''overture'',', '''from_map'', b.source = ''overture'', ''since'', b.created_at, ''claimed_at'', b.claimed_at, ''answer_hours'', app.setting_int(''supply_answer_hours''), ''answers'', app.supply_answers(b.id),');
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, '''single'', i.single, ''taken''', '''single'', i.single, ''calendar'', b.customer_id is not null and (i.single or exists (select 1 from app.supply_hold h2 where h2.item_id = i.id)), ''taken''');
-- the owner's desk
select pg_temp.patch_fn('app.supply_mine(text)'::regprocedure, '''details'', i.details,', '''details'', i.details, ''complete'', case when i.kind <> ''car'' then app.supply_complete(i, b) end,');
select pg_temp.patch_fn('app.supply_item_save(text,jsonb)'::regprocedure, 'details = coalesce(p -> ''details'', details)', 'details = case when p ? ''details'' then app.supply_details(p -> ''details'', kind) else details end');
select pg_temp.patch_fn('app.supply_item_save(text,jsonb)'::regprocedure, 'price_url = null, price_seen_at = null', 'price_url = null, price_seen_at = case when v_price is not null then now() end');   -- the day its owner stated it
select pg_temp.patch_fn('app.supply_item_save(text,jsonb)'::regprocedure, 'share_ok, details, status)', 'share_ok, details, price_seen_at, status)');
select pg_temp.patch_fn('app.supply_item_save(text,jsonb)'::regprocedure, 'coalesce(p -> ''details'', ''{}''::jsonb), ''review'')', 'app.supply_details(coalesce(p -> ''details'', ''{}''::jsonb), v_kind), case when v_price is not null then now() end, ''review'')');
-- a request keeps to what the page says: a day its owner closed, the shortest stay and the most people its owner stated
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, 'if i.single and exists (select 1 from app.supply_hold', 'if i.kind = ''stay'' and v_to - v_from < coalesce((i.details ->> ''min_nights'')::integer, 1) then raise exception ''The shortest stay here is % nights. Pick a later check-out day.'', i.details ->> ''min_nights''; end if;
  if not app.supply_in_season(i.details, v_from, case when i.kind = ''stay'' then v_to - 1 else v_to end) then raise exception ''They are closed on some of these days. The page says which months they are open.''; end if;
  if (p ->> ''guests'')::integer > i.capacity then raise exception ''This one takes up to % people.'', i.capacity; end if;
  if exists (select 1 from app.supply_hold');
select pg_temp.patch_fn('app.supply_chase(boolean)'::regprocedure, 'and not (i.single and exists (select 1 from app.supply_hold', 'and (i.kind <> ''stay'' or r.to_date - r.from_date >= coalesce((i.details ->> ''min_nights'')::integer, 1))
            and app.supply_in_season(i.details, r.from_date, case when i.kind = ''stay'' then r.to_date - 1 else r.to_date end)
            and not (exists (select 1 from app.supply_hold');

-- our own listing: since when it is here, and if we manage it for an owner (never who)
select pg_temp.patch_fn('app.listing_page(text)'::regprocedure, 'jsonb_build_object(''taken''', 'jsonb_build_object(''since'', l.created_at, ''has_owner'', l.owner_id is not null, ''taken''');

update app.schema_marker set version = 154, applied_at = now();
