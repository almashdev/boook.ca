-- 0103 The guest's stay and the owner's month. Guests ask to stay longer, come in earlier or leave later: the nights are
-- checked, priced by app.price_quote, answered by staff, and only the guest's own yes adds them (never a charge by itself).
-- A house guide per property that opens only with the check-in details. The owner's month calendar and performance, own
-- nights with a reason, and data checks told to the owner or guest in their own words.
-- Test: db/tests/60_stay_asks.sql, db/tests/61_house_guide_owner.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('stay_asks', '{"on": true, "max_extra_nights": 60}', 'Guests may ask to stay longer, check in earlier or check out later: on or off, and the most nights one ask can add', false),
  ('owner_own_stay', '{"on": true, "max_nights": 90, "max_per_year": null}', 'Owner''s own nights: on or off, the most nights at a time, and the most in a calendar year (empty: no yearly limit)', false);
insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint) values
  ('stay_ask', 'A guest asks to change their stay', 'requests', '{admin,guest_support,operations}', 'urgent', 'requests', true, false, 'A guest asked for more nights, an earlier check-in or a later check-out. Answer it on the stay page.');

-- ---------------------------------------------------------------- asks
alter table app.booking add column in_time_agreed text check (in_time_agreed ~ '^([01]\d|2[0-3]):[0-5]\d$'), add column out_time_agreed text check (out_time_agreed ~ '^([01]\d|2[0-3]):[0-5]\d$');
create table app.stay_ask (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references app.booking (id),
  kind text not null check (kind in ('extend', 'early_check_in', 'late_check_out')),
  want_date date, want_time text check (want_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  note text check (length(note) <= 500),
  status text not null default 'asked' check (status in ('asked', 'approved', 'accepted', 'declined', 'withdrawn', 'undone')),
  quote jsonb, amount_cents integer not null default 0 check (amount_cents >= 0),
  before jsonb,
  staff_note text check (length(staff_note) <= 500),
  asked_at timestamptz not null default now(), decided_by uuid references app.staff (id), decided_at timestamptz, accepted_at timestamptz,
  check ((kind = 'extend') = (want_date is not null) and (kind = 'extend') = (want_time is null)));
create index stay_ask_booking on app.stay_ask (booking_id, asked_at desc);
create index stay_ask_decided_by on app.stay_ask (decided_by);
create unique index stay_ask_open on app.stay_ask (booking_id, kind) where status in ('asked', 'approved');
alter table app.stay_ask enable row level security;

-- the time a stay may begin or must end: what was agreed for it, else the place's time
create function app.stay_time(k app.booking, p_in boolean) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_in then coalesce(k.in_time_agreed, l.check_in_time, app.setting_text('check_in_time')) else coalesce(k.out_time_agreed, l.check_out_time, app.setting_text('check_out_time')) end from app.listing l where l.id = k.listing_id $$;
select pg_temp.patch_fn('app.booking_mail(app.booking)'::regprocedure, $o$coalesce(l.check_in_time, app.setting_text('check_in_time'))$o$, $n$app.stay_time(k, true)$n$);
select pg_temp.patch_fn('app.booking_mail(app.booking)'::regprocedure, $o$coalesce(l.check_out_time, app.setting_text('check_out_time'))$o$, $n$app.stay_time(k, false)$n$);
select pg_temp.patch_fn('app.checkin_details(uuid)'::regprocedure, $o$coalesce(l.check_in_time, app.setting_text('check_in_time'))$o$, $n$app.stay_time(k, true)$n$);
select pg_temp.patch_fn('app.checkin_details(uuid)'::regprocedure, $o$coalesce(l.check_out_time, app.setting_text('check_out_time'))$o$, $n$app.stay_time(k, false)$n$);
select pg_temp.patch_fn('app.tick_operations()'::regprocedure, $o$coalesce(l.check_out_time, app.setting_text('check_out_time'))::time$o$, $n$app.stay_time(b, false)::time$n$);
select pg_temp.patch_fn('app.turnover_due(uuid,date,uuid)'::regprocedure, $o$(select min((k.check_in + coalesce(l.check_in_time, app.setting_text('check_in_time'))::time)$o$, $n$(select min((k.check_in + app.stay_time(k, true)::time)$n$);

-- nights nobody else holds: a block, a booked stay or a signed one takes them; a request still open does not
create function app.nights_free(p_listing uuid, p_in date, p_out date, p_except uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select not exists (select from jsonb_array_elements(app.date_conflicts(p_listing, p_in, p_out, p_except)) e where e ->> 'kind' = 'block' or e ->> 'status' in ('accepted', 'confirmed', 'checked_in')) $$;

-- The added nights at the place's own price, by the one quote function. The place is cleaned once, so the cleaning fee
-- (and the tax on it) comes off; each tax is taken again on the nights alone, by its own rule. A tax for short stays only
-- (max_nights) looks at the whole stay, so a guest here for a month pays none of it on the nights added.
create function app.extension_quote(k app.booking, p_out date, p_discount integer default 0) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare q jsonb := app.price_quote(k.listing_id, k.check_out, p_out, k.guests, p_discount, 'Discount'); l jsonb; v_lines jsonb := '[]'::jsonb; v_nights integer := (q ->> 'nights_cents')::integer; v_tax integer := 0; v_cents integer; v_bps integer; v_max integer; v_city text;
  v_when text := to_char(k.check_out, 'Mon FMDD') || ' to ' || to_char(p_out, 'Mon FMDD');
begin
  select city_id into v_city from app.listing where id = k.listing_id;
  for l in select * from jsonb_array_elements(q -> 'lines') loop
    continue when l ->> 'code' = 'cleaning';
    v_cents := (l ->> 'amount_cents')::integer;
    if coalesce((l ->> 'tax')::boolean, false) then
      select rate_bps, max_nights into v_bps, v_max from app.tax_rule x where x.active and 'tax_' || x.code = l ->> 'code' and (x.city_id is null or x.city_id = v_city) order by x.city_id nulls last limit 1;
      continue when p_out - k.check_in > v_max;
      v_cents := round(v_nights::numeric * v_bps / 10000.0)::integer; v_tax := v_tax + v_cents;
    end if;
    if v_cents <> 0 then v_lines := v_lines || (l || jsonb_build_object('label', v_when || ': ' || (l ->> 'label'), 'amount_cents', v_cents)); end if;
  end loop;
  return jsonb_build_object('nights', p_out - k.check_out, 'lines', v_lines, 'nights_cents', v_nights, 'subtotal_cents', v_nights, 'tax_cents', v_tax, 'total_cents', v_nights + v_tax);
end $$;

create function app.stay_ask_check(k app.booking, p_kind text, p_date date, p_time text) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
declare c jsonb := coalesce(app.setting('stay_asks'), '{}'::jsonb); v_max integer := coalesce((c ->> 'max_extra_nights')::integer, 60);
begin
  if not coalesce((c ->> 'on')::boolean, false) then raise exception 'Changes are arranged with our team. Send us a message on this page.'; end if;
  if k.status not in ('confirmed', 'checked_in') or k.source = 'owner' then raise exception 'This opens once your stay is confirmed.'; end if;
  if p_kind = 'extend' then
    if p_date is null or p_date <= k.check_out then raise exception 'Pick a day after your check-out day.'; end if;
    if p_date - k.check_out > v_max or p_date - k.check_in > 366 then raise exception 'You can add up to % nights here. Send us a message for a longer stay.', v_max; end if;
    if not app.nights_free(k.listing_id, k.check_out, p_date, k.id) then raise exception 'Some of those nights are taken. Try fewer nights, or send us a message and we look for another place.'; end if;
  elsif p_kind = 'early_check_in' then
    if k.status <> 'confirmed' then raise exception 'You are already checked in.'; end if;
    if p_time is null or p_time !~ '^([01]\d|2[0-3]):[0-5]\d$' or p_time::time >= app.stay_time(k, true)::time then raise exception 'Pick a time before the check-in time.'; end if;
  elsif p_kind = 'late_check_out' then
    if p_time is null or p_time !~ '^([01]\d|2[0-3]):[0-5]\d$' or p_time::time <= app.stay_time(k, false)::time then raise exception 'Pick a time after the check-out time.'; end if;
  else raise exception 'Pick what you would like to change.';
  end if;
end $$;

create function app.account_booking(p_session text, p_number text) returns app.booking language plpgsql stable security definer set search_path = app, pg_temp as $$
declare k app.booking;
begin
  select * into k from app.booking where number = p_number and customer_id = app.account_who(p_session);
  if not found then raise exception 'That stay was not found.' using errcode = '42501'; end if;
  return k;
end $$;
-- the price before asking: nothing is kept
create function app.account_extend_quote(p_session text, p_number text, p_out date) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare k app.booking := app.account_booking(p_session, p_number);
begin
  perform app.stay_ask_check(k, 'extend', p_out, null);
  return app.extension_quote(k, p_out) || jsonb_build_object('check_out', p_out);
end $$;
create function app.account_ask(p_session text, p_number text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking := app.account_booking(p_session, p_number); v_kind text := p ->> 'kind'; v_date date; v_time text := nullif(p ->> 'time', ''); q jsonb; a app.stay_ask; v_what text;
begin
  begin v_date := nullif(p ->> 'check_out', '')::date; exception when others then raise exception 'Pick the day again.'; end;
  if v_kind is distinct from 'extend' then v_date := null; else v_time := null; end if;
  perform app.stay_ask_check(k, v_kind, v_date, v_time);
  if not app.rate_check('stayask:' || k.id, 10, '1 day') then raise exception 'That is a lot of requests for one day. Send us a message instead.'; end if;
  if exists (select from app.stay_ask where booking_id = k.id and kind = v_kind and status in ('asked', 'approved')) then raise exception 'You already asked. Our answer comes here and by email.'; end if;
  if v_kind = 'extend' then q := app.extension_quote(k, v_date); end if;
  insert into app.stay_ask (booking_id, kind, want_date, want_time, note, quote, amount_cents) values (k.id, v_kind, v_date, v_time, left(nullif(trim(p ->> 'note'), ''), 500), q, coalesce((q ->> 'total_cents')::integer, 0)) returning * into a;
  v_what := case v_kind when 'extend' then (v_date - k.check_out) || case when v_date - k.check_out = 1 then ' more night' else ' more nights' end when 'early_check_in' then 'an earlier check-in' else 'a later check-out' end;
  perform app.todo_open('stay_ask', k.number || ': the guest asks for ' || v_what, coalesce(a.note, 'Approve or decline it on the stay page.'), 'guest_support', '/staff/requests/' || k.id || '#asks', 'stayask:' || a.id, 1, current_date);
  perform app.alert_raise('stay_ask', 'The guest of ' || k.number || ' asks for ' || v_what, 'Approve or decline it on the stay page.', '/staff/requests/' || k.id || '#asks', 'stayask:' || a.id);
  perform app.activity_add('asked', 'booking', k.id::text, k.number || ': the guest asked for ' || v_what, '/staff/requests/' || k.id, null);
  perform app.live_bump(array['requests', 'todos']);
  return jsonb_build_object('id', a.id);
end $$;
create function app.account_ask_withdraw(p_session text, p_number text, p_id uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking := app.account_booking(p_session, p_number);
begin
  update app.stay_ask set status = 'withdrawn', decided_at = coalesce(decided_at, now()) where id = p_id and booking_id = k.id and status in ('asked', 'approved');
  if not found then raise exception 'That request is already answered.'; end if;
  update app.todo set done_at = now() where ref = 'stayask:' || p_id and done_at is null;
  perform app.live_bump(array['requests', 'todos']);
  return jsonb_build_object('ok', true);
end $$;

-- Makes the change: the new check-out or time, and the price added to the accepted offer, so the balance, the owner's share,
-- the books and the receipt all read one total. The guest then pays the balance on the offer's own pay page.
create function app.stay_ask_apply(p_id uuid) returns app.offer language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.stay_ask; k app.booking; o app.offer; q jsonb;
begin
  select * into a from app.stay_ask where id = p_id for update;
  select * into k from app.booking where id = a.booking_id for update;
  if k.status not in ('confirmed', 'checked_in') then raise exception 'This stay is over or cancelled, so it cannot be changed.'; end if;
  select * into o from app.offer where booking_id = k.id and status = 'accepted' order by accepted_at desc nulls last limit 1 for update;
  if a.kind = 'extend' then
    if a.want_date <= k.check_out or not app.nights_free(k.listing_id, k.check_out, a.want_date, k.id) then raise exception 'Some of those nights were taken meanwhile. Ask again for other nights.'; end if;
  end if;
  update app.stay_ask set status = 'accepted', accepted_at = now(), before = jsonb_build_object('check_out', k.check_out, 'in_time', k.in_time_agreed, 'out_time', k.out_time_agreed, 'total_cents', k.total_cents, 'quote', o.quote, 'offer_total', o.total_cents, 'offer_accepted_at', o.accepted_at) where id = a.id;
  if a.amount_cents > 0 then
    if o.id is null then raise exception 'There is no signed offer on this stay to add the price to.'; end if;
    q := o.quote || jsonb_build_object('lines', (o.quote -> 'lines') || (a.quote -> 'lines'), 'nights', coalesce((o.quote ->> 'nights')::integer, 0) + coalesce((a.quote ->> 'nights')::integer, 0),
      'nights_cents', coalesce((o.quote ->> 'nights_cents')::integer, 0) + coalesce((a.quote ->> 'nights_cents')::integer, 0), 'subtotal_cents', coalesce((o.quote ->> 'subtotal_cents')::integer, 0) + coalesce((a.quote ->> 'subtotal_cents')::integer, 0),
      'tax_cents', coalesce((o.quote ->> 'tax_cents')::integer, 0) + coalesce((a.quote ->> 'tax_cents')::integer, 0), 'total_cents', o.total_cents + a.amount_cents);
    update app.offer set quote = q, total_cents = o.total_cents + a.amount_cents, accepted_at = now() where id = o.id returning * into o;
  end if;
  update app.booking set check_out = coalesce(a.want_date, check_out), in_time_agreed = case when a.kind = 'early_check_in' then a.want_time else in_time_agreed end,
    out_time_agreed = case when a.kind = 'late_check_out' then a.want_time else out_time_agreed end, total_cents = coalesce(total_cents, estimate_cents) + a.amount_cents where id = k.id returning * into k;
  -- a new last day: its own check-out reminder and late notice
  if a.kind = 'extend' then
    delete from app.booking_moment where booking_id = k.id and moment in ('check_out_due', 'late_check_out', 'late_check_out_fee');
    perform app.owner_notice_stay(k.id, 'extended');
  end if;
  perform app.activity_add('changed', 'booking', k.id::text, k.number || case a.kind when 'extend' then ' now ends ' || to_char(k.check_out, 'Mon FMDD, YYYY') when 'early_check_in' then ': check-in from ' || a.want_time else ': check-out by ' || a.want_time end, '/staff/requests/' || k.id, a.decided_by);
  perform app.live_bump(array['requests', 'calendar', 'money']);
  return o;
end $$;
create function app.account_ask_accept(p_session text, p_number text, p_id uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking := app.account_booking(p_session, p_number); a app.stay_ask; o app.offer;
begin
  select * into a from app.stay_ask where id = p_id and booking_id = k.id for update;
  if not found or a.status <> 'approved' then raise exception 'That change is not waiting for you.'; end if;
  o := app.stay_ask_apply(a.id);
  return jsonb_build_object('offer_token', o.token, 'amount_cents', a.amount_cents);
end $$;

create function app.d_stay_ask(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.stay_ask; k app.booking; v_note text := left(nullif(trim(p ->> 'note'), ''), 500); v_cents integer := coalesce(round(nullif(p ->> 'amount', '')::numeric * 100)::integer, 0); q jsonb; v_what text; v_title text; v_body text; b jsonb;
begin
  perform app.need_role('guest_support', 'operations');
  select * into a from app.stay_ask where id = (p ->> 'ask_id')::uuid for update;
  if not found then raise exception 'That request was not found.'; end if;
  select * into k from app.booking where id = a.booking_id;
  v_what := case a.kind when 'extend' then 'extra nights to ' || to_char(a.want_date, 'Mon FMDD') when 'early_check_in' then 'earlier check-in' else 'later check-out' end;
  if p ->> 'action' = 'undo' then
    -- an accepted change that was never paid: back to what was signed
    if a.status <> 'accepted' or a.before is null or exists (select from app.stay_ask x where x.booking_id = k.id and x.status = 'accepted' and x.accepted_at > a.accepted_at) then raise exception 'Only the last accepted change can be taken back.'; end if;
    if a.amount_cents = 0 or app.booking_balance_cents(k.id) < a.amount_cents then raise exception 'The guest has paid for this change. Arrange it with a refund instead.'; end if;
    b := a.before;
    if a.kind = 'extend' and (b ->> 'check_out')::date < (now() at time zone 'America/Toronto')::date then raise exception 'The guest is already in the extra nights. Collect the balance instead.'; end if;
    update app.booking set check_out = (b ->> 'check_out')::date, in_time_agreed = b ->> 'in_time', out_time_agreed = b ->> 'out_time', total_cents = (b ->> 'total_cents')::integer where id = k.id;
    update app.offer set quote = b -> 'quote', total_cents = (b ->> 'offer_total')::integer, accepted_at = (b ->> 'offer_accepted_at')::timestamptz where booking_id = k.id and status = 'accepted';
    update app.todo t set done_at = now() where t.done_at is null and exists (select from app.offer o where o.booking_id = k.id and t.ref like 'balance:' || o.id || ':%');
    update app.stay_ask set status = 'undone', staff_note = coalesce(v_note, staff_note), decided_by = app.me(), decided_at = now() where id = a.id;
    v_title := 'Your ' || v_what || ' was taken back'; v_body := 'It was not paid, so your stay ' || k.number || ' is as you first booked it. Nothing was charged.' || coalesce(' ' || v_note, '');
  elsif a.status <> 'asked' then raise exception 'That request is already answered.';
  elsif p ->> 'action' = 'decline' then
    if v_note is null or length(v_note) < 5 then raise exception 'Say why in a few words. The guest reads it.'; end if;
    update app.stay_ask set status = 'declined', staff_note = v_note, decided_by = app.me(), decided_at = now() where id = a.id;
    v_title := 'We cannot do the ' || v_what; v_body := v_note;
  elsif p ->> 'action' = 'approve' then
    perform app.stay_ask_check(k, a.kind, a.want_date, a.want_time);
    if v_cents < 0 then raise exception 'An amount cannot be below zero.'; end if;
    if a.kind = 'extend' then q := app.extension_quote(k, a.want_date, v_cents); v_cents := (q ->> 'total_cents')::integer;
    elsif v_cents > 0 then q := jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('code', a.kind, 'label', case a.kind when 'early_check_in' then 'Check-in from ' else 'Check-out by ' end || to_char(a.want_time::time, 'FMHH12:MI') || case when a.want_time < '12:00' then ' a.m.' else ' p.m.' end || ', taxes in', 'amount_cents', v_cents)), 'subtotal_cents', v_cents, 'total_cents', v_cents); end if;
    update app.stay_ask set status = 'approved', quote = q, amount_cents = v_cents, staff_note = v_note, decided_by = app.me(), decided_at = now() where id = a.id;
    if v_cents = 0 then perform app.stay_ask_apply(a.id); v_title := 'Yes to your ' || v_what; v_body := 'It is on your stay now. There is nothing to pay.';
    else v_title := 'Yes to your ' || v_what || ': ' || app.money(v_cents); v_body := 'Accept it on your stay page and pay there to add it. Nothing is charged until you do.'; end if;
    v_body := v_body || coalesce(' ' || v_note, '');
  else raise exception 'Approve or decline it.';
  end if;
  update app.todo set done_at = now() where ref = 'stayask:' || a.id and done_at is null;
  perform app.notice_add(k.customer_id, null, 'stay_ask_answer', v_title, v_body, '/account/stays/' || k.number || '#change', k.check_out - (now() at time zone 'America/Toronto')::date <= 1, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number))), 'stay_ask_answer:' || a.id || ':' || (p ->> 'action'));
  perform app.activity_add('answered', 'booking', k.id::text, k.number || ': ' || v_title, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests', 'calendar', 'todos']);
  return jsonb_build_object('ok', true, 'id', k.id);
end $$;
create function app.s_stay_asks(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('balance_cents', app.booking_balance_cents(k.id), 'in_time', app.stay_time(k, true), 'out_time', app.stay_time(k, false), 'asks', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'want_date', a.want_date, 'want_time', a.want_time, 'note', a.note, 'status', a.status,
      'lines', a.quote -> 'lines', 'amount_cents', a.amount_cents, 'staff_note', a.staff_note, 'asked_at', a.asked_at, 'by', (select name from app.staff where id = a.decided_by),
      'free', case when a.kind = 'extend' and a.status in ('asked', 'approved') then app.nights_free(k.listing_id, k.check_out, a.want_date, k.id) end,
      'can_undo', a.status = 'accepted' and a.amount_cents > 0 and app.booking_balance_cents(k.id) >= a.amount_cents) order by a.asked_at desc), '[]'::jsonb) from app.stay_ask a where a.booking_id = k.id))
  from app.booking k where k.id = (p ->> 'id')::uuid $$;

-- the owner hears of the added nights
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$    when 'completed' then$o$,
  $n$    when 'extended' then v_code := 'owner_stay_changed'; v_title := 'A stay at ' || l.title || ' is longer';
      v_body := 'The guests now stay to ' || to_char(k.check_out, 'Mon FMDD') || '. Your share is about ' || app.money((s ->> 'owner_cents')::integer) || '.';
    when 'completed' then$n$);
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$v_code || ':' || p_what || ':' || k.id || ':' || k.listing_id)$o$, $n$v_code || ':' || p_what || ':' || k.id || ':' || k.listing_id || case when p_what = 'extended' then ':' || k.check_out else '' end)$n$);
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$to_char(k.check_in, 'Dy Mon DD, YYYY')$o$, $n$to_char(k.check_in, 'Mon FMDD, YYYY')$n$);
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$to_char(k.check_out, 'Dy Mon DD, YYYY')$o$, $n$to_char(k.check_out, 'Mon FMDD, YYYY')$n$);
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$'Mon DD'$o$, $n$'Mon FMDD'$n$);

