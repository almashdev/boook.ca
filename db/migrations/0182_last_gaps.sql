-- 0182 The last gaps in stays and money.
-- 1. A yes to a guest's change ends: not accepted within the hours in stay_asks.approve_hours (48), it closes and the guest is told.
-- 2. A stay that grows past the length of a short-stay tax opens a Finance To do: a person decides if tax goes back. The
--    City's page does not say what happens to tax already charged, so nothing goes back by itself.
-- 3. The Finance refund limit counts everything given back on the stay, not each refund alone.
-- 4. An instant offer for an address we already know under another name goes to that address by email only.
-- 5. The management agreement says what the page asks for: a typed name and a drawn signature.
-- 6. To dos for Admins show to Admins only (kit 0.70.4, REQ-116).
-- Test: db/tests/74_last_gaps.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- 1. a yes that ends
update app.setting set value = value || '{"approve_hours": 48}' where key = 'stay_asks' and not value ? 'approve_hours';
-- a yes given before this day gets its full time from now
update app.stay_ask set decided_at = now() where status = 'approved';
create function app.stay_ask_ends(a app.stay_ask) returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select case when a.status = 'approved' then a.decided_at + make_interval(hours => coalesce((app.setting('stay_asks') ->> 'approve_hours')::integer, 48)) end $$;
create function app.stay_asks_close() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.stay_ask; k app.booking; n integer := 0;
begin
  for a in select * from app.stay_ask x where x.status = 'approved' and app.stay_ask_ends(x) < now() for update skip locked loop
    select * into k from app.booking where id = a.booking_id;
    update app.stay_ask set status = 'declined', staff_note = 'Our yes ended because it was not accepted in time. Ask again at any time.' where id = a.id;
    if k.status in ('confirmed', 'checked_in') then
      perform app.notice_add(k.customer_id, null, 'stay_ask_answer', 'The change to your stay has ended', 'It was not accepted in time, so your stay ' || k.number || ' is as you booked it. Nothing was charged. Ask again at any time.',
        '/account/stays/' || k.number || '#change', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number))), 'stay_ask_answer:' || a.id || ':ended');
    end if;
    perform app.activity_add('changed', 'booking', k.id::text, k.number || ': the approved change ended, not accepted in time', '/staff/requests/' || k.id, null);
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['requests']); end if;
  return n;
end $$;
revoke all on function app.stay_ask_ends(app.stay_ask), app.stay_asks_close() from public, anon, authenticated;
grant execute on function app.stay_ask_ends(app.stay_ask), app.stay_asks_close() to service_role;
select pg_temp.patch_fn('app.tick_operations()'::regprocedure, $o$(app.setting('late_checkout_fee_cents'))::integer;
begin$o$, $n$(app.setting('late_checkout_fee_cents'))::integer;
begin
  perform app.stay_asks_close();$n$);
select pg_temp.patch_fn('app.account_ask_accept(text,text,uuid)'::regprocedure, $o$  o := app.stay_ask_apply(a.id);$o$, $n$  if app.stay_ask_ends(a) < now() then raise exception 'This has ended. Ask again and we answer you.'; end if;
  o := app.stay_ask_apply(a.id);$n$);
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$v_body := 'Accept it on your stay page and pay there to add it. Nothing is charged until you do.'; end if;$o$,
  $n$v_body := 'Accept it on your stay page by ' || (select to_char(app.stay_ask_ends(x) at time zone 'America/Toronto', 'Mon FMDD, FMHH12:MI ') || case when extract(hour from app.stay_ask_ends(x) at time zone 'America/Toronto') < 12 then 'a.m.' else 'p.m.' end from app.stay_ask x where x.id = a.id) || ' and pay there to add it. Nothing is charged until you do.'; end if;$n$);
select pg_temp.patch_fn('app.account_stay_plan(text,text)'::regprocedure, $o$'staff_note', a.staff_note,$o$, $n$'staff_note', a.staff_note, 'ends_at', app.stay_ask_ends(a),$n$);
select pg_temp.patch_fn('app.s_stay_asks(jsonb)'::regprocedure, $o$'staff_note', a.staff_note,$o$, $n$'staff_note', a.staff_note, 'ends_at', app.stay_ask_ends(a),$n$);

-- ---------------------------------------------------------------- 2. tax for short stays on a stay that is no longer short
select pg_temp.patch_fn('app.stay_ask_apply(uuid)'::regprocedure, $o$    perform app.owner_notice_stay(k.id, 'extended');$o$, $n$    perform app.owner_notice_stay(k.id, 'extended');
    declare t record; begin
      select coalesce(sum((l ->> 'amount_cents')::integer), 0)::integer as cents, min(x.max_nights) as nights into t
        from jsonb_array_elements(o.quote -> 'lines') l join lateral (select r.max_nights from app.tax_rule r join app.listing g on g.id = k.listing_id
          where r.active and 'tax_' || r.code = l ->> 'code' and (r.city_id is null or r.city_id = g.city_id) order by r.city_id nulls last limit 1) x on true
       where coalesce((l ->> 'tax')::boolean, false) and x.max_nights between (select (y.before ->> 'check_out')::date from app.stay_ask y where y.id = a.id) - k.check_in and k.check_out - k.check_in - 1;
      if t.cents > 0 then
        perform app.todo_open('tax_check', 'Check the short-stay tax on ' || k.number, 'The stay is now ' || (k.check_out - k.check_in) || ' nights. The tax for stays up to ' || t.nights || ' nights was charged before: ' || app.money(t.cents)
          || '. Ask the accountant if it goes back to the guest. If so, refund it on the stay.', 'finance', '/staff/requests/' || k.id, 'taxcheck:' || a.id, 2, current_date);
      end if;
    end;$n$);
