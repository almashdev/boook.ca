-- 0105: Pricing rules. Seasons and named dates, a weekend change, length of stay discounts, last minute and far ahead
-- changes, one or two empty nights between stays, and a lowest and highest nightly price: for every place or for one place.
-- Everything is worked out inside app.price_quote, the one price the site, the offer, the app and the emails read, so they
-- agree to the cent. Every rule starts off and the main switch (setting pricing_rules_on) starts off: with no rule in
-- use a quote is exactly what it was. A sent offer keeps the price stored on it.
-- The order for one night: the listing's price (or its weekend price), the weekend rule, the season, the gap, then the lowest
-- and highest price. Each step is rounded to the cent. Then, on the whole stay: one length of stay discount, one lead
-- time change, and the lowest and highest price again. A rule for one place wins over the listing's own weekly, monthly and weekend
-- fields, and those win over a rule for every place. An owner's own price range is never passed by a rule.
-- Tests: db/tests/60_pricing_rules.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('pricing_rules_on', 'false', 'Pricing rules: on or off. Off: every price comes from the listing alone', false) on conflict (key) do nothing;

create table app.price_rule (
  id            uuid primary key default gen_random_uuid(),
  listing_id    uuid references app.listing (id) on delete cascade,          -- empty: every property
  kind          text not null check (kind in ('season', 'weekend', 'length', 'last_minute', 'far_ahead', 'gap', 'limits')),
  name          text not null check (length(name) between 2 and 60),           -- guests read it on the price
  active        boolean not null default false,
  start_date    date, end_date date,                                           -- season: the first and the last night
  yearly        boolean not null default false,
  pct           numeric(4, 1) check (pct between -90 and 300),
  price_cents   integer check (price_cents between 100 and 5000000),
  min_nights    integer check (min_nights between 1 and 365),
  nights_from   integer check (nights_from between 2 and 365),                 -- length: from this many nights
  days          integer check (days between 0 and 730),                        -- last minute: within; far ahead: from
  gap_nights    integer check (gap_nights between 1 and 14),                   -- gap: the most empty nights it is for
  floor_cents   integer check (floor_cents between 0 and 5000000),
  ceiling_cents integer check (ceiling_cents between 0 and 5000000),
  created_by    uuid references app.staff (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint price_rule_shape check (case kind
    when 'season'      then start_date is not null and end_date is not null and end_date >= start_date and end_date - start_date <= 366 and num_nonnulls(pct, price_cents) <= 1 and num_nonnulls(pct, price_cents, min_nights) >= 1
    when 'weekend'     then pct is not null
    when 'length'      then pct < 0 and nights_from is not null
    when 'last_minute' then pct is not null and days is not null
    when 'far_ahead'   then pct is not null and days is not null
    when 'gap'         then gap_nights is not null
    when 'limits'      then num_nonnulls(floor_cents, ceiling_cents) >= 1 and coalesce(floor_cents <= ceiling_cents, true) end)
);
create index price_rule_listing on app.price_rule (listing_id);
create index price_rule_by on app.price_rule (created_by);
alter table app.price_rule enable row level security;
revoke all on app.price_rule from public, anon, authenticated;
grant select on app.price_rule to service_role;

-- On: the switch in Settings, or a preview on the staff page ('on': as if switched on; 'all': the rules that are off too).
create function app.pricing_on() returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((app.setting('pricing_rules_on'))::boolean, false) or coalesce(current_setting('app.pricing_preview', true), '') in ('on', 'all') $$;
create function app.price_rules_for(l app.listing) returns setof app.price_rule language sql stable security definer set search_path = app, pg_temp as $$
  select r.* from app.price_rule r where (r.listing_id = l.id or (r.listing_id is null and l.category = 'property'))
    and (r.active or coalesce(current_setting('app.pricing_preview', true), '') = 'all') and l.price_unit in ('night', 'day') $$;
-- Does a season cover this night? A yearly one repeats on the same days, across the new year too.
create function app.season_covers(r app.price_rule, d date) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select case when not r.yearly then d between r.start_date and r.end_date
    when r.end_date - r.start_date >= 364 then true
    when to_char(r.start_date, 'MMDD') <= to_char(r.end_date, 'MMDD') then to_char(d, 'MMDD') between to_char(r.start_date, 'MMDD') and to_char(r.end_date, 'MMDD')
    else to_char(d, 'MMDD') >= to_char(r.start_date, 'MMDD') or to_char(d, 'MMDD') <= to_char(r.end_date, 'MMDD') end $$;
-- The empty nights around this one, from the last taken night (or today) to the next stay or block. Null: nothing comes after.
create function app.gap_length(p_listing uuid, d date) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  with taken as (
    select k.check_in as f, app.stay_until(k) as t from app.booking k where k.listing_id = p_listing and k.status in ('accepted', 'confirmed', 'checked_in')
    union all select b.start_date, b.end_date from app.calendar_block b where b.listing_id = p_listing)
  select case when exists (select from taken where f <= d and d < t) then null
    else (select min(f) from taken where f > d) - greatest(coalesce((select max(t) from taken where t <= d), current_date), current_date) end $$;

-- The lowest and highest nightly price a rule may reach: the limits rule (this place first), held inside the owner's own range.
create function app.price_limits(l app.listing) returns table (lowest integer, highest integer, by_rule boolean) language sql stable security definer set search_path = app, pg_temp as $$
  with r as (select * from app.price_rules_for(l) x where x.kind = 'limits'),
  a as (select (select floor_cents from r where floor_cents is not null order by listing_id is null, floor_cents desc limit 1) as f,
               (select ceiling_cents from r where ceiling_cents is not null order by listing_id is null, ceiling_cents limit 1) as c),
  b as (select greatest(a.f, l.owner_min_cents) as f, least(a.c, l.owner_max_cents) as c, a.f is not null or a.c is not null as by_rule from a)
  select least(b.f, l.owner_max_cents, b.c), b.c, b.by_rule from b $$;

-- Every night of a stay with the rules on: its price, the words for the guest's line, and each step that led to it.
create function app.price_nights(l app.listing, p_in date, p_out date)
returns table (night date, base_cents integer, cents integer, code text, label text, steps jsonb, changed boolean)
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_weekend jsonb := coalesce(app.setting('weekend_days'), '[5,6]'::jsonb); v_is_we boolean; w app.price_rule; w_own app.price_rule; s app.price_rule; g app.price_rule; x record; v_from integer; v_gap integer; v_names text[]; v_has_gap boolean;
begin
  select * into w from app.price_rules_for(l) r where r.kind = 'weekend' order by r.listing_id is null, r.created_at desc, r.id limit 1;
  if w.listing_id is null and l.weekend_price_cents is not null then w := null; end if;           -- the listing's own weekend price comes first
  v_has_gap := exists (select from app.price_rules_for(l) r where r.kind = 'gap' and r.pct is not null);
  select * into x from app.price_limits(l);
  for night in select generate_series(p_in, p_out - 1, interval '1 day')::date loop
    v_is_we := v_weekend @> to_jsonb(extract(dow from night)::integer); v_names := '{}'; steps := '[]'::jsonb;
    if v_is_we and l.weekend_price_cents is not null and w.id is null then base_cents := l.weekend_price_cents; code := 'weekend_nights'; else base_cents := l.price_cents; code := 'nights'; end if;
    cents := base_cents;
    if v_is_we and w.id is not null then
      v_from := cents; cents := round(cents * (100 + w.pct) / 100.0)::integer; v_names := v_names || w.name;
      steps := steps || jsonb_build_object('what', 'weekend', 'label', w.name, 'pct', w.pct, 'from', v_from, 'to', cents);
    end if;
    select r.* into s from app.price_rules_for(l) r where r.kind = 'season' and (r.pct is not null or r.price_cents is not null) and app.season_covers(r, night)
      order by r.listing_id is null, r.end_date - r.start_date, r.created_at desc, r.id limit 1;
    if s.id is not null then
      v_from := cents; cents := coalesce(s.price_cents, round(cents * (100 + s.pct) / 100.0)::integer);
      v_names := case when s.price_cents is not null then array[s.name] else v_names || s.name end;
      steps := steps || jsonb_build_object('what', 'season', 'label', s.name, 'pct', s.pct, 'set', s.price_cents is not null, 'from', v_from, 'to', cents);
    end if;
    if v_has_gap then
      v_gap := app.gap_length(l.id, night);
      select r.* into g from app.price_rules_for(l) r where r.kind = 'gap' and r.pct is not null and v_gap between 1 and r.gap_nights order by r.listing_id is null, r.gap_nights, r.created_at desc, r.id limit 1;
      if g.id is not null then
        v_from := cents; cents := round(cents * (100 + g.pct) / 100.0)::integer; v_names := v_names || g.name;
        steps := steps || jsonb_build_object('what', 'gap', 'label', g.name, 'pct', g.pct, 'nights', v_gap, 'from', v_from, 'to', cents);
      end if;
    end if;
    -- the lowest and highest price hold a night a rule changed; with a limits rule they hold every night
    if x.by_rule or jsonb_array_length(steps) > 0 then
      v_from := cents;
      if cents < x.lowest then cents := x.lowest; steps := steps || jsonb_build_object('what', 'lowest', 'label', 'Lowest nightly price', 'from', v_from, 'to', cents);
      elsif cents > x.highest then cents := x.highest; steps := steps || jsonb_build_object('what', 'highest', 'label', 'Highest nightly price', 'from', v_from, 'to', cents); end if;
    end if;
    changed := cents <> base_cents;
    if changed then code := 'rule_nights'; label := nullif(array_to_string(v_names, ', '), ''); else label := null; end if;
    return next;
  end loop;
end $$;

-- The fewest nights a stay on these dates may be. Each night asks for its season's minimum, or the listing's; the largest counts.
-- A gap rule lets a stay fill the few empty nights between two others.
create function app.min_nights_for(l app.listing, p_in date, p_out date) returns integer language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v integer := l.min_nights; v_gap integer;
begin
  if p_in is null or p_out is null or p_out <= p_in or p_out - p_in > 366 or not app.pricing_on() or not exists (select from app.price_rules_for(l)) then return v; end if;
  select max(coalesce((select r.min_nights from app.price_rules_for(l) r where r.kind = 'season' and r.min_nights is not null and app.season_covers(r, d::date)
                         order by r.listing_id is null, r.end_date - r.start_date, r.created_at desc, r.id limit 1), l.min_nights)) into v from generate_series(p_in, p_out - 1, interval '1 day') d;
  if p_out - p_in < v and exists (select from app.price_rules_for(l) r where r.kind = 'gap') then
    v_gap := app.gap_length(l.id, p_in);
    if v_gap = p_out - p_in and exists (select from app.price_rules_for(l) r where r.kind = 'gap' and v_gap <= r.gap_nights) then v := least(v, v_gap); end if;
  end if;
  return v;
end $$;

-- ------------------------------------------------------------------ the one price
select pg_temp.patch_fn('app.price_quote(uuid,date,date,integer,integer,text)'::regprocedure, $o$v_sub integer;
begin$o$, $n$v_sub integer;
  v_on boolean := false; v_ruled boolean := false; v_len text; v_rule app.price_rule; v_leads jsonb; v_n record; v_lim record;
begin$n$);
select pg_temp.patch_fn('app.price_quote(uuid,date,date,integer,integer,text)'::regprocedure, $o$    for d in select generate_series(p_in, p_out - 1, interval '1 day')::date loop$o$,
$n$    v_on := app.pricing_on() and exists (select from app.price_rules_for(l));
    if v_on then
      -- nights at one price share a line, in the order they come; an unchanged night reads as it always did
      for v_n in select q.code, q.label, q.cents, count(*)::integer as c, sum(q.cents)::integer as total, min(q.night) as first, bool_or(q.changed) as changed from app.price_nights(l, p_in, p_out) q
               group by q.code, q.label, q.cents order by case q.code when 'nights' then 1 when 'weekend_nights' then 2 else 3 end, min(q.night) loop
        v_ruled := v_ruled or v_n.changed; v_base := v_base + v_n.total;
        v_lines := v_lines || jsonb_build_object('code', v_n.code, 'label', v_n.c || case when v_n.code = 'weekend_nights' then ' weekend' else '' end || case when v_n.c = 1 then ' night' else ' nights' end || ' at $' || trim(to_char(v_n.cents / 100.0, 'FM999999990.00')) || coalesce(', ' || v_n.label, ''), 'amount_cents', v_n.total);
      end loop;
    end if;
    for d in select x::date from generate_series(p_in, p_out - 1, interval '1 day') x where not v_on loop$n$);
select pg_temp.patch_fn('app.price_quote(uuid,date,date,integer,integer,text)'::regprocedure, $o$    v_base := v_wk + v_we;$o$, $n$    v_base := v_base + v_wk + v_we;$n$);
select pg_temp.patch_fn('app.price_quote(uuid,date,date,integer,integer,text)'::regprocedure, $o$then l.weekly_discount_pct else 0 end;$o$, $n$then l.weekly_discount_pct else 0 end;
    if v_on then
      select r.* into v_rule from app.price_rules_for(l) r where r.kind = 'length' and r.nights_from <= v_nights order by r.listing_id is null, r.nights_from desc, r.created_at desc, r.id limit 1;
      if v_rule.id is not null and (v_rule.listing_id is not null or v_pct = 0) then v_pct := -v_rule.pct; v_len := v_rule.name; v_ruled := true; end if;
      select case r.kind when 'last_minute' then jsonb_build_array(jsonb_build_object('within_days', r.days, 'pct', r.pct)) else jsonb_build_array(jsonb_build_object('beyond_days', r.days, 'pct', r.pct)) end into v_leads
        from app.price_rules_for(l) r where (r.kind = 'last_minute' and v_lead <= r.days) or (r.kind = 'far_ahead' and v_lead >= r.days)
        order by r.listing_id is null, r.kind = 'far_ahead', case r.kind when 'last_minute' then r.days else -r.days end, r.created_at desc, r.id limit 1;
      v_ruled := v_ruled or v_leads is not null;
    end if;$n$);
select pg_temp.patch_fn('app.price_quote(uuid,date,date,integer,integer,text)'::regprocedure, $o$case when v_nights >= 28 and l.monthly_discount_pct > 0 then 'Monthly stay' else 'Weekly stay' end || ', '$o$,
  $n$coalesce(v_len, case when v_nights >= 28 and l.monthly_discount_pct > 0 then 'Monthly stay' else 'Weekly stay' end) || ', '$n$);
select pg_temp.patch_fn('app.price_quote(uuid,date,date,integer,integer,text)'::regprocedure, $o$jsonb_array_elements(coalesce(app.setting('lead_time_rules'), '[]'::jsonb))$o$, $n$jsonb_array_elements(coalesce(v_leads, app.setting('lead_time_rules'), '[]'::jsonb))$n$);
select pg_temp.patch_fn('app.price_quote(uuid,date,date,integer,integer,text)'::regprocedure, $o$  else
    v_base := app.estimate_cents($o$, $n$    -- after the stay's own discounts the nights still sit between the lowest and the highest price
    if v_on then
      select * into v_lim from app.price_limits(l);
      if v_ruled or v_lim.by_rule then
        v_adj := case when v_base < v_lim.lowest * v_nights then v_lim.lowest * v_nights - v_base when v_base > v_lim.highest * v_nights then v_lim.highest * v_nights - v_base else 0 end;
        if v_adj <> 0 then v_lines := v_lines || jsonb_build_object('code', 'price_limit', 'label', case when v_adj > 0 then 'Lowest nightly price' else 'Highest nightly price' end, 'amount_cents', v_adj); v_base := v_base + v_adj; end if;
      end if;
    end if;
  else
    v_base := app.estimate_cents($n$);

-- a stay over about $16,500 stopped every quote and offer with "integer out of range": the tax product is worked in full numbers now
select pg_temp.patch_fn('app.price_quote(uuid,date,date,integer,integer,text)'::regprocedure, $o$else v_sub end) * t.rate_bps$o$, $n$else v_sub end)::numeric * t.rate_bps$n$);

select pg_temp.patch_fn('app.quote_public(text,date,date,integer)'::regprocedure, $o$if p_out - p_in < l.min_nights then raise exception 'This place takes stays of % nights or more.', l.min_nights; end if;$o$,
  $n$if p_out - p_in < app.min_nights_for(l, p_in, p_out) then raise exception 'This place takes stays of % nights or more%.', app.min_nights_for(l, p_in, p_out), case when app.min_nights_for(l, p_in, p_out) <> l.min_nights then ' on these dates' else '' end; end if;$n$);
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, $o$if v_out - v_in < v_listing.min_nights then raise exception 'This place takes stays of % nights or more.', v_listing.min_nights; end if;$o$,
  $n$if v_out - v_in < app.min_nights_for(v_listing, v_in, v_out) then raise exception 'This place takes stays of % nights or more%.', app.min_nights_for(v_listing, v_in, v_out), case when app.min_nights_for(v_listing, v_in, v_out) <> v_listing.min_nights then ' on these dates' else '' end; end if;$n$);
