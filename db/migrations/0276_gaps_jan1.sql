-- 0276_gaps_jan1: more nights approve themselves, an unread outside calendar stops instant booking, the late fee in true words,
-- times beside the dates, a notice of a new sign-in, and the offer seen before it is sent (platform REQ-150). See docs/changes/0276-gaps-jan1.md.
-- locks-ok: the chats are a few hundred rows, marked once; heal_tick_run holds one row for each job (a few dozen), so its delete takes milliseconds.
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


-- ---------------------------------------------------------------- an outside calendar that cannot be read
insert into app.setting (key, value, label, is_public) values ('feed_fail_tries', '3', 'Failed reads before an outside calendar counts as unread', false) on conflict (key) do nothing;

create function app.feed_tries() returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(1, coalesce((app.setting('feed_fail_tries'))::integer, 3)) $$;
/* A calendar of another site that failed the set number of times in a row: nights booked there may be missing here. */
create function app.calendar_unread(p_listing uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select from app.calendar_feed f where f.listing_id = p_listing and f.active and f.fails_in_row >= app.feed_tries()) $$;
revoke all on function app.feed_tries(), app.calendar_unread(uuid) from public, anon, authenticated;
grant execute on function app.feed_tries(), app.calendar_unread(uuid) to service_role;

-- told once for each time it breaks: the To do carries the moment of the last good read, so a new break is a new one
select pg_temp.patch_fn('app.feed_result(jsonb)'::regprocedure, $o$    if f.fails_in_row = 3 then
      perform app.alert_raise($o$, $n$    if f.active and f.fails_in_row >= app.feed_tries() and not exists (select from app.todo where ref = 'feed:' || f.id and done_at is null)
       and app.todo_open('feed', 'Fix the ' || f.name || ' calendar feed', v_title, 'operations', '/staff/calendar?listing=' || f.listing_id, 'feed:' || f.id || ':' || coalesce(extract(epoch from f.last_ok_at)::bigint, 0), 1, current_date) is not null then
      perform app.alert_raise($n$);
select pg_temp.patch_fn('app.feed_result(jsonb)'::regprocedure, $o$      perform app.todo_open('feed', 'Fix the ' || f.name || ' calendar feed', v_title, 'operations', '/staff/calendar?listing=' || f.listing_id, 'feed:' || f.id, 1, current_date);
$o$, '');
select pg_temp.patch_fn('app.feed_result(jsonb)'::regprocedure, $o$where ref = 'feed:' || f.id and done_at is null;$o$, $n$where (ref = 'feed:' || f.id or ref like 'feed:' || f.id || ':%') and done_at is null;$n$);
select pg_temp.patch_fn('app.feed_result(jsonb)'::regprocedure, $o$': the feed failed three times. Nights booked there may not be blocked here.'$o$,
  $n$': the feed failed ' || f.fails_in_row || ' times in a row. Nights booked there may not be blocked here, so new instant bookings wait as requests until it reads again.'$n$);
select pg_temp.patch_fn('app.listing_public(app.listing)'::regprocedure, $o$'instant_book', l.instant_book,$o$, $n$'instant_book', l.instant_book and not app.calendar_unread(l.id),$n$);
select pg_temp.patch_fn('app.quote_public(text, date, date, integer)'::regprocedure, $o$'instant_book', l.instant_book,$o$,
  $n$'instant_book', l.instant_book and not app.calendar_unread(l.id), 'check_in_time', coalesce(l.check_in_time, app.setting_text('check_in_time')), 'check_out_time', coalesce(l.check_out_time, app.setting_text('check_out_time')),$n$);
select pg_temp.patch_fn('app.capture(jsonb, text, text)'::regprocedure, $o$            when coalesce(p ->> 'how', 'instant') <> 'request' and app.holiday_code_in(v_msg)$o$,
  $n$            when coalesce(p ->> 'how', 'instant') <> 'request' and app.calendar_unread(v_listing.id) then 'Asked to book, but an outside calendar of this place cannot be read: sent as a request. Check that calendar first, then send the offer.'
            when coalesce(p ->> 'how', 'instant') <> 'request' and app.holiday_code_in(v_msg)$n$);
select pg_temp.patch_fn('app.capture(jsonb, text, text)'::regprocedure, $o$if v_listing.instant_book and jsonb_array_length(v_conflicts) = 0$o$,
  $n$if v_listing.instant_book and not app.calendar_unread(v_listing.id) and jsonb_array_length(v_conflicts) = 0$n$);
select pg_temp.patch_fn('app.capture(jsonb, text, text)'::regprocedure, $o$    'conflicts', v_conflicts, 'code', v_play.code,$o$,
  $n$    'check_in_time', case when v_booking.id is not null then app.stay_time(v_booking, true) end, 'check_out_time', case when v_booking.id is not null then app.stay_time(v_booking, false) end,
    'conflicts', v_conflicts, 'code', v_play.code,$n$);
select pg_temp.patch_fn('app.d_booking_status(jsonb)'::regprocedure, $o$'guests', k.guests, 'listing_title', l.title,$o$, $n$'guests', k.guests, 'check_in_time', app.stay_time(k, true), 'check_out_time', app.stay_time(k, false), 'listing_title', l.title,$n$);

-- ---------------------------------------------------------------- the times beside the dates of an offer
select pg_temp.patch_fn('app.offer_view(text)'::regprocedure, $o$'check_out', k.check_out, 'guests', k.guests,$o$, $n$'check_out', k.check_out, 'in_time', app.stay_time(k, true), 'out_time', app.stay_time(k, false), 'guests', k.guests,$n$);
select pg_temp.patch_fn('app.account_stay(text, text)'::regprocedure, $o$'check_out', k.check_out, 'guests', k.guests,$o$, $n$'check_out', k.check_out, 'in_time', app.stay_time(k, true), 'out_time', app.stay_time(k, false), 'guests', k.guests,$n$);

-- ---------------------------------------------------------------- more nights approve themselves
update app.setting set value = '{"auto": true, "pay_hours": 24}' || value where key = 'stay_asks';
-- owner_at: the owner was told of them. auto: the site said yes. pay_by: when accepted nights that are not paid come off again. paid_at: from then they count for the owner.
alter table app.stay_ask add column auto boolean not null default false, add column pay_by timestamptz, add column paid_at timestamptz, add column late_at timestamptz, add column owner_at timestamptz;

/* May these added nights be approved with no person: every night is free, no other request or offer wants one, every outside calendar
   is read, nobody on the team said no before, and nothing is open on the stay. Anything else waits for a person, as before. */
create function app.stay_ask_auto(k app.booking, p_out date) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((app.setting('stay_asks') ->> 'auto')::boolean, false)
    and now() < (k.check_out + app.stay_time(k, false)::time) at time zone 'America/Toronto'
    and exists (select from app.listing l where l.id = k.listing_id and l.status = 'live')
    and app.date_conflicts(k.listing_id, k.check_out, p_out, k.id) = '[]'::jsonb
    and not app.calendar_unread(k.listing_id)
    and not exists (select from app.stay_ask a where a.booking_id = k.id and a.kind = 'extend' and (a.status = 'undone' or a.status = 'declined' and a.decided_by is not null and coalesce(a.staff_note, '') not like 'Our yes ended%'))
    and not exists (select from app.stay_charge c where c.booking_id = k.id and c.status = 'proposed')
    and exists (select from app.offer o where o.booking_id = k.id and o.status = 'accepted')
    and app.booking_balance_cents(k.id) = 0 $$;
create function app.stay_ask_pay_hours() returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(1, coalesce((app.setting('stay_asks') ->> 'pay_hours')::integer, 24)) $$;
/* Added nights the site said yes to and nobody paid: the owner is not paid for them. p_all: with their taxes. */
create function app.unpaid_nights_cents(p_booking uuid, p_all boolean default false) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select case when coalesce(k.total_cents, k.estimate_cents) > app.stay_paid_cents(k.id) then
    coalesce((select sum(case when p_all then a.amount_cents else (a.quote ->> 'nights_cents')::integer end) from app.stay_ask a where a.booking_id = k.id and a.auto and a.status = 'accepted' and a.paid_at is null), 0) else 0 end::integer
  from app.booking k where k.id = p_booking $$;
/* Money for this stay may be on its way: the guest said it is sent, or a bank email that may be theirs waits on Payments (the rule of d_etransfer_declined). */
create function app.stay_money_waits(p_booking uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select from app.etransfer_said e where e.booking_id = p_booking and e.status = 'waiting')
    or exists (select from app.bank_receipt b cross join lateral app._bank_candidates(b) c where b.status = 'new' and c.item = 'stay:' || p_booking and (c.by_number or c.name_full or c.fits and cardinality(app._mail_numbers(b.memo)) = 0)) $$;
/* When added nights are to be paid: within the set hours, or by the check-out time they had before (p_out), never less than two hours from now. */
create function app.stay_ask_pay_by(k app.booking, p_out date) returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(now() + interval '2 hours', least(now() + make_interval(hours => app.stay_ask_pay_hours()), (p_out + app.stay_time(k, false)::time) at time zone 'America/Toronto')) $$;
revoke all on function app.stay_ask_pay_hours(), app.unpaid_nights_cents(uuid, boolean), app.stay_money_waits(uuid), app.stay_ask_pay_by(app.booking, date) from public, anon, authenticated;
grant execute on function app.stay_ask_pay_hours(), app.unpaid_nights_cents(uuid, boolean), app.stay_money_waits(uuid), app.stay_ask_pay_by(app.booking, date) to service_role;
revoke all on function app.stay_ask_auto(app.booking, date) from public, anon, authenticated;
grant execute on function app.stay_ask_auto(app.booking, date) to service_role;

-- a yes of the site ends with the check-out time: after it a person answers
select pg_temp.patch_fn('app.stay_ask_ends(app.stay_ask)'::regprocedure, $o$then a.decided_at + make_interval(hours => coalesce((app.setting('stay_asks') ->> 'approve_hours')::integer, 48)) end$o$,
  $n$then least(a.decided_at + make_interval(hours => coalesce((app.setting('stay_asks') ->> 'approve_hours')::integer, 48)),
    case when a.auto then (select (k.check_out + app.stay_time(k, false)::time) at time zone 'America/Toronto' from app.booking k where k.id = a.booking_id) end) end$n$);

select pg_temp.patch_fn('app.account_ask(text, text, jsonb)'::regprocedure, $o$q jsonb; a app.stay_ask; v_what text;
begin$o$, $n$q jsonb; a app.stay_ask; v_what text; v_auto boolean := false; v_until timestamp;
begin
  -- one at a time for a stay: a second press at the same second waits, and then reads that it was asked already
  select * into k from app.booking where id = k.id for update;$n$);
select pg_temp.patch_fn('app.account_ask(text, text, jsonb)'::regprocedure, $o$  perform app.todo_open('stay_ask', k.number || ': the guest asks for '$o$, $n$  if v_kind = 'extend' and a.amount_cents > 0 then v_auto := app.stay_ask_auto(k, v_date); end if;
  if v_auto then
    update app.stay_ask set status = 'approved', auto = true, decided_at = now() where id = a.id returning * into a;
    v_until := app.stay_ask_ends(a) at time zone 'America/Toronto';
    perform app.notice_add(k.customer_id, null, 'stay_ask_answer', 'Yes to your extra nights to ' || to_char(v_date, 'Mon FMDD') || ': ' || app.money(a.amount_cents),
      'The nights are free. Accept them on your stay page by ' || to_char(v_until, 'Mon FMDD, FMHH12:MI ') || case when extract(hour from v_until) < 12 then 'a.m.' else 'p.m.' end || '. They are then on your stay, and you pay them on the next page within ' || app.stay_ask_pay_hours() || ' hours, or before your check-out time if that is sooner. Not paid in time, they come off again and you owe nothing for them. Until you accept, someone else can still book them.',
      '/account/stays/' || k.number || '#change', k.check_out - (now() at time zone 'America/Toronto')::date <= 1, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number))), 'stay_ask_answer:' || a.id || ':approve');
    perform app.alert_raise('stay_ask', k.number || ': ' || v_what || ' approved by itself', 'The nights to ' || to_char(v_date, 'Mon FMDD') || ' were free. The guest has the price, ' || app.money(a.amount_cents) || ', and can accept and pay.' || coalesce(' The guest wrote: ' || a.note, ''), '/staff/requests/' || k.id || '#asks', 'stayask:' || a.id);
    if a.note is not null then
      perform app.todo_open('stay_ask', k.number || ': the guest wrote a note with their extra nights', a.note, 'guest_support', '/staff/requests/' || k.id || '#asks', 'stayasknote:' || a.id, 2, current_date);
    end if;
    perform app.activity_add('answered', 'booking', k.id::text, k.number || ': ' || v_what || ' approved by itself, the nights were free', '/staff/requests/' || k.id, null);
    perform app.live_bump(array['requests', 'todos']);
    return jsonb_build_object('id', a.id, 'approved', true, 'amount_cents', a.amount_cents);
  end if;
  perform app.todo_open('stay_ask', k.number || ': the guest asks for '$n$);
select pg_temp.patch_fn('app.account_ask(text, text, jsonb)'::regprocedure, $o$return jsonb_build_object('id', a.id);$o$, $n$return jsonb_build_object('id', a.id, 'approved', false);$n$);

-- accepted at the same second as another booking of the nights: the second one reads why, in plain words
select pg_temp.patch_fn('app.stay_ask_apply(uuid)'::regprocedure, $o$  update app.booking set check_out = coalesce(a.want_date, check_out), in_time_agreed = case when a.kind = 'early_check_in' then a.want_time else in_time_agreed end,
    out_time_agreed = case when a.kind = 'late_check_out' then a.want_time else out_time_agreed end, total_cents = coalesce(total_cents, estimate_cents) + a.amount_cents where id = k.id returning * into k;$o$, $n$  begin
  update app.booking set check_out = coalesce(a.want_date, check_out), in_time_agreed = case when a.kind = 'early_check_in' then a.want_time else in_time_agreed end,
    out_time_agreed = case when a.kind = 'late_check_out' then a.want_time else out_time_agreed end, total_cents = coalesce(total_cents, estimate_cents) + a.amount_cents where id = k.id returning * into k;
  exception when exclusion_violation then raise exception 'Some of those nights were taken meanwhile. Ask again for other nights.'; end;$n$);

select pg_temp.patch_fn('app.stay_ask_apply(uuid)'::regprocedure, $o$    perform app.owner_notice_stay(k.id, 'extended');$o$, $n$    -- the site said yes: the owner hears it when the nights are paid (stay_asks_paid)
    if not a.auto then perform app.owner_notice_stay(k.id, 'extended'); end if;$n$);
select pg_temp.patch_fn('app.stay_ask_take_back(app.stay_ask, text)'::regprocedure, $o$if a.kind = 'extend' and not v_quiet then$o$, $n$if a.kind = 'extend' and not v_quiet and not (a.auto and a.owner_at is null) then$n$);
select pg_temp.patch_fn('app.stay_ask_take_back(app.stay_ask, text)'::regprocedure, $o$  update app.stay_ask set status = 'undone',$o$, $n$  -- back to a last day that is today: what the guest reads about this says so, a second check-out reminder would only repeat it
  if a.kind = 'extend' and k.check_out <= (now() at time zone 'America/Toronto')::date then insert into app.booking_moment (booking_id, moment) values (k.id, 'check_out_due') on conflict do nothing; end if;
  update app.stay_ask set status = 'undone', owner_at = null,$n$);

-- accepting looks again: what was free when we said yes may not be now
select pg_temp.patch_fn('app.account_ask_accept(text, text, uuid)'::regprocedure, $o$  o := app.stay_ask_apply(a.id);$o$, $n$  if a.auto then
    if not app.nights_free(k.listing_id, k.check_out, a.want_date, k.id) then raise exception 'Some of those nights were taken meanwhile. Ask again for other nights.'; end if;
    if app.calendar_unread(k.listing_id) then raise exception 'We cannot check another calendar of this place right now. Try again in an hour. Or press No thank you and ask again: then a person answers you.'; end if;
    if app.date_conflicts(k.listing_id, k.check_out, a.want_date, k.id) <> '[]'::jsonb then raise exception 'Someone else asked for some of those nights meanwhile. Press No thank you and ask again: then a person answers you.'; end if;
    update app.stay_ask set pay_by = app.stay_ask_pay_by(k, k.check_out) where id = a.id;
  end if;
  o := app.stay_ask_apply(a.id);$n$);

-- accepted and not paid in time: the nights come off. One bad row never stops the others.
select pg_temp.patch_fn('app.stay_asks_close()'::regprocedure, $o$  if n > 0 then perform app.live_bump$o$, $n$  for a in select x.* from app.stay_ask x join app.booking b on b.id = x.booking_id where x.auto and x.status = 'accepted' and x.paid_at is null and x.pay_by < now() and b.status in ('confirmed', 'checked_in')
           and not exists (select from app.todo t where t.ref = 'staypay:' || x.id) loop
    begin
      -- the stay first, then the ask: the order every other change takes them in
      select * into k from app.booking where id = a.booking_id for update;
      select * into a from app.stay_ask where id = a.id for update;
      continue when a.status <> 'accepted' or a.paid_at is not null or k.status not in ('confirmed', 'checked_in');
      if app.booking_balance_cents(k.id) = 0 then perform app.stay_asks_paid(k.id); continue; end if;
      if app.stay_money_waits(k.id) then
        perform app.todo_open('balance', 'Extra nights not paid on ' || k.number || ': an e-Transfer may be on its way', app.money(app.booking_balance_cents(k.id)) || ' is open. Look for the e-Transfer first and record it. If it did not come, tell the guest on the stay, or take the nights off there.', 'finance', '/staff/requests/' || k.id || '#asks', 'staypay:' || a.id, 1, current_date);
      elsif app.booking_balance_cents(k.id) <> a.amount_cents or (a.before ->> 'check_out')::date < (now() at time zone 'America/Toronto')::date
        or k.status = 'checked_in' and now() > ((a.before ->> 'check_out')::date + app.stay_time(k, false)::time) at time zone 'America/Toronto'
        or exists (select from app.stay_ask x where x.booking_id = k.id and x.status = 'accepted' and x.accepted_at > a.accepted_at) or exists (select from app.price_change c where c.booking_id = k.id and c.at > a.accepted_at) then
        -- part is paid, more is open, the guest is in the place past the check-out time, or a later change stands on top: a person decides
        perform app.todo_open('balance', 'Extra nights not paid on ' || k.number, app.money(app.booking_balance_cents(k.id)) || ' is open. Collect it, or change the check-out day on the stay. The owner is not paid for these nights until they are paid.', 'finance', '/staff/requests/' || k.id || '#asks', 'staypay:' || a.id, 1, current_date);
      else
        perform app.stay_ask_take_back(a, 'They were not paid in time, so they came off. Ask again at any time and our team answers.');
        perform app.notice_add(k.customer_id, null, 'stay_ask_answer', 'Your extra nights to ' || to_char(a.want_date, 'Mon FMDD') || ' came off', 'They were not paid in time. Your stay ends on ' || to_char((a.before ->> 'check_out')::date, 'Mon FMDD') || ', as you first booked it, and you owe nothing for the extra nights. If you still want them, ask again on your stay page and our team answers.',
          '/account/stays/' || k.number || '#change', true, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number))), 'stay_ask_answer:' || a.id || ':unpaid');
        perform app.activity_add('changed', 'booking', k.id::text, k.number || ': extra nights to ' || to_char(a.want_date, 'Mon FMDD') || ' came off, not paid in time', '/staff/requests/' || k.id, null);
      end if;
      n := n + 1;
    exception when others then
      perform app.todo_open('balance', 'Extra nights not paid on ' || k.number, 'They could not be taken off by themselves. Look at the stay and decide.', 'finance', '/staff/requests/' || k.id || '#asks', 'staypay:' || a.id, 1, current_date);
    end;
  end loop;
  if n > 0 then perform app.live_bump$n$);

