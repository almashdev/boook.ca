-- 0144 Card money follows the processor that took it. Cards moved to Airwallex (0067), but the deposit hold and the refund
-- still asked for provider 'stripe': a stay paid by card never got its deposit hold, and a refund was marked sent without
-- being sent. Every real processor is now one rule (app.card_provider). A stay where no hold can be placed gives staff one
-- To do before check-in; a hold that lapses is placed again while the guest is still in; a balance left open is reminded.
-- Test: db/tests/59_card_money.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- a processor that moves real money, so a refund, a capture or a release must be sent there
create function app.card_provider(p text) returns boolean language sql immutable set search_path = app, pg_temp as $$ select coalesce(p in ('airwallex', 'helcim', 'stripe'), false) $$;

insert into app.setting (key, value, label, is_public) values
  ('deposit_hold_tries', '4', 'Deposit holds: times a refused hold is tried again (six hours apart) before it is left to staff', false),
  ('balance_reminders', '{"on": true, "hours": [24, 72], "todo_hours": 96}', 'Open balance on a stay: hours after it opens when the guest is reminded, and when staff get a To do', false);

-- ---------------------------------------------------------------- deposit holds
-- The card behind the stay's newest card payment. A hold that lapsed while the stay runs is due again.
create or replace function app.deposits_due() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('booking_id', k.id, 'number', k.number, 'amount_cents', o.deposit_cents, 'provider', y.provider, 'customer', y.provider_customer, 'payment_intent', y.payment_intent,
      'try', (select count(*) from app.payment x where x.booking_id = k.id and x.kind = 'deposit_hold'))), '[]'::jsonb)
  from app.booking k
  join lateral (select * from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by accepted_at desc limit 1) o on true
  join lateral (select * from app.payment y where y.booking_id = k.id and y.kind = 'stay' and y.status = 'succeeded' and (app.card_provider(y.provider) or y.provider = 'fake') order by settled_at desc limit 1) y on true
  left join lateral (select h.status, h.created_at from app.payment h where h.booking_id = k.id and h.kind = 'deposit_hold' order by h.created_at desc, h.settled_at desc nulls last limit 1) last on true
  where k.status in ('confirmed', 'checked_in') and o.deposit_cents > 0
    and (k.check_in::timestamp at time zone 'America/Toronto') <= now() + make_interval(hours => (app.setting('deposit_hold_hours'))::integer)
    and k.check_out >= (now() at time zone 'America/Toronto')::date
    and not exists (select from app.booking_moment m where m.booking_id = k.id and m.moment = 'deposit_by_staff')
    and (last.status is null or last.status = 'expired'
      or (last.status = 'failed' and last.created_at <= now() - interval '6 hours'
          and (select count(*) from app.payment f where f.booking_id = k.id and f.kind = 'deposit_hold' and f.status = 'failed') < coalesce(app.setting_int('deposit_hold_tries'), 4))) $$;

-- Stays whose deposit cannot be held because no card payment is on them (paid by e-Transfer, cash or a machine elsewhere):
-- one To do for Guest support and one alert, as soon as the hold would be due.
create function app.deposits_no_card() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; n integer := 0;
begin
  for r in select k.id, k.number, k.check_in, o.deposit_cents from app.booking k
      join lateral (select * from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by accepted_at desc limit 1) o on true
      where k.status in ('confirmed', 'checked_in') and o.deposit_cents > 0 and k.check_out >= (now() at time zone 'America/Toronto')::date
        and (k.check_in::timestamp at time zone 'America/Toronto') <= now() + make_interval(hours => (app.setting('deposit_hold_hours'))::integer)
        and not exists (select from app.payment y where y.booking_id = k.id and y.kind = 'stay' and y.status = 'succeeded' and (app.card_provider(y.provider) or y.provider = 'fake'))
        and not exists (select from app.payment h where h.booking_id = k.id and h.kind = 'deposit_hold' and h.status in ('held', 'captured', 'released'))
        and not exists (select from app.booking_moment m where m.booking_id = k.id and m.moment = 'deposit_no_card') loop
    insert into app.booking_moment (booking_id, moment) values (r.id, 'deposit_no_card') on conflict do nothing;
    if not found then continue; end if;
    n := n + 1;
    perform app.todo_open('deposit', 'No deposit is held on ' || r.number, 'The stay was not paid by card on the site, so the ' || app.money(r.deposit_cents) || ' damage deposit cannot be held. Arrange it with the guest before check-in on ' || to_char(r.check_in, 'Mon FMDD') || '.',
      'guest_support', '/staff/requests/' || r.id, 'nohold:' || r.id, 1, least(r.check_in, (now() at time zone 'America/Toronto')::date));
    perform app.alert_raise('payment_failed', 'No deposit is held on ' || r.number, 'No card is on the stay. Arrange the deposit before check-in.', '/staff/requests/' || r.id, 'nohold:' || r.id);
  end loop;
  return n;
