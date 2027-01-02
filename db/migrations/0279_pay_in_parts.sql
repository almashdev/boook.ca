-- 0279_pay_in_parts: a long stay paid in parts on one schedule, each part on its day (almash REQ-150). See docs/changes.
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

-- The parts of a stay. The first is paid when the agreement is signed, the others on their day. The amounts are what was agreed; when
-- the price changes later the last part takes the difference (app.pay_plan).
create table app.pay_plan_part (
  booking_id uuid not null references app.booking (id) on delete cascade,
  n integer not null check (n between 1 and 12),
  due_on date not null,
  amount_cents integer not null check (amount_cents > 0),
  created_by uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (booking_id, n)
);
create index pay_plan_part_due on app.pay_plan_part (due_on);
create index pay_plan_part_created_by on app.pay_plan_part (created_by);
alter table app.pay_plan_part enable row level security;
revoke all on app.pay_plan_part from public, anon, authenticated;
grant all on app.pay_plan_part to service_role;

insert into app.setting (key, value, label, is_public) values
  ('pay_plan_min_nights', '28', 'Paying in parts: the shortest stay, in nights, that staff may split into parts', false),
  ('pay_plan_reminders', '{"on": false, "days_before": 3}', 'Paying in parts: remind the guest before a part is due and the day after when it is still open. While it is off nobody gets one', false)
on conflict (key) do nothing;

/** Each part as it stands now: what it asks for and what is still open of it. Money that came in pays the earliest part first. */
create function app.pay_plan(p_booking uuid) returns table (n integer, due_on date, cents integer, open_cents integer)
language sql stable security definer set search_path = app, pg_temp as $$
  with k as (select b.*, coalesce(b.total_cents, b.estimate_cents, 0) as total, app.stay_paid_cents(b.id) as paid from app.booking b where b.id = p_booking),
  c as (select p.n, least(p.due_on, greatest(k.check_out - 1, k.check_in)) as due_on, k.paid, k.total,
          case when p.n = max(p.n) over () then k.total else least(sum(p.amount_cents) over (order by p.n), k.total) end::integer as upto
        from app.pay_plan_part p join k on k.id = p.booking_id),
  d as (select c.*, c.upto - coalesce(lag(c.upto) over (order by c.n), 0) as cents from c)
  select d.n, d.due_on, d.cents, greatest(least(d.cents, d.upto - d.paid), 0) from d where d.cents > 0 order by d.n $$;

/** What confirms the stay: the first part, or the whole price where there are no parts. */
create function app.confirm_cents(p_booking uuid) returns integer
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select x.cents from app.pay_plan(k.id) x order by x.n limit 1), k.total_cents, k.estimate_cents) from app.booking k where k.id = p_booking $$;

/** What is due by today: the parts whose day came, or everything that is open where there are no parts. */
create function app.pay_due_cents(p_booking uuid) returns integer
language sql stable security definer set search_path = app, pg_temp as $$
  select case when exists (select from app.pay_plan_part where booking_id = p_booking)
    then least(app.booking_balance_cents(p_booking), coalesce((select sum(x.open_cents) from app.pay_plan(p_booking) x where x.n = 1 or x.due_on <= (now() at time zone 'America/Toronto')::date), 0))::integer
    else app.booking_balance_cents(p_booking) end $$;

/** What the guest pays with the next payment: what is due, or else the next part (a guest may pay it early). Never more than is open. */
create function app.pay_now_cents(p_booking uuid) returns integer
language sql stable security definer set search_path = app, pg_temp as $$
  select case when b.cents <= 0 then 0 else least(b.cents, coalesce(nullif(app.pay_due_cents(p_booking), 0), (select x.open_cents from app.pay_plan(p_booking) x where x.open_cents > 0 order by x.n limit 1), b.cents)) end
  from (select app.booking_balance_cents(p_booking) as cents) b $$;