/* Called with every payment of a stay. Added nights that are paid now count for the owner. Money that came after the nights had come off
   puts them back when they are still free; when they are not, Finance gets a To do and the guest is told. */
create function app.stay_asks_paid(p_booking uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; a app.stay_ask; v_back boolean; v_tell boolean;
begin
  select * into k from app.booking where id = p_booking for update;
  select * into a from app.stay_ask x where x.booking_id = k.id and x.auto and x.status = 'undone' and x.late_at is null and x.decided_at > now() - interval '30 days' order by x.decided_at desc limit 1 for update;
  if found and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed') and app.stay_paid_cents(k.id) - k.price_credit_cents - coalesce(k.total_cents, k.estimate_cents) = a.amount_cents then
    update app.stay_ask set late_at = now() where id = a.id;
    v_back := k.status in ('confirmed', 'checked_in') and k.check_out = (a.before ->> 'check_out')::date and not app.calendar_unread(k.listing_id);
    if v_back then
      begin
        perform app.stay_ask_apply(a.id);
        update app.stay_ask set staff_note = null where id = a.id;
      exception when raise_exception or exclusion_violation then v_back := false;
      end;
    end if;
    -- "paid twice?" is answered by this
    update app.todo t set done_at = now() where t.done_at is null and t.ref in (select 'overpaid:' || y.id from app.payment y where y.booking_id = k.id);
    if v_back then
      select * into k from app.booking where id = k.id;
      perform app.notice_add(k.customer_id, null, 'stay_ask_answer', 'Your extra nights to ' || to_char(a.want_date, 'Mon FMDD') || ' are on your stay', 'Your payment of ' || app.money(a.amount_cents) || ' arrived and the nights were still free. You now check out on ' || to_char(k.check_out, 'Mon FMDD') || '.',
        '/account/stays/' || k.number, true, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number))), 'stay_ask_answer:' || a.id || ':late');
    else
      perform app.todo_open('refund', 'Paid too late for extra nights on ' || k.number, app.money(a.amount_cents) || ' arrived after the nights to ' || to_char(a.want_date, 'Mon FMDD') || ' had come off, and they could not be put back. Refund it, or agree on other nights with the guest.', 'finance', '/staff/requests/' || k.id, 'staylate:' || a.id, 1, current_date);
      perform app.notice_add(k.customer_id, null, 'stay_ask_answer', 'Your payment came after the extra nights had come off', 'We received ' || app.money(a.amount_cents) || ' for the nights to ' || to_char(a.want_date, 'Mon FMDD') || ', but they could not be put back on your stay. You still check out on ' || to_char(k.check_out, 'Mon FMDD') || '. Our team contacts you to give the money back or to agree on other nights.',
        '/account/stays/' || k.number, true, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Received', app.money(a.amount_cents)))), 'stay_ask_answer:' || a.id || ':late');
    end if;
  end if;
  if app.stay_paid_cents(k.id) >= coalesce(k.total_cents, k.estimate_cents) then
    v_tell := exists (select from app.stay_ask where booking_id = k.id and auto and status = 'accepted' and paid_at is null and owner_at is null);
    update app.stay_ask set paid_at = now(), owner_at = coalesce(owner_at, now()) where booking_id = k.id and auto and status = 'accepted' and paid_at is null;
    if found then
      update app.todo t set done_at = now() where t.done_at is null and t.ref in (select 'staypay:' || x.id from app.stay_ask x where x.booking_id = k.id);
      if v_tell then perform app.owner_notice_stay(k.id, 'extended'); end if;
      if exists (select from app.owner_statement s, jsonb_array_elements(s.lines) e where s.status = 'sent' and e ->> 'booking_id' = k.id::text and (e ->> 'base_cents')::integer < (app.stay_split(k.id) ->> 'base_cents')::integer) then
        perform app.todo_open('statement', 'Extra nights on ' || k.number || ' were paid after the owner''s statement', 'The statement with this stay is already sent, without these nights. Put the difference in the owner''s next payout.', 'finance', '/staff/statements/' || (select s.id from app.owner_statement s, jsonb_array_elements(s.lines) e where s.status = 'sent' and e ->> 'booking_id' = k.id::text order by s.period desc limit 1), 'priceowner:' || k.id || ':' || extract(epoch from now())::bigint, 2, current_date);
      end if;
    end if;
  end if;
end $$;
revoke all on function app.stay_asks_paid(uuid) from public, anon, authenticated;
grant execute on function app.stay_asks_paid(uuid) to service_role;
select pg_temp.patch_fn('app.booking_settle(uuid)'::regprocedure, $o$  perform app.live_bump(array['requests', 'calendar', 'money']);$o$, $n$  perform app.stay_asks_paid(k.id);
  select * into k from app.booking where id = k.id;
  perform app.live_bump(array['requests', 'calendar', 'money']);$n$);
-- cancelled too: what was kept is shared over the stay without the nights nobody paid
select pg_temp.patch_fn('app.stay_split(uuid)'::regprocedure, $o$  if k.status = 'cancelled' then$o$, $n$  v_base := greatest(v_base - app.unpaid_nights_cents(k.id), 0);
  v_total := greatest(v_total - app.unpaid_nights_cents(k.id, true), 0);
  if k.status = 'cancelled' then$n$);
-- a payment taken back: nights that were paid with it are unpaid again, the newest first, with a new day to pay by
select pg_temp.patch_fn('app.d_payment_fix(jsonb)'::regprocedure, $o$r jsonb := '{}'; j app.journal;$o$, $n$r jsonb := '{}'; j app.journal; a app.stay_ask; v_open integer; v_by timestamptz;$n$);
select pg_temp.patch_fn('app.d_payment_fix(jsonb)'::regprocedure, $o$    update app.booking set paid_at = null where id = k.id;$o$, $n$    update app.booking set paid_at = null where id = k.id;
    v_open := coalesce(k.total_cents, k.estimate_cents) - v_left;
    for a in select x.* from app.stay_ask x where x.booking_id = k.id and x.auto and x.status = 'accepted' and x.paid_at is not null order by x.accepted_at desc for update loop
      exit when v_open <= 0;
      v_open := v_open - a.amount_cents;
      update app.stay_ask set paid_at = null, pay_by = app.stay_ask_pay_by(k, (a.before ->> 'check_out')::date) where id = a.id returning pay_by into v_by;
      -- a To do about them from before is answered: a new one may open
      update app.todo set ref = ref || ':' || extract(epoch from now())::bigint where ref = 'staypay:' || a.id and done_at is not null;
    end loop;$n$);
select pg_temp.patch_fn('app.d_payment_fix(jsonb)'::regprocedure, $o$ || ' left to pay.' else '' end,$o$, $n$ || ' left to pay.' || case when v_by is not null and k.status in ('confirmed', 'checked_in') then ' Pay it by ' || to_char(v_by at time zone 'America/Toronto', 'Mon FMDD, FMHH12:MI am') || ', or your extra nights may come off again.' else '' end else '' end,$n$);

-- the words of a yes by staff said that paying adds the change: accepting does
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$ || ' and pay there to add it. Nothing is charged until you do.'$o$, $n$ || '. It is then on your stay, and you pay it on the next page. Nothing is charged until you pay.'$n$);
select pg_temp.patch_fn('app.account_stay_plan(text, text)'::regprocedure, $o$'ends_at', app.stay_ask_ends(a),$o$, $n$'ends_at', app.stay_ask_ends(a), 'auto', a.auto, 'pay_by', case when a.status = 'accepted' and a.paid_at is null and k.status in ('confirmed', 'checked_in') then a.pay_by end, 'pay_hours', case when a.auto then app.stay_ask_pay_hours() end,$n$);
select pg_temp.patch_fn('app.s_stay_asks(jsonb)'::regprocedure, $o$'ends_at', app.stay_ask_ends(a),$o$, $n$'ends_at', app.stay_ask_ends(a), 'auto', a.auto, 'pay_by', case when a.status = 'accepted' and a.paid_at is null then a.pay_by end,$n$);

