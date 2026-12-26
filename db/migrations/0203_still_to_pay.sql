-- 0203 What the guest owes (almash REQ-112).
-- 1. Everything open in one list (app.account_owed), and a damage claim can be paid by card (app.account_claim_pay).
-- 2. A change of a price: while an offer is out it sends the next version, on a signed stay it leaves a balance or a
--    credit that waits for Finance. One line changes, every other line keeps its price. With or without an email.
-- 3. Nights taken off give back what each of them cost, once; put back, they cost the same again (app.extension_quote).
-- 4. No dead ends: an offer that ended or was replaced says so and has the next step; a stay that owes nothing goes on.
-- ported from carmacars 7525, 7526, 7529, 7609 to 7613, 7684, 7703, 7705 and 7728 (the rules, not the code)
-- Test: db/tests/76_still_to_pay.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- what is kept
alter table app.payment add column claim_id uuid references app.stay_claim (id) on delete set null,
  -- the part of a refund that gave back money above the price of the stay: it no longer counts as paid
  add column credit_cents integer not null default 0 check (credit_cents >= 0);
create index payment_claim on app.payment (claim_id) where claim_id is not null;
-- paid above the price because the price went down, and not given back yet
alter table app.refund_ask add column credit_cents integer not null default 0 check (credit_cents >= 0);
comment on column app.refund_ask.credit_cents is 'The part of the ask that is money above the price. The rest is goodwill: it never uses up a credit.';
alter table app.booking add column price_credit_cents integer not null default 0 check (price_credit_cents >= 0);
create table app.price_change (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references app.booking (id) on delete cascade,
  what text not null check (length(what) between 1 and 300),
  old_total_cents integer not null, new_total_cents integer not null,
  nights text check (nights in ('extended', 'shorter')),
  by_staff uuid references app.staff (id) on delete set null,
  at timestamptz not null default now(),
  told_at timestamptz);
comment on column app.price_change.told_at is 'When the guest was emailed about it. Null: saved without an email.';
create index price_change_booking on app.price_change (booking_id, at);
create index price_change_by_staff on app.price_change (by_staff);
alter table app.price_change enable row level security;

-- ---------------------------------------------------------------- the balance and the credit
-- What a stay's own payments come to: a refund that gave back money above the price is taken off, a goodwill refund is not.
create function app.stay_paid_cents(p_booking uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(case kind when 'stay' then case when status = 'succeeded' then amount_cents else 0 end else -credit_cents end), 0)::integer
  from app.payment where booking_id = p_booking and (kind = 'stay' or kind = 'refund' and status in ('succeeded', 'pending')) $$;