-- The offer page asks for what is still open, so an added night is paid there too.
select pg_temp.patch_fn('app.offer_view(text)'::regprocedure, $o$'signed', k.signed_at is not null,$o$, $n$'signed', k.signed_at is not null, 'due_cents', case when o.status = 'accepted' then app.booking_balance_cents(k.id) else o.total_cents end,$n$);

-- ---------------------------------------------------------------- the house guide
create table app.house_guide (
  listing_id uuid primary key references app.listing (id),
  wifi_name text check (length(wifi_name) <= 100), wifi_password text check (length(wifi_password) <= 100),
  parking text check (length(parking) <= 2000), heating text check (length(heating) <= 2000), garbage text check (length(garbage) <= 2000),
  appliances text check (length(appliances) <= 4000), shutoffs text check (length(shutoffs) <= 2000), nearby text check (length(nearby) <= 4000),
  updated_at timestamptz not null default now(), updated_by text not null default 'owner' check (updated_by in ('owner', 'staff')));
alter table app.house_guide enable row level security;
create function app.house_guide_json(p_listing uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('wifi_name', g.wifi_name, 'wifi_password', g.wifi_password, 'parking', g.parking, 'heating', g.heating, 'garbage', g.garbage, 'appliances', g.appliances, 'shutoffs', g.shutoffs, 'nearby', g.nearby, 'updated_at', g.updated_at, 'updated_by', g.updated_by)
  from app.house_guide g where g.listing_id = p_listing $$;
create function app.house_guide_put(p_listing uuid, p jsonb, p_by text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare f record;
begin
  for f in select * from (values ('wifi_name', 100, 'The wifi name'), ('wifi_password', 100, 'The wifi password'), ('parking', 2000, 'Parking'), ('heating', 2000, 'Heating and cooling'), ('garbage', 2000, 'Garbage day'), ('appliances', 4000, 'Appliances'), ('shutoffs', 2000, 'Emergency shut-offs'), ('nearby', 4000, 'Nearby')) as v(k, n, w) loop
    if length(coalesce(p ->> f.k, '')) > f.n then raise exception '% can be up to % characters.', f.w, f.n; end if;
  end loop;
  insert into app.house_guide (listing_id, wifi_name, wifi_password, parking, heating, garbage, appliances, shutoffs, nearby, updated_by)
  values (p_listing, nullif(trim(p ->> 'wifi_name'), ''), nullif(trim(p ->> 'wifi_password'), ''), nullif(trim(p ->> 'parking'), ''), nullif(trim(p ->> 'heating'), ''), nullif(trim(p ->> 'garbage'), ''), nullif(trim(p ->> 'appliances'), ''), nullif(trim(p ->> 'shutoffs'), ''), nullif(trim(p ->> 'nearby'), ''), p_by)
  on conflict (listing_id) do update set wifi_name = excluded.wifi_name, wifi_password = excluded.wifi_password, parking = excluded.parking, heating = excluded.heating, garbage = excluded.garbage, appliances = excluded.appliances, shutoffs = excluded.shutoffs,
    nearby = excluded.nearby, updated_by = excluded.updated_by, updated_at = now();
  -- who changed it, never what it says: the wifi password stays out of the log
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.me()::text, p_by), 'house_guide.save', p_listing::text, jsonb_build_object('by', p_by));
end $$;
create function app.owner_house_guide(p_session text, p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'listing_id')::uuid);
begin
  return jsonb_build_object('listing', l.title, 'listing_id', l.id, 'status', l.status, 'guide', app.house_guide_json(l.id));