-- the estimate kept on a request is the same nights price the form showed ("before taxes and fees"), rules, weekends and discounts included
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, $o$app.estimate_cents(v_listing.price_cents, v_listing.price_unit, v_out - v_in, v_guests))$o$,
  $n$(app.price_quote(v_listing.id, v_in, v_out, v_guests) ->> 'nights_cents')::integer)$n$);

-- ------------------------------------------------------------------ suggestions from the place's own calendar
-- Plain counting, no model: the nights booked and free, and what that usually calls for. Nothing changes until a person presses Apply.
create function app.pricing_suggestions(l app.listing) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare out jsonb := '[]'::jsonb; a record; b record; v_gaps integer; v_we numeric; v_wd numeric; v_past integer; v_first date := (now() at time zone 'America/Toronto')::date;
begin
  if l.price_unit not in ('night', 'day') or l.status <> 'live' or l.is_sample then return out; end if;
  begin
    -- the last 90 days: enough finished nights to compare weekends with weekdays
    select count(*) filter (where booked)::integer, avg(booked::integer) filter (where we), avg(booked::integer) filter (where not we) into v_past, v_we, v_wd
      from (select app.weekend_night(d::date) as we, exists (select from app.booking k where k.listing_id = l.id and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed') and k.source <> 'owner' and k.check_in <= d and d < k.check_out) as booked
              from generate_series(v_first - 90, v_first - 1, interval '1 day') d
             where d::date >= l.created_at::date and not exists (select from app.calendar_block c where c.listing_id = l.id and c.start_date <= d and d < c.end_date)) x;
    select * into a from app.occupancy(l.id, v_first, v_first + 14);
    select * into b from app.occupancy(l.id, v_first, v_first + 45);
    if a.open_nights >= 7 and a.booked * 100 < a.open_nights * 30 and not exists (select from app.price_rule r where r.listing_id = l.id and r.kind = 'last_minute') then
      out := out || jsonb_build_object('key', 'last_minute', 'title', 'Fill the next two weeks',
        'why', a.booked || ' of the ' || a.open_nights || ' nights you can sell in the next 14 days are booked (' || round(a.booked * 100.0 / a.open_nights) || '%).', 'will', 'Take 10% off stays that start within 7 days, at this place only.');
    end if;
    if b.open_nights >= 20 and b.booked * 100 >= b.open_nights * 75 and not exists (select from app.price_rule r where r.listing_id = l.id and r.kind = 'season' and r.start_date <= v_first + 45 and r.end_date >= v_first) then
      out := out || jsonb_build_object('key', 'busy', 'title', 'Raise the few nights left',
        'why', b.booked || ' of the ' || b.open_nights || ' nights you can sell in the next 45 days are already booked (' || round(b.booked * 100.0 / b.open_nights) || '%).', 'will', 'Add 10% to the nights still free until ' || to_char(v_first + 44, 'FMMonth FMDD') || ', at this place only.');
    end if;
    if v_past >= 14 and l.weekend_price_cents is null and v_we >= 0.5 and v_we >= v_wd * 1.4 and not exists (select from app.price_rule r where r.listing_id = l.id and r.kind = 'weekend') then
      out := out || jsonb_build_object('key', 'weekend', 'title', 'Charge more at weekends',
        'why', 'In the last 90 days ' || round(v_we * 100) || '% of weekend nights were booked and ' || round(v_wd * 100) || '% of weekday nights. The weekend price is the same as the weekday price.', 'will', 'Add 15% on weekend nights, at this place only.');
    end if;
    if b.open_nights >= 20 and b.booked * 100 < b.open_nights * 50 and l.weekly_discount_pct = 0 and l.min_nights < 7 and not exists (select from app.price_rule r where r.listing_id = l.id and r.kind = 'length') then
      out := out || jsonb_build_object('key', 'week', 'title', 'Offer a weekly price',
        'why', b.booked || ' of the ' || b.open_nights || ' nights you can sell in the next 45 days are booked, and a week costs the same per night as one night.', 'will', 'Take 10% off stays of 7 nights or more, at this place only.');
    end if;
    select count(*) into v_gaps from (select d from generate_series(v_first, v_first + 60, interval '1 day') d where app.gap_length(l.id, d::date) between 1 and 2) g;
    if v_gaps > 0 and not exists (select from app.price_rule r where r.listing_id = l.id and r.kind = 'gap') then
      out := out || jsonb_build_object('key', 'gap', 'title', 'Fill the short gaps',
        'why', v_gaps || case when v_gaps = 1 then ' night sits' else ' nights sit' end || ' in gaps of one or two nights before another stay in the next 60 days' || case when l.min_nights > 1 then ', and the minimum of ' || l.min_nights || ' nights keeps them empty' else '' end || '.',
        'will', 'Let a stay fill a gap of one or two nights and take 10% off those nights, at this place only.');
    end if;
  end;
  return out;
end $$;
create function app.weekend_night(d date) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(app.setting('weekend_days'), '[5,6]'::jsonb) @> to_jsonb(extract(dow from d)::integer) $$;
-- nights a guest could have bought (blocks left out) and how many are booked, from a day up to (not with) another
create function app.occupancy(p_listing uuid, p_from date, p_to date) returns table (open_nights integer, booked integer) language sql stable security definer set search_path = app, pg_temp as $$
  select count(*) filter (where not blocked)::integer, count(*) filter (where taken and not blocked)::integer from (
    select exists (select from app.booking k where k.listing_id = p_listing and k.status in ('accepted', 'confirmed', 'checked_in', 'checked_out', 'completed') and k.source <> 'owner' and k.check_in <= d and d < k.check_out) as taken,
           exists (select from app.calendar_block b where b.listing_id = p_listing and b.start_date <= d and d < b.end_date)
             or exists (select from app.booking k where k.listing_id = p_listing and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed') and k.source = 'owner' and k.check_in <= d and d < k.check_out) as blocked
      from generate_series(p_from, p_to - 1, interval '1 day') d) x $$;

-- ------------------------------------------------------------------ the page: rules, one place's next 90 nights and why each costs what it does
create function app.price_rule_words(r app.price_rule) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select concat_ws('. ',
    case r.kind when 'season' then to_char(r.start_date, 'FMMon FMDD, YYYY') || ' to ' || to_char(r.end_date, 'FMMon FMDD, YYYY') || case when r.yearly then ', every year' else '' end
      when 'weekend' then 'Weekend nights' when 'length' then 'Stays of ' || r.nights_from || ' nights or more' when 'last_minute' then 'Check-in within ' || r.days || ' days' when 'far_ahead' then 'Check-in ' || r.days || ' days or more away'
      when 'gap' then 'Gaps of up to ' || r.gap_nights || case when r.gap_nights = 1 then ' night' else ' nights' end || ' before another stay; a stay may fill one whatever the minimum' end,
    case when r.price_cents is not null then app.money(r.price_cents) || ' a night' when r.pct > 0 then trim(to_char(r.pct, 'FM990.0')) || '% more' when r.pct < 0 then trim(to_char(-r.pct, 'FM990.0')) || '% off' when r.pct = 0 then 'No price change' end,
    case when r.min_nights is not null then 'At least ' || r.min_nights || case when r.min_nights = 1 then ' night' else ' nights' end end,
    case when r.floor_cents is not null then 'Never below ' || app.money(r.floor_cents) || ' a night' end, case when r.ceiling_cents is not null then 'Never above ' || app.money(r.ceiling_cents) || ' a night' end) $$;

create function app.s_pricing(p jsonb) returns jsonb language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare l app.listing; v_days jsonb := '[]'::jsonb; q jsonb; d date; n record; v_first date := current_date; v_state text; v_old text := current_setting('app.pricing_preview', true);
begin
  perform app.need_role('sales', 'guest_support', 'operations', 'finance');
  select * into l from app.listing where id = nullif(p ->> 'listing_id', '')::uuid and not is_sample;
  if l.id is null and nullif(p ->> 'listing_id', '') is not null then return null; end if;
  if l.id is not null and l.price_unit in ('night', 'day') then
    perform set_config('app.pricing_preview', case when p ->> 'drafts' = 'true' then 'all' else 'on' end, true);
    for i in 0 .. least(greatest(coalesce(nullif(p ->> 'days', '')::integer, 90), 7), 90) - 1 loop
      d := v_first + i; q := app.price_quote(l.id, d, d + 1, 1);
      select * into n from app.price_nights(l, d, d + 1);
      v_state := case when exists (select from app.booking k where k.listing_id = l.id and k.status in ('accepted', 'confirmed', 'checked_in') and k.check_in <= d and d < app.stay_until(k)) then 'stay'
                      when exists (select from app.calendar_block b where b.listing_id = l.id and b.start_date <= d and d < b.end_date) then 'block' else 'free' end;
      v_days := v_days || jsonb_build_object('night', d, 'state', v_state, 'weekend', app.weekend_night(d), 'base_cents', n.base_cents, 'cents', (q ->> 'nights_cents')::integer, 'min_nights', app.min_nights_for(l, d, d + 1),
        'steps', n.steps || (select coalesce(jsonb_agg(jsonb_build_object('what', e ->> 'code', 'label', e ->> 'label', 'by', (e ->> 'amount_cents')::integer)), '[]'::jsonb) from jsonb_array_elements(q -> 'lines') e where e ->> 'code' in ('lead_time', 'price_limit')));
    end loop;
    perform set_config('app.pricing_preview', coalesce(v_old, ''), true);
  end if;
  return jsonb_build_object('on', coalesce((app.setting('pricing_rules_on'))::boolean, false), 'may_edit', current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true',
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'status', x.status, 'rules', (select count(*) from app.price_rule r where r.listing_id = x.id)) order by x.title), '[]'::jsonb) from app.listing x where not x.is_sample and x.status <> 'hidden' and x.price_unit in ('night', 'day')),
    'rules', (select coalesce(jsonb_agg(to_jsonb(r) - 'created_by' || jsonb_build_object('listing', (select title from app.listing where id = r.listing_id), 'words', app.price_rule_words(r)) order by r.listing_id is not null, r.kind, r.start_date, r.created_at desc), '[]'::jsonb)
              from app.price_rule r where l.id is null or r.listing_id is null or r.listing_id = l.id),
    'listing', case when l.id is not null then jsonb_build_object('id', l.id, 'title', l.title, 'price_cents', l.price_cents, 'weekend_price_cents', l.weekend_price_cents, 'weekly_discount_pct', l.weekly_discount_pct, 'monthly_discount_pct', l.monthly_discount_pct,
        'min_nights', l.min_nights, 'owner_min_cents', l.owner_min_cents, 'owner_max_cents', l.owner_max_cents, 'by_night', l.price_unit in ('night', 'day')) end,
    'days', v_days, 'suggestions', case when l.id is not null then app.pricing_suggestions(l) else '[]'::jsonb end);