create or replace function app.booking_balance_cents(p_booking uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case when k.signed_at is null or k.source = 'owner' or k.status not in ('accepted', 'confirmed', 'checked_in', 'checked_out') then 0
    else greatest(coalesce(k.total_cents, k.estimate_cents) - app.stay_paid_cents(k.id), 0)::integer end
  from app.booking k where k.id = p_booking $$;

-- What the guest has paid above the price, and has not had back.
create function app.stay_over_cents(k app.booking) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(app.stay_paid_cents(k.id) - coalesce(k.total_cents, k.estimate_cents), 0)::integer $$;

-- Why this stay cannot be signed or paid now, in the guest's words; null: it can.
create function app.stay_shut(k app.booking) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when k.status not in ('requested', 'offered', 'accepted') then null
    when k.signed_at is null and k.check_in < (now() at time zone 'America/Toronto')::date then 'The check-in day has passed.'
    when k.check_out <= (now() at time zone 'America/Toronto')::date then 'These dates have passed.'
    when exists (select from jsonb_array_elements(app.date_conflicts(k.listing_id, k.check_in, k.check_out, k.id)) e where e ->> 'kind' = 'block' or e ->> 'status' in ('confirmed', 'checked_in')) then 'Some of these nights were taken meanwhile.' end $$;
-- What the guest is asked for. Nothing on a stay that cannot go ahead, or that staff took further with no full payment recorded:
-- it may be paid another way, and only the staff pages say what is open.
create function app.owed_cents(k app.booking) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case when app.stay_shut(k) is not null or k.status <> 'accepted' and k.paid_at is null then 0 else app.booking_balance_cents(k.id) end $$;

-- One To do for Finance holds the credit and follows it up and down; a refund of it that waits for an Admin follows too.
create function app.price_credit_todo(p_booking uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; a app.refund_ask; v_ref text := 'pricecredit:' || p_booking; v_less integer; v_title text;
begin
  select * into k from app.booking where id = p_booking;
  if k.price_credit_cents = 0 then update app.todo set done_at = now(), closed_note = case when k.status = 'cancelled' then 'It is part of the refund of the cancelled stay' else 'Nothing is left to give back' end where ref = v_ref and done_at is null;
  else
    v_title := 'Refund ' || app.money(k.price_credit_cents) || ' on ' || k.number || ': the price went down';
    insert into app.todo (kind, title, detail, role, url, ref, priority, due, source)
    values ('refund', v_title, 'The guest paid more than the new price. The amount is filled in under Refund on the stay: check it and send it. Nothing goes back by itself.', 'finance', '/staff/requests/' || k.id, v_ref, 1, current_date, 'system')
    on conflict (ref) do update set title = excluded.title, detail = excluded.detail, due = excluded.due, done_at = null, closed_note = null;
  end if;
  select * into a from app.refund_ask where booking_id = p_booking and status = 'waiting' for update;
  -- an ask made after the cancellation is a part of that refund To do, so it stays as it was asked
  if found and a.credit_cents > 0 and (k.status <> 'cancelled' or a.created_at < k.cancelled_at) then
    -- an ask only ever goes down: more money needs an ask of its own. A cancelled stay has one To do with the whole amount
    v_less := a.credit_cents - least(a.credit_cents, case when k.status = 'cancelled' then 0 else app.stay_over_cents(k) end);
    if v_less = a.amount_cents then
      update app.refund_ask set status = 'declined', decided_at = now(), reason = case when k.status = 'cancelled' then 'The stay was cancelled. Its refund To do has the whole amount.' else 'Nothing is left to give back: the price changed again, or the money went back already.' end where id = a.id;
      update app.todo set done_at = now() where ref = 'refundask:' || a.id and done_at is null;
    elsif v_less > 0 then
      update app.refund_ask set amount_cents = amount_cents - v_less, credit_cents = credit_cents - v_less where id = a.id;
      update app.todo set title = 'Approve or decline a refund of ' || app.money(a.amount_cents - v_less) || ' on ' || k.number where ref = 'refundask:' || a.id;
    end if;
  end if;
  perform app.live_bump(array['todos', 'approvals', 'money']);
end $$;
-- Every change of the total counts, whoever makes it: a staff change, more nights, a change taken back.
create function app.booking_price_moved() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v_paid integer := app.stay_paid_cents(new.id); v_old integer := greatest(v_paid - old.total_cents, 0); v_new integer := greatest(v_paid - new.total_cents, 0);
begin
  new.price_credit_cents := least(v_new, greatest(old.price_credit_cents + v_new - v_old, 0));
  return new;
end $$;
create trigger booking_price_moved before update of total_cents on app.booking for each row
  when (old.signed_at is not null and old.total_cents is distinct from new.total_cents and old.total_cents is not null and new.total_cents is not null) execute function app.booking_price_moved();
create function app.booking_price_credit() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.price_credit_todo(new.id);
  return null;
end $$;
create trigger booking_price_credit after update on app.booking for each row when (old.price_credit_cents is distinct from new.price_credit_cents or old.signed_at is not null and old.total_cents is distinct from new.total_cents) execute function app.booking_price_credit();
create function app.payment_credit() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking;
begin
  select * into k from app.booking where id = new.booking_id for update;
  if tg_op = 'INSERT' then
    -- app.refund_goodwill: the part an approved ask was made for before there was a credit
    new.credit_cents := least(new.amount_cents - coalesce(nullif(current_setting('app.refund_goodwill', true), '')::integer, 0), app.stay_over_cents(k));
    if k.price_credit_cents > 0 and new.credit_cents > 0 then update app.booking set price_credit_cents = greatest(price_credit_cents - new.credit_cents, 0) where id = k.id; end if;
  else
    -- it did not go through: the money is still with us, as far as it is still above the price (which may have gone up meanwhile)
    if k.status <> 'cancelled' and exists (select from app.price_change where booking_id = k.id) then update app.booking set price_credit_cents = least(price_credit_cents + old.credit_cents, greatest(app.stay_paid_cents(k.id) + old.credit_cents - coalesce(k.total_cents, k.estimate_cents), 0)) where id = k.id; end if;
    new.credit_cents := 0;
  end if;
  return new;
end $$;
create trigger payment_credit_new before insert on app.payment for each row when (new.kind = 'refund' and new.status in ('succeeded', 'pending')) execute function app.payment_credit();
-- a refund that is saved leaves less for the ask that waits beside it
create function app.payment_credit_ask() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.price_credit_todo(new.booking_id);
  return null;
end $$;
create trigger payment_credit_ask after insert on app.payment for each row when (new.kind = 'refund' and new.status in ('succeeded', 'pending')) execute function app.payment_credit_ask();
-- the price may have changed since it was sent, so the amount is looked at again
select pg_temp.patch_fn('app.refund_result(uuid,boolean,text)'::regprocedure, $o$The card processor refused it. Send it again from the stay page, or pay the guest another way.$o$, $n$The card processor refused it. See on the stay page how much goes back now, then send that, or pay the guest another way.$n$);
select pg_temp.patch_fn('app.refund_failed(text)'::regprocedure, $o$The card processor could not send it. Send it again from the stay page, or pay the guest another way.$o$, $n$The card processor could not send it. See on the stay page how much goes back now, then send that, or pay the guest another way.$n$);
create trigger payment_credit_failed before update of status on app.payment for each row when (new.kind = 'refund' and new.status = 'failed' and old.status <> 'failed' and old.credit_cents > 0) execute function app.payment_credit();
-- refunds from before this: what went back above the price is not counted as paid (a stay paid twice).
-- A cancelled stay too: its refund by the rule comes after. Closed stays stay as they are.
update app.payment y set credit_cents = z.cents from (
  select r.id, least(r.amount_cents, app.stay_over_cents(k) - coalesce(sum(r.amount_cents) over (partition by k.id order by r.created_at, r.id rows between unbounded preceding and 1 preceding), 0)) as cents
  from app.payment r join app.booking k on k.id = r.booking_id where r.kind = 'refund' and r.status in ('succeeded', 'pending') and k.signed_at is not null and k.status in ('accepted', 'confirmed', 'checked_in', 'checked_out', 'cancelled')) z where z.id = y.id and z.cents > 0;
update app.refund_ask a set credit_cents = least(a.amount_cents, app.stay_over_cents(k)) from app.booking k where k.id = a.booking_id and a.status = 'waiting';

-- An ask knows how much of it is credit, so a goodwill refund never uses up a later price cut.
select pg_temp.patch_fn('app.d_refund(jsonb)'::regprocedure, $o$insert into app.refund_ask (booking_id, amount_cents, note, asked_by) values (k.id, v_amount,$o$, $n$insert into app.refund_ask (booking_id, amount_cents, credit_cents, note, asked_by) values (k.id, v_amount, least(v_amount, app.stay_over_cents(k)),$n$);
-- The person who lowered the price counts as the one who asked for its refund: another Admin approves it.
create function app.refund_own(a app.refund_ask) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select a.asked_by = app.me() or a.credit_cents > 0 and exists (select from app.price_change c where c.booking_id = a.booking_id and c.by_staff = app.me() and c.new_total_cents < c.old_total_cents) $$;
select pg_temp.patch_fn('app.s_approvals(jsonb)'::regprocedure, $o$'mine', a.asked_by = app.me(),$o$, $n$'mine', app.refund_own(a),$n$);
-- the stay is locked before the ask, as a price change does; the approval is for the amount that was on the page
select pg_temp.patch_fn('app.d_refund_decide(jsonb)'::regprocedure, $o$  select * into a from app.refund_ask where$o$, $n$  perform from app.booking where id = (select booking_id from app.refund_ask where id = (p ->> 'id')::uuid) for update;
  select * into a from app.refund_ask where$n$);
select pg_temp.patch_fn('app.d_refund_decide(jsonb)'::regprocedure, $o$  if not v_ok and length($o$, $n$  if app.refund_own(a) then raise exception 'You lowered this price, so another Admin approves its refund.' using errcode = '42501'; end if;
  if v_ok and coalesce(nullif(p ->> 'amount_cents', '')::integer <> a.amount_cents, exists (select from app.price_change c where c.booking_id = a.booking_id and c.at > a.created_at)) then
    raise exception 'The price changed meanwhile. The refund is now %. Look at it again, then approve it.', app.money(a.amount_cents); end if;
  if not v_ok and length($n$);
select pg_temp.patch_fn('app.d_refund_decide(jsonb)'::regprocedure, $o$  r := app.refund_do($o$, $n$  perform set_config('app.refund_goodwill', (a.amount_cents - a.credit_cents)::text, true);
  r := app.refund_do($n$);
select pg_temp.patch_fn('app.d_refund_decide(jsonb)'::regprocedure, $o$  return r || jsonb_build_object('approved', true);$o$, $n$  perform set_config('app.refund_goodwill', '', true);
  return r || jsonb_build_object('approved', true);$n$);

-- A cancelled stay: the credit goes back whole beside what the rule gives, named in one To do.
select pg_temp.patch_fn('app.cancel_quote(uuid)'::regprocedure, $o$limit 1) t on true$o$, $n$limit 1) t on true
    cross join lateral (select least(case when k.status = 'cancelled' then app.stay_over_cents(k) else k.price_credit_cents end, greatest(app.booking_paid_cents(k.id), 0)) as credit) z$n$);
-- the credit is part of what was paid: the rule counts on the rest, so nothing goes back twice after a goodwill refund
select pg_temp.patch_fn('app.cancel_quote(uuid)'::regprocedure, $o$least(app.booking_paid_cents(k.id), coalesce$o$, $n$least(app.booking_paid_cents(k.id) - z.credit, coalesce$n$);
select pg_temp.patch_fn('app.cancel_quote(uuid)'::regprocedure, $o$coalesce(t.pct, 0) / 100.0)::integer)$o$, $n$coalesce(t.pct, 0) / 100.0)::integer + z.credit, 'credit_cents', z.credit)$n$);
select pg_temp.patch_fn('app.d_stay_cancel(jsonb)'::regprocedure, $o$cancel_reason = left(trim(p ->> 'reason'), 500) where$o$, $n$cancel_reason = left(trim(p ->> 'reason'), 500), price_credit_cents = 0 where$n$);
select pg_temp.patch_fn('app.d_stay_cancel(jsonb)'::regprocedure, $o$      else 'By the cancellation rule: ' ||$o$, $n$      when (q ->> 'credit_cents')::integer > 0 then 'Refund ' || app.money((q ->> 'refund_cents')::integer) || ': ' || app.money((q ->> 'refund_cents')::integer - (q ->> 'credit_cents')::integer) || ' by the cancellation rule and ' || app.money((q ->> 'credit_cents')::integer) || ' because the price went down after the guest paid.'
      else 'By the cancellation rule: ' ||$n$);

-- Commission and points count on the nights. A price that went down is in the nights already, so only the rest of a refund comes off.
select pg_temp.patch_fn('app.commission_base(uuid)'::regprocedure, $o$(select sum(amount_cents) from app.payment where booking_id = k.id and kind = 'refund'$o$, $n$(select sum(amount_cents - credit_cents) from app.payment where booking_id = k.id and kind = 'refund'$n$);
select pg_temp.patch_fn('app.rewards_on_stay()'::regprocedure, $o$(select sum(amount_cents) from app.payment where booking_id = new.id and kind = 'refund'$o$, $n$(select sum(amount_cents - credit_cents) from app.payment where booking_id = new.id and kind = 'refund'$n$);

-- ---------------------------------------------------------------- what each night cost
-- A line of the nights knows its nights ("on": each day with its weight in the line), so a night taken off is worth what it cost.
create function app.line_nights(p_lines jsonb) returns table (d date, cents numeric) language sql immutable set search_path = app, pg_temp as $$
  select x.d, sum(x.cents) from (select e.key::date as d, (l ->> 'amount_cents')::numeric * e.value::numeric / nullif(sum(e.value::numeric) over (partition by n), 0) as cents
    from jsonb_array_elements(p_lines) with ordinality z(l, n) cross join lateral jsonb_each_text(coalesce(l -> 'on', '{}'::jsonb)) e) x group by x.d $$;
-- Writes them on the lines of one price. One price for all nights, or weekday and weekend nights: read from the lines and the
-- calendar. Nights priced by rules: only with the listing, on a price made this moment. Not certain: the lines come back as they were.
create function app.night_lines(p_lines jsonb, p_in date, p_out date, l app.listing default null) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_on jsonb; v_cost jsonb; v_try integer;
begin
  for v_try in 1..2 loop
    exit when v_on is not null or v_try = 2 and l.id is null;
    with n as (select i, e ->> 'code' as code, e ->> 'label' as label, (e ->> 'amount_cents')::integer as cents, count(*) over () as many,
        case when e ->> 'code' = 'price' then p_out - p_in else substring(e ->> 'label' from '(\d+) (?:weekend )?nights? at \$')::integer end as c
        from jsonb_array_elements(p_lines) with ordinality z(e, i) where e ->> 'code' in ('price', 'nights', 'weekend_nights', 'rule_nights')),
    m as (
      select n.i, n.c, x::date as d from n join generate_series(p_in, p_out - 1, interval '1 day') x on n.many = 1 or n.many = 2 and n.code = case when coalesce(app.setting('weekend_days'), '[5,6]'::jsonb) @> to_jsonb(extract(dow from x)::integer) then 'weekend_nights' else 'nights' end where v_try = 1
      union all
      select n.i, n.c, x.night from n join app.price_nights(l, p_in, case v_try when 2 then p_out else p_in end) x on x.code = n.code and x.cents * n.c = n.cents
        cross join lateral (select ' at $' || trim(to_char(x.cents / 100.0, 'FM999999990.00')) || coalesce(', ' || x.label, '') as tail) t where right(n.label, length(t.tail)) = t.tail),
    ok as (select count(*) = p_out - p_in and count(distinct d) = p_out - p_in and bool_and(c = k) as yes from (select c, d, count(*) over (partition by i) as k from m) y)
    select jsonb_object_agg(g.i, g.nights) into v_on from (select i, jsonb_object_agg(d, 1) as nights from m group by i) g where (select yes from ok);
  end loop;
  if v_on is null then return p_lines; end if;
  select jsonb_agg(case when v_on ? n::text then e || jsonb_build_object('on', v_on -> n::text) else e end order by n) into p_lines from jsonb_array_elements(p_lines) with ordinality z(e, n);
  select coalesce(jsonb_object_agg(d, round(cents, 2)), '{}'::jsonb) into v_cost from app.line_nights(p_lines);
  -- a discount belongs to the nights in proportion to their price
  return (select jsonb_agg(case when e ->> 'code' in ('length_discount', 'lead_time', 'price_limit', 'discount') and not e ? 'on' then e || jsonb_build_object('on', v_cost) else e end order by n) from jsonb_array_elements(p_lines) with ordinality z(e, n));
end $$;
select pg_temp.patch_fn('app.price_quote(uuid,date,date,integer,integer,text)'::regprocedure, $o$'lines', v_lines, 'nights_cents'$o$, $n$'lines', app.night_lines(v_lines, p_in, p_out, l), 'nights_cents'$n$);
-- What every night of a stay costs now, all its lines together. Not sure: a price from before the nights were kept, spread evenly.
create function app.night_costs(k app.booking, q jsonb) returns table (d date, cents numeric, sure boolean) language plpgsql stable security definer set search_path = app, pg_temp as $$
declare g record; v_first date; v_all jsonb := '[]'::jsonb; v_even date[] := '{}';
begin
  -- the lines without dates are the stay as it was first booked
  select case when l ->> 'code' = 'nights_back' then (l ->> 'to')::date else (l ->> 'from')::date end into v_first from jsonb_array_elements(q -> 'lines') with ordinality z(l, n) where l ? 'from' order by n limit 1;
  v_first := coalesce(v_first, k.check_out);
  for g in select l ? 'on' as done, coalesce((l ->> 'from')::date, k.check_in) as f, coalesce((l ->> 'to')::date, v_first) as t, jsonb_agg(l order by n) as ls from jsonb_array_elements(q -> 'lines') with ordinality z(l, n)
           where not coalesce((l ->> 'tax')::boolean, false) and l ->> 'code' not in ('cleaning', 'extra', 'early_check_in', 'late_check_out') group by 1, 2, 3 loop
    if not g.done then
      g.ls := app.night_lines(g.ls, g.f, g.t);
      if exists (select from jsonb_array_elements(g.ls) e where not e ? 'on') then
        g.ls := (select jsonb_agg(e || jsonb_build_object('on', (select coalesce(jsonb_object_agg(x::date, 1), '{}'::jsonb) from generate_series(g.f, g.t - 1, interval '1 day') x))) from jsonb_array_elements(g.ls) e);
        v_even := v_even || array(select x::date from generate_series(g.f, g.t - 1, interval '1 day') x);
      end if;
    end if;
    v_all := v_all || g.ls;
  end loop;
  return query select y.d, y.cents, y.d <> all (v_even) from app.line_nights(v_all) y;
end $$;
-- Extensions from before this get their days, where the offer still holds the very lines of the ask.
update app.offer o set quote = jsonb_set(o.quote, '{lines}', (select jsonb_agg(l || coalesce((select jsonb_build_object('from', a.before ->> 'check_out', 'to', a.want_date) from app.stay_ask a
      where a.booking_id = o.booking_id and a.kind = 'extend' and a.status = 'accepted' and a.before ->> 'check_out' is not null and a.quote -> 'lines' @> jsonb_build_array(l)
        and starts_with(l ->> 'label', to_char((a.before ->> 'check_out')::date, 'Mon FMDD') || ' to ' || to_char(a.want_date, 'Mon FMDD') || ': ') limit 1), '{}'::jsonb) order by n) from jsonb_array_elements(o.quote -> 'lines') with ordinality z(l, n)))
 where o.status = 'accepted' and exists (select from app.booking k where k.id = o.booking_id and k.status in ('confirmed', 'checked_in', 'checked_out')) and exists (select from app.stay_ask a where a.booking_id = o.booking_id and a.kind = 'extend' and a.status = 'accepted' and a.amount_cents > 0);

-- ---------------------------------------------------------------- the price, line by line
-- Changes one line (its place in the list, from 0), adds one (no place) or takes one off (no line). Every other line keeps
-- its price; the taxes move by the tax on the difference alone. Agreed prices with taxes in are not taxed again.
create function app.quote_change(k app.booking, q jsonb, p_i integer, p_line jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_old jsonb := case when p_i is not null then q -> 'lines' -> p_i end; v_code text := coalesce(p_line ->> 'code', v_old ->> 'code'); v_lines jsonb; v_night boolean; v_delta integer; v_sub integer := (q ->> 'subtotal_cents')::integer;
  v_nights integer := (q ->> 'nights_cents')::integer; v_tax integer; v_move integer; v_step integer; v_city text; t app.tax_rule; x record;
begin
  v_delta := coalesce((p_line ->> 'amount_cents')::integer, 0) - coalesce((v_old ->> 'amount_cents')::integer, 0);
  v_night := v_code not in ('cleaning', 'extra', 'early_check_in', 'late_check_out');
  if p_i is not null then
    select coalesce(jsonb_agg(case when n - 1 = p_i then p_line else l end order by n), '[]'::jsonb) into v_lines from jsonb_array_elements(q -> 'lines') with ordinality z(l, n) where n - 1 <> p_i or p_line is not null;
  elsif p_line ? 'from' then v_lines := (q -> 'lines') || p_line;
  else -- before the taxes
    select coalesce(jsonb_agg(l order by coalesce((l ->> 'tax')::boolean, false) or l ? 'from', n), '[]'::jsonb) into v_lines from (select l, n from jsonb_array_elements(q -> 'lines') with ordinality z(l, n) union all select p_line, 1000000) y;
  end if;
  if v_delta <> 0 and v_code not in ('early_check_in', 'late_check_out') then
    select city_id into v_city from app.listing where id = k.listing_id;
    for t in select distinct on (r.code) r.* from app.tax_rule r where (r.city_id is null or r.city_id = v_city)
        and (exists (select from jsonb_array_elements(v_lines) l where l ->> 'code' = 'tax_' || r.code) or (v_sub = 0 and r.active and (r.max_nights is null or (q ->> 'nights')::integer <= r.max_nights)))
        order by r.code, r.active desc, r.city_id nulls last loop
      continue when t.base = 'nights' and not v_night;
      continue when p_line ? 'from' and k.check_out - k.check_in > t.max_nights;   -- those nights carried no short-stay tax
      v_move := round(v_delta::numeric * t.rate_bps / 10000.0)::integer;
      if not exists (select from jsonb_array_elements(v_lines) l where l ->> 'code' = 'tax_' || t.code) then
        v_lines := v_lines || jsonb_build_object('code', 'tax_' || t.code, 'label', t.label || ' ' || app.pct_text(t.rate_bps / 100.0) || '%', 'amount_cents', 0, 'tax', true);
      end if;
      -- more tax goes on the first line of this tax; less comes off its lines from the last one back, none below zero
      for x in select l, (n - 1)::integer as i from jsonb_array_elements(v_lines) with ordinality z(l, n) where l ->> 'code' = 'tax_' || t.code order by case when v_move > 0 then n else -n end loop
        v_step := greatest(v_move, -(x.l ->> 'amount_cents')::integer);
        v_lines := jsonb_set(v_lines, array[x.i::text, 'amount_cents'], to_jsonb((x.l ->> 'amount_cents')::integer + v_step));
        v_move := v_move - v_step;
        exit when v_move = 0;
      end loop;
    end loop;
  end if;
  if v_night then v_nights := v_nights + v_delta; end if;
  v_sub := v_sub + v_delta;
  if v_nights < 0 or v_sub < 0 then raise exception 'That is more than the price of the nights.'; end if;
  select coalesce(sum((l ->> 'amount_cents')::integer), 0)::integer into v_tax from jsonb_array_elements(v_lines) l where coalesce((l ->> 'tax')::boolean, false);
  if q ? 'company_funded_cents' then
    q := q || jsonb_build_object('company_funded_cents', least((q ->> 'company_funded_cents')::integer, (select coalesce(-sum((l ->> 'amount_cents')::integer), 0)::integer from jsonb_array_elements(v_lines) l where l ->> 'code' = 'discount')));
  end if;
  return q || jsonb_build_object('lines', v_lines, 'nights_cents', v_nights, 'subtotal_cents', v_sub, 'tax_cents', v_tax, 'total_cents', v_sub + v_tax);
end $$;

-- The nights from p_out on come off for what each of them costs now. A night already taken off costs nothing, so it is given back once.
create function app.quote_shorten(k app.booking, q jsonb, p_out date) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_back integer; v_on jsonb; v_nights integer := k.check_out - p_out;
begin
  select coalesce(round(sum(c.cents)), 0)::integer, jsonb_object_agg(c.d, round(c.cents, 2)) into v_back, v_on from app.night_costs(k, q) c where c.d >= p_out and c.d < k.check_out;
  if v_back > 0 then
    q := app.quote_change(k, q, null, jsonb_build_object('code', 'nights_back', 'label', to_char(p_out, 'Mon FMDD') || ' to ' || to_char(k.check_out, 'Mon FMDD') || ': ' || v_nights || case when v_nights = 1 then ' night' else ' nights' end || ' taken off',
      'amount_cents', -v_back, 'from', p_out, 'to', k.check_out, 'on', v_on));
  end if;
  return q || jsonb_build_object('nights', p_out - k.check_in);
end $$;

-- The price of more nights (0145), now with dates on every line. Nights that were taken off come back at the price they
-- were given back for; the others cost the place's own price. Nights already on the stay are never priced again.
create or replace function app.extension_quote(k app.booking, p_out date, p_discount integer default 0) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare q jsonb; l jsonb; b record; t record; v_lines jsonb := '[]'::jsonb; v_nights integer := 0; v_tax integer := 0; v_cents integer; v_on jsonb; v_from date := k.check_out; v_to date; v_city text;
  v_when text := to_char(k.check_out, 'Mon FMDD') || ' to ' || to_char(p_out, 'Mon FMDD');
begin
  select city_id into v_city from app.listing where id = k.listing_id;
  while v_from < p_out loop
    select (e ->> 'from')::date as f, (e ->> 'to')::date as t, -(e ->> 'amount_cents')::integer as cents, e -> 'on' as on_ into b from app.offer o, jsonb_array_elements(o.quote -> 'lines') with ordinality z(e, n)
     where o.booking_id = k.id and o.status = 'accepted' and e ->> 'code' = 'nights_back' and (e ->> 'from')::date <= v_from and (e ->> 'to')::date > v_from order by n desc limit 1;
    exit when not found;
    v_to := least(b.t, p_out);
    select coalesce(round(b.cents * sum(e.value::numeric) filter (where e.key::date >= v_from and e.key::date < v_to) / nullif(sum(e.value::numeric), 0)), 0)::integer, coalesce(jsonb_object_agg(e.key, e.value::numeric) filter (where e.key::date >= v_from and e.key::date < v_to), '{}'::jsonb) into v_cents, v_on from jsonb_each_text(b.on_) e;
    v_lines := v_lines || jsonb_build_object('code', 'nights_again', 'label', to_char(v_from, 'Mon FMDD') || ' to ' || to_char(v_to, 'Mon FMDD') || ': ' || (v_to - v_from) || case when v_to - v_from = 1 then ' night' else ' nights' end || ' put back', 'amount_cents', v_cents, 'from', v_from, 'to', v_to, 'on', v_on);
    v_nights := v_nights + v_cents; v_from := v_to;
  end loop;
  if v_from < p_out then
    q := app.price_quote(k.listing_id, v_from, p_out, k.guests, p_discount, 'Discount');
    for l in select * from jsonb_array_elements(q -> 'lines') loop
      continue when l ->> 'code' = 'cleaning' or coalesce((l ->> 'tax')::boolean, false) or (l ->> 'amount_cents')::integer = 0;
      v_lines := v_lines || (l || jsonb_build_object('label', v_when || ': ' || (l ->> 'label'), 'from', v_from, 'to', p_out));
    end loop;
    v_nights := v_nights + (q ->> 'nights_cents')::integer;
  elsif coalesce(p_discount, 0) > 0 then
    v_cents := least(p_discount, v_nights); v_nights := v_nights - v_cents;
    v_lines := v_lines || jsonb_build_object('code', 'discount', 'label', v_when || ': Discount', 'amount_cents', -v_cents, 'from', k.check_out, 'to', p_out, 'on', (select jsonb_object_agg(x.d, round(x.cents, 2)) from app.line_nights(v_lines) x));
  end if;
  for t in select * from app.tax_rule x where x.active and (x.city_id is null or x.city_id = v_city) and (x.max_nights is null or p_out - k.check_in <= x.max_nights)
      and not (x.city_id is null and exists (select from app.tax_rule y where y.active and y.city_id = v_city and y.code = x.code)) order by x.sort, x.code loop
    v_cents := round(v_nights::numeric * t.rate_bps / 10000.0)::integer; v_tax := v_tax + v_cents;
    if v_cents <> 0 then v_lines := v_lines || jsonb_build_object('code', 'tax_' || t.code, 'label', v_when || ': ' || t.label || ' ' || app.pct_text(t.rate_bps / 100.0) || '%', 'amount_cents', v_cents, 'tax', true, 'from', k.check_out, 'to', p_out); end if;
  end loop;
  return jsonb_build_object('nights', p_out - k.check_out, 'lines', v_lines, 'nights_cents', v_nights, 'subtotal_cents', v_nights, 'tax_cents', v_tax, 'total_cents', v_nights + v_tax);
end $$;

-- ---------------------------------------------------------------- a change by staff
-- What the guest is emailed: while an offer is out its new version, on a signed stay what changed since the last email, the
-- new total and what is left. Marks it told.
create function app.price_mail(k app.booking, o app.offer, p_message text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_lines jsonb; v_before integer; v_due integer := app.booking_balance_cents(k.id);
begin
  select jsonb_agg(jsonb_build_object('label', c.what, 'amount_cents', c.new_total_cents - c.old_total_cents) order by c.at), (array_agg(c.old_total_cents order by c.at))[1] into v_lines, v_before from app.price_change c where c.booking_id = k.id and c.told_at is null;
  if v_lines is null then raise exception 'The guest already has the newest price by email.'; end if;
  update app.price_change set told_at = now() where booking_id = k.id and told_at is null;
  if o.status = 'sent' then
    return app.booking_mail(k) || jsonb_build_object('mail', 'stay_offer_sent', 'offer_id', o.id, 'offer_token', o.token, 'expires_at', o.expires_at, 'message', o.message, 'lines', o.quote -> 'lines', 'deposit', app.money(o.deposit_cents));
  end if;
  return app.booking_mail(k) || jsonb_build_object('mail', 'stay_price_changed', 'offer_token', case when v_due > 0 then o.token end, 'message', nullif(btrim(p_message), ''),
    'amount', case when v_due > 0 then app.money(v_due) end, 'credit', case when k.price_credit_cents > 0 then app.money(k.price_credit_cents) end,
    'lines', v_lines || jsonb_build_array(jsonb_build_object('label', 'Total before', 'amount_cents', v_before)));
end $$;

create function app.d_price_change(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; o app.offer; a app.stay_ask; q jsonb; l jsonb; x jsonb; r jsonb; v_op text := p ->> 'op'; v_tell boolean := coalesce(nullif(p ->> 'tell', '')::boolean, true); v_today date := (now() at time zone 'America/Toronto')::date;
  v_i integer; v_cents integer; v_label text := left(nullif(btrim(p ->> 'label'), ''), 80); v_in date; v_out date; v_old integer; v_old_out date; v_what text; v_nights text; v_max integer;
begin
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;
  if k.source = 'owner' then raise exception 'This is the owner''s own stay. It has no price.'; end if;
  if k.status in ('requested', 'needs_info', 'offered') then perform app.need_role('guest_support', 'sales');
  elsif k.status in ('accepted', 'confirmed', 'checked_in', 'checked_out') then perform app.need_role('guest_support');
  else raise exception 'A stay that is % keeps its price.', replace(k.status, '_', ' '); end if;
  if v_op is null or v_op not in ('add', 'amount', 'remove', 'dates') then raise exception 'Pick what changes.'; end if;
  begin v_cents := round(nullif(p ->> 'amount', '')::numeric * 100)::integer; exception when others then raise exception 'Type the amount in dollars.'; end;
  begin v_in := coalesce(nullif(p ->> 'check_in', '')::date, k.check_in); v_out := coalesce(nullif(p ->> 'check_out', '')::date, k.check_out); exception when others then raise exception 'Pick the days again.'; end;
  perform set_config('app.quiet', case when v_tell then '' else 'on' end, true);   -- the owner's notice about the nights waits with the guest's
  if v_op = 'dates' then
    if v_in = k.check_in and v_out = k.check_out then raise exception 'These are the dates of the stay already.'; end if;
    if v_out <= v_in or v_out - v_in > 366 then raise exception 'The check-out day is after the check-in day, 366 nights at most.'; end if;
    if k.status in ('requested', 'needs_info', 'offered') then
      if v_in < v_today then raise exception 'The check-in day has passed. Pick a later one.'; end if;
      if exists (select from jsonb_array_elements(app.date_conflicts(k.listing_id, v_in, v_out, k.id)) e where e ->> 'kind' = 'block' or e ->> 'status' in ('confirmed', 'checked_in')) then raise exception 'Another stay or a block has some of those nights.'; end if;
    end if;
  end if;

  if k.status in ('requested', 'needs_info') then
    if v_op <> 'dates' then raise exception 'There is no offer yet. Send the offer with the price you want.'; end if;
    update app.booking set check_in = v_in, check_out = v_out, estimate_cents = (app.price_quote(k.listing_id, v_in, v_out, k.guests) ->> 'total_cents')::integer where id = k.id returning * into k;
    perform app.activity_add('changed', 'booking', k.id::text, k.number || ': the dates are now ' || to_char(k.check_in, 'Mon FMDD') || ' to ' || to_char(k.check_out, 'Mon FMDD, YYYY'), '/staff/requests/' || k.id, app.me());
    perform app.live_bump(array['requests', 'calendar']);
    return jsonb_build_object('id', k.id, 'told', false);
  end if;

  select * into o from app.offer where booking_id = k.id and status = case when k.status = 'offered' then 'sent' else 'accepted' end order by accepted_at desc nulls last limit 1 for update;
  if not found then raise exception 'There is no offer on this stay to change.'; end if;
  if o.status = 'sent' and o.expires_at < now() then raise exception 'This offer has ended. Send a new one.'; end if;
  q := o.quote; v_old := o.total_cents; v_old_out := k.check_out;

  if v_op = 'add' then
    if v_label is null then raise exception 'Say what it is for. The guest reads it.'; end if;
    if v_cents is null or v_cents <= 0 then raise exception 'Type an amount above zero.'; end if;
    if coalesce(nullif(p ->> 'less', '')::boolean, false) then l := jsonb_build_object('code', 'discount', 'label', v_label, 'amount_cents', -v_cents, 'on', (select coalesce(jsonb_object_agg(c.d, round(c.cents, 2)), '{}'::jsonb) from app.night_costs(k, q) c where c.cents > 0)); else l := jsonb_build_object('code', 'extra', 'label', v_label, 'amount_cents', v_cents); end if;
    q := app.quote_change(k, q, null, l); v_what := v_label;
  elsif v_op in ('amount', 'remove') then
    -- its place and its amount as the page showed them ('0:30000'): the page may be older than the price
    if p ->> 'line' ~ '^\d{1,3}:-?\d+$' then v_i := split_part(p ->> 'line', ':', 1)::integer; l := q -> 'lines' -> v_i; end if;
    if l is null or l ->> 'amount_cents' <> split_part(p ->> 'line', ':', 2) then raise exception 'The price was changed meanwhile. Look at it again, then make your change.'; end if;
    if coalesce((l ->> 'tax')::boolean, false) then raise exception 'Taxes follow the price by themselves.'; end if;
    if l ->> 'code' in ('nights_back', 'nights_again') then raise exception 'Change the check-out day instead.'; end if;
    if v_op = 'remove' then
      if l ->> 'code' not in ('extra', 'discount', 'cleaning', 'length_discount', 'lead_time', 'price_limit', 'early_check_in', 'late_check_out') then raise exception 'Nights are taken off with the check-out day.'; end if;
      q := app.quote_change(k, q, v_i, null); v_what := (l ->> 'label') || ', taken off';
    else
      if v_cents is null or v_cents < 0 then raise exception 'Type the new amount, zero or more.'; end if;
      q := app.quote_change(k, q, v_i, l || jsonb_build_object('amount_cents', case when (l ->> 'amount_cents')::integer < 0 then -v_cents else v_cents end)); v_what := l ->> 'label';
    end if;
  elsif o.status = 'sent' then
    -- nothing is agreed yet: the nights are priced again, the discount and the added lines stay
    update app.booking set check_in = v_in, check_out = v_out where id = k.id returning * into k;
    x := q;
    q := app.price_quote(k.listing_id, v_in, v_out, k.guests, (select coalesce(-sum((e ->> 'amount_cents')::integer), 0)::integer from jsonb_array_elements(x -> 'lines') e where e ->> 'code' = 'discount'),
      (select string_agg(e ->> 'label', ', ') from jsonb_array_elements(x -> 'lines') e where e ->> 'code' = 'discount'));
    if x ? 'company_funded_cents' then q := q || jsonb_build_object('company_funded_cents', least((x ->> 'company_funded_cents')::integer, (select coalesce(-sum((e ->> 'amount_cents')::integer), 0)::integer from jsonb_array_elements(q -> 'lines') e where e ->> 'code' = 'discount'))); end if;
    for l in select e from jsonb_array_elements(x -> 'lines') e where e ->> 'code' = 'extra' loop q := app.quote_change(k, q, null, l); end loop;
    v_what := 'Dates ' || to_char(v_in, 'Mon FMDD') || ' to ' || to_char(v_out, 'Mon FMDD, YYYY');
  else
    if v_in <> k.check_in then raise exception 'A signed stay keeps its check-in day. For another day, cancel it and make a new request.'; end if;
    if k.status = 'checked_out' then raise exception 'The guest has checked out. Change a line, or refund on the stay.'; end if;
    -- a price already given for other nights would count them twice
    update app.todo t set done_at = now() where t.done_at is null and exists (select from app.stay_ask y where y.booking_id = k.id and y.kind = 'extend' and y.status in ('asked', 'approved') and t.ref = 'stayask:' || y.id);
    update app.stay_ask set status = 'declined', staff_note = 'Your check-out day was changed since. Ask again at any time.', decided_by = app.me(), decided_at = now() where booking_id = k.id and kind = 'extend' and status in ('asked', 'approved');
    if v_out > k.check_out then
      if k.status = 'accepted' then raise exception 'The guest pays first. Add the nights once the stay is confirmed.'; end if;
      if not app.nights_free(k.listing_id, k.check_out, v_out, k.id) then raise exception 'Another stay or a block has some of those nights.'; end if;
      x := app.extension_quote(k, v_out);
      insert into app.stay_ask (booking_id, kind, want_date, quote, amount_cents, status, decided_by, decided_at) values (k.id, 'extend', v_out, x, (x ->> 'total_cents')::integer, 'approved', app.me(), now()) returning * into a;
      o := app.stay_ask_apply(a.id); q := o.quote; v_nights := 'extended';
    else
      if v_out < v_today then raise exception 'That day has passed. Pick today or later.'; end if;
      if exists (select from app.night_costs(k, q) c where c.d >= v_out and c.d < k.check_out and not c.sure) then
        perform app.todo_open('price_check', 'Check what the nights cost on ' || k.number, 'This price was made before Boook kept the price of each night, so the nights went off at the average. Check the amount before money goes back. Change a line on the stay if it is not right.', 'finance', '/staff/requests/' || k.id, 'nightcheck:' || k.id || ':' || v_out, 1, current_date); end if;
      q := app.quote_shorten(k, q, v_out); v_nights := 'shorter';
      update app.booking set check_out = v_out where id = k.id;
      delete from app.booking_moment where booking_id = k.id and moment in ('check_out_due', 'late_check_out', 'late_check_out_fee');
      -- short enough now for a tax it was too long for: a person decides
      select max(t.max_nights) into v_max from app.tax_rule t join app.listing g on g.id = k.listing_id where t.active and (t.city_id is null or t.city_id = g.city_id) and v_old_out - k.check_in > t.max_nights and v_out - k.check_in <= t.max_nights;
      if v_max is not null then perform app.todo_open('tax_check', 'Check the short-stay tax on ' || k.number, 'The stay is now ' || (v_out - k.check_in) || ' nights. Stays up to ' || v_max || ' nights pay a tax this one was too long for. Ask the accountant if it is owed.', 'finance', '/staff/requests/' || k.id, 'taxcheck:' || k.id || ':' || v_out, 2, current_date); end if;
    end if;
    update app.turnover set due_at = app.turnover_due(k.listing_id, v_out, k.id) where booking_id = k.id and status = 'open';
    v_what := 'Check-out ' || to_char(v_out, 'Mon FMDD, YYYY');
  end if;
  if (q ->> 'total_cents')::integer = v_old and v_op <> 'dates' then raise exception 'That is the price already.'; end if;

  if o.status = 'sent' then
    update app.offer set status = 'superseded' where id = o.id;
    insert into app.offer (booking_id, quote, total_cents, deposit_cents, message, expires_at, sent_by)
    values (k.id, q, (q ->> 'total_cents')::integer, o.deposit_cents, coalesce(nullif(btrim(p ->> 'message'), ''), o.message), greatest(o.expires_at, now() + make_interval(hours => coalesce((app.setting('offer_valid_hours'))::integer, 48))), app.me()) returning * into o;
    update app.booking set total_cents = o.total_cents, estimate_cents = o.total_cents where id = k.id returning * into k;
  else
    -- the reminders of an open balance count from now
    update app.todo t set done_at = now() where t.done_at is null and t.ref like 'balance:' || o.id || ':%';
    update app.offer set quote = q, total_cents = (q ->> 'total_cents')::integer, accepted_at = now() where id = o.id returning * into o;
    update app.booking set total_cents = o.total_cents where id = k.id returning * into k;
    if app.booking_balance_cents(k.id) = 0 then update app.todo set done_at = now() where done_at is null and ref = 'payrem:' || k.id; end if;
    if v_nights = 'shorter' then perform app.owner_notice_stay(k.id, 'shorter'); end if;
    if exists (select from app.owner_statement s, jsonb_array_elements(s.lines) e where s.status = 'sent' and e ->> 'booking_id' = k.id::text) then
      perform app.todo_open('statement', 'The price of ' || k.number || ' changed after the owner''s statement', 'The statement with this stay is already sent. Put the difference in the owner''s next payout.', 'finance', '/staff/statements', 'priceowner:' || k.id || ':' || extract(epoch from now())::bigint, 2, current_date);
    end if;
  end if;
  insert into app.price_change (booking_id, what, old_total_cents, new_total_cents, nights, by_staff) values (k.id, left(v_what, 300), v_old, o.total_cents, v_nights, app.me());
  perform app.activity_add('changed', 'booking', k.id::text, k.number || ': ' || v_what || '. The total is ' || app.money(o.total_cents) || ', it was ' || app.money(v_old) || case when v_tell then '' else ' (the guest was not emailed)' end, '/staff/requests/' || k.id, app.me());
  -- enough is paid already, or nothing is owed any more: the stay is confirmed
  if k.status = 'accepted' then r := app.booking_settle(k.id); select * into k from app.booking where id = k.id; end if;
  perform app.live_bump(array['requests', 'calendar', 'money']);
  return case when v_tell then app.price_mail(k, o, p ->> 'message') else '{}'::jsonb end || jsonb_build_object('id', k.id, 'told', v_tell, 'confirmed', coalesce((r ->> 'confirmed')::boolean, false),
    -- card forms that still ask for another amount
    'replaced', (select coalesce(jsonb_agg(y.provider_ref), '[]'::jsonb) from app.payment y where y.booking_id = k.id and y.kind = 'stay' and y.status = 'pending' and y.provider = 'airwallex' and y.provider_ref is not null and y.amount_cents <> app.booking_balance_cents(k.id)));
end $$;
-- The email about a change that was saved without one.
create function app.d_price_tell(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; o app.offer; v_nights text; v_confirmed boolean;
begin
  perform app.need_role('guest_support', 'sales');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  select * into o from app.offer where booking_id = k.id and (status = 'accepted' or status = 'sent' and expires_at > now()) order by sent_at desc limit 1 for update;
  if o.id is null or k.status not in ('offered', 'accepted', 'confirmed', 'checked_in', 'checked_out') then raise exception 'There is no open price to send.'; end if;
  select c.nights into v_nights from app.price_change c where c.booking_id = k.id and c.told_at is null and c.nights is not null order by c.at desc limit 1;
  if v_nights is not null then perform app.owner_notice_stay(k.id, v_nights); end if;
  if o.status = 'accepted' and app.booking_balance_cents(k.id) > 0 then update app.offer set accepted_at = now() where id = o.id; end if;
  perform app.activity_add('sent', 'booking', k.id::text, k.number || ': the guest was emailed the new price', '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests']);
  -- the change confirmed the stay and that email waited too
  v_confirmed := k.status = 'confirmed' and exists (select from app.price_change c where c.booking_id = k.id and c.told_at is null and c.at = k.paid_at);
  return app.price_mail(k, o, p ->> 'message') || jsonb_build_object('id', k.id, 'told', true, 'confirmed', v_confirmed);
end $$;
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$  if l.owner_id is null or k.source = 'owner' then return; end if;$o$, $n$  if l.owner_id is null or k.source = 'owner' or (p_what in ('extended', 'shorter') and current_setting('app.quiet', true) = 'on') then return; end if;$n$);
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$    when 'completed' then$o$, $n$    when 'shorter' then v_code := 'owner_stay_changed'; v_title := 'A stay at ' || l.title || ' is shorter';
      v_body := 'The guests now leave on ' || to_char(k.check_out, 'Mon FMDD') || ' and the nights after are free again. Your share is about ' || app.money((s ->> 'owner_cents')::integer) || '.';
    when 'completed' then$n$);
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$case when p_what = 'extended' then ':' || k.check_out else '' end$o$, $n$case when p_what in ('extended', 'shorter') then ':' || k.check_out || ':' || extract(epoch from now())::bigint else '' end$n$);
-- No reminder names an amount the guest was not told about, or may not owe (app.owed_cents).
select pg_temp.patch_fn('app.balance_reminders()'::regprocedure, $o$    if v_send then v_mails$o$, $n$    if v_send and app.owed_cents(k) > 0 and not exists (select from app.price_change c where c.booking_id = k.id and c.told_at is null) then v_mails$n$);
select pg_temp.patch_fn('app.balance_reminders()'::regprocedure, $o$'The guest was reminded and has not paid. Call them.'$o$, $n$'It is still open. See on the stay what the guest was told, and record a payment that came another way. Then call them.'$n$);
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$where b.status = 'accepted' and b.paid_at is null and b.signed_at is not null$o$, $n$where b.status = 'accepted' and b.paid_at is null and b.signed_at is not null
           and app.stay_shut(b) is null and not exists (select from app.price_change c where c.booking_id = b.id and c.told_at is null)$n$);
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$  for o in select x.id, x.booking_id, x.token, x.expires_at from app.offer x join app.booking b on b.id = x.booking_id where$o$,
  $n$  for o in select x.id, x.booking_id, x.token, x.expires_at from app.offer x join app.booking b on b.id = x.booking_id where not exists (select from app.price_change c where c.booking_id = b.id and c.told_at is null) and$n$);
-- a new offer that is sent, and a signature, tell the guest the price
select pg_temp.patch_fn('app.offer_make(uuid,uuid,integer,text,text,integer)'::regprocedure, $o$  update app.booking set status = 'offered',$o$, $n$  update app.price_change set told_at = now() where booking_id = k.id and told_at is null;
  update app.booking set status = 'offered',$n$);
select pg_temp.patch_fn('app.offer_sign(text,text,boolean,text,text)'::regprocedure, $o$  update app.booking set status = 'accepted', signed_at = now()$o$, $n$  update app.price_change set told_at = now() where booking_id = k.id and told_at is null;
  update app.booking set status = 'accepted', signed_at = now()$n$);
select pg_temp.patch_fn('app.d_sign_paper(jsonb)'::regprocedure, $o$  update app.booking set status = 'accepted', signed_at = now()$o$, $n$  update app.price_change set told_at = now() where booking_id = k.id and told_at is null;
  update app.booking set status = 'accepted', signed_at = now()$n$);
-- a quiet change that is taken back never was: nothing is left to send, and no notice names it
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$ b jsonb;
begin$o$, $n$ b jsonb; v_quiet boolean := false;
begin$n$);
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$    update app.stay_ask set status = 'undone'$o$, $n$    delete from app.price_change where booking_id = k.id and told_at is null and at = a.accepted_at;
    v_quiet := found;
    update app.stay_ask set status = 'undone'$n$);
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$  perform app.notice_add(k.customer_id, null, 'stay_ask_answer', v_title, v_body, '/account/stays/' || k.number || '#change', k.check_out - (now() at time zone 'America/Toronto')::date <= 1, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number))), 'stay_ask_answer:' || a.id || ':' || (p ->> 'action'));$o$,
  $n$  if not v_quiet then perform app.notice_add(k.customer_id, null, 'stay_ask_answer', v_title, v_body, '/account/stays/' || k.number || '#change', k.check_out - (now() at time zone 'America/Toronto')::date <= 1, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number))), 'stay_ask_answer:' || a.id || ':' || (p ->> 'action')); end if;$n$);