end $$;

select pg_temp.patch_fn('app.deposit_result(jsonb)'::regprocedure, $o$    perform app.alert_raise('payment_failed', 'Deposit hold failed on ' || k.number, 'The card refused the hold. Call the guest before check-in.',$o$,
  $n$    perform app.alert_raise('payment_failed', 'Deposit hold failed on ' || k.number, case when p ->> 'why' = 'no_card' then 'The card was not kept, so no hold could be placed. Arrange the deposit before check-in.' else 'The card refused the hold. Call the guest before check-in.' end,$n$);
select pg_temp.patch_fn('app.deposit_result(jsonb)'::regprocedure, $o$  perform app.live_bump(array['money', 'requests']);$o$,
  $n$  if v_ok then update app.todo set done_at = now() where ref in ('holdfail:' || k.id, 'nohold:' || k.id) and done_at is null; end if;
  perform app.live_bump(array['money', 'requests']);$n$);
-- the guest is told only when their card refused it, never when we have no card to try
select pg_temp.patch_fn('app.deposit_result(jsonb)'::regprocedure, $o$case when v_ok then null else 'deposit_declined' end$o$, $n$case when v_ok or p ->> 'why' = 'no_card' then null else 'deposit_declined' end$n$);
select pg_temp.patch_fn('app.deposit_result(jsonb)'::regprocedure, $o$'Ask the guest for another card before check-in.'$o$, $n$case when p ->> 'why' = 'no_card' then 'The card was not kept when the guest paid. Arrange the deposit before check-in.' else 'Ask the guest for another card before check-in.' end$n$);

-- A hold is renewed after deposit_reauth_days (6). It was marked as lapsed at the same six days, a minute before the
-- renewal could run, so a longer stay lost its hold. It now lapses a day after the renewal is due (the networks keep 7 days).
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$where kind = 'deposit_hold' and status = 'held' and created_at < now() - interval '6 days' returning booking_id loop$o$,
  $n$where kind = 'deposit_hold' and status = 'held' and created_at < now() - make_interval(days => coalesce(app.setting_int('deposit_reauth_days'), 6) + 1) returning booking_id loop$n$);
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$'A new hold is placed by itself while the stay is confirmed. Check it went through.'$o$, $n$'A new hold is placed by itself until check-out. Check it went through, and decide any open charge.'$n$);

-- ---------------------------------------------------------------- refunds
-- What can still be given back on each payment of a stay (refunds waiting at the processor count).
create function app.refund_source(p_booking uuid, p_cents integer) returns app.payment language sql stable security definer set search_path = app, pg_temp as $$
  select y.* from app.payment y
  join lateral (select coalesce(sum(r.amount_cents), 0) as back from app.payment r where r.booking_id = y.booking_id and r.kind = 'refund' and r.status in ('succeeded', 'pending')
     and r.provider = y.provider and (r.payment_intent = y.payment_intent or (r.payment_intent is null and y.payment_intent is null))) b on true
  where y.booking_id = p_booking and y.kind in ('stay', 'extra') and y.status = 'succeeded'
    and case when y.payment_intent is null then (select sum(z.amount_cents) from app.payment z where z.booking_id = p_booking and z.kind in ('stay', 'extra') and z.status = 'succeeded' and z.provider = y.provider and z.payment_intent is null) else y.amount_cents end - b.back >= p_cents
  order by app.card_provider(y.provider) desc, y.amount_cents desc limit 1 $$;