-- a stay that staff move: what was asked was about the other place
select pg_temp.patch_fn('app.d_stay_move(jsonb)'::regprocedure, $o$  perform app.owner_notice_stay(k.id, 'moved_away', v_to.location_label);$o$, $n$  update app.todo t set done_at = now() where t.done_at is null and exists (select from app.stay_ask x where x.booking_id = k.id and x.status in ('asked', 'approved') and t.ref = 'stayask:' || x.id);
  update app.stay_ask set status = 'declined', staff_note = 'Your stay moved to another place since. Ask again at any time.', decided_at = now(), decided_by = null where booking_id = k.id and status in ('asked', 'approved');
  perform app.owner_notice_stay(k.id, 'moved_away', v_to.location_label);$n$);

-- ---------------------------------------------------------------- the late check-out fee: proposed, and the hold named only when there is one
-- after nights came off, the guest is late from the moment they came off
select pg_temp.patch_fn('app.tick_operations()'::regprocedure, $o$(b.check_out + app.stay_time(b, false)::time) at time zone 'America/Toronto' as out_at$o$,
  $n$greatest((b.check_out + app.stay_time(b, false)::time) at time zone 'America/Toronto', (select max(x.decided_at) from app.stay_ask x where x.booking_id = b.id and x.kind = 'extend' and x.status = 'undone')) as out_at$n$);