-- "take the change back" puts the old price back whole, so not after another change
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$ and x.accepted_at > a.accepted_at) then raise$o$, $n$ and x.accepted_at > a.accepted_at) or exists (select from app.price_change c where c.booking_id = k.id and c.at > a.accepted_at) then raise$n$);
select pg_temp.patch_fn('app.s_stay_asks(jsonb)'::regprocedure, $o$'can_undo', a.status = 'accepted'$o$, $n$'can_undo', a.status = 'accepted' and not exists (select from app.price_change c where c.booking_id = k.id and c.at > a.accepted_at)$n$);
select pg_temp.patch_fn('app.s_stay(jsonb)'::regprocedure, $o$'cancel', app.cancel_quote(k.id),$o$, $n$'cancel', app.cancel_quote(k.id), 'balance_cents', app.booking_balance_cents(k.id), 'price_credit_cents', k.price_credit_cents,
    'price_changes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'what', c.what, 'old_total_cents', c.old_total_cents, 'new_total_cents', c.new_total_cents, 'at', c.at, 'told', c.told_at is not null, 'by', (select name from app.staff where id = c.by_staff)) order by c.at desc), '[]'::jsonb) from app.price_change c where c.booking_id = k.id),$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_do:stay_ask' then return app.d_stay_ask(p);$o$, $n$    when 'staff_do:stay_ask' then return app.d_stay_ask(p);
    when 'staff_do:price_change' then return app.d_price_change(p);
    when 'staff_do:price_tell' then return app.d_price_tell(p);$n$);