select pg_temp.patch_fn('app.refund_do(jsonb)'::regprocedure,
  $o$select * into src from app.payment where booking_id = k.id and kind in ('stay', 'extra') and status = 'succeeded' order by (provider = 'stripe') desc, amount_cents desc limit 1;$o$,
  $n$select * into src from app.refund_source(k.id, v_amount);
  if src.id is null then raise exception 'This stay was paid in parts and no single payment has % left. Refund each part on its own.', app.money(v_amount); end if;$n$);
-- both places: the status (sent to the processor first) and the settled time
select pg_temp.patch_fn('app.refund_do(jsonb)'::regprocedure, $o$case when src.provider = 'stripe' then$o$, $n$case when app.card_provider(src.provider) then$n$);

-- A refund the processor refused is a To do for Finance as well as an alert.
select pg_temp.patch_fn('app.refund_result(uuid,boolean,text)'::regprocedure, $o$if found and not p_ok then perform$o$,
  $n$if found and not p_ok then
    perform app.todo_open('refund', 'A refund of ' || app.money(y.amount_cents) || ' did not go through', 'The card processor refused it. Send it again from the stay page, or pay the guest another way.', 'finance', '/staff/requests/' || y.booking_id, 'refundfail:' || y.id, 1, current_date);
    perform$n$);
-- The processor can refuse a refund it first took on (Airwallex refund.failed). The money is back with us: the refund is
-- marked failed, its line in the books is reversed, and Finance gets the To do.
create function app.refund_failed(p_ref text) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare y app.payment; v_lines jsonb; j app.journal;
begin
  update app.payment set status = 'failed', note = left(coalesce(note || ' ', '') || 'The card processor could not send it.', 500) where kind = 'refund' and provider_ref = p_ref and status in ('succeeded', 'pending') returning * into y;
  if not found then return false; end if;
  select * into j from app.journal where source_key = 'refund:' || y.id;
  if found and not exists (select from app.journal where source_key = 'refund_failed:' || y.id) then
    select jsonb_agg(jsonb_build_object('a', l.account_code, 'party', l.party_id, 'cents', l.credit_cents - l.debit_cents)) into v_lines from app.journal_line l where l.journal_id = j.id;
    perform app.ledger_post('refund_failed:' || y.id, 'refund', app.ledger_day(now()), j.ref, 'Refund that did not go through', v_lines);
  end if;
  perform app.todo_open('refund', 'A refund of ' || app.money(y.amount_cents) || ' did not go through', 'The card processor could not send it. Send it again from the stay page, or pay the guest another way.', 'finance', '/staff/requests/' || y.booking_id, 'refundfail:' || y.id, 1, current_date);
  perform app.alert_raise('payment_failed', 'A refund did not go through', 'Send it again from the stay page or in the payment provider.', '/staff/requests/' || y.booking_id, 'refundfail:' || y.id);
  perform app.live_bump(array['money', 'requests']);
  return true;
end $$;

-- Refunds still waiting for the processor's answer: asked for again under the same key, and looked for there first, so one
-- that went through is never sent twice. Only those written since this change: older ones were never marked waiting.
create function app.refunds_open() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(app.booking_mail(k) || jsonb_build_object('refund_id', y.id, 'provider', y.provider, 'payment_intent', y.payment_intent, 'amount_cents', y.amount_cents, 'amount', app.money(y.amount_cents), 'pending', true)), '[]'::jsonb)
  from (select * from app.payment where kind = 'refund' and status = 'pending' and provider = 'airwallex' and created_at < now() - interval '5 minutes' order by created_at limit 20) y join app.booking k on k.id = y.booking_id $$;