-- the change that passed the limit is taken back: so is its question
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$t.ref like 'balance:' || o.id || ':%');$o$, $n$t.ref like 'balance:' || o.id || ':%');
    update app.todo set done_at = now() where done_at is null and ref = 'taxcheck:' || a.id;$n$);

-- ---------------------------------------------------------------- 3. the refund limit counts the whole stay
select pg_temp.patch_fn('app.d_refund(jsonb)'::regprocedure, $o$  if v_amount is null or v_amount <= 0 or v_amount <= (app.setting('refund_finance_limit_cents'))::integer then return app.refund_do(p); end if;
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;$o$, $n$  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;
  -- what was given back before counts too: a large refund cut in parts still goes to an Admin
  if v_amount is null or v_amount <= 0 or v_amount + coalesce((select sum(amount_cents) from app.payment where booking_id = k.id and kind = 'refund' and status in ('succeeded', 'pending')), 0) <= (app.setting('refund_finance_limit_cents'))::integer then return app.refund_do(p); end if;$n$);
select pg_temp.patch_fn('app.d_refund(jsonb)'::regprocedure, $o$'Above the Finance limit: an Admin$o$, $n$'Above the Finance limit for one stay: an Admin$n$);

-- ---------------------------------------------------------------- 4. an instant offer for a known address
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, $o$    'offer_token', (select token from app.offer where booking_id = v_booking.id and status = 'sent'));$o$,
  $n$    'offer_token', (select token from app.offer where booking_id = v_booking.id and status = 'sent'),
    -- the address is known under another name: the links go to its inbox, never to this screen
    'by_email', v_booking.id is not null and (select lower(trim(name)) is distinct from lower(v_name) from app.customer where id = v_customer));$n$);

-- ---------------------------------------------------------------- 5. the signature words
insert into app.agreement_template (version, title, kind, body, created_at)
select 'mgmt-2026-12', title, kind, replace(body, 'Typing a full name and pressing Sign is the owner''s signature.', 'Typing a full name, drawing a signature and pressing Sign is the owner''s signature.'), now()
from app.agreement_template where version = 'mgmt-2026-11';
do $$ begin if (select body from app.agreement_template where version = 'mgmt-2026-12') not like '%drawing a signature%' then raise exception 'the signature words were not found'; end if; end $$;

-- ---------------------------------------------------------------- 6. Admin To dos (kit 0.70.4, sql/todo-admin.sql.tmpl)
-- To dos only an Admin can act on (kit 0.70.4). After alerts.sql.tmpl and after the business has given app.todo its own
-- role and person columns. The kit writes To dos about bug reports, crashes, self-healing, AI spend and the social plan
-- without a role: a list that shows a To do without a role to everyone then showed them to every staff member, with
-- links that answer "not found". Here they get the role admin. A business that names a role itself keeps it.
-- Every list and count of To dos for staff adds: and app.todo_seen(role, <person column>).
-- app.staff: id uuid, role text, owner boolean, active boolean.
create function app.todo_admin_role() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  new.role := 'admin';
  return new;
end $$;
revoke all on function app.todo_admin_role() from public, anon, authenticated, service_role;
create trigger todo_admin_role before insert on app.todo for each row
  when (new.role is null and split_part(new.source, ':', 1) in ('bug', 'crash', 'heal', 'heal_breaker', 'ai_spend_alert', 'ai_spend_stop', 'social'))
  execute function app.todo_admin_role();
update app.todo set role = 'admin'
  where role is null and split_part(source, ':', 1) in ('bug', 'crash', 'heal', 'heal_breaker', 'ai_spend_alert', 'ai_spend_stop', 'social');

-- An Admin To do shows to Admins and to the person one of them gave it to. With no signed-in person it stays hidden.
create function app.todo_seen(p_role text, p_person uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select p_role is distinct from 'admin' or exists (select 1 from app.staff s
    where s.id = nullif(current_setting('app.staff_id', true), '')::uuid and s.active and (s.role = 'admin' or s.owner or s.id = p_person)) $$;
revoke all on function app.todo_seen(text, uuid) from public, anon, authenticated;
grant execute on function app.todo_seen(text, uuid) to service_role;
select pg_temp.patch_fn('app.s_tasks(jsonb)'::regprocedure, $o$from app.todo d where d.done_at$o$, $n$from app.todo d where app.todo_seen(d.role, d.assignee_staff_id) and d.done_at$n$);
select pg_temp.patch_fn('app.s_today(jsonb)'::regprocedure, $o$from app.todo where done_at is null)$o$, $n$from app.todo where app.todo_seen(role, assignee_staff_id) and done_at is null)$n$);
select pg_temp.patch_fn('app.s_today(jsonb)'::regprocedure, $o$where done_at is null and (snoozed_until$o$, $n$where app.todo_seen(role, assignee_staff_id) and done_at is null and (snoozed_until$n$);
grant execute on function app.todo_admin_role() to service_role;
-- and only they may close, give away or snooze one
select pg_temp.patch_fn('app.d_todo_close(jsonb)'::regprocedure, $o$  if not found then raise$o$, $n$  if not found or not app.todo_seen(t.role, t.assignee_staff_id) then raise$n$);
select pg_temp.patch_fn('app.d_todo_assign(jsonb)'::regprocedure, $o$ where id = (p ->> 'id')::uuid;$o$, $n$ where id = (p ->> 'id')::uuid and app.todo_seen(role, assignee_staff_id);$n$);
select pg_temp.patch_fn('app.d_todo_snooze(jsonb)'::regprocedure, $o$ where id = (p ->> 'id')::uuid;$o$, $n$ where id = (p ->> 'id')::uuid and app.todo_seen(role, assignee_staff_id);$n$);

update app.schema_marker set version = 182, applied_at = now();