-- ---------------------------------------------------------------- a claim, settled one way
create function app.claim_settle(p_claim uuid, p_out text, p_cents integer, p_ref text, p_note text, p_payment uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.stay_claim; k app.booking; l app.listing; v_was text;
begin
  select * into c from app.stay_claim where id = p_claim for update;
  select * into k from app.booking where id = c.booking_id;
  select * into l from app.listing where id = k.listing_id;
  v_was := c.status;
  update app.stay_claim set status = p_out, paid_cents = case when p_out = 'paid' then p_cents end, paid_ref = left(p_ref, 120), note = left(coalesce(p_note, case when p_payment is not null then note end), 500), settled_by = app.me(), settled_at = now() where id = c.id;
  if p_out = 'paid' then
    insert into app.stay_charge (booking_id, kind, amount_cents, reason, status, created_by, decided_by, decided_at, decision_note, payment_id, collected_cents)
    values (k.id, 'damage', p_cents, left('Damage claim: ' || c.reason, 500), 'captured', c.created_by, app.me(), now(), left('Paid: ' || p_ref, 500), p_payment, case when p_payment is null then 0 else p_cents end);
    if l.owner_id is not null and coalesce((app.setting('owner_damage_to_owner'))::boolean, true) and exists (select from app.owner_statement x, jsonb_array_elements(x.lines) e where x.status = 'sent' and e ->> 'booking_id' = k.id::text) then
      perform app.todo_open('claim', 'Pass ' || app.money(p_cents) || ' of damage paid on ' || k.number || ' to the owner', 'The stay is on a statement already sent. Add it to the owner''s next payout.', 'finance', '/staff/statements', 'claimowner:' || c.id, 2, current_date);
    end if;
  end if;
  if v_was <> 'draft' then
    perform app.notice_add(k.customer_id, null, 'damage_claim_settled', case p_out when 'paid' then 'Thank you: the damage claim is paid' when 'withdrawn' then 'We withdrew the damage claim' else 'The damage claim is closed' end,
      case p_out when 'paid' then 'We received ' || app.money(p_cents) || ' for the damage claim on your stay at ' || l.title || '. Nothing more is owed for it.'
        when 'withdrawn' then 'We looked again at the damage claim on your stay at ' || l.title || ' and withdrew it. You owe nothing for it.'
        else 'The damage claim on your stay at ' || l.title || ' is closed. You owe nothing more for it.' end,
      '/account/stays/' || k.number || '#claims', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Place', l.title))), 'claimdone:' || c.id);
  end if;
  update app.todo set done_at = now() where ref = 'claim:' || c.id and done_at is null;
  perform app.activity_add(p_out, 'booking', k.id::text, 'Damage claim on ' || k.number || ': ' || replace(p_out, '_', ' '), '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
end $$;
create or replace function app.d_claim_settle(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.stay_claim; v_out text := p ->> 'outcome'; v_cents integer := round(nullif(p ->> 'amount', '')::numeric * 100)::integer; v_ref text := nullif(trim(p ->> 'reference'), '');
  v_admin boolean := current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true';
begin
  perform app.need_role('finance');
  if v_out not in ('paid', 'written_off', 'withdrawn') then raise exception 'Pick paid, written off or withdrawn.'; end if;
  perform from app.booking where id = (select booking_id from app.stay_claim where id = (p ->> 'id')::uuid) for update;   -- the stay before its claim, as a card payment does
  select * into c from app.stay_claim where id = (p ->> 'id')::uuid for update;
  if not found or c.status not in ('draft', 'sent', 'disputed') then raise exception 'That claim is settled already.'; end if;
  if v_out = 'written_off' and not v_admin then raise exception 'Only an Admin writes off a claim.'; end if;
  if v_out = 'paid' then
    v_cents := coalesce(v_cents, c.amount_cents);
    if v_cents <= 0 or v_cents > c.amount_cents then raise exception 'The amount paid is between $0.01 and the claim.'; end if;
    if v_ref is null then raise exception 'Give the payment reference (the card receipt or the e-Transfer number).'; end if;
  end if;
  perform app.claim_settle(c.id, v_out, v_cents, v_ref, nullif(trim(p ->> 'note'), ''), null);
  return jsonb_build_object('id', c.id, 'status', v_out);
end $$;
select pg_temp.patch_fn('app.d_claim_send(jsonb)'::regprocedure, $o$Open your stay to answer: you can accept it or tell us why you disagree. To pay, reply to this email or call us, and Finance takes the payment by card or e-Transfer.$o$, $n$Open your stay to pay it, or to tell us why you disagree.$n$);

-- The guest pays a claim by card: the database's amount, one open payment at a time, asked again each time its page opens.
create function app.account_claim_pay(p_session text, p_claim uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.stay_claim; k app.booking; y app.payment;
begin
  perform from app.booking where id = (select booking_id from app.stay_claim where id = p_claim) and customer_id = app.account_who(p_session) for update;
  select c2.* into c from app.stay_claim c2 join app.booking b on b.id = c2.booking_id where c2.id = p_claim and c2.status <> 'draft' and b.customer_id = app.account_who(p_session) for update of c2;
  if not found then raise exception 'That claim is not in your account.' using errcode = '42501'; end if;
  select * into k from app.booking where id = c.booking_id;
  if c.status <> 'sent' then return app.booking_mail(k) || jsonb_build_object('paid', c.status = 'paid', 'open', false); end if;
  if not coalesce((app.setting('payments_enabled'))::boolean, false) then raise exception 'Card payment is not open yet. We will email you how to pay.'; end if;
  select * into y from app.payment where claim_id = c.id and status = 'pending' and amount_cents = c.amount_cents order by created_at desc limit 1;
  if not found then insert into app.payment (booking_id, kind, method, amount_cents, claim_id, note) values (k.id, 'extra', 'card', c.amount_cents, c.id, 'Damage claim') returning * into y; end if;
  return app.booking_mail(k) || jsonb_build_object('paid', false, 'open', true, 'payment_id', y.id, 'amount_cents', y.amount_cents);
end $$;
create function app.claim_paid(p_payment uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare y app.payment; c app.stay_claim; k app.booking;
begin
  select * into y from app.payment where id = p_payment;
  select * into c from app.stay_claim where id = y.claim_id for update;
  if c.status in ('sent', 'disputed') then
    perform app.claim_settle(c.id, 'paid', y.amount_cents, 'Card payment on the site', null, y.id);
  else
    select * into k from app.booking where id = y.booking_id;
    perform app.todo_open('refund', 'A claim on ' || k.number || ' was paid after it was settled', app.money(y.amount_cents) || ' arrived for a claim that is ' || replace(c.status, '_', ' ') || '. Refund it.', 'finance', '/staff/requests/' || k.id, 'claimtwice:' || y.id, 1, current_date);
  end if;
end $$;
-- the stay is locked first, so a price that changes at the same moment is read before or after, never between
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure, $o$order by created_at limit 1 for update;$o$, $n$order by created_at limit 1;$n$);
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure, $o$  select * into k from app.booking where id = y.booking_id;
$o$, $n$  select * into k from app.booking where id = y.booking_id for update;
  select * into y from app.payment where id = y.id for update;
$n$);
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure, $o$    if y.kind = 'stay' and (select sum(amount_cents) from app.payment where booking_id = k.id and kind = 'stay' and status = 'succeeded') > coalesce(k.total_cents, k.estimate_cents) then$o$,
  $n$    if y.claim_id is not null then perform app.claim_paid(y.id); return jsonb_build_object('seen', false, 'matched', true, 'claim', true); end if;
    if y.kind = 'stay' and app.stay_paid_cents(k.id) - k.price_credit_cents > coalesce(k.total_cents, k.estimate_cents) then$n$);
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure, $o$'payfail:' || y.id);$o$, $n$'payfail:' || y.id);
    if y.claim_id is not null then return jsonb_build_object('seen', false, 'matched', true, 'claim', true); end if;$n$);

