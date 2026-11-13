-- Capture: every public form (stay request, contact, concierge partner, prize claim) and every missed call lands here
-- as one lead, plus a stay request (order of kind "booking") when it names a real listing and dates.
-- ported from carmacars 0016_request_to_book, 0017 (lead capture), 0069/0081 (prize draw), re-written for Boook.
create function app.staff_to_notify() returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('email', s.email, 'name', s.name)), '[]'::jsonb)
  from app.staff s
  where s.active and (s.owner or s.role in (select jsonb_array_elements_text(app.setting('staff_notify_roles')))) $$;

create function app.outbox_queue(p_to text, p_subject text, p_html text, p_text text, p_category text, p_unsubscribe_url text default null) returns uuid
language sql security definer set search_path = app as $$
  insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url)
  values (lower(trim(p_to)), p_subject, p_html, p_text, p_category, p_unsubscribe_url) returning id $$;

-- Marketing consent is per business: the latest row for this address and channel decides.
create function app.may_market(p_email text) returns boolean
language sql stable security definer set search_path = app as $$
  select coalesce((select status = 'granted' from app.contact_consent
                   where email = lower(p_email) and brand_id = 'boook' and channel = 'email' order by at desc, id desc limit 1), false)
     and not exists (select from app.email_suppression where address = lower(p_email)) $$;

create function app.unsubscribe(p_email text) returns void
language sql security definer set search_path = app as $$
  insert into app.contact_consent (email, brand_id, channel, status, basis) values (lower(trim(p_email)), 'boook', 'email', 'withdrawn', 'express') $$;

-- Prize game: every play wins, and the database draws the prize before the game starts. The game only shows it.
create table app.game_prize (
  id     text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  label  text not null,
  kind   text not null check (kind in ('percent', 'dollars')),
  value  integer not null check (value > 0),
  weight integer not null check (weight >= 0),
  active boolean not null default true
);
create table app.game_play (
  id         uuid primary key default gen_random_uuid(),
  visitor    text not null,
  prize_id   text not null references app.game_prize (id) on delete restrict,
  code       text not null unique,
  drawn_at   timestamptz not null default now(),
  expires_at timestamptz not null,
  claimed_at timestamptz,
  lead_id    uuid references app.lead (id) on delete set null
);
create index game_play_visitor on app.game_play (visitor, drawn_at desc);
create index game_play_prize on app.game_play (prize_id);
create index game_play_lead on app.game_play (lead_id);
alter table app.game_prize enable row level security;
alter table app.game_play enable row level security;
revoke all on app.game_prize, app.game_play from public, anon, authenticated;

insert into app.game_prize (id, label, kind, value, weight) values
  ('pct_5',  '5% off your first stay',  'percent', 5,  70),
  ('pct_10', '10% off your first stay', 'percent', 10, 25),
  ('pct_15', '15% off your first stay', 'percent', 15, 5);