end $$;
create function app.owner_house_guide_save(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'listing_id')::uuid);
begin
  perform app.house_guide_put(l.id, p, 'owner');
  return jsonb_build_object('ok', true);
end $$;
create function app.s_house_guide(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.listing;
begin
  perform app.need_role('operations', 'guest_support');
  select * into l from app.listing where id = (p ->> 'listing_id')::uuid;
  if not found then raise exception 'That property was not found.'; end if;
  return jsonb_build_object('listing', l.title, 'listing_id', l.id, 'status', l.status, 'guide', app.house_guide_json(l.id));
end $$;
create function app.d_house_guide(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('operations', 'guest_support');
  if not exists (select from app.listing where id = (p ->> 'listing_id')::uuid) then raise exception 'That property was not found.'; end if;
  perform app.house_guide_put((p ->> 'listing_id')::uuid, p, 'staff');
  return jsonb_build_object('ok', true);
end $$;
-- The guest reads it only while the check-in details are open (app.checkin_details is the one rule): by stay, or by the
-- property in the QR code. Anyone else gets nothing, not even whether a guide exists.
create function app.account_house_guide(p_session text, p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('number', k.number, 'listing', l.title, 'check_out', k.check_out, 'checkin', app.checkin_details(k.id), 'guide', app.house_guide_json(l.id))
  from app.booking k join app.listing l on l.id = k.listing_id
  where k.customer_id = app.account_who(p_session) and (k.number = p ->> 'number' or k.listing_id::text = p ->> 'listing_id') and app.checkin_details(k.id) is not null
  order by k.check_in limit 1 $$;

-- ---------------------------------------------------------------- what the guest's stay page needs beside the stay
create function app.account_stay_plan(p_session text, p_number text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('balance_cents', app.booking_balance_cents(k.id), 'offer_token', (select o.token from app.offer o where o.booking_id = k.id and o.status in ('sent', 'accepted') order by sent_at desc limit 1),
    'in_time', app.stay_time(k, true), 'out_time', app.stay_time(k, false), 'guide', app.checkin_details(k.id) is not null and exists (select from app.house_guide g where g.listing_id = k.listing_id),
    'can_ask', coalesce((app.setting('stay_asks') ->> 'on')::boolean, false) and k.status in ('confirmed', 'checked_in') and k.source <> 'owner', 'can_ask_early', k.status = 'confirmed',
    'max_out', least(k.check_out + coalesce((app.setting('stay_asks') ->> 'max_extra_nights')::integer, 60), k.check_in + 366),
    'has_phone', exists (select from app.customer c where c.id = k.customer_id and c.phone is not null), 'has_second_contact', k.secondary_contact is not null, 'reviewed', exists (select from app.review r where r.booking_id = k.id),
    'asks', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'want_date', a.want_date, 'want_time', a.want_time, 'status', a.status, 'lines', case when a.status in ('approved', 'accepted') then a.quote -> 'lines' end, 'amount_cents', a.amount_cents, 'staff_note', a.staff_note, 'asked_at', a.asked_at) order by a.asked_at desc), '[]'::jsonb)
      from app.stay_ask a where a.booking_id = k.id and a.status <> 'withdrawn'))
  from app.booking k where k.number = p_number and k.customer_id = app.account_who(p_session) $$;