-- ---------------------------------------------------------------- everything open, in one list
-- The rest of a stay that was agreed, and each damage claim sent. Only the guest it belongs to; one stay with p_number.
create function app.account_owed(p_session text, p_number text default null) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with me as (select k.*, l.title from app.booking k join app.listing l on l.id = k.listing_id where k.customer_id = app.account_who(p_session) and (p_number is null or k.number = p_number)),
  due as (
    select 'stay:' || k.number as key, 'stay' as kind, k.number, k.title as listing, app.owed_cents(b) as cents, app.stay_paid_cents(k.id) <= 0 as first, o.token as offer_token, null::uuid as claim_id,
      -- the first payment confirms the stay; what a change left is due by check-in, or the day it came when that is later
      case when app.stay_paid_cents(k.id) > 0 then greatest(k.check_in, (o.accepted_at at time zone 'America/Toronto')::date) end as due_on
    from me k join app.booking b on b.id = k.id join lateral (select * from app.offer x where x.booking_id = k.id and x.status = 'accepted' order by x.accepted_at desc nulls last limit 1) o on true where app.owed_cents(b) > 0
    union all
    select 'claim:' || c.id, 'claim', k.number, k.title, c.amount_cents, false, null, c.id, (c.sent_at at time zone 'America/Toronto')::date + coalesce(app.setting_int('claim_reply_days'), 0)
    from me k join app.stay_claim c on c.booking_id = k.id and c.status = 'sent')
  select coalesce(jsonb_agg(to_jsonb(d) || jsonb_build_object('overdue', coalesce(d.due_on < (now() at time zone 'America/Toronto')::date, false)) order by d.due_on nulls first, d.number, d.key), '[]'::jsonb) from due d $$;

