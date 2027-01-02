-- 0288_owner_terms: an owner's agreement can set the fee by how many places are live, or a flat amount each month for each place
-- (platform REQ-150). See docs/changes/0288-owner-terms.md.
-- ported from carmacars 0196_flat_monthly_owner_pay (the flat monthly amount on the monthly statement).
-- locks-ok: owner_statement is a few hundred rows and gets a column with a constant default.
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

-- ---------------------------------------------------------------- the days a place was live: a month is counted right whenever its statement is made
create table app.listing_live (
  listing_id uuid not null references app.listing(id) on delete cascade,
  from_day date not null, to_day date check (to_day >= from_day),
  primary key (listing_id, from_day));
alter table app.listing_live enable row level security;
revoke all on app.listing_live from public, anon, authenticated;
insert into app.listing_live (listing_id, from_day) select id, (created_at at time zone 'America/Toronto')::date from app.listing where status = 'live';
create function app.listing_live_keep() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare d date := (now() at time zone 'America/Toronto')::date;
begin
  if new.status = 'live' then
    if not exists (select from app.listing_live where listing_id = new.id and to_day is null) then
      insert into app.listing_live (listing_id, from_day) values (new.id, d) on conflict (listing_id, from_day) do update set to_day = null;
    end if;
  else update app.listing_live set to_day = d where listing_id = new.id and to_day is null;
  end if;
  return null;
end $$;
create trigger listing_live_keep after insert or update of status on app.listing for each row execute function app.listing_live_keep();
/* Was this place live on any day of the month of p_day? */
create function app.live_in_month(p_listing uuid, p_day date) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select from app.listing_live v where v.listing_id = p_listing and v.from_day < date_trunc('month', p_day) + interval '1 month' and coalesce(v.to_day, 'infinity'::date) >= date_trunc('month', p_day)) $$;