-- ---------------------------------------------------------------- the owner's own nights
select pg_temp.patch_fn('app.owner_own_stay(text,jsonb)'::regprocedure, $o$if v_out - v_in > 90 then raise exception 'Block up to 90 nights at a time.'; end if;$o$,
  $n$if not coalesce((app.setting('owner_own_stay') ->> 'on')::boolean, true) then raise exception 'Own nights are arranged with our team right now. Email us the dates.'; end if;
  if v_out - v_in > coalesce((app.setting('owner_own_stay') ->> 'max_nights')::integer, 90) then raise exception 'Block up to % nights at a time.', coalesce((app.setting('owner_own_stay') ->> 'max_nights')::integer, 90); end if;
  if (app.setting('owner_own_stay') ->> 'max_per_year') is not null and v_out - v_in + (select coalesce(sum(b.check_out - b.check_in), 0) from app.booking b where b.listing_id = l.id and b.source = 'owner' and b.status <> 'cancelled' and date_trunc('year', b.check_in) = date_trunc('year', v_in)) > (app.setting('owner_own_stay') ->> 'max_per_year')::integer then
    raise exception 'That is more than the % own nights a year for this property.', (app.setting('owner_own_stay') ->> 'max_per_year')::integer; end if;$n$);
select pg_temp.patch_fn('app.owner_own_stay(text,jsonb)'::regprocedure, $o$(listing_id, customer_id, check_in, check_out, guests, purpose,$o$, $n$(listing_id, customer_id, check_in, check_out, guests, message, purpose,$n$);
select pg_temp.patch_fn('app.owner_own_stay(text,jsonb)'::regprocedure, $o$coalesce(nullif(p ->> 'guests', '')::integer, 1), 1), 'Owner stay'$o$, $n$coalesce(nullif(p ->> 'guests', '')::integer, 1), 1), left(nullif(trim(p ->> 'reason'), ''), 200), 'Owner stay'$n$);
select pg_temp.patch_fn('app.owner_own_stay(text,jsonb)'::regprocedure, $o$'Owner''s own stay ' || k.number || ' at ' || l.title,$o$, $n$'Owner''s own stay ' || k.number || ' at ' || l.title || coalesce(': ' || k.message, ''),$n$);