-- A stay is not closed while money is open on it: a closed stay cannot be paid.
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$b.checked_out_at < now() - interval '3 days'
    and$o$, $n$b.checked_out_at < now() - interval '3 days' and app.booking_balance_cents(b.id) = 0
    and$n$);
select pg_temp.patch_fn('app.d_booking_status(jsonb)'::regprocedure, $o$  if v_to = 'needs_info' and v_reply$o$, $n$  if v_to = 'completed' and app.booking_balance_cents(k.id) > 0 then raise exception '% is still to pay on this stay. Collect it, or take it off the price first.', app.money(app.booking_balance_cents(k.id)); end if;
  if v_to = 'needs_info' and v_reply$n$);

-- ---------------------------------------------------------------- from the offer to paid, with no dead end
select pg_temp.patch_fn('app.offer_sign(text,text,boolean,text,text)'::regprocedure, $o$  if not coalesce(p_agree, false) then$o$, $n$  if app.stay_shut(k) is not null then raise exception '% Pick other dates and ask again.', app.stay_shut(k); end if;
  if not coalesce(p_agree, false) then$n$);
select pg_temp.patch_fn('app.offer_sign(text,text,boolean,text,text)'::regprocedure, $o$'This offer is no longer open. Write to us and we will send a new one.'$o$, $n$'This offer is no longer open. Look at the newest one on this page.'$n$);
select pg_temp.patch_fn('app.offer_sign(text,text,boolean,text,text)'::regprocedure, $o$'This offer has ended. Write to us and we will send a new one.'$o$, $n$'This offer has ended. Ask for a new one on this page.'$n$);
select pg_temp.patch_fn('app.payment_start(text)'::regprocedure, $o$  if not coalesce((app.setting('payments_enabled'))::boolean, false) then raise$o$,
  $n$  v_due := app.booking_balance_cents(k.id);
  -- nothing is owed: the stay goes on without a payment
  if v_due <= 0 then return app.booking_settle(k.id) || jsonb_build_object('paid', true, 'number', k.number, 'booking_token', k.token); end if;
  if app.stay_shut(k) is not null then raise exception '% Nothing was charged. Write to us and we find you another place or other dates.', app.stay_shut(k); end if;
  if not coalesce((app.setting('payments_enabled'))::boolean, false) then raise$n$);
