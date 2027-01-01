-- 0269_gaps_jan1: more nights approve themselves, an unread outside calendar stops instant booking, the late fee in true words,
-- times beside the dates, a notice of a new sign-in, and the offer seen before it is sent (platform REQ-150). See docs/changes/0269-gaps-jan1.md.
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

select pg_temp.patch_fn('app.feed_result(jsonb)'::regprocedure, 'if f.fails_in_row = 3 then', 'if f.active and f.fails_in_row = app.feed_tries() then');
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
update app.setting set value = value || '{"auto": true}' where key = 'stay_asks' and not value ? 'auto';

/* May these added nights be approved with no person: every night is free, no other request or offer wants one, every outside calendar
   is read, nobody on the team said no before, and nothing is open on the stay. Anything else waits for a person, as before. */
create function app.stay_ask_auto(k app.booking, p_out date) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((app.setting('stay_asks') ->> 'auto')::boolean, false)
    and k.check_out >= (now() at time zone 'America/Toronto')::date
    and exists (select from app.listing l where l.id = k.listing_id and l.status = 'live')
    and app.date_conflicts(k.listing_id, k.check_out, p_out, k.id) = '[]'::jsonb
    and not app.calendar_unread(k.listing_id)
    and not exists (select from app.stay_ask a where a.booking_id = k.id and a.kind = 'extend' and a.status = 'declined' and a.decided_by is not null and coalesce(a.staff_note, '') not like 'Our yes ended%')
    and exists (select from app.offer o where o.booking_id = k.id and o.status = 'accepted')
    and app.booking_balance_cents(k.id) = 0 $$;
revoke all on function app.stay_ask_auto(app.booking, date) from public, anon, authenticated;
grant execute on function app.stay_ask_auto(app.booking, date) to service_role;

select pg_temp.patch_fn('app.account_ask(text, text, jsonb)'::regprocedure, $o$q jsonb; a app.stay_ask; v_what text;
begin$o$, $n$q jsonb; a app.stay_ask; v_what text; v_auto boolean := false; v_until timestamp;
begin
  -- one at a time for a stay: a second press at the same second waits, and then reads that it was asked already
  select * into k from app.booking where id = k.id for update;$n$);