create function app.owner_calendar(p_session text, p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'listing_id')::uuid); v_from date; v_to date;
begin
  begin v_from := date_trunc('month', coalesce(nullif(p ->> 'month', '') || '-01', (now() at time zone 'America/Toronto')::date::text)::date)::date; exception when others then raise exception 'That month was not found.'; end;
  v_to := (v_from + interval '1 month')::date;
  return jsonb_build_object('month', to_char(v_from, 'YYYY-MM'), 'listing_id', l.id, 'listing', l.title, 'status', l.status, 'today', (now() at time zone 'America/Toronto')::date,
    'limits', jsonb_build_object('on', coalesce((app.setting('owner_own_stay') ->> 'on')::boolean, true), 'max_nights', coalesce((app.setting('owner_own_stay') ->> 'max_nights')::integer, 90), 'max_per_year', (app.setting('owner_own_stay') ->> 'max_per_year')::integer),
    'spans', (select coalesce(jsonb_agg(x.j order by x.f), '[]'::jsonb) from (
      select k.check_in as f, jsonb_build_object('from', k.check_in, 'to', app.stay_until(k), 'kind', case when k.source = 'owner' then 'own' else 'stay' end, 'label', case when k.source = 'owner' then coalesce(k.message, 'Your own stay') else 'Guest stay' end,
          'id', case when k.source = 'owner' then k.id end, 'number', k.number, 'nights', k.check_out - k.check_in, 'guests', k.guests, 'can_remove', k.source = 'owner' and k.status = 'confirmed' and k.check_in > (now() at time zone 'America/Toronto')::date) as j
        from app.booking k where k.listing_id = l.id and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed') and k.check_in < v_to and app.stay_until(k) > v_from
      union all
      select b.start_date, jsonb_build_object('from', b.start_date, 'to', b.end_date, 'kind', 'block', 'label', case when b.feed_id is not null then 'Booked on another site' else 'Not available' end, 'can_remove', false)
        from app.calendar_block b where b.listing_id = l.id and b.start_date < v_to and b.end_date > v_from) x));