select pg_temp.patch_fn('app.tick_operations()'::regprocedure, $o$declare k record;$o$, $n$declare v_charge uuid; v_one jsonb; k record;$n$);
-- each stay by itself: one that cannot be handled is told to staff once a day and the others go on. Its emails go out only when its changes stand.
select pg_temp.patch_fn('app.tick_operations()'::regprocedure, $o$    if now() > k.out_at + make_interval(mins => (app.setting('late_checkout_grace_minutes'))::integer) then
      insert into app.booking_moment (booking_id, moment) values (k.id, 'late_check_out') on conflict do nothing;
      if found then
        v_mails := v_mails || (app.booking_mail((select b from app.booking b where b.id = k.id)) || jsonb_build_object('mail', 'late_check_out_notice', 'fee', case when v_fee > 0 then app.money(v_fee) end));
        perform app.alert_raise('late_check_out', 'Guest still in after check-out: ' || k.number, 'The check-out time has passed. Call the guest, then check the stay out.', '/staff/requests/' || k.id, 'late:' || k.id);
      end if;
    end if;
    if v_fee > 0 and now() > k.out_at + make_interval(mins => (app.setting('late_checkout_fee_minutes'))::integer) then
      insert into app.booking_moment (booking_id, moment) values (k.id, 'late_check_out_fee') on conflict do nothing;
      if found then
        perform app.charge_open(k.id, 'late_check_out', 1, v_fee, 'The guests were still in after the check-out time.', null);
        perform app.todo_open('charge', 'Late check-out fee on ' || k.number, 'Charge it from the deposit hold or waive it.', 'finance', '/staff/requests/' || k.id, 'late_fee:' || k.id, 2, current_date);
        v_mails := v_mails || (app.booking_mail((select b from app.booking b where b.id = k.id)) || jsonb_build_object('mail', 'late_check_out_fee', 'amount', app.money(v_fee)));
      end if;
    end if;$o$,
  $n$    begin
    v_one := '[]'::jsonb;
    if now() > k.out_at + make_interval(mins => (app.setting('late_checkout_grace_minutes'))::integer) then
      insert into app.booking_moment (booking_id, moment) values (k.id, 'late_check_out') on conflict do nothing;
      if found then
        v_one := v_one || (app.booking_mail((select b from app.booking b where b.id = k.id)) || jsonb_build_object('mail', 'late_check_out_notice', 'fee', case when v_fee > 0 then app.money(v_fee) end));
        perform app.alert_raise('late_check_out', 'Guest still in after check-out: ' || k.number, 'The check-out time has passed. Call the guest, then check the stay out.', '/staff/requests/' || k.id, 'late:' || k.id);
      end if;
    end if;
    if v_fee > 0 and now() > k.out_at + make_interval(mins => (app.setting('late_checkout_fee_minutes'))::integer) then
      insert into app.booking_moment (booking_id, moment) values (k.id, 'late_check_out_fee') on conflict do nothing;
      -- a fee that still waits for a decision (before the stay grew longer) is not proposed a second time
      if found and not exists (select from app.stay_charge c where c.booking_id = k.id and c.kind = 'late_check_out' and c.status = 'proposed') then
        v_charge := app.charge_open(k.id, 'late_check_out', 1, v_fee, 'The guests were still in after the check-out time.', null);
        -- charge_open opened the To do and told the guest in the account: the email is this one, not two
        update app.notice set emailed = true where once_key = 'charge-proposed:' || v_charge;
        v_one := v_one || (app.booking_mail((select b from app.booking b where b.id = k.id)) || (select jsonb_build_object('mail', 'late_check_out_fee', 'amount', app.money(c.amount_cents), 'answer_by', c.answer_by,
          'held', exists (select from app.payment y where y.booking_id = k.id and y.kind = 'deposit_hold' and y.status = 'held')) from app.stay_charge c where c.id = v_charge));
      end if;
    end if;
    v_mails := v_mails || v_one;
    exception when others then
      raise warning 'late check-out of %: %', k.number, sqlerrm;
      perform app.alert_raise('late_check_out', 'The late check-out of ' || k.number || ' needs a look', 'The notice or the fee could not be made by itself. Call the guest, then check the stay out.', '/staff/requests/' || k.id, 'latefault:' || k.id || ':' || (now() at time zone 'America/Toronto')::date);
    end;$n$);