-- ---------------------------------------------------------------- payments
-- What is still open on a signed stay: the agreed total less the stay payments received. Refunds given for goodwill do
-- not open it again, and charges after the stay are their own payments.
create function app.booking_balance_cents(p_booking uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case when k.signed_at is null or k.source = 'owner' or k.status not in ('accepted', 'confirmed', 'checked_in', 'checked_out') then 0
    else greatest(coalesce(k.total_cents, k.estimate_cents) - coalesce((select sum(y.amount_cents) from app.payment y where y.booking_id = k.id and y.kind = 'stay' and y.status = 'succeeded'), 0), 0)::integer end
  from app.booking k where k.id = p_booking $$;

-- A payment page left open keeps its row, so a late payment is always matched. A guest already in can pay a balance.
select pg_temp.patch_fn('app.payment_start(text)'::regprocedure, $o$if k.status not in ('accepted', 'confirmed') then$o$, $n$if k.status not in ('accepted', 'confirmed', 'checked_in', 'checked_out') then$n$);
select pg_temp.patch_fn('app.payment_start(text)'::regprocedure, $o$v_due := o.total_cents - app.booking_paid_cents(k.id);$o$, $n$v_due := app.booking_balance_cents(k.id);$n$);
select pg_temp.patch_fn('app.payment_start(text)'::regprocedure, $o$status = 'pending' and created_at < now() - interval '1 hour';$o$, $n$status = 'pending' and provider_ref is null and created_at < now() - interval '1 hour';$n$);
select pg_temp.patch_fn('app.payment_start(text)'::regprocedure, $o$and amount_cents = v_due order by created_at desc limit 1;$o$, $n$and amount_cents = v_due and created_at > now() - interval '1 hour' order by created_at desc limit 1;$n$);

-- The event names its processor, so a payment settled by the webhook alone is refunded and held at the right place.
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure, $o$provider_customer = coalesce(p ->> 'customer', provider_customer) where id = y.id;$o$,
  $n$provider_customer = coalesce(p ->> 'customer', provider_customer),
      provider = coalesce(p ->> 'provider', provider), provider_ref = coalesce(p ->> 'provider_ref', provider_ref) where id = y.id;$n$);
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure, $o$and kind in ('stay', 'extra')) order by created_at limit 1 for update;$o$, $n$and kind in ('stay', 'extra', 'tip')) order by created_at limit 1 for update;$n$);
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure, $o$  if not found then return jsonb_build_object('seen', false, 'matched', false); end if;$o$,
  $n$  if not found then
    -- money that arrived for this site and matches nothing here must reach a person
    if p ->> 'type' = 'paid' and coalesce((p ->> 'ours')::boolean, false) then
      perform app.todo_open('payment_unmatched', 'A card payment matches no stay', 'Payment ' || coalesce(p ->> 'provider_ref', '') || ' arrived. Find it at the card processor, then record it on its stay or refund it.', 'finance', '/staff/money', 'unmatched:' || coalesce(p ->> 'provider_ref', p ->> 'event_id'), 1, current_date);
    end if;
    return jsonb_build_object('seen', false, 'matched', false);
  end if;$n$);
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure, $o$    r := app.booking_settle(y.booking_id);$o$,
  $n$    if y.kind = 'stay' and (select sum(amount_cents) from app.payment where booking_id = k.id and kind = 'stay' and status = 'succeeded') > coalesce(k.total_cents, k.estimate_cents) then
      perform app.todo_open('refund', 'Paid twice on ' || k.number || '?', 'The payments are more than the total of the stay. Refund what is too much.', 'finance', '/staff/requests/' || k.id, 'overpaid:' || y.id, 1, current_date);
    end if;
    if k.status in ('cancelled', 'declined') then
      perform app.todo_open('refund', 'Paid after ' || k.number || ' was closed', app.money(y.amount_cents) || ' arrived for a stay that is ' || k.status || '. Refund it.', 'finance', '/staff/requests/' || k.id, 'paidclosed:' || y.id, 1, current_date);
    end if;
    r := app.booking_settle(y.booking_id);$n$);
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure, $o$'Answer it in the payment provider within the deadline.'$o$, $n$'Answer it at the card processor' || coalesce(' by ' || to_char((p ->> 'due')::date, 'Mon FMDD'), ' within the deadline') || '.'$n$);
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure, $o$'dispute:' || (p ->> 'event_id'), 1, current_date);$o$, $n$'dispute:' || (p ->> 'event_id'), 1, coalesce((p ->> 'due')::date, current_date));$n$);