end $$;

-- Every number from real nights: a night counts once the property was live, is not blocked and is not the owner's own.
-- Revenue is the nightly revenue behind the owner's share (app.stay_split), spread evenly over the nights of each stay.
create function app.owner_performance(p_session text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare o app.owner := app.owner_need(p_session); v_listing uuid := nullif(p ->> 'listing_id', '')::uuid; v_today date := (now() at time zone 'America/Toronto')::date; v_from date := (date_trunc('month', v_today) - interval '24 months')::date; v_months jsonb; v_next jsonb; v_since date;
begin
  if v_listing is not null then perform app.owner_listing(p_session, v_listing); end if;
  with ls as (
    select l.id, least(coalesce((select min(n.created_at) from app.notice n where n.once_key = 'live:' || l.id), l.created_at)::date, coalesce((select min(k.check_in) from app.booking k where k.listing_id = l.id and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed')), 'infinity')) as since
    from app.listing l where l.owner_id = o.id and (v_listing is null or l.id = v_listing) and l.status = 'live'),
  nights as (select ls.id, d::date as d from ls cross join lateral generate_series(greatest(ls.since, v_from), v_today + 89, interval '1 day') d),
  st as (select k.listing_id, k.check_in, k.check_out, k.source, case when k.source = 'owner' then 0 else (app.stay_split(k.id) ->> 'base_cents')::numeric / greatest(k.check_out - k.check_in, 1) end as per_night
    from app.booking k join ls on ls.id = k.listing_id where k.status in ('confirmed', 'checked_in', 'checked_out', 'completed') and k.check_out > v_from),
  n as (select nights.d, st.source is not null and st.source <> 'owner' as booked, st.source = 'owner' as own, st.per_night,
      exists (select from app.calendar_block b where b.listing_id = nights.id and b.start_date <= nights.d and b.end_date > nights.d) as blocked
    from nights left join st on st.listing_id = nights.id and st.check_in <= nights.d and st.check_out > nights.d),
  g as (select date_trunc('month', d)::date as m, d, booked, coalesce(per_night, 0) as cents, coalesce(own, false) or (blocked and not booked) as closed from n)
  select (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'nights', c, 'available', a, 'booked', b, 'revenue_cents', r) order by m), '[]'::jsonb)
      from (select m, count(*) c, count(*) filter (where not closed) a, count(*) filter (where booked) b, round(sum(cents) filter (where booked))::bigint r from g where m <= date_trunc('month', v_today) group by m) x),
    (select jsonb_build_object('available', count(*) filter (where not closed), 'booked', count(*) filter (where booked), 'revenue_cents', coalesce(round(sum(cents) filter (where booked)), 0)::bigint) from g where d >= v_today),
    (select min(since) from ls)
    into v_months, v_next, v_since;
  return jsonb_build_object('today', v_today, 'since', v_since, 'months', v_months, 'next90', v_next, 'listing_id', v_listing,
    'properties', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title) order by created_at), '[]'::jsonb) from app.listing where owner_id = o.id and status = 'live'));