-- ---------------------------------------------------------------- a sign-in on a new device, a changed email, changed payout details
-- the devices a person has signed in on. Only a hash, so the table opens nothing.
create table app.customer_device (customer_id uuid not null references app.customer(id) on delete cascade, device_hash text not null, label text not null, first_at timestamptz not null default now(), last_at timestamptz not null default now(), primary key (customer_id, device_hash));
alter table app.customer_device enable row level security;
revoke all on app.customer_device from public, anon, authenticated;

/* Called after every sign-in, whichever way it was made (the emailed link, a claimed business page; the site and the app). */
create function app.account_device(p_session text, p_device text, p_label text default null) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.account_who(p_session); v_dev text := app.token_hash(p_device); v_label text := left(coalesce(nullif(btrim(p_label), ''), 'A device'), 80); v_at timestamp := now() at time zone 'America/Toronto'; v_known boolean;
begin
  if v is null or coalesce(p_device, '') !~ '^[a-f0-9]{32,64}$' then return; end if;
  perform from app.customer where id = v for update;
  -- only for a person whose devices we know: nobody gets a notice for their first sign-in, or for the sessions from before this rule
  v_known := exists (select from app.customer_device where customer_id = v);
  insert into app.customer_device as d (customer_id, device_hash, label) values (v, v_dev, v_label) on conflict (customer_id, device_hash) do nothing;
  if not found then update app.customer_device set last_at = now(), label = v_label where customer_id = v and device_hash = v_dev; return; end if;
  if v_known then
    perform app.notice_add(v, null, 'security_new_sign_in', 'New sign-in to your account', v_label || ' signed in on ' || to_char(v_at, 'Mon FMDD, FMHH12:MI ') || case when extract(hour from v_at) < 12 then 'a.m.' else 'p.m.' end
      || ' Toronto time. Was it you? Then there is nothing to do. If not, sign out your other devices on your profile and change the password of your email, because our sign-in links go there.', '/account/profile#devices', false, '{}'::jsonb, 'security_new_sign_in:' || app.token_hash(p_session));
  end if;