-- ---------------------------------------------------------------- an open balance
-- Reminders on the hours in Settings, then one To do. Each open balance counts from its own start (the offer signed, or changed by an extension), so
-- an extension is reminded afresh. The first step of a stay never paid is the payment reminder that already exists.
create function app.balance_reminders() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c jsonb := coalesce(app.setting('balance_reminders'), '{}'::jsonb); k app.booking; o app.offer; v_mails jsonb := '[]'::jsonb; v_cents integer; v_since timestamptz; h record; v_send boolean; v_key text;
begin
  if not coalesce((c ->> 'on')::boolean, false) then return v_mails; end if;
  for k in select b.* from app.booking b where b.status in ('accepted', 'confirmed', 'checked_in', 'checked_out') and b.signed_at is not null and b.source <> 'owner' and b.check_out > (now() at time zone 'America/Toronto')::date - 14
           and app.booking_balance_cents(b.id) > 0 loop
    v_cents := app.booking_balance_cents(k.id);
    select * into o from app.offer where booking_id = k.id and status = 'accepted' order by accepted_at desc nulls last limit 1;
    if not found then continue; end if;
    v_since := greatest(k.signed_at, coalesce(o.accepted_at, k.signed_at));
    v_key := 'balance:' || o.id || ':' || extract(epoch from v_since)::bigint;
    v_send := false;
    for h in select n, x::integer as hours from jsonb_array_elements_text(coalesce(c -> 'hours', '[]'::jsonb)) with ordinality as t(x, n) loop
      continue when now() < v_since + make_interval(hours => h.hours);
      insert into app.booking_moment (booking_id, moment) values (k.id, v_key || ':' || h.n) on conflict do nothing;
      if found and not (h.n = 1 and k.paid_at is null and coalesce(app.setting_int('pay_reminder_hours'), 0) > 0) then v_send := true; end if;
    end loop;
    if v_send then v_mails := v_mails || (app.booking_mail(k) || jsonb_build_object('mail', 'balance_overdue', 'amount', app.money(v_cents), 'offer_token', o.token, 'step', to_char(now(), 'YYYYMMDDHH24'))); end if;
    if (c ->> 'todo_hours') is not null and now() >= v_since + make_interval(hours => (c ->> 'todo_hours')::integer) and not exists (select from app.todo t where t.ref = 'payrem:' || k.id and t.done_at is null) then
      perform app.todo_open('balance', 'Balance of ' || app.money(v_cents) || ' open on ' || k.number, 'The guest was reminded and has not paid. Call them.', 'guest_support', '/staff/requests/' || k.id, v_key, 1, current_date);
    end if;
  end loop;
  return v_mails;
end $$;
-- paid or cancelled: the To dos about the open balance close
create function app.balance_todo_close() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if app.booking_balance_cents(new.booking_id) = 0 then
    update app.todo set done_at = now() where done_at is null and (ref = 'payrem:' || new.booking_id or exists (select from app.offer o where o.booking_id = new.booking_id and app.todo.ref like 'balance:' || o.id || ':%'));
  end if;
  return null;