end $$;

-- a calendar year of sent statements, for taxes
create function app.owner_year(p_session text, p_year integer) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with o as (select * from app.owner_need(p_session)), s as (select x.* from app.owner_statement x, o where x.owner_id = o.id and x.status = 'sent' and extract(year from x.period) = p_year)
  select jsonb_build_object('year', p_year, 'owner', (select c.name from app.customer c, o where c.id = o.customer_id), 'company', (select company from o),
    'years', (select coalesce(jsonb_agg(distinct extract(year from x.period)::integer), '[]'::jsonb) from app.owner_statement x, o where x.owner_id = o.id and x.status = 'sent'),
    'months', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'period', period, 'stays', jsonb_array_length(lines), 'stays_cents', stays_cents, 'fee_cents', fee_cents, 'damage_cents', damage_cents, 'expense_cents', expense_cents, 'net_cents', stays_cents - fee_cents + damage_cents - expense_cents) order by period), '[]'::jsonb) from s),
    'properties', (select coalesce(jsonb_agg(jsonb_build_object('listing', q.listing, 'nights', q.nights, 'stays_cents', q.base, 'fee_cents', q.fee, 'damage_cents', q.damage, 'expense_cents', q.spent) order by q.listing), '[]'::jsonb) from (
      select listing, sum(nights) nights, sum(base) base, sum(fee) fee, sum(damage) damage, sum(spent) spent from (
        select e ->> 'listing' as listing, (e ->> 'nights')::integer as nights, (e ->> 'base_cents')::bigint as base, (e ->> 'fee_cents')::bigint as fee, (e ->> 'damage_cents')::bigint as damage, 0::bigint as spent from s, jsonb_array_elements(s.lines) e
        union all select coalesce(x ->> 'listing', 'Not tied to one property'), 0, 0, 0, 0, (x ->> 'amount_cents')::bigint from s, jsonb_array_elements(s.expenses) x) u group by listing) q),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('category', category, 'amount_cents', cents) order by category), '[]'::jsonb) from (select x ->> 'category' as category, sum((x ->> 'amount_cents')::bigint) cents from s, jsonb_array_elements(s.expenses) x group by 1) c),
    'paid_cents', (select coalesce(sum(y.amount_cents), 0) from app.payout y, o where y.party_id = o.id and y.status = 'sent' and extract(year from y.sent_at at time zone 'America/Toronto') = p_year)) $$;