end $$;

create function app.account_end_others(p_session text, p_device text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.account_who(p_session); n integer;
begin
  if v is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  update app.customer_session set ended_at = now() where customer_id = v and ended_at is null and token_hash <> app.token_hash(p_session);
  get diagnostics n = row_count;
  -- a device that was put out is new again the next time, so that sign-in is told
  if p_device ~ '^[a-f0-9]{32,64}$' then
    insert into app.customer_device (customer_id, device_hash, label) values (v, app.token_hash(p_device), 'This device') on conflict (customer_id, device_hash) do nothing;
    delete from app.customer_device where customer_id = v and device_hash <> app.token_hash(p_device);
  end if;
  -- alerts stop on every phone; the one in use turns its own on again
  delete from app.push_device where customer_id = v;
  delete from app.customer_login where customer_id = v and used_at is null;
  insert into app.audit_log (actor, action, subject) values ('customer', 'other_devices_signed_out', v::text);
  return jsonb_build_object('ended', n);
end $$;
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$  delete from app.push_device where customer_id = v;$o$, $n$  delete from app.push_device where customer_id = v;
  delete from app.customer_device where customer_id = v;
  -- their chats stay for the record of the team, with no name and no address, and no device opens them again
  update app.chat_thread set visitor_key = case when booking_id is null then encode(sha256(gen_random_uuid()::text::bytea), 'hex') end, name = null, email = null, status = 'closed', closed_at = coalesce(closed_at, now()) where customer_id = v or customer_id is null and email = lower(btrim(v_email));$n$);