-- ---------------------------------------------------------------- the terms in an agreement
-- terms -> 'plan': {"kind": "tiers", "from": "2027-02-01", "tiers": [{"from": 1, "pct": 30}, ...]} or {"kind": "flat", "from": ..., "cents": 30000, "pct": 5}.
-- or {"kind": "percent", "from": ...}: the usual percent with a first day, used to end terms of their own. Without a plan: the percent in fee_pct, as before.
/* The agreement in force for a place on a day. One with a plan starts on its first day: until then the signed one before it stands. */
create function app.owner_agreement_on(p_owner uuid, p_listing uuid, p_day date) returns app.party_agreement language sql stable security definer set search_path = app, pg_temp as $$
  select a from app.party_agreement a
   where a.owner_id = p_owner and a.fee_pct is not null and (a.listing_id = p_listing or a.listing_id is null) and coalesce((a.terms #>> '{plan,from}')::date, '-infinity'::date) <= p_day
     and (a.status = 'signed' or (a.status = 'superseded' and a.signed_at is not null and exists (select from app.party_agreement b where b.owner_id = a.owner_id and b.listing_id is not distinct from a.listing_id
            and b.signed_at > a.signed_at and b.status in ('signed', 'superseded') and (b.terms #>> '{plan,from}')::date > p_day)))
   order by (a.listing_id is not null) desc, a.signed_at desc limit 1 $$;
/* The percent of an agreement on a day. By tiers: the places of this owner that were live in that month, never less than one. */
create function app.agreement_pct(a app.party_agreement, p_day date) returns numeric language sql stable security definer set search_path = app, pg_temp as $$
  select case when a.terms #>> '{plan,kind}' = 'tiers' then
      (select (t ->> 'pct')::numeric from jsonb_array_elements(a.terms #> '{plan,tiers}') t
        where (t ->> 'from')::integer <= greatest(1, (select count(*) from app.listing l where l.owner_id = a.owner_id and app.live_in_month(l.id, p_day))) order by (t ->> 'from')::integer desc limit 1)
    else a.fee_pct end $$;
/* The fee with no agreement: this owner's own percent, one for all, or the table. */
create function app.owner_fee_base(p_owner uuid) returns numeric language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(
    (select fee_pct from app.owner where id = p_owner),
    (select (app.setting('owner_fee_pct'))::text::numeric where jsonb_typeof(app.setting('owner_fee_pct')) = 'number'),
    (select (t ->> 'pct')::numeric from jsonb_array_elements(app.setting('fee_tiers')) t
      where greatest(1, (select count(*) from app.listing l where l.owner_id = p_owner and l.status = 'live')) between (t ->> 'from')::integer and coalesce((t ->> 'to')::integer, 100000)
      order by (t ->> 'from')::integer limit 1),
    20) $$;
create or replace function app.owner_fee_pct(p_owner uuid, p_listing uuid) returns numeric language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(app.agreement_pct(app.owner_agreement_on(p_owner, p_listing, d), d), app.owner_fee_base(p_owner)) from (select (now() at time zone 'America/Toronto')::date as d) x $$;
create or replace function app.owner_fee_at(p_owner uuid, p_listing uuid, p_day date) returns numeric language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(app.agreement_pct(app.owner_agreement_on(p_owner, p_listing, p_day), p_day),
    (select w.pct from app.owner_fee_was w where w.owner_id = p_owner and w.until > p_day order by w.until limit 1),
    (select f.pct from app.owner_fee_plan f where f.applied_at is null and f.cancelled_at is null and f.starts_on <= p_day and (f.owner_id = p_owner or f.owner_id is null and (select o.fee_pct is null from app.owner o where o.id = p_owner)) order by f.owner_id nulls last limit 1),
    app.owner_fee_base(p_owner)) $$;
/* The percent a new agreement has when nobody types one: today's, or the fee with no agreement when today's terms are the owner's own. */
create function app.owner_fee_usual(p_owner uuid, p_listing uuid) returns numeric language sql stable security definer set search_path = app, pg_temp as $$
  select case when a.terms #>> '{plan,kind}' in ('tiers', 'flat') then app.owner_fee_base(p_owner) else app.owner_fee_pct(p_owner, p_listing) end
    from (select 1) one left join lateral app.owner_agreement_on(p_owner, p_listing, (now() at time zone 'America/Toronto')::date) a on true $$;

/* The terms in the words the owner signs, and short for a list. */
create function app.fee_plan_words(p_plan jsonb, p_pct numeric, p_short boolean default false) returns text language sql stable set search_path = app, pg_temp as $$
  select case p_plan ->> 'kind'
    when 'flat' then case when p_short then app.money((p_plan ->> 'cents')::integer) || ' a month for each place' || case when p_pct > 0 then ' and ' || app.pct_text(p_pct) || '%' else '' end
      else 'The owner pays BOOOK ' || app.money((p_plan ->> 'cents')::integer) || ' each month for each place that is live with BOOOK in that month, taken from the monthly statement. '
        || case when p_pct > 0 then 'BOOOK also keeps ' || app.pct_text(p_pct) || '% of the nightly revenue of each stay, after discounts.' else 'BOOOK keeps no percent of the nightly revenue.' end end
    when 'tiers' then case when p_short then (select string_agg(app.pct_text((t ->> 'pct')::numeric) || '% from ' || (t ->> 'from') || case when (t ->> 'from')::integer = 1 then ' place' else ' places' end, ', ' order by (t ->> 'from')::integer) from jsonb_array_elements(p_plan -> 'tiers') t)
      else 'BOOOK keeps a percent of the nightly revenue of each stay, after discounts. The percent depends on how many of the owner''s places are live with BOOOK in the month the stay ends: '
        || (select string_agg(app.pct_text(pct) || '% with ' || f || case when nxt is null then ' or more' when nxt - 1 > f then ' to ' || (nxt - 1) else '' end || case when f = 1 and nxt = 2 then ' place' else ' places' end, ', ' order by f)
              from (select (t ->> 'from')::integer as f, (t ->> 'pct')::numeric as pct, lead((t ->> 'from')::integer) over (order by (t ->> 'from')::integer) as nxt from jsonb_array_elements(p_plan -> 'tiers') t) x) || '.' end
    when 'percent' then case when p_short then app.pct_text(p_pct) || '%' else 'BOOOK keeps ' || app.pct_text(p_pct) || '% of the nightly revenue of each stay, after discounts.' end
    else app.pct_text(p_pct) || '%' end
    || case when p_plan is null then '' when p_short then ', from ' || to_char((p_plan ->> 'from')::date, 'Mon FMDD, YYYY')
         else ' This starts on ' || to_char((p_plan ->> 'from')::date, 'FMMonth FMDD, YYYY') || '. Until that day the terms before it stay as they are, and a statement that was sent never changes.' end $$;

/* What staff typed, checked. null: the usual percent from the day it is signed. p_dated: the signed terms have a first day, so the percent that follows gets one too. */
create function app.fee_plan_read(p jsonb, p_dated boolean) returns jsonb language plpgsql stable set search_path = app, pg_temp as $$
declare v_kind text := coalesce(nullif(p ->> 'plan', ''), 'percent'); v_from date; v_this date := date_trunc('month', now() at time zone 'America/Toronto')::date; v_tiers jsonb := '[]'::jsonb; v_cents integer; x text; m text[]; v_last integer := 0;
begin
  if v_kind = 'percent' and not p_dated and nullif(p ->> 'starts', '') is null then return null; end if;
  if v_kind not in ('percent', 'tiers', 'flat') then raise exception 'Choose how the fee works.'; end if;
  begin v_from := coalesce(date_trunc('month', nullif(p ->> 'starts', '')::date)::date, v_this); exception when others then raise exception 'Choose the month the terms start.'; end;
  if v_from < v_this then raise exception 'The terms start this month or later: months before it stay as they were.'; end if;
  if v_from > v_this + interval '12 months' then raise exception 'The terms start within a year.'; end if;
  if v_kind = 'percent' then return jsonb_build_object('kind', 'percent', 'from', v_from); end if;
  if v_kind = 'flat' then
    begin v_cents := round(nullif(p ->> 'monthly', '')::numeric * 100)::integer; exception when others then v_cents := null; end;
    if v_cents is null or v_cents < 100 or v_cents > 5000000 then raise exception 'Type the amount for each place each month, from $1 to $50,000.'; end if;
    return jsonb_build_object('kind', 'flat', 'from', v_from, 'cents', v_cents);
  end if;
  foreach x in array regexp_split_to_array(btrim(coalesce(p ->> 'tiers', '')), '\s*[,;\n]\s*') loop
    continue when x = '';
    m := regexp_match(x, '^(\d{1,4})\s*[:=]\s*(\d{1,3}(?:\.\d{1,2})?)\s*%?$');
    if m is null or m[2]::numeric > 100 then raise exception 'Write each step as places: percent, like 1: 30, 3: 25, 6: 20.'; end if;
    if m[1]::integer <= v_last then raise exception 'Each step starts at more places than the one before it.'; end if;
    if v_last = 0 and m[1]::integer <> 1 then raise exception 'The first step starts at 1 place.'; end if;
    v_last := m[1]::integer; v_tiers := v_tiers || jsonb_build_object('from', m[1]::integer, 'pct', m[2]::numeric);
  end loop;
  if jsonb_array_length(v_tiers) not between 2 and 10 then raise exception 'Write two to ten steps, like 1: 30, 3: 25, 6: 20.'; end if;
  return jsonb_build_object('kind', 'tiers', 'from', v_from, 'tiers', v_tiers);
end $$;

select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$v_template text; v_again boolean;$o$, $n$v_template text; v_again boolean; v_plan jsonb; v_said text;$n$);
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$  v_default := app.owner_fee_pct(o.id, l.id);$o$, $n$  v_default := app.owner_fee_usual(o.id, l.id);$n$);
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$  v_fee := coalesce(nullif(p ->> 'fee_pct', '')::numeric, v_default);$o$,
  $n$  v_plan := app.fee_plan_read(p, exists (select from app.party_agreement where owner_id = o.id and listing_id is not distinct from l.id and status = 'signed' and terms ? 'plan'));
  v_fee := case v_plan ->> 'kind' when 'flat' then coalesce(nullif(p ->> 'fee_pct', '')::numeric, 0) when 'tiers' then (v_plan #>> '{tiers,0,pct}')::numeric else coalesce(nullif(p ->> 'fee_pct', '')::numeric, v_default) end;
  if v_plan ->> 'kind' in ('tiers', 'flat') and length(coalesce(trim(p ->> 'reason'), '')) < 5 then raise exception 'Write why this owner gets terms of their own.'; end if;$n$);
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$  v_again := exists$o$, $n$  if v_plan is not null then
    v_said := 'BOOOK keeps ' || app.pct_text(v_fee) || '% of the nightly revenue of each stay, after discounts.';
    if position(v_said in v_doc) = 0 then raise exception 'The agreement text has no line about the fee to change. Check the template first.'; end if;
    v_doc := replace(v_doc, v_said, app.fee_plan_words(v_plan, v_fee));
  end if;
  v_again := exists$n$);
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$          v_doc, encode($o$, $n$          || case when v_plan is null then '{}'::jsonb else jsonb_build_object('plan', v_plan) end, v_doc, encode($n$);
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$'owner_max_cents', l.owner_max_cents),
$o$, $n$'owner_max_cents', l.owner_max_cents)
$n$);
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$app.pct_text(v_fee) || '% of nightly revenue'$o$, $n$case when v_plan is null then app.pct_text(v_fee) || '% of nightly revenue' else app.fee_plan_words(v_plan, v_fee, true) end$n$);

-- ---------------------------------------------------------------- the flat amount on the monthly statement
alter table app.owner_statement add column monthly jsonb not null default '[]'::jsonb;
/* The flat amounts of one month: one line for each place that was live in it, or had a stay end in it, under a flat agreement on its first day. */
create function app.owner_monthly(p_owner uuid, p_month date) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('listing_id', l.id, 'listing', l.title, 'amount_cents', (a.terms #>> '{plan,cents}')::integer) order by l.title, l.id), '[]'::jsonb)
    from (select date_trunc('month', p_month)::date as m) d, app.listing l cross join lateral app.owner_agreement_on(p_owner, l.id, date_trunc('month', p_month)::date) a
   where l.owner_id = p_owner and a.terms #>> '{plan,kind}' = 'flat'
     and (app.live_in_month(l.id, d.m) or exists (select from app.booking k where k.listing_id = l.id and k.status in ('checked_out', 'completed') and k.source <> 'owner' and k.check_out >= d.m and k.check_out < d.m + interval '1 month')) $$;
/* A stay paid in parts counts for the owner once the guest paid all of it. */
create function app.stay_waits(k app.booking) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select k.status = 'checked_out' and exists (select from app.pay_plan_part q where q.booking_id = k.id) and app.booking_balance_cents(k.id) > 0 $$;
revoke all on function app.stay_waits(app.booking) from public, anon, authenticated;
grant execute on function app.stay_waits(app.booking) to service_role;
-- until then it is on no statement, so in no payout. After that it is on the statement of its own month, or on the next one that is made
select pg_temp.patch_fn('app.statement_build(uuid, date)'::regprocedure, $o$(k.status in ('checked_out', 'completed') and k.check_out >= v_from and k.check_out < v_to)$o$, $n$(k.status in ('checked_out', 'completed') and k.check_out < v_to and not app.stay_waits(k)
          and (k.check_out >= v_from or exists (select from app.pay_plan_part q where q.booking_id = k.id)
            and not exists (select from app.owner_statement x, jsonb_array_elements(x.lines) e where x.owner_id = p_owner and x.status = 'draft' and x.id is distinct from s.id and e ->> 'booking_id' = k.id::text)))$n$);
select pg_temp.patch_fn('app.owner_notice_stay(uuid, text, text)'::regprocedure, $o$' goes on this month''s statement.'$o$, $n$case when app.stay_waits(k) then ' goes on the next statement once the guest has paid every part.' else ' goes on this month''s statement.' end$n$);
select pg_temp.patch_fn('app.statement_build(uuid, date)'::regprocedure, $o$v_first boolean; v_id uuid;$o$, $n$v_first boolean; v_id uuid; v_monthly jsonb;$n$);
select pg_temp.patch_fn('app.statement_build(uuid, date)'::regprocedure, $o$  if jsonb_array_length(v_lines) = 0 and$o$, $n$  -- the flat amounts are part of the management fee, so every total of the statement holds
  v_monthly := app.owner_monthly(p_owner, v_from);
  v_fee := v_fee + coalesce((select sum((x ->> 'amount_cents')::integer) from jsonb_array_elements(v_monthly) x), 0);
  if jsonb_array_length(v_monthly) = 0 and jsonb_array_length(v_lines) = 0 and$n$);
select pg_temp.patch_fn('app.statement_build(uuid, date)'::regprocedure, $o$net_cents, first_period)
    values ($o$, $n$net_cents, first_period, monthly)
    values ($n$);
select pg_temp.patch_fn('app.statement_build(uuid, date)'::regprocedure, $o$+ v_carry, v_first) returning$o$, $n$+ v_carry, v_first, v_monthly) returning$n$);
select pg_temp.patch_fn('app.statement_build(uuid, date)'::regprocedure, $o$first_period = v_first, built_at$o$, $n$first_period = v_first, monthly = v_monthly, built_at$n$);
select pg_temp.patch_fn('app.owner_statement_guard()'::regprocedure, $o$new.expenses is distinct from old.expenses)$o$, $n$new.expenses is distinct from old.expenses or new.monthly is distinct from old.monthly or new.fee_cents is distinct from old.fee_cents)$n$);
select pg_temp.patch_fn('app.statement_view(uuid)'::regprocedure, $o$'expenses', s.expenses,$o$, $n$'expenses', s.expenses, 'monthly', s.monthly,
    'waiting', (select coalesce(jsonb_agg(k.number || ', ' || l.title order by k.check_out, k.number), '[]'::jsonb) from app.booking k join app.listing l on l.id = k.listing_id where l.owner_id = s.owner_id and k.source <> 'owner' and k.check_out < s.period + interval '1 month' and app.stay_waits(k)),$n$);