end $$;

create function app.d_pricing_rule_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; r app.price_rule; v_listing uuid := nullif(p ->> 'listing_id', '')::uuid; v_kind text := p ->> 'kind';
begin
  if v_id is not null then select * into r from app.price_rule where id = v_id for update; if not found then raise exception 'That rule was not found.'; end if; v_kind := r.kind; v_listing := r.listing_id; end if;
  if v_listing is not null and not exists (select from app.listing where id = v_listing and not is_sample) then raise exception 'Pick a place from the list.'; end if;
  if length(coalesce(trim(p ->> 'name'), '')) not between 2 and 60 then raise exception 'Name the rule in 2 to 60 letters. Guests read it beside the price.'; end if;
  r.kind := v_kind; r.listing_id := v_listing; r.name := trim(p ->> 'name'); r.active := coalesce((p ->> 'active')::boolean, false); r.yearly := v_kind = 'season' and coalesce((p ->> 'yearly')::boolean, false);
  begin
    r.start_date := case when v_kind = 'season' then nullif(p ->> 'start_date', '')::date end; r.end_date := case when v_kind = 'season' then nullif(p ->> 'end_date', '')::date end;
    r.pct := case when v_kind <> 'limits' then nullif(p ->> 'pct', '')::numeric end; r.price_cents := case when v_kind = 'season' then round(nullif(p ->> 'price', '')::numeric * 100)::integer end;
    r.min_nights := case when v_kind = 'season' then nullif(p ->> 'min_nights', '')::integer end; r.nights_from := case when v_kind = 'length' then nullif(p ->> 'nights_from', '')::integer end;
    r.days := case when v_kind in ('last_minute', 'far_ahead') then nullif(p ->> 'days', '')::integer end; r.gap_nights := case when v_kind = 'gap' then nullif(p ->> 'gap_nights', '')::integer end;
    r.floor_cents := case when v_kind = 'limits' then round(nullif(p ->> 'floor', '')::numeric * 100)::integer end; r.ceiling_cents := case when v_kind = 'limits' then round(nullif(p ->> 'ceiling', '')::numeric * 100)::integer end;
  exception when others then raise exception 'One of the numbers or dates does not look right. Check them and save again.'; end;
  if v_kind = 'length' and r.pct > 0 then r.pct := -r.pct; end if;                     -- "10" on a longer stay always means 10% off
  if v_kind = 'season' and (r.start_date is null or r.end_date is null) then raise exception 'Pick the first and the last night.'; end if;
  if v_kind = 'season' and r.end_date < r.start_date then raise exception 'The last night must be on or after the first night.'; end if;
  if v_kind = 'season' and r.pct is not null and r.price_cents is not null then raise exception 'Set a change in percent or a nightly price, not both.'; end if;
  if v_kind = 'season' and num_nonnulls(r.pct, r.price_cents, r.min_nights) = 0 then raise exception 'Set a change in percent, a nightly price or a minimum number of nights.'; end if;
  if v_kind in ('weekend', 'length', 'last_minute', 'far_ahead') and (r.pct is null or r.pct = 0) then raise exception 'Set the change in percent.'; end if;
  if v_kind = 'limits' and r.floor_cents > r.ceiling_cents then raise exception 'The lowest price must be below the highest.'; end if;
  begin
    if v_id is null then
      insert into app.price_rule (listing_id, kind, name, active, start_date, end_date, yearly, pct, price_cents, min_nights, nights_from, days, gap_nights, floor_cents, ceiling_cents, created_by)
      values (r.listing_id, r.kind, r.name, r.active, r.start_date, r.end_date, r.yearly, r.pct, r.price_cents, r.min_nights, r.nights_from, r.days, r.gap_nights, r.floor_cents, r.ceiling_cents, app.me()) returning * into r;
    else
      update app.price_rule x set name = r.name, active = r.active, start_date = r.start_date, end_date = r.end_date, yearly = r.yearly, pct = r.pct, price_cents = r.price_cents, min_nights = r.min_nights, nights_from = r.nights_from, days = r.days,
        gap_nights = r.gap_nights, floor_cents = r.floor_cents, ceiling_cents = r.ceiling_cents, updated_at = now() where x.id = v_id returning * into r;
    end if;
  exception when check_violation or not_null_violation or numeric_value_out_of_range then raise exception 'That rule is missing a number, or one is out of range. A change is from 90%% off to 300%% more.'; end;
  perform app.activity_add('saved', 'price_rule', r.id::text, 'Pricing rule "' || r.name || '" ' || case when r.active then 'on' else 'off' end || ': ' || app.price_rule_words(r) || coalesce(', at ' || (select title from app.listing where id = r.listing_id), ', every place'), '/staff/pricing' || coalesce('?listing=' || r.listing_id, ''), app.me());
  perform app.live_bump(array['catalogue']);
  return jsonb_build_object('id', r.id, 'listing_id', r.listing_id);