select pg_temp.patch_fn('app.payment_start(text)'::regprocedure, $o$  v_due := app.booking_balance_cents(k.id);
  if v_due <= 0 then return jsonb_build_object('paid', true, 'number', k.number, 'booking_token', k.token); end if;
$o$, '');
-- the card forms of an amount that is not owed any more: the site closes them before it opens the new one
select pg_temp.patch_fn('app.payment_start(text)'::regprocedure, $o$'provider_ref', y.provider_ref,$o$, $n$'provider_ref', y.provider_ref,
    'replaced', (select coalesce(jsonb_agg(z.provider_ref order by z.created_at desc), '[]'::jsonb) from app.payment z where z.booking_id = k.id and z.kind = 'stay' and z.status = 'pending' and z.provider = 'airwallex' and z.provider_ref is not null and z.id <> y.id),$n$);

-- An old link shows what became of its offer: replaced (and where the open one is), taken back or ended.
select pg_temp.patch_fn('app.offer_view(text)'::regprocedure, $o$o.status in ('sent', 'accepted', 'expired')$o$, $n$o.status in ('sent', 'accepted', 'expired', 'superseded', 'withdrawn')$n$);
select pg_temp.patch_fn('app.offer_view(text)'::regprocedure, $o$'quote', o.quote, 'total_cents'$o$, $n$'next_token', case when o.status not in ('sent', 'accepted') then (select n.token from app.offer n where n.booking_id = k.id and n.status in ('sent', 'accepted') order by n.sent_at desc limit 1) end,
    'shut', app.stay_shut(k), 'credit_cents', k.price_credit_cents, 'asked_again', exists (select from app.todo t join app.offer n on t.ref = 'offeragain:' || n.id where n.booking_id = k.id and t.done_at is null),
    'can_ask_again', k.signed_at is null and k.check_in >= (now() at time zone 'America/Toronto')::date and app.stay_shut(k) is null and (k.status in ('requested', 'needs_info', 'offered') or k.status = 'cancelled' and k.cancel_reason = 'The offer ended with no answer'),
    'quote', o.quote, 'total_cents'$n$);