create function app.customer_email_told() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  -- links sent to the old address and every open session end with it
  delete from app.customer_login where customer_id = new.id and used_at is null;
  update app.customer_session set ended_at = now() where customer_id = new.id and ended_at is null;
  delete from app.push_device where customer_id = new.id;
  perform app.notice_add(new.id, null, 'security_email_changed', 'Your sign-in email changed', 'You now sign in to BOOOK with ' || app.biz_claim_mask(new.email) || '. The address before it no longer works for signing in, and every device was signed out. If you did not ask for this, reply to this email at once.',
    '/account/profile', false, jsonb_build_object('also', old.email), 'security_email_changed:' || new.id || ':' || extract(epoch from clock_timestamp()));
  return null;
end $$;
create trigger customer_email_told after update of email on app.customer for each row
  when (old.email is not null and new.email is not null and lower(new.email) is distinct from lower(old.email) and new.deleted_at is null and new.email not like '%@deleted.invalid') execute function app.customer_email_told();
-- a changed email is told to both addresses, and the account keeps it once
select pg_temp.patch_fn('app.notices_to_email(integer)'::regprocedure, $o$'customer_id', m.customer_id)), '[]'::jsonb)$o$, $n$'customer_id', m.customer_id, 'also', case when m.code = 'security_email_changed' then m.data ->> 'also' end)), '[]'::jsonb)$n$);

select pg_temp.patch_fn('app.owner_bank_save(text, jsonb)'::regprocedure, $o$  insert into app.audit_log (actor, action, subject, detail)$o$, $n$  perform app.notice_add(o.customer_id, null, 'security_payout_changed', 'Your payout account was saved', 'Your payouts now go to the bank account ending in ' || (p ->> 'account_last4') || '. We check it before the first payout. If you did not do this, reply to this email at once.',
    '/owner/payouts', false, '{}'::jsonb, 'security_payout_changed:' || (select b.id from app.payout_bank b where b.party_id = o.id and b.is_current order by b.created_at desc limit 1));
  insert into app.audit_log (actor, action, subject, detail)$n$);