end $$;
create function app.d_pricing_rule_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.price_rule;
begin
  delete from app.price_rule where id = (p ->> 'id')::uuid returning * into r;
  if not found then raise exception 'That rule was not found.'; end if;
  perform app.activity_add('removed', 'price_rule', r.id::text, 'Pricing rule "' || r.name || '" removed: ' || app.price_rule_words(r), '/staff/pricing', app.me());
  perform app.live_bump(array['catalogue']);
  return jsonb_build_object('id', r.id);
end $$;
create function app.d_pricing_switch(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v boolean := coalesce((p ->> 'on')::boolean, false);
begin
  update app.setting set value = to_jsonb(v) where key = 'pricing_rules_on';
  perform app.activity_add('saved', 'price_rule', 'switch', 'Pricing rules switched ' || case when v then 'on' else 'off' end, '/staff/pricing', app.me());
  perform app.live_bump(array['catalogue']);
  return jsonb_build_object('on', v);
end $$;
-- Apply a suggestion: it is worked out again first, so an old page cannot apply advice that no longer holds.
create function app.d_pricing_apply(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.listing; v_key text := p ->> 'key'; v_first date := (now() at time zone 'America/Toronto')::date; r jsonb;
begin
  select * into l from app.listing where id = (p ->> 'listing_id')::uuid for update;
  if not found or not exists (select from jsonb_array_elements(app.pricing_suggestions(l)) e where e ->> 'key' = v_key) then raise exception 'That suggestion no longer applies. Open the page again.'; end if;
  r := jsonb_build_object('listing_id', l.id, 'active', true) || case v_key
    when 'last_minute' then '{"kind":"last_minute","name":"Last minute","pct":"-10","days":"7"}'::jsonb
    when 'busy' then jsonb_build_object('kind', 'season', 'name', 'Busy dates', 'pct', '10', 'start_date', v_first, 'end_date', v_first + 44)
    when 'weekend' then '{"kind":"weekend","name":"Weekend","pct":"15"}'::jsonb
    when 'week' then '{"kind":"length","name":"Weekly stay","pct":"-10","nights_from":"7"}'::jsonb
    when 'gap' then '{"kind":"gap","name":"Short stay","pct":"-10","gap_nights":"2"}'::jsonb end;
  return app.d_pricing_rule_save(r);
end $$;

do $$ declare f text; begin
  foreach f in array array['app.pricing_on()', 'app.price_rules_for(app.listing)', 'app.season_covers(app.price_rule, date)', 'app.gap_length(uuid, date)', 'app.price_limits(app.listing)', 'app.price_nights(app.listing, date, date)', 'app.min_nights_for(app.listing, date, date)',
      'app.pricing_suggestions(app.listing)', 'app.weekend_night(date)', 'app.occupancy(uuid, date, date)', 'app.price_rule_words(app.price_rule)', 'app.s_pricing(jsonb)', 'app.d_pricing_rule_save(jsonb)', 'app.d_pricing_rule_remove(jsonb)', 'app.d_pricing_switch(jsonb)', 'app.d_pricing_apply(jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'admin_read:taxes' then$o$, $n$    when 'staff_read:pricing' then return app.s_pricing(p);
    when 'admin_do:pricing_rule_save' then return app.d_pricing_rule_save(p);
    when 'admin_do:pricing_rule_remove' then return app.d_pricing_rule_remove(p);
    when 'admin_do:pricing_switch' then return app.d_pricing_switch(p);
    when 'admin_do:pricing_apply' then return app.d_pricing_apply(p);
    when 'admin_read:taxes' then$n$);

update app.schema_marker set version = 105, applied_at = now();
