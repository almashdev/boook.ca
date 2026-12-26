-- 0242 REQ-135: a stay that is over keeps nothing open that was never used.
-- Before: a guest who accepted extra nights, did not pay them and left on the first day of those nights still owed them: the pay link stayed open and
-- reminders went out for two weeks. An ask that nobody had answered stayed on the list after the stay had ended or was cancelled.
-- The rule: leaving on or before the old check-out day takes unpaid extra nights off. Nights that were used stay owed. ported from carmacars REQ-1454.
-- Also: an email that was tried and is not out counts as waiting mail (its next try moves send_after, so it was missed).
-- And two faults found by pressing every button of every role: Today showed everybody's To dos to everybody (Finance was asked to answer a stay request),
-- and Done stood on a To do that refuses it, because it closes by itself.
-- Test: db/tests/78_stay_over.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- An accepted change nobody paid goes back to what was signed. One place for staff (Take the change back) and for a guest who left. True when nobody was told of it.
create function app.stay_ask_take_back(a app.stay_ask, p_note text) returns boolean
  language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; b jsonb := a.before; v_quiet boolean;
begin
  update app.booking set check_out = (b ->> 'check_out')::date, in_time_agreed = b ->> 'in_time', out_time_agreed = b ->> 'out_time', total_cents = (b ->> 'total_cents')::integer where id = a.booking_id returning * into k;
  update app.offer set quote = b -> 'quote', total_cents = (b ->> 'offer_total')::integer, accepted_at = (b ->> 'offer_accepted_at')::timestamptz where booking_id = k.id and status = 'accepted';
  update app.todo t set done_at = now() where t.done_at is null and exists (select from app.offer o where o.booking_id = k.id and t.ref like 'balance:' || o.id || ':%');
  update app.todo set done_at = now() where done_at is null and ref = 'taxcheck:' || a.id;
  delete from app.price_change where booking_id = k.id and told_at is null and at = a.accepted_at;
  v_quiet := found;
  update app.stay_ask set status = 'undone', staff_note = coalesce(p_note, staff_note), decided_by = app.me(), decided_at = now() where id = a.id;
  -- the owner was told that the stay is longer
  if a.kind = 'extend' and not v_quiet then perform app.owner_notice_stay(k.id, 'shorter'); end if;
  return v_quiet;
end $$;
revoke all on function app.stay_ask_take_back(app.stay_ask, text) from public, anon, authenticated;
grant execute on function app.stay_ask_take_back(app.stay_ask, text) to service_role;

select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$    update app.booking set check_out = (b ->> 'check_out')::date, in_time_agreed = b ->> 'in_time', out_time_agreed = b ->> 'out_time', total_cents = (b ->> 'total_cents')::integer where id = k.id;
    update app.offer set quote = b -> 'quote', total_cents = (b ->> 'offer_total')::integer, accepted_at = (b ->> 'offer_accepted_at')::timestamptz where booking_id = k.id and status = 'accepted';
    update app.todo t set done_at = now() where t.done_at is null and exists (select from app.offer o where o.booking_id = k.id and t.ref like 'balance:' || o.id || ':%');
    update app.todo set done_at = now() where done_at is null and ref = 'taxcheck:' || a.id;
    delete from app.price_change where booking_id = k.id and told_at is null and at = a.accepted_at;
    v_quiet := found;
    update app.stay_ask set status = 'undone', staff_note = coalesce(v_note, staff_note), decided_by = app.me(), decided_at = now() where id = a.id;
$o$, $n$    v_quiet := app.stay_ask_take_back(a, v_note);
$n$);

-- Called before a stay is checked out, and when it is cancelled.
create function app.stay_asks_end(p_booking uuid) returns void
  language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.stay_ask; k app.booking; v_quiet boolean;
begin
  select * into k from app.booking where id = p_booking for update;
  if k.status in ('confirmed', 'checked_in') then
    -- the newest change first; the first one that was paid, was used or has a later price on top of it stops the walk
    for a in select * from app.stay_ask where booking_id = k.id and status = 'accepted' and amount_cents > 0 order by accepted_at desc for update loop
      exit when a.kind <> 'extend' or a.before is null or (a.before ->> 'check_out')::date < (now() at time zone 'America/Toronto')::date
        or app.booking_balance_cents(k.id) < a.amount_cents or exists (select from app.price_change c where c.booking_id = k.id and c.at > a.accepted_at);
      v_quiet := app.stay_ask_take_back(a, 'The guest left before the extra nights, and they were not paid.');
      if not v_quiet then
        perform app.notice_add(k.customer_id, null, 'stay_ask_answer', 'Your extra nights to ' || to_char(a.want_date, 'Mon FMDD') || ' came off', 'You left before they started and they were not paid, so you owe nothing for them.',
          '/account/stays/' || k.number || '#change', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number))), 'stay_ask_answer:' || a.id || ':left');
      end if;
      perform app.activity_add('changed', 'booking', k.id::text, k.number || ': unpaid extra nights to ' || to_char(a.want_date, 'Mon FMDD') || ' came off, the guest left before them', '/staff/requests/' || k.id, app.me());
    end loop;
  end if;
  -- asks nobody can answer any more
  update app.todo t set done_at = now() where t.done_at is null and exists (select from app.stay_ask x where x.booking_id = p_booking and x.status = 'asked' and t.ref = 'stayask:' || x.id);
  update app.stay_ask set status = 'withdrawn' where booking_id = p_booking and status in ('asked', 'approved');