create function app.pay_plan_json(p_booking uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_agg(jsonb_build_object('n', x.n, 'due_on', x.due_on, 'cents', x.cents, 'open_cents', x.open_cents, 'late', x.n > 1 and x.open_cents > 0 and x.due_on < (now() at time zone 'America/Toronto')::date) order by x.n) from app.pay_plan(p_booking) x $$;

/** The schedule in words, at the end of the agreement the guest signs. Empty where there are no parts. */
create function app.pay_plan_words(p_booking uuid) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(E'\n\nPaying in parts\n' || string_agg(app.money(x.cents) || case when x.n = 1 then ' when you sign this agreement' else ' by ' || to_char(x.due_on, 'FMMonth FMDD, YYYY') end, E'\n' order by x.n)
    || E'\nThe first part confirms the stay. If the price of the stay changes, the last part changes with it. These parts take the place of any words above that ask for the whole price at once.', '') from app.pay_plan(p_booking) x $$;

/** Staff split the price: equal parts, the first when the guest signs, then one a month from check-in (or evenly over a shorter stay). */
create function app.d_pay_plan_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; v_parts integer := (nullif(p ->> 'parts', ''))::integer; v_min integer := coalesce(app.setting_int('pay_plan_min_nights'), 28); v_total integer; v_nights integer; v_month boolean; i integer; v_day date; r jsonb := '{}'; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  perform app.need_role('guest_support', 'sales', 'finance');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;
  if k.source = 'owner' or k.status not in ('offered', 'accepted', 'confirmed', 'checked_in') then raise exception 'Send the offer first. Parts are for a stay with a price that is still going on.'; end if;
  v_total := coalesce(k.total_cents, 0); v_nights := k.check_out - k.check_in;
  if v_nights < v_min then raise exception 'Parts are for stays of % nights or more.', v_min; end if;
  if v_parts is null or v_parts < 2 or v_parts > 12 or v_parts > v_nights / 7 then raise exception 'Pick 2 to 12 parts, at least a week apart.'; end if;
  if v_total < v_parts * 100 then raise exception 'The price is too small to split.'; end if;
  if k.signed_at is not null and app.booking_balance_cents(k.id) = 0 then raise exception 'Nothing is open on this stay.'; end if;
  v_month := (k.check_in + make_interval(months => v_parts - 1))::date < k.check_out;
  delete from app.pay_plan_part where booking_id = k.id;
  for i in 1 .. v_parts loop
    v_day := case when i = 1 then least(v_today, k.check_in) when v_month then (k.check_in + make_interval(months => i - 1))::date else k.check_in + (v_nights * (i - 1)) / v_parts end;
    insert into app.pay_plan_part (booking_id, n, due_on, amount_cents, created_by) values (k.id, i, v_day, v_total / v_parts + case when i = v_parts then v_total % v_parts else 0 end, app.me());
  end loop;
  -- extra nights that are not paid yet are in the parts now: they do not come off by themselves
  update app.stay_ask set pay_by = null where booking_id = k.id and auto and status = 'accepted' and paid_at is null;
  return app.pay_plan_changed(k.id, 'The stay is paid in ' || v_parts || ' parts');
end $$;

/** One part gets another day, in order and before check-out. The first is paid when the guest signs, so it has no day to move. */
create function app.d_pay_plan_move(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; v_n integer := (nullif(p ->> 'n', ''))::integer; v_day date;
begin
  perform app.need_role('guest_support', 'sales', 'finance');
  begin v_day := nullif(p ->> 'due_on', '')::date; exception when others then v_day := null; end;
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;
  if not exists (select from app.pay_plan(k.id) x where x.n = v_n and x.n > 1 and x.open_cents > 0) then raise exception 'Only a part that is still open gets another day.'; end if;
  if v_day is null or v_day < (now() at time zone 'America/Toronto')::date or v_day >= k.check_out then raise exception 'Pick a day from today to the day before check-out.'; end if;
  if exists (select from app.pay_plan(k.id) q where q.n < v_n and q.due_on > v_day or q.n > v_n and q.due_on < v_day) then raise exception 'The parts stay in order: pick a day between the part before and the part after.'; end if;
  update app.pay_plan_part set due_on = v_day where booking_id = k.id and n = v_n;
  return app.pay_plan_changed(k.id, 'Part ' || v_n || ' is now due ' || to_char(v_day, 'FMMonth FMDD, YYYY'));
end $$;

create function app.d_pay_plan_remove(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking;
begin
  perform app.need_role('guest_support', 'sales', 'finance');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;
  if k.status = 'checked_out' then raise exception 'The guest has checked out, so the parts stay. Record each payment here.'; end if;
  delete from app.pay_plan_part where booking_id = k.id;
  if not found then raise exception 'This stay is not paid in parts.'; end if;
  -- the whole balance is open from now: its reminders count from today
  update app.offer set accepted_at = now() where booking_id = k.id and status = 'accepted';
  return app.pay_plan_changed(k.id, 'The stay is paid in one amount again');
end $$;

/** After a change of the schedule: enough may be paid already, old card forms ask for another amount, and a guest who signed is told. */
create function app.pay_plan_changed(p_booking uuid, p_what text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; r jsonb := '{}'; v_token text; v_facts jsonb;
begin
  select * into k from app.booking where id = p_booking;
  if k.status = 'accepted' then r := app.booking_settle(k.id); select * into k from app.booking where id = p_booking; end if;
  update app.todo t set done_at = now(), closed_note = 'The parts changed' where t.done_at is null and t.ref like 'planlate:' || k.id || ':%' and not exists (select from app.pay_plan(k.id) x where t.ref like 'planlate:' || k.id || ':' || x.n || ':%' and x.open_cents > 0 and x.due_on < (now() at time zone 'America/Toronto')::date);
  perform app.activity_add('changed', 'booking', k.id::text, k.number || ': ' || p_what, '/staff/requests/' || k.id, app.me());
  if k.signed_at is not null then
    select token into v_token from app.offer where booking_id = k.id and status = 'accepted' order by accepted_at desc nulls last limit 1;
    select coalesce(jsonb_agg(jsonb_build_array(case when x.n = 1 then 'First part' else 'By ' || to_char(x.due_on, 'FMMonth FMDD, YYYY') end, app.money(x.cents) || case when x.open_cents = 0 then ', paid' else '' end) order by x.n), jsonb_build_array(jsonb_build_array('Left to pay', app.money(app.booking_balance_cents(k.id))))) into v_facts from app.pay_plan(k.id) x;
    perform app.notice_add(k.customer_id, null, 'stay_payment_plan', 'How you pay for your stay ' || k.number || ' changed', p_what || '. The price of the stay is the same. You see what is paid and what is next on your payment page.',
      coalesce('/offer/' || v_token, '/account/stays/' || k.number), false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number)) || v_facts), 'stay_payment_plan:' || k.id || ':' || extract(epoch from clock_timestamp())::bigint);
  end if;
  perform app.live_bump(array['requests', 'money']);
  return r || jsonb_build_object('ok', true, 'replaced', (select coalesce(jsonb_agg(y.provider_ref), '[]'::jsonb) from app.payment y where y.booking_id = k.id and y.kind = 'stay' and y.status = 'pending' and y.provider = 'airwallex' and y.provider_ref is not null and y.amount_cents <> app.pay_now_cents(k.id)));
end $$;

/** The parts that are open on a stay that goes on, also a first part that opened again: late ones and those of the next days. Finance sees them on Payments, and who gets a reminder. */
create function app.pay_plan_open(p_days integer) returns table (booking_id uuid, number text, customer_id uuid, customer text, n integer, due_on date, open_cents integer, late boolean)
language sql stable security definer set search_path = app, pg_temp as $$
  select k.id, k.number, k.customer_id, c.name, x.n, x.due_on, x.open_cents, x.due_on < d.today
  from (select (now() at time zone 'America/Toronto')::date as today) d, app.booking k join app.customer c on c.id = k.customer_id cross join lateral app.pay_plan(k.id) x
  where k.status in ('confirmed', 'checked_in', 'checked_out') and k.id in (select q.booking_id from app.pay_plan_part q) and x.open_cents > 0 and x.due_on <= d.today + p_days order by x.due_on, k.number $$;

/** Every quarter of an hour: a late part is a To do for Guest support. The guest hears about it only while the reminders are on, in the daytime, once before and once after. */
create function app.pay_plan_rounds() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare c jsonb := coalesce(app.setting('pay_plan_reminders'), '{}'::jsonb); r record; v_today date := (now() at time zone 'America/Toronto')::date; v_token text; v_sent integer := 0;
  v_say boolean := coalesce((c ->> 'on')::boolean, false) and extract(hour from now() at time zone 'America/Toronto') between 9 and 19;
begin
  update app.todo t set done_at = now(), closed_note = 'The part is paid' where t.done_at is null and t.ref like 'planlate:%' and app.pay_due_cents(split_part(t.ref, ':', 2)::uuid) = 0;
  for r in select * from app.pay_plan_open(greatest(coalesce((c ->> 'days_before')::integer, 3), 0)) loop
    if r.late then perform app.todo_open('balance', 'Part ' || r.n || ' of ' || r.number || ' is late: ' || app.money(r.open_cents), 'It was due ' || to_char(r.due_on, 'FMMonth FMDD') || '. Record it if it came another way, or call the guest.' || case when r.n > 1 then ' You can give the part another day on the stay.' else '' end, 'guest_support', '/staff/requests/' || r.booking_id, 'planlate:' || r.booking_id || ':' || r.n || ':' || r.due_on, 1, v_today); end if;
    continue when not v_say or exists (select from app.etransfer_said e where e.booking_id = r.booking_id and e.status = 'waiting');
    select token into v_token from app.offer where booking_id = r.booking_id and status = 'accepted' order by accepted_at desc nulls last limit 1;
    continue when v_token is null;
    if app.notice_add(r.customer_id, null, case when r.late then 'stay_payment_late' else 'stay_payment_due' end, app.money(r.open_cents) || case when r.late then ' was due on ' || to_char(r.due_on, 'FMMonth FMDD') else ' is due on ' || to_char(r.due_on, 'FMMonth FMDD') end,
      case when r.late then 'This part of your stay ' || r.number || ' is still open. Pay it on your payment page. If you sent it already, tell us there.' else 'It is the next part of your stay ' || r.number || '. You can pay it on your payment page at any time before that day.' end,
      '/offer/' || v_token, false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', r.number), jsonb_build_array('Part ' || r.n, app.money(r.open_cents)))), 'stay_payment_' || case when r.late then 'late:' else 'due:' end || r.booking_id || ':' || r.n || ':' || r.due_on) is not null then v_sent := v_sent + 1; end if;
  end loop;
  return v_sent;
end $$;

do $$ declare f text; begin
  foreach f in array array['pay_plan(uuid)', 'confirm_cents(uuid)', 'pay_due_cents(uuid)', 'pay_now_cents(uuid)', 'pay_plan_json(uuid)', 'pay_plan_words(uuid)', 'd_pay_plan_set(jsonb)', 'd_pay_plan_move(jsonb)', 'd_pay_plan_remove(jsonb)', 'pay_plan_changed(uuid,text)', 'pay_plan_open(integer)', 'pay_plan_rounds()'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function app.' || f || ' to service_role';
  end loop;
end $$;

-- the stay is confirmed by the first part, and every place that asks the guest for money asks for the part that is next
select pg_temp.patch_fn('app.booking_settle(uuid)'::regprocedure, $o$v_paid >= coalesce(k.total_cents, k.estimate_cents) and k.paid_at is null$o$, $n$v_paid >= app.confirm_cents(k.id) and k.paid_at is null$n$);
select pg_temp.patch_fn('app.d_payment_fix(jsonb)'::regprocedure, $o$if y.kind = 'stay' and v_left < coalesce(k.total_cents, k.estimate_cents) then$o$, $n$if y.kind = 'stay' and v_left < app.confirm_cents(k.id) then$n$);
select pg_temp.patch_fn('app.payment_start(text)'::regprocedure, $o$v_due := app.booking_balance_cents(k.id);$o$, $n$v_due := app.pay_now_cents(k.id);$n$);
select pg_temp.patch_fn('app.etransfer_said_put(text)'::regprocedure, $o$v_due := app.booking_balance_cents(k.id);$o$, $n$v_due := app.pay_now_cents(k.id);$n$);
select pg_temp.patch_fn('app.d_etransfer_declined(jsonb)'::regprocedure, $o$v_due := app.booking_balance_cents(k.id);$o$, $n$v_due := app.pay_now_cents(k.id);$n$);
select pg_temp.patch_fn('app.d_pay_link(jsonb)'::regprocedure, $o$v_due := app.booking_balance_cents(k.id);$o$, $n$v_due := app.pay_now_cents(k.id);$n$);
select pg_temp.patch_fn('app.d_pay_link(jsonb)'::regprocedure, $o$jsonb_build_array('Left to pay', app.money(v_due))$o$, $n$jsonb_build_array('To pay now', app.money(v_due)), jsonb_build_array('Left on the whole stay', app.money(app.booking_balance_cents(k.id)))$n$);
select pg_temp.patch_fn('app.d_price_change(jsonb)'::regprocedure, $o$and y.amount_cents <> app.booking_balance_cents(k.id)$o$, $n$and y.amount_cents <> app.pay_now_cents(k.id)$n$);
select pg_temp.patch_fn('app.offer_view(text)'::regprocedure, $o$'paid', k.paid_at is not null$o$, $n$'plan', app.pay_plan_json(k.id), 'pay_now_cents', case when o.status = 'accepted' then least(app.owed_cents(k), app.pay_now_cents(k.id)) else least(app.confirm_cents(k.id), o.total_cents) end, 'pay_due_cents', case when o.status = 'accepted' then least(app.owed_cents(k), app.pay_due_cents(k.id)) else o.total_cents end, 'paid', k.paid_at is not null$n$);
select pg_temp.patch_fn('app.agreement_text(app.booking,integer,integer)'::regprocedure, $o$' 1 guests', ' 1 guest')$o$, $n$' 1 guests', ' 1 guest') || app.pay_plan_words(k.id)$n$);
-- what the email says was paid when a new price confirms the stay
select pg_temp.patch_fn('app.d_price_change(jsonb)'::regprocedure, $o$jsonb_build_object('id', k.id, 'told', v_tell, 'confirmed',$o$, $n$jsonb_build_object('id', k.id, 'told', v_tell, 'paid_cents', app.booking_paid_cents(k.id), 'confirmed',$n$);
-- extra nights while other parts are open are in the last part: no day of their own, they do not come off, and the owner hears it now.
-- When only these nights are open they are paid at once, as on any stay, and the last part has that day
select pg_temp.patch_fn('app.account_ask_accept(text,text,uuid)'::regprocedure, $o$a app.stay_ask; o app.offer;$o$, $n$a app.stay_ask; o app.offer; v_last boolean;$n$);
select pg_temp.patch_fn('app.account_ask_accept(text,text,uuid)'::regprocedure, $o$  if a.auto then$o$, $n$  v_last := a.amount_cents > 0 and exists (select from app.pay_plan(k.id) x where x.open_cents > 0);
  if a.auto then$n$);
select pg_temp.patch_fn('app.account_ask_accept(text,text,uuid)'::regprocedure, $o$set pay_by = app.stay_ask_pay_by(k, k.check_out) where id = a.id;$o$, $n$set pay_by = case when not v_last then app.stay_ask_pay_by(k, k.check_out) end where id = a.id returning * into a;
    if a.pay_by is not null then update app.pay_plan_part p set due_on = greatest(p.due_on, (a.pay_by at time zone 'America/Toronto')::date) where p.booking_id = k.id and p.n = (select max(q.n) from app.pay_plan_part q where q.booking_id = k.id); end if;$n$);
select pg_temp.patch_fn('app.account_ask_accept(text,text,uuid)'::regprocedure, $o$  return jsonb_build_object('offer_token', o.token, 'amount_cents', a.amount_cents);$o$, $n$  if v_last and a.auto then
    update app.stay_ask set owner_at = now() where id = a.id;
    perform app.owner_notice_stay(k.id, 'extended');
  end if;
  return jsonb_build_object('offer_token', case when not v_last then o.token end, 'amount_cents', a.amount_cents);$n$);
-- an e-Transfer may be one part or all of it
select pg_temp.patch_fn('app._bank_owed()'::regprocedure, $o$app.owed_cents(k)::bigint, null::bigint[],$o$, $n$app.owed_cents(k)::bigint, (select array_agg(distinct v.cents) from (select x.open_cents::bigint as cents from app.pay_plan(k.id) x where x.open_cents > 0 union all select app.pay_now_cents(k.id)::bigint from app.pay_plan_part q where q.booking_id = k.id) v),$n$);
-- reminders of an open balance are for stays without parts: a part has its own day
select pg_temp.patch_fn('app.balance_reminders()'::regprocedure, $o$and app.booking_balance_cents(b.id) > 0 loop$o$, $n$and app.booking_balance_cents(b.id) > 0 and not exists (select from app.pay_plan_part q where q.booking_id = b.id) loop$n$);
-- a part that is not due yet is no money somebody waits for
select pg_temp.patch_fn('app.s_now(jsonb)'::regprocedure, $o$where r.balance_cents > 0)$o$, $n$where r.balance_cents > 0 and app.pay_due_cents(r.id) > 0)$n$);
select pg_temp.patch_fn('app.stay_ready(uuid)'::regprocedure, $o$app.booking_balance_cents(b.id) as owed$o$, $n$app.pay_due_cents(b.id) as owed, exists (select from app.pay_plan_part q where q.booking_id = b.id) as parts$n$);
select pg_temp.patch_fn('app.stay_ready(uuid)'::regprocedure, $o$'pay', 'Paid in full'$o$, $n$'pay', case when k.parts then 'Parts due so far are paid' else 'Paid in full' end$n$);
select pg_temp.patch_fn('app.account_owed(text,text)'::regprocedure, $o$app.owed_cents(b) as cents, app.stay_paid_cents(k.id) <= 0 as first$o$, $n$least(app.owed_cents(b), app.pay_now_cents(k.id)) as cents, app.stay_paid_cents(k.id) <= 0 as first$n$);
select pg_temp.patch_fn('app.account_owed(text,text)'::regprocedure, $o$case when app.stay_paid_cents(k.id) > 0 then greatest($o$, $n$case when app.stay_paid_cents(k.id) > 0 and exists (select from app.pay_plan_part q where q.booking_id = k.id) then (select min(x.due_on) from app.pay_plan(k.id) x where x.open_cents > 0) when app.stay_paid_cents(k.id) > 0 then greatest($n$);
select pg_temp.patch_fn('app.account_stay_plan(text,text)'::regprocedure, $o$'credit_cents', k.price_credit_cents,$o$, $n$'credit_cents', k.price_credit_cents, 'plan', app.pay_plan_json(k.id), 'due_cents', app.pay_due_cents(k.id),$n$);
select pg_temp.patch_fn('app.account_stay_plan(text,text)'::regprocedure, $o$'auto', a.auto,$o$, $n$'auto', a.auto, 'last_part', a.amount_cents > 0 and a.status in ('approved', 'accepted') and a.pay_by is null and exists (select from app.pay_plan(k.id) x where x.open_cents > 0),$n$);
-- the address and the way in: for a guest whose parts are paid up to now
select pg_temp.patch_fn('app.checkin_details(uuid)'::regprocedure, $o$and k.paid_at is not null and$o$, $n$and k.paid_at is not null and (k.status = 'checked_in' or not exists (select from app.pay_plan_part q where q.booking_id = k.id) or app.pay_due_cents(k.id) = 0) and$n$);
select pg_temp.patch_fn('app.s_stay(jsonb)'::regprocedure, $o$'price_credit_cents', k.price_credit_cents,$o$, $n$'price_credit_cents', k.price_credit_cents, 'plan', app.pay_plan_json(k.id), 'plan_min_nights', coalesce(app.setting_int('pay_plan_min_nights'), 28),$n$);
select pg_temp.patch_fn('app.s_money(jsonb)'::regprocedure, $o$'held_cents',$o$, $n$'parts', jsonb_build_object('on', coalesce((app.setting('pay_plan_reminders') ->> 'on')::boolean, false), 'rows', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from app.pay_plan_open(7) r)),
    'held_cents',$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_do:pay_link' then$o$, $n$when 'staff_do:pay_plan_set' then return app.d_pay_plan_set(p);
    when 'staff_do:pay_plan_move' then return app.d_pay_plan_move(p);
    when 'staff_do:pay_plan_remove' then return app.d_pay_plan_remove(p);
    when 'staff_do:pay_link' then$n$);

update app.schema_marker set version = 279, applied_at = now();