select pg_temp.patch_fn('app.offer_view(text)'::regprocedure, $o$then app.booking_balance_cents(k.id) else o.total_cents end, 'paid', k.paid_at is not null,$o$, $n$then app.owed_cents(k) else o.total_cents end, 'paid', k.paid_at is not null or k.status in ('confirmed', 'checked_in', 'checked_out', 'completed'),$n$);
create function app.offer_ask_again(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.offer; k app.booking;
begin
  select * into o from app.offer where token = p_token and length(p_token) >= 32;
  if not found then raise exception 'That offer was not found.'; end if;
  select * into k from app.booking where id = o.booking_id for update;
  if exists (select from app.offer x where x.booking_id = k.id and (x.status = 'accepted' or x.status = 'sent' and x.expires_at > now())) then return jsonb_build_object('open', true); end if;
  if not (app.offer_view(p_token) ->> 'can_ask_again')::boolean then raise exception '% Pick other dates and ask again.', coalesce(app.stay_shut(k), 'This request is closed.'); end if;
  if not app.rate_check('offeragain:' || k.id, 5, '1 day') then raise exception 'We have your request. A new offer comes by email.'; end if;
  update app.booking set status = 'requested', cancelled_at = null, cancel_reason = null where id = k.id and status in ('cancelled', 'offered');
  insert into app.todo (kind, title, detail, role, url, ref, priority, due, source)
  values ('offer_ended', k.number || ': the guest asks for a new offer', 'Their offer ended or was taken back. Send a new one on the request.', 'guest_support', '/staff/requests/' || k.id, 'offeragain:' || o.id, 1, current_date, 'system')
  on conflict (ref) do update set done_at = null, due = excluded.due;
  perform app.alert_raise('stay_request_new', 'The guest of ' || k.number || ' asks for a new offer', 'Send it on the request.', '/staff/requests/' || k.id, 'offeragain:' || o.id);
  perform app.activity_add('asked', 'booking', k.id::text, k.number || ': the guest asked for a new offer', '/staff/requests/' || k.id, null);
  perform app.live_bump(array['requests', 'todos']);
  return jsonb_build_object('open', false);
end $$;
-- a request the guest woke up stays open until staff answer it
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$where b.status = 'requested' and exists (select from app.offer x where x.booking_id = b.id and x.status = 'expired')$o$,
  $n$where b.status = 'requested' and exists (select from app.offer x where x.booking_id = b.id and x.status = 'expired')
           and not exists (select from app.todo t join app.offer n on t.ref = 'offeragain:' || n.id where n.booking_id = b.id and t.done_at is null)$n$);
select pg_temp.patch_fn('app.offer_make(uuid,uuid,integer,text,text,integer)'::regprocedure, $o$  update app.offer set status = 'superseded' where booking_id = k.id and status = 'sent';$o$,
  $n$  update app.offer set status = 'superseded' where booking_id = k.id and status = 'sent';
  update app.todo t set done_at = now() where t.done_at is null and exists (select from app.offer n where n.booking_id = k.id and t.ref in ('offeragain:' || n.id, 'offerend:' || n.id));$n$);
select pg_temp.patch_fn('app.account_stay_plan(text,text)'::regprocedure, $o$'balance_cents', app.booking_balance_cents(k.id),$o$, $n$'balance_cents', app.owed_cents(k), 'shut', app.stay_shut(k),$n$);
select pg_temp.patch_fn('app.account_stay_plan(text,text)'::regprocedure, $o$'in_time', app.stay_time(k, true),$o$, $n$'credit_cents', k.price_credit_cents,
    'ended_token', case when k.status in ('requested', 'needs_info') or k.status = 'cancelled' and k.cancel_reason = 'The offer ended with no answer' then (select o.token from app.offer o where o.booking_id = k.id order by o.sent_at desc limit 1) end,
    'asked_again', exists (select from app.todo t join app.offer n on t.ref = 'offeragain:' || n.id where n.booking_id = k.id and t.done_at is null),
    'in_time', app.stay_time(k, true),$n$);
-- the staff list of stays with money open counts what is still owed, not extra charges or goodwill refunds
select pg_temp.patch_fn('app.s_now(jsonb)'::regprocedure, $o$app.booking_paid_cents(k.id) as paid_cents,$o$, $n$app.booking_paid_cents(k.id) as paid_cents, app.booking_balance_cents(k.id) as balance_cents,$n$);
select pg_temp.patch_fn('app.s_now(jsonb)'::regprocedure, $o$where r.status in ('accepted', 'confirmed', 'checked_in') and r.paid_cents < r.total_cents)$o$, $n$where r.balance_cents > 0)$n$);

-- ---------------------------------------------------------------- one order of locks
-- The stay first, then its offer or its ask, as a price change does: two people at the same moment wait for each other.
select pg_temp.patch_fn('app.offer_sign(text,text,boolean,text,text)'::regprocedure, $o$  select * into o from app.offer where$o$, $n$  perform from app.booking where id = (select booking_id from app.offer where token = p_token and length(p_token) >= 32) for update;
  select * into o from app.offer where$n$);
select pg_temp.patch_fn('app.d_sign_paper(jsonb)'::regprocedure, $o$  select * into o from app.offer where$o$, $n$  perform from app.booking where id = (p ->> 'id')::uuid for update;
  select * into o from app.offer where$n$);
select pg_temp.patch_fn('app.d_offer_withdraw(jsonb)'::regprocedure, $o$  update app.offer set$o$, $n$  perform from app.booking where id = (p ->> 'id')::uuid for update;
  update app.offer set$n$);
select pg_temp.patch_fn('app.account_ask_accept(text,text,uuid)'::regprocedure, $o$  select * into a from app.stay_ask where$o$, $n$  perform from app.booking where id = k.id for update;
  select * into a from app.stay_ask where$n$);
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$  select * into a from app.stay_ask where$o$, $n$  perform from app.booking where id = (select booking_id from app.stay_ask where id = (p ->> 'ask_id')::uuid) for update;
  select * into a from app.stay_ask where$n$);

revoke all on function app.payment_credit_ask(), app.stay_paid_cents(uuid), app.owed_cents(app.booking), app.refund_own(app.refund_ask), app.line_nights(jsonb), app.night_lines(jsonb,date,date,app.listing), app.night_costs(app.booking,jsonb), app.price_credit_todo(uuid), app.stay_over_cents(app.booking), app.booking_price_moved(), app.booking_price_credit(), app.payment_credit(), app.quote_change(app.booking,jsonb,integer,jsonb), app.quote_shorten(app.booking,jsonb,date),
  app.price_mail(app.booking,app.offer,text), app.d_price_change(jsonb), app.d_price_tell(jsonb), app.claim_settle(uuid,text,integer,text,text,uuid), app.account_claim_pay(text,uuid), app.claim_paid(uuid), app.account_owed(text,text), app.stay_shut(app.booking), app.offer_ask_again(text) from public, anon, authenticated;
grant execute on function app.payment_credit_ask(), app.stay_paid_cents(uuid), app.owed_cents(app.booking), app.refund_own(app.refund_ask), app.line_nights(jsonb), app.night_lines(jsonb,date,date,app.listing), app.night_costs(app.booking,jsonb), app.price_credit_todo(uuid), app.stay_over_cents(app.booking), app.booking_price_moved(), app.booking_price_credit(), app.payment_credit(), app.quote_change(app.booking,jsonb,integer,jsonb), app.quote_shorten(app.booking,jsonb,date),
  app.price_mail(app.booking,app.offer,text), app.d_price_change(jsonb), app.d_price_tell(jsonb), app.claim_settle(uuid,text,integer,text,text,uuid), app.account_claim_pay(text,uuid), app.claim_paid(uuid), app.account_owed(text,text), app.stay_shut(app.booking), app.offer_ask_again(text) to service_role;

update app.schema_marker set version = 203, applied_at = now();