-- ---------------------------------------------------------------- the offer, seen before it is sent
/* Runs the real send and takes every change back, so the numbers, the discount rules and the refusals are those of the send itself. */
create function app.d_offer_preview(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb;
begin
  begin
    r := app.d_offer_send(p);
    raise exception 'taken back' using errcode = 'BKPRE';
  exception when sqlstate 'BKPRE' then null;
  end;
  return r - 'offer_id' - 'offer_token' || jsonb_build_object('preview', true);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:payment_fix' then$o$, $n$    when 'staff_do:offer_preview' then return app.d_offer_preview(p);
    when 'staff_do:payment_fix' then$n$);

revoke all on function app.account_device(text, text, text), app.account_end_others(text, text), app.customer_email_told(), app.d_offer_preview(jsonb) from public, anon, authenticated;
grant execute on function app.account_device(text, text, text), app.account_end_others(text, text), app.customer_email_told(), app.d_offer_preview(jsonb) to service_role;

-- ---------------------------------------------------------------- a chat belongs to the person who wrote it
/* The chat of this device that this person may read: a signed-in guest their own, a visitor one that no account wrote in. A guest who signs in
   goes on with the chat they began before, when it names nobody or has their own address. */
-- a chat from before this release that carries a name or an address was often written by a signed-in guest, and nothing says by whom: it is
-- read only by the account with that address, never by whoever uses the device next
alter table app.chat_thread add column sign_in_only boolean not null default false;
update app.chat_thread set sign_in_only = true where visitor_key is not null and customer_id is null and (name is not null or email is not null);
create function app.visitor_thread(p_key text, p_customer uuid, p_closed boolean) returns app.chat_thread language sql stable security definer set search_path = app, pg_temp as $$
  select t from app.chat_thread t where t.visitor_key = p_key and (t.status <> 'closed' or p_closed and t.closed_at > now() - interval '1 hour')
    and (t.customer_id is not distinct from p_customer and not (p_customer is null and t.sign_in_only) or t.customer_id is null and (t.name is null and t.email is null or t.email = (select lower(c.email) from app.customer c where c.id = p_customer)))
  order by t.created_at desc limit 1 $$;
revoke all on function app.visitor_thread(text, uuid, boolean) from public, anon, authenticated;
grant execute on function app.visitor_thread(text, uuid, boolean) to service_role;
drop function app.visitor_chat_read(text);
create function app.visitor_chat_read(p_key text, p_customer uuid default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare t app.chat_thread;
begin
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' then return jsonb_build_object('on', coalesce((app.setting('chat_on'))::boolean, true), 'messages', '[]'::jsonb); end if;
  t := app.visitor_thread(p_key, p_customer, true);
  if t.id is not null then update app.chat_thread set guest_seen_at = now() where id = t.id; end if;
  return jsonb_build_object('on', coalesce((app.setting('chat_on'))::boolean, true), 'status', t.status, 'name', t.name, 'email', t.email,
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'author', m.author, 'body', m.body, 'at', m.created_at,
      'by', case when m.author = 'staff' then coalesce(split_part((select name from app.staff where id = m.staff_id and not app.is_agent(id)), ' ', 1), 'BOOOK') end) order by m.id), '[]'::jsonb)
      from app.chat_message m where m.thread_id = t.id));
end $$;
revoke all on function app.visitor_chat_read(text, uuid) from public, anon, authenticated;
grant execute on function app.visitor_chat_read(text, uuid) to service_role;
-- p.customer is set by our server from the session, never by the page
select pg_temp.patch_fn('app.visitor_chat_send(text, text, jsonb)'::regprocedure, 'declare t app.chat_thread;', $n$declare v_customer uuid := nullif(p ->> 'customer', '')::uuid; t app.chat_thread;$n$);
select pg_temp.patch_fn('app.visitor_chat_send(text, text, jsonb)'::regprocedure, $o$  select * into t from app.chat_thread where visitor_key = p_key and status <> 'closed' order by created_at desc limit 1 for update;$o$,
  $n$  select * into t from app.chat_thread where id = (app.visitor_thread(p_key, v_customer, false)).id for update;$n$);
select pg_temp.patch_fn('app.visitor_chat_send(text, text, jsonb)'::regprocedure, '(visitor_key, name, email, page, status) values (p_key,', '(visitor_key, customer_id, name, email, page, status) values (p_key, v_customer,');
select pg_temp.patch_fn('app.visitor_chat_send(text, text, jsonb)'::regprocedure, $o$set status = 'waiting', last_at = now(), name =$o$, $n$set status = 'waiting', customer_id = coalesce(customer_id, v_customer), last_at = now(), name =$n$);
select pg_temp.patch_fn('app.visitor_chat_send(text, text, jsonb)'::regprocedure, 'app.visitor_chat_read(p_key)', 'app.visitor_chat_read(p_key, v_customer)');

-- ---------------------------------------------------------------- a failed job stays visible until its next good run (kit 0.123.0)
select pg_temp.patch_fn('app.heal_signals(timestamptz)'::regprocedure, $o$where not t.ok and t.at > p_now - interval '2 hours' and t.job <> 'heal'$o$, $n$where not t.ok and t.job <> 'heal'$n$);
-- and one that is no longer in the plan is forgotten
select pg_temp.patch_fn('app.heal_tick_report(jsonb,timestamptz)'::regprocedure, $o$    continue when coalesce(r ->> 'name', '')$o$, $n$    if jsonb_typeof(r -> 'plan') = 'array' and r -> 'plan' <> '[]' then delete from app.heal_tick_run t where not t.ok and not (r -> 'plan' ? t.job); end if;
    continue when coalesce(r ->> 'name', '')$n$);
-- failures from before the longest pace (a week) belong to jobs that are gone: no alarm about them on the first run
delete from app.heal_tick_run where not ok and at < now() - interval '8 days';

update app.schema_marker set version = 276, applied_at = now();