-- ---------------------------------------------------------------- data checks, told to the person themselves
create function app.data_issue_told(p_key text) returns jsonb language sql immutable set search_path = app, pg_temp as $$
  select jsonb_build_object('title', t, 'body', b, 'url', u) from (values
    ('owner_name', 'Add your full name', 'Your first and last name, as on your agreement and your bank account.', '/owner/profile'),
    ('owner_phone', 'Add your mobile number', 'A Canadian or US number with the area code. We use it when a stay or a repair cannot wait for an email.', '/owner/profile'),
    ('owner_agreement', 'Sign your management agreement', 'Your property goes live once it is signed.', '/owner/documents'),
    ('owner_payout', 'Add your bank account', 'We pay each statement into it.', '/owner/payouts'),
    ('owner_payout_name', 'Check the name on your bank account', 'It differs from the name on your owner account. If it is right, email us whose account it is.', '/owner/payouts'),
    ('owner_property_region', 'Check your property''s address', 'The postal code is outside Ontario. Email us the right address.', '/owner'),
    ('guest_name', 'Add your full name', 'Your first and last name, as on your photo ID. The agreement and the ID check need both.', '/account/profile'),
    ('guest_phone', 'Add your mobile number', 'A Canadian or US number with the area code, so we can reach you about check-in.', '/account/profile'),
    ('guest_signer', 'Tell us who is staying', 'Your agreement was signed with a different name from the one on your account. Reply to this email and tell us who stays.', '/account/profile')) v(k, t, b, u) where k = p_key $$;
create function app.data_issues_told(p_subject text, p_id uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', x ->> 'key', 'severity', x ->> 'severity') || app.data_issue_told(x ->> 'key') order by n), '[]'::jsonb) from jsonb_array_elements(app.data_issues_of(p_subject, p_id)) with ordinality t(x, n) where app.data_issue_told(x ->> 'key') is not null $$;
select pg_temp.patch_fn('app.d_data_check_remind(jsonb)'::regprocedure, $o$(select string_agg(x ->> 'message', ' ') from jsonb_array_elements(v) x), v_url, false,$o$, $n$'It takes a minute, and it keeps your account ready.', v_url, false,$n$);
select pg_temp.patch_fn('app.d_data_check_remind(jsonb)'::regprocedure, $o$(select jsonb_agg(jsonb_build_array(x ->> 'label', x ->> 'fix')) from jsonb_array_elements(v) x)$o$, $n$(select jsonb_agg(jsonb_build_array(x ->> 'title', x ->> 'body')) from jsonb_array_elements(app.data_issues_told(v_subject, v_id)) x)$n$);
select pg_temp.patch_fn('app.owner_home(text)'::regprocedure, $o$'data_checks', app.data_issues_of('owner', o.id),$o$, $n$'data_checks', app.data_issues_told('owner', o.id), 'bank_added', exists (select from app.payout_bank b where b.party_id = o.id and b.is_current),$n$);
-- a bank account sent in is set up from the owner's side; only our check is left
select pg_temp.patch_fn('app.account_data_checks(text)'::regprocedure, $o$if not exists (select from app.connect_account x where x.party_id = o.id and x.payouts_enabled) then$o$,
  $n$if not exists (select from app.connect_account x where x.party_id = o.id and x.payouts_enabled) and not exists (select from app.payout_bank b where b.party_id = o.id and b.is_current) then$n$);

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_do:photo_change' then return app.d_photo_change(p);$o$,
  $n$when 'staff_do:photo_change' then return app.d_photo_change(p);
    when 'staff_read:stay_asks' then return app.s_stay_asks(p);
    when 'staff_do:stay_ask' then return app.d_stay_ask(p);
    when 'staff_read:house_guide' then return app.s_house_guide(p);
    when 'staff_do:house_guide' then return app.d_house_guide(p);$n$);

revoke all on function app.stay_time(app.booking,boolean), app.nights_free(uuid,date,date,uuid), app.extension_quote(app.booking,date,integer), app.stay_ask_check(app.booking,text,date,text), app.account_booking(text,text), app.account_extend_quote(text,text,date), app.account_ask(text,text,jsonb), app.account_ask_withdraw(text,text,uuid),
  app.stay_ask_apply(uuid), app.account_ask_accept(text,text,uuid), app.d_stay_ask(jsonb), app.s_stay_asks(jsonb), app.house_guide_json(uuid), app.house_guide_put(uuid,jsonb,text), app.owner_house_guide(text,jsonb), app.owner_house_guide_save(text,jsonb), app.s_house_guide(jsonb), app.d_house_guide(jsonb), app.account_house_guide(text,jsonb),
  app.account_stay_plan(text,text), app.owner_calendar(text,jsonb), app.owner_performance(text,jsonb), app.owner_year(text,integer), app.data_issue_told(text), app.data_issues_told(text,uuid) from public, anon, authenticated;
grant execute on function app.stay_time(app.booking,boolean), app.nights_free(uuid,date,date,uuid), app.extension_quote(app.booking,date,integer), app.stay_ask_check(app.booking,text,date,text), app.account_booking(text,text), app.account_extend_quote(text,text,date), app.account_ask(text,text,jsonb), app.account_ask_withdraw(text,text,uuid),
  app.stay_ask_apply(uuid), app.account_ask_accept(text,text,uuid), app.d_stay_ask(jsonb), app.s_stay_asks(jsonb), app.house_guide_json(uuid), app.house_guide_put(uuid,jsonb,text), app.owner_house_guide(text,jsonb), app.owner_house_guide_save(text,jsonb), app.s_house_guide(jsonb), app.d_house_guide(jsonb), app.account_house_guide(text,jsonb),
  app.account_stay_plan(text,text), app.owner_calendar(text,jsonb), app.owner_performance(text,jsonb), app.owner_year(text,integer), app.data_issue_told(text), app.data_issues_told(text,uuid) to service_role;

update app.schema_marker set version = 103, applied_at = now();