select pg_temp.patch_fn('app.owner_year(text, integer)'::regprocedure, $o$        union all select coalesce(x ->> 'listing', 'Not tied to one property')$o$, $n$        union all select x ->> 'listing', 0, 0, (x ->> 'amount_cents')::bigint, 0, 0 from s, jsonb_array_elements(s.monthly) x
        union all select coalesce(x ->> 'listing', 'Not tied to one property')$n$);
select pg_temp.patch_fn('app.company_month(date)'::regprocedure, $o$  v_damage := coalesce($o$, $n$  v_fee := v_fee + coalesce((select sum((x ->> 'amount_cents')::bigint) from app.owner o, jsonb_array_elements(app.owner_monthly(o.id, m)) x where o.status <> 'ended'), 0);
  v_damage := coalesce($n$);

select pg_temp.patch_fn('app.d_statement_send(jsonb)'::regprocedure, $o$'This month the expenses were more than the stays: '$o$, $n$case when s.monthly = '[]'::jsonb then 'This month the expenses were more than the stays: ' else 'This month the fee and the expenses were more than the stays: ' end$n$);

-- the books: what an owner owes for the month is taken from what BOOOK owes them, once the statement is sent, and put back when it is voided
select pg_temp.patch_fn('app.ledger_extra_due(integer)'::regprocedure, $o$    union all select 'payout:' || y.id, 60,$o$, $n$    union all select 'monthly:' || s.id, 52, s.id::text from app.owner_statement s where s.status = 'sent' and s.monthly <> '[]'::jsonb and not exists (select from app.journal j where j.source_key = 'monthly:' || s.id)
    union all select 'monthly_void:' || s.id, 55, s.id::text from app.owner_statement s where s.status = 'void' and s.monthly <> '[]'::jsonb and exists (select from app.journal j where j.source_key = 'monthly:' || s.id)
      and not exists (select from app.journal j where j.source_key = 'monthly_void:' || s.id)
    union all select 'payout:' || y.id, 60,$n$);
select pg_temp.patch_fn('app.ledger_extra_post(text, integer, text)'::regprocedure, $o$v_day date; z app.invoice_payment;$o$, $n$v_day date; m app.owner_statement; v_cents bigint; z app.invoice_payment;$n$);
select pg_temp.patch_fn('app.ledger_extra_post(text, integer, text)'::regprocedure, $o$    when 60 then$o$, $n$    when 52, 55 then select * into m from app.owner_statement where id = p_i::uuid;
      select sum((e ->> 'amount_cents')::bigint) * case p_o when 52 then 1 else -1 end into v_cents from jsonb_array_elements(m.monthly) e;
      perform app.ledger_post(p_key, case p_o when 52 then 'monthly_fee' else 'monthly_fee_void' end, app.ledger_day(case p_o when 52 then m.sent_at else now() end), to_char(m.period, 'YYYY-MM'),
        'Monthly management fee for ' || to_char(m.period, 'FMMonth YYYY') || case p_o when 52 then '' else ', taken back: the statement was voided' end,
        jsonb_build_array(jsonb_build_object('a', '2000', 'party', m.owner_id, 'cents', v_cents), jsonb_build_object('a', '4200', 'cents', -v_cents)));
    when 60 then$n$);

-- ---------------------------------------------------------------- the terms in words where the percent shows
create function app.owner_fee_words(p_owner uuid, p_listing uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when a.terms -> 'plan' is null then app.pct_text(app.owner_fee_pct(p_owner, p_listing)) || '% of nightly revenue' when a.terms #>> '{plan,kind}' = 'tiers' then app.pct_text(app.owner_fee_pct(p_owner, p_listing)) || '% of nightly revenue (' || app.fee_plan_words(a.terms -> 'plan', a.fee_pct, true) || ')'
    else app.fee_plan_words(a.terms -> 'plan', a.fee_pct, true) end
    from (select 1) one left join lateral app.owner_agreement_on(p_owner, p_listing, (now() at time zone 'America/Toronto')::date) a on true $$;
select pg_temp.patch_fn('app.owner_home(text)'::regprocedure, $o$    'fee_pct', (select app.owner_fee_pct(o.id, null)),$o$, $n$    'fee_pct', (select app.owner_fee_pct(o.id, null)), 'fee_words', (select app.owner_fee_words(o.id, null)),$n$);
select pg_temp.patch_fn('app.s_owner(jsonb)'::regprocedure, $o$'fee_now', app.owner_fee_pct(o.id, null),$o$, $n$'fee_now', app.owner_fee_pct(o.id, null), 'fee_usual', app.owner_fee_usual(o.id, null), 'fee_words', app.owner_fee_words(o.id, null),$n$);
select pg_temp.patch_fn('app.s_owner(jsonb)'::regprocedure, $o$'fee_pct', a.fee_pct, 'sent_at', a.sent_at,$o$, $n$'fee_pct', a.fee_pct, 'fee_words', app.fee_plan_words(a.terms -> 'plan', a.fee_pct, true), 'sent_at', a.sent_at,$n$);
select pg_temp.patch_fn('app.owner_property(text, jsonb)'::regprocedure, $o$'fee_pct', a.fee_pct, 'signed_at'$o$, $n$'fee_pct', a.fee_pct, 'fee_words', app.fee_plan_words(a.terms -> 'plan', a.fee_pct, true), 'signed_at'$n$);

revoke all on function app.listing_live_keep(), app.live_in_month(uuid, date), app.owner_agreement_on(uuid, uuid, date), app.agreement_pct(app.party_agreement, date), app.owner_fee_base(uuid), app.owner_fee_usual(uuid, uuid), app.fee_plan_words(jsonb, numeric, boolean),
  app.fee_plan_read(jsonb, boolean), app.owner_monthly(uuid, date), app.owner_fee_words(uuid, uuid) from public, anon, authenticated;
grant execute on function app.listing_live_keep(), app.live_in_month(uuid, date), app.owner_agreement_on(uuid, uuid, date), app.agreement_pct(app.party_agreement, date), app.owner_fee_base(uuid), app.owner_fee_usual(uuid, uuid), app.fee_plan_words(jsonb, numeric, boolean),
  app.fee_plan_read(jsonb, boolean), app.owner_monthly(uuid, date), app.owner_fee_words(uuid, uuid) to service_role;

update app.schema_marker set version = 288, applied_at = now();