create function app.game_draw(p_visitor text) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v app.game_play; v_prize app.game_prize; v_total integer; v_pick integer;
begin
  if not coalesce((app.setting('game_enabled'))::boolean, false) then return null; end if;
  if p_visitor is null or length(p_visitor) < 8 then raise exception 'The game could not start. Reload the page and try again.'; end if;
  -- a prize won and not claimed is kept: the same visitor sees the same prize
  select * into v from app.game_play where visitor = p_visitor and claimed_at is null and expires_at > now() order by drawn_at desc limit 1;
  if not found then
    if not app.rate_limit('game:' || p_visitor, 6, interval '1 day') then raise exception 'You have played today. Come back tomorrow for another go.'; end if;
    select sum(weight) into v_total from app.game_prize where active;
    if coalesce(v_total, 0) = 0 then return null; end if;
    v_pick := floor(random() * v_total)::integer;
    select g.* into v_prize from (select p.*, sum(weight) over (order by id) as upto from app.game_prize p where active) g where g.upto > v_pick order by g.upto limit 1;
    insert into app.game_play (visitor, prize_id, code, expires_at)
    values (p_visitor, v_prize.id, 'BOOOK-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)), now() + make_interval(days => (app.setting('game_code_days'))::integer))
    returning * into v;
  end if;
  select * into v_prize from app.game_prize where id = v.prize_id;
  return jsonb_build_object('play_id', v.id, 'prize', v_prize.label, 'prize_id', v_prize.id, 'expires_at', v.expires_at,
    'slices', (select jsonb_agg(jsonb_build_object('id', id, 'label', label) order by id) from app.game_prize where active));
end $$;

create function app.capture(p jsonb, p_visitor text default null, p_rate_key text default null) returns jsonb
language plpgsql security definer set search_path = app as $$
declare
  v_form   text := coalesce(p ->> 'form', 'contact');
  v_name   text := nullif(trim(p ->> 'name'), '');
  v_email  text := nullif(lower(trim(p ->> 'email')), '');
  v_phone  text := nullif(trim(p ->> 'phone'), '');
  v_msg    text := nullif(trim(p ->> 'message'), '');
  v_role   text := nullif(trim(p ->> 'role'), '');
  v_kind   text;
  v_customer uuid; v_lead uuid; v_listing app.listing; v_booking app.booking; v_conflicts jsonb := '[]'::jsonb;
  v_in date; v_out date; v_guests integer; v_play app.game_play; v_prize text; v_source text; v_title text;
begin
  if v_form not in ('stay_request', 'contact', 'concierge_partner', 'game_claim', 'missed_call') then raise exception 'This form is not known.'; end if;
  if p_rate_key is not null and not app.rate_limit('capture:' || v_form || ':' || p_rate_key, 10, interval '1 hour') then
    raise exception 'That is a lot of messages in a short time. Please try again in an hour, or email us.' using errcode = 'P0429';
  end if;
  if v_form <> 'missed_call' and v_name is null then raise exception 'Please add your name.'; end if;
  if v_email is null and v_phone is null then raise exception 'Please add an email address so we can reply.'; end if;
  if v_form in ('stay_request', 'contact', 'concierge_partner', 'game_claim') and v_email is null then raise exception 'Please add an email address so we can reply.'; end if;
  if v_email is not null and v_email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' then raise exception 'That email address does not look right. Please check it.'; end if;
  if v_phone is not null and v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'That phone number does not look right. Please check it.'; end if;
  if length(coalesce(v_name, '')) > 120 or length(coalesce(v_msg, '')) > 4000 then raise exception 'That message is too long. Please shorten it.'; end if;

  v_kind := case when v_form = 'concierge_partner' then 'partner'
                 when v_role in ('property_owner', 'vehicle_owner', 'investor') then v_role else 'guest' end;
  -- one customer per email address, else per phone number
  if v_email is not null then select id into v_customer from app.customer where email = v_email and deleted_at is null; end if;
  if v_customer is null and v_phone is not null then select id into v_customer from app.customer where phone = v_phone and deleted_at is null order by created_at limit 1; end if;
  if v_customer is null then
    insert into app.customer (kind, name, email, phone) values (v_kind, v_name, v_email, v_phone) returning id into v_customer;
  else
    update app.customer set name = coalesce(name, v_name), phone = coalesce(phone, v_phone), email = coalesce(email, v_email) where id = v_customer;
  end if;

  v_source := case v_form when 'stay_request' then 'stay_request' when 'concierge_partner' then 'concierge_partner'
                          when 'game_claim' then 'prize_game' when 'missed_call' then 'missed_call' else 'contact_form' end;
  insert into app.lead (name, email, phone, message, source, form, path, visitor, brand_id, role_hint, market, customer_id, detail)
  values (v_name, v_email, v_phone, v_msg, v_source, v_form, nullif(left(p ->> 'path', 500), ''), p_visitor, 'boook', v_role, nullif(left(trim(p ->> 'market'), 120), ''), v_customer,
          coalesce(p -> 'detail', '{}'::jsonb))
  returning id into v_lead;

  if coalesce((p ->> 'consent_marketing')::boolean, false) then
    insert into app.contact_consent (email, phone, brand_id, channel, status, basis) values (v_email, v_phone, 'boook', 'email', 'granted', 'express');
    if v_phone is not null then insert into app.contact_consent (email, phone, brand_id, channel, status, basis) values (v_email, v_phone, 'boook', 'text', 'granted', 'express'); end if;
  end if;

  if v_form = 'stay_request' then
    select * into v_listing from app.listing where slug = p ->> 'listing' and status = 'live';
    if not found then raise exception 'That listing is no longer shown. Please pick another one.'; end if;
    v_title := v_listing.title;
    begin
      v_in := (p ->> 'check_in')::date; v_out := (p ->> 'check_out')::date;
    exception when others then raise exception 'Please pick your dates again.'; end;
    v_guests := greatest(coalesce((p ->> 'guests')::integer, 1), 1);
    if v_listing.is_sample then
      update app.lead set detail = detail || jsonb_build_object('sample', true, 'listing', v_listing.slug, 'check_in', v_in, 'check_out', v_out, 'guests', v_guests) where id = v_lead;
    else
      if v_in is null or v_out is null then raise exception 'Please pick a check-in and a check-out date.'; end if;
      if v_in < current_date then raise exception 'The check-in date has passed. Please pick a later date.'; end if;
      if v_out <= v_in then raise exception 'The check-out date must be after the check-in date.'; end if;
      if v_out - v_in > 366 then raise exception 'Please ask for a stay of one year or less.'; end if;
      if v_guests > v_listing.max_guests then raise exception 'This place sleeps up to % guests. Please lower the number or ask us about a larger place.', v_listing.max_guests; end if;
      insert into app.booking (listing_id, customer_id, check_in, check_out, guests, purpose, message, estimate_cents)
      values (v_listing.id, v_customer, v_in, v_out, v_guests, nullif(left(trim(p ->> 'purpose'), 200), ''), v_msg,
              app.estimate_cents(v_listing.price_cents, v_listing.price_unit, v_out - v_in, v_guests))
      returning * into v_booking;
      update app.lead set booking_id = v_booking.id, value_cents = v_booking.estimate_cents where id = v_lead;
      v_conflicts := app.date_conflicts(v_listing.id, v_in, v_out, v_booking.id);
      perform app.todo_open('stay_request', 'Answer stay request ' || v_booking.number, v_listing.title || ', ' || v_in || ' to ' || v_out || ', ' || v_guests || ' guests',
                            'guest_support', '/staff/requests/' || v_booking.id, 'booking:' || v_booking.id, 1, current_date);
      perform app.alert_raise('stay_request_new', 'New stay request ' || v_booking.number, v_listing.title || ', ' || v_in || ' to ' || v_out, '/staff/requests/' || v_booking.id, 'booking:' || v_booking.id);
      if jsonb_array_length(v_conflicts) > 0 then
        perform app.alert_raise('calendar_conflict', 'Dates clash on ' || v_booking.number, v_listing.title || ': the dates overlap a block or another stay.', '/staff/requests/' || v_booking.id, 'conflict:' || v_booking.id);
      end if;
      perform app.activity_add('requested', 'booking', v_booking.id::text, 'Stay request ' || v_booking.number || ' for ' || v_listing.title, '/staff/requests/' || v_booking.id);
      perform app.live_bump(array['requests', 'calendar']);
    end if;
  end if;

  if v_form = 'game_claim' then
    update app.game_play set claimed_at = now(), lead_id = v_lead
    where id = (p -> 'detail' ->> 'play_id')::uuid and visitor = p_visitor and claimed_at is null and expires_at > now() returning * into v_play;
    if not found then raise exception 'That prize has already been claimed or has ended. Play again for a new one.'; end if;
    select label into v_prize from app.game_prize where id = v_play.prize_id;
    update app.lead set detail = detail || jsonb_build_object('prize', v_prize, 'code', v_play.code, 'expires_at', v_play.expires_at) where id = v_lead;
  end if;

  if v_booking.id is null then
    perform app.todo_open('lead', case v_form when 'missed_call' then 'Call back a missed caller' when 'game_claim' then 'Follow up a prize claim'
                                              when 'concierge_partner' then 'Answer a concierge partner enquiry' else 'Answer a new enquiry' end,
                          null, 'sales', '/staff/leads/' || v_lead, 'lead:' || v_lead, 2, current_date);
    perform app.alert_raise(case when v_form = 'missed_call' then 'missed_call' else 'lead_new' end,
                            case when v_form = 'missed_call' then 'Missed call' else 'New enquiry' end, 'Open the lead to see it.', '/staff/leads/' || v_lead, 'lead:' || v_lead);
    perform app.activity_add('created', 'lead', v_lead::text, 'New lead from ' || replace(v_source, '_', ' '), '/staff/leads/' || v_lead);
  end if;
  perform app.live_bump(array['leads']);

  return jsonb_build_object('lead_id', v_lead, 'customer_id', v_customer, 'booking_id', v_booking.id, 'number', v_booking.number, 'token', v_booking.token,
    'estimate_cents', v_booking.estimate_cents, 'listing_title', v_title, 'is_sample', coalesce(v_listing.is_sample, false),
    'conflicts', v_conflicts, 'code', v_play.code, 'prize', v_prize, 'code_expires_at', v_play.expires_at, 'notify', app.staff_to_notify());
end $$;

update app.schema_marker set version = 10, applied_at = now();