end $$;
create trigger payment_balance_close after insert or update of status on app.payment for each row when (new.status = 'succeeded') execute function app.balance_todo_close();
create function app.balance_todo_cancel() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.todo set done_at = now() where done_at is null and (ref in ('payrem:' || new.id, 'nohold:' || new.id) or exists (select from app.offer o where o.booking_id = new.id and app.todo.ref like 'balance:' || o.id || ':%'));
  return null;
end $$;
create trigger booking_balance_cancel after update of status on app.booking for each row when (new.status in ('cancelled', 'declined')) execute function app.balance_todo_cancel();
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$  -- a hold the card network lets go$o$, $n$  v_mails := v_mails || app.balance_reminders();
  -- a hold the card network lets go$n$);
select pg_temp.patch_fn('app.notify_type_of(text)'::regprocedure, $o$'receipt|refund|payment|$o$, $n$'receipt|refund|payment|balance|$n$);

-- ---------------------------------------------------------------- what is already there on the day this goes live
-- Nobody is written to or charged for the past. Reminder steps already behind us count as sent (staff still get their To do);
-- a guest already in gets no surprise hold: staff arrange that deposit; and a card refund marked sent without being sent
-- goes to Finance to check, never out by itself. Test: db/upgrade.
insert into app.booking_moment (booking_id, moment)
  select k.id, 'balance:' || o.id || ':' || extract(epoch from greatest(k.signed_at, coalesce(o.accepted_at, k.signed_at)))::bigint || ':' || h.n
  from app.booking k join lateral (select * from app.offer x where x.booking_id = k.id and x.status = 'accepted' order by x.accepted_at desc nulls last limit 1) o on true
  cross join jsonb_array_elements_text(app.setting('balance_reminders') -> 'hours') with ordinality h(x, n)
  where app.booking_balance_cents(k.id) > 0 and now() >= greatest(k.signed_at, coalesce(o.accepted_at, k.signed_at)) + make_interval(hours => h.x::integer) on conflict do nothing;
with s as (
  insert into app.booking_moment (booking_id, moment) select k.id, m from app.booking k cross join unnest(array['deposit_by_staff', 'deposit_no_card']) m
    where (k.status = 'checked_in' or (k.status = 'confirmed' and k.check_in < (now() at time zone 'America/Toronto')::date)) and k.check_out >= (now() at time zone 'America/Toronto')::date
      and exists (select from app.offer o where o.booking_id = k.id and o.status = 'accepted' and o.deposit_cents > 0)
      and not exists (select from app.payment h where h.booking_id = k.id and h.kind = 'deposit_hold' and h.status in ('held', 'captured', 'released')) on conflict do nothing returning booking_id, moment)
select app.todo_open('deposit', 'No deposit is held on ' || k.number, 'The guest is already in, so no hold is placed on their card by itself. Check if the deposit was arranged another way.', 'guest_support', '/staff/requests/' || k.id, 'nohold:' || k.id, 1, current_date)
  from s join app.booking k on k.id = s.booking_id where s.moment = 'deposit_by_staff';
select app.todo_open('refund', 'Check that a refund of ' || app.money(y.amount_cents) || ' on ' || k.number || ' was sent', 'It was marked sent here, and the site did not send it to the card processor. Look for it there. If it is missing, send it there; do not record it here again.', 'finance', '/staff/requests/' || k.id, 'refundcheck:' || y.id, 1, current_date)
  from app.payment y join app.booking k on k.id = y.booking_id where y.kind = 'refund' and y.status = 'succeeded' and y.provider in ('airwallex', 'helcim') and y.provider_ref is null;

revoke all on function app.refunds_open(), app.card_provider(text), app.deposits_no_card(), app.refund_source(uuid,integer), app.refund_failed(text), app.booking_balance_cents(uuid), app.balance_reminders(), app.balance_todo_close(), app.balance_todo_cancel() from public, anon, authenticated;
grant execute on function app.refunds_open(), app.card_provider(text), app.deposits_no_card(), app.refund_source(uuid,integer), app.refund_failed(text), app.booking_balance_cents(uuid), app.balance_reminders() to service_role;

update app.schema_marker set version = 144, applied_at = now();