end $$;
revoke all on function app.stay_asks_end(uuid) from public, anon, authenticated;
grant execute on function app.stay_asks_end(uuid) to service_role;

select pg_temp.patch_fn('app.stay_check_out(uuid)'::regprocedure, $o$begin
  update app.booking$o$, $n$begin
  perform app.stay_asks_end(p_booking);
  update app.booking$n$);
select pg_temp.patch_fn('app.d_check_out(jsonb)'::regprocedure, $o$  update app.booking set status = 'checked_out'$o$, $n$  perform app.stay_asks_end((p ->> 'id')::uuid);
  update app.booking set status = 'checked_out'$n$);
select pg_temp.patch_fn('app.balance_todo_cancel()'::regprocedure, $o$begin
  update$o$, $n$begin
  perform app.stay_asks_end(new.id);
  update$n$);

-- stays that are over already: only the open asks, nobody is written to
update app.todo t set done_at = now() from app.stay_ask x join app.booking b on b.id = x.booking_id
  where t.done_at is null and t.ref = 'stayask:' || x.id and x.status = 'asked' and b.status in ('checked_out', 'completed', 'cancelled', 'declined');
update app.stay_ask x set status = 'withdrawn' from app.booking b where b.id = x.booking_id and x.status in ('asked', 'approved') and b.status in ('checked_out', 'completed', 'cancelled', 'declined');

select pg_temp.patch_fn('app.tick_housekeeping()'::regprocedure, $o$send_after < now() - interval '30 minutes'$o$, $n$(send_after < now() - interval '30 minutes' or attempts > 0 and created_at < now() - interval '30 minutes')$n$);

-- Why a To do cannot be closed by hand yet, or null. One rule for the button and for the refusal.
create function app.todo_waits_for(t app.todo) returns text
  language sql stable security definer set search_path = app, pg_temp as $$
  select case when t.kind = 'stay_request' and exists (select from app.booking k where 'booking:' || k.id = t.ref and k.status = 'requested') then 'the stay request is answered'
    when t.kind in ('lead', 'missed_call') and exists (select from app.lead d where 'lead:' || d.id = t.ref and d.status = 'new') then 'the lead is moved on from new' end $$;
revoke all on function app.todo_waits_for(app.todo) from public, anon, authenticated;
grant execute on function app.todo_waits_for(app.todo) to service_role;
select pg_temp.patch_fn('app.d_todo_close(jsonb)'::regprocedure, $o$  if t.kind = 'stay_request' and exists (select from app.booking k where 'booking:' || k.id = t.ref and k.status = 'requested') then
    raise exception 'This to-do closes by itself when the stay request is answered.' using errcode = 'P0409';
  end if;
  if t.kind in ('lead', 'missed_call') and exists (select from app.lead d where 'lead:' || d.id = t.ref and d.status = 'new') then
    raise exception 'This to-do closes by itself when the lead is moved on from new.' using errcode = 'P0409';
  end if;$o$, $n$  if app.todo_waits_for(t) is not null then raise exception 'This to-do closes by itself when %.', app.todo_waits_for(t) using errcode = 'P0409'; end if;$n$);
select pg_temp.patch_fn('app.s_tasks(jsonb)'::regprocedure, 'd.created_at, d.snoozed_until,', 'd.created_at, d.snoozed_until, app.todo_waits_for(d) as waits_for,');
-- Today: a person's own role, what nobody owns, and what is theirs by name. An Admin and the owner see everything. Tasks still has Everyone.
select pg_temp.patch_fn('app.s_today(jsonb)'::regprocedure, $o$      (select id, kind, title, detail, role, url, priority, due, created_at, assignee_staff_id, snoozed_until from app.todo
       where app.todo_seen(role, assignee_staff_id) and$o$, $n$      (select id, kind, title, detail, role, url, priority, due, created_at, assignee_staff_id, snoozed_until, app.todo_waits_for(d) as waits_for from app.todo d
       where app.todo_seen(role, assignee_staff_id) and (role is null or assignee_staff_id = app.me() or exists (select from app.staff s where s.id = app.me() and (s.role in (d.role, 'admin') or s.owner))) and$n$);

-- The hub is told when a text was made, so an old one is not sent late (almash hub 0044)
select pg_temp.patch_fn('app.texts_take(integer)'::regprocedure, $o$'from_number_id', 'shared')$o$, $n$'from_number_id', 'shared', 'written_at', c.created_at)$n$);

update app.schema_marker set version = 242, applied_at = now();