select pg_temp.patch_fn('app.account_ask(text, text, jsonb)'::regprocedure, $o$  perform app.todo_open('stay_ask', k.number || ': the guest asks for '$o$, $n$  if v_kind = 'extend' and a.amount_cents > 0 then v_auto := app.stay_ask_auto(k, v_date); end if;
  if v_auto then
    update app.stay_ask set status = 'approved', decided_at = now() where id = a.id returning * into a;
    v_until := app.stay_ask_ends(a) at time zone 'America/Toronto';
    perform app.notice_add(k.customer_id, null, 'stay_ask_answer', 'Yes to your extra nights to ' || to_char(v_date, 'Mon FMDD') || ': ' || app.money(a.amount_cents),
      'The nights are free. Accept them on your stay page by ' || to_char(v_until, 'Mon FMDD, FMHH12:MI ') || case when extract(hour from v_until) < 12 then 'a.m.' else 'p.m.' end || ' and pay there to add them. Until you accept, someone else can still book them. Nothing is charged until you pay.',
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

-- ---------------------------------------------------------------- the late check-out fee: proposed, and the hold named only when there is one
select pg_temp.patch_fn('app.tick_operations()'::regprocedure, $o$declare k record;$o$, $n$declare v_charge uuid; k record;$n$);
select pg_temp.patch_fn('app.tick_operations()'::regprocedure, $o$        perform app.charge_open(k.id, 'late_check_out', 1, v_fee, 'The guests were still in after the check-out time.', null);
        perform app.todo_open('charge', 'Late check-out fee on ' || k.number, 'Charge it from the deposit hold or waive it.', 'finance', '/staff/requests/' || k.id, 'late_fee:' || k.id, 2, current_date);
        v_mails := v_mails || (app.booking_mail((select b from app.booking b where b.id = k.id)) || jsonb_build_object('mail', 'late_check_out_fee', 'amount', app.money(v_fee)));$o$,
  $n$        v_charge := app.charge_open(k.id, 'late_check_out', 1, v_fee, 'The guests were still in after the check-out time.', null);
        -- charge_open opened the To do and told the guest in the account: the email is this one, not two
        update app.notice set emailed = true where once_key = 'charge-proposed:' || v_charge;
        v_mails := v_mails || (app.booking_mail((select b from app.booking b where b.id = k.id)) || (select jsonb_build_object('mail', 'late_check_out_fee', 'amount', app.money(c.amount_cents), 'answer_by', c.answer_by,
          'held', exists (select from app.payment y where y.booking_id = k.id and y.kind = 'deposit_hold' and y.status = 'held')) from app.stay_charge c where c.id = v_charge));$n$);

-- ---------------------------------------------------------------- a sign-in on a new device, a changed email, changed payout details
alter table app.customer_session add column device_hash text, add column device_label text;

drop function app.account_link_use(text, text);
create function app.account_link_use(p_token text, p_via text default 'web', p_device text default null, p_label text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.customer_login; v_session text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); r jsonb; v_id uuid; v_mine text := app.token_hash(v_session); v_dev text; v_label text := left(coalesce(nullif(btrim(p_label), ''), 'A device'), 80); v_at timestamp := now() at time zone 'America/Toronto';
begin
  update app.customer_login set used_at = now() where token_hash = app.token_hash(p_token) and used_at is null and expires_at > now() returning * into g;
  if not found then raise exception 'This sign-in link has ended or was already used. Ask for a new one.'; end if;
  v_id := g.customer_id;
  update app.customer set email_verified = true where id = v_id;
  insert into app.customer_session (token_hash, customer_id, expires_at, via) values (v_mine, v_id, now() + interval '30 days', case when p_via = 'app' then 'app' else 'web' end);
  r := jsonb_build_object('session', v_session, 'customer_id', v_id);
  if coalesce(p_device, '') !~ '^[a-f0-9]{32,64}$' then return r; end if;
  v_dev := app.token_hash(p_device);
  -- only for a person whose devices we know: nobody gets a notice for their first sign-in, or for the sessions from before this rule
  if exists (select from app.customer_session s where s.customer_id = v_id and s.device_hash is not null) and not exists (select from app.customer_session s where s.customer_id = v_id and s.device_hash = v_dev) then
    perform app.notice_add(v_id, null, 'security_new_sign_in', 'New sign-in to your account', v_label || ' signed in on ' || to_char(v_at, 'Mon FMDD, FMHH12:MI ') || case when extract(hour from v_at) < 12 then 'a.m.' else 'p.m.' end
      || ' Toronto time. Was it you? Then there is nothing to do. If not, sign out your other devices on your profile and change the password of your email, because our sign-in links go there.', '/account/profile#devices', false, '{}'::jsonb, 'security_new_sign_in:' || v_mine);
  end if;
  update app.customer_session set device_hash = v_dev, device_label = v_label where token_hash = v_mine;
  return r;
end $$;

create function app.account_end_others(p_session text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.account_who(p_session); n integer;
begin
  if v is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  update app.customer_session set ended_at = now() where customer_id = v and ended_at is null and token_hash <> app.token_hash(p_session);
  get diagnostics n = row_count;
  -- alerts stop on every phone; the one in use turns its own on again
  delete from app.push_device where customer_id = v;
  delete from app.customer_login where customer_id = v and used_at is null;
  insert into app.audit_log (actor, action, subject) values ('customer', 'other_devices_signed_out', v::text);
  return jsonb_build_object('ended', n);
end $$;

create function app.customer_email_told() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.notice_add(new.id, null, 'security_email_changed', 'Your sign-in email changed', 'You now sign in to BOOOK with ' || new.email || '. The address before it no longer works for signing in. If you did not ask for this, reply to this email at once.',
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

revoke all on function app.account_link_use(text, text, text, text), app.account_end_others(text), app.customer_email_told(), app.d_offer_preview(jsonb) from public, anon, authenticated;
grant execute on function app.account_link_use(text, text, text, text), app.account_end_others(text), app.customer_email_told(), app.d_offer_preview(jsonb) to service_role;

update app.schema_marker set version = 269, applied_at = now();
