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

-- R2: bookable, paid stays. Nightly pricing with weekend rates, cleaning fee, length-of-stay and lead-time changes,
-- tax rules per city, one offer per request, the agreement with house rules signed by the guest, payments and refunds,
-- the damage deposit hold (never revenue), cancellation tiers, instant book, phone bookings and the stay statuses
-- requested, offered, accepted, confirmed (signed and paid), checked in, checked out, completed.
-- ported from carmacars 0003_pricing, 0011_status_flows, 0019_booking_app, 0112_custom_price_tax, 0360_lead_time_pricing,
-- 0129, 0154, 0175 (offers), 0185, 0186 (payments), 0241, 0250 (deposit holds), 0330, 0332 (signing); re-written for nights.

-- ------------------------------------------------------------------ statuses
alter table app.booking drop constraint booking_status_check;
alter table app.booking add constraint booking_status_check check (status in ('requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out', 'completed', 'declined', 'cancelled'));
alter table app.booking drop constraint booking_no_double;
-- two stays that are confirmed or in the house can never share a night at one listing
alter table app.booking add constraint booking_no_double exclude using gist (listing_id with =, daterange(check_in, check_out) with &&) where (status in ('confirmed', 'checked_in'));
alter table app.booking
  add column source        text not null default 'site' check (source in ('site', 'instant', 'phone', 'hub')),
  add column signed_at     timestamptz,
  add column paid_at       timestamptz,
  add column checked_in_at timestamptz,
  add column checked_out_at timestamptz,
  add column cancelled_at  timestamptz,
  add column cancel_reason text check (length(cancel_reason) <= 500),
  add column total_cents   integer check (total_cents >= 0),
  add column secondary_contact jsonb,
  add column created_by    uuid references app.staff (id) on delete set null;
create index booking_created_by on app.booking (created_by);
create index booking_dates_status on app.booking (check_in, status);

select pg_temp.patch_fn('app.booking_holds(text)'::regprocedure, 'in (''requested'', ''needs_info'', ''confirmed'')', 'in (''requested'', ''needs_info'', ''offered'', ''accepted'', ''confirmed'', ''checked_in'')');
select pg_temp.patch_fn('app.booking_status_group(text)'::regprocedure, 'when ''needs_info'' then ''waiting'' when ''confirmed'' then ''active''
                       when ''completed'' then ''done''', 'when ''needs_info'' then ''waiting'' when ''offered'' then ''waiting'' when ''accepted'' then ''waiting''
                       when ''confirmed'' then ''active'' when ''checked_in'' then ''active'' when ''checked_out'' then ''done'' when ''completed'' then ''done''');
select pg_temp.patch_fn('app.booking_guard()'::regprocedure, 'if new.status = ''confirmed'' and exists', 'if new.status in (''confirmed'', ''checked_in'') and exists');
select pg_temp.patch_fn('app.listing_page(text)'::regprocedure, 'k.status = ''confirmed'' and k.check_out > current_date', 'k.status in (''confirmed'', ''checked_in'') and k.check_out > current_date');

-- ------------------------------------------------------------------ pricing and tax
alter table app.listing
  add column weekend_price_cents  integer check (weekend_price_cents >= 0),
  add column cleaning_fee_cents   integer not null default 0 check (cleaning_fee_cents >= 0),
  add column weekly_discount_pct  numeric(4, 1) not null default 0 check (weekly_discount_pct between 0 and 90),
  add column monthly_discount_pct numeric(4, 1) not null default 0 check (monthly_discount_pct between 0 and 90),
  add column min_nights           integer not null default 1 check (min_nights between 1 and 365),
  add column instant_book         boolean not null default false,
  add column deposit_cents        integer check (deposit_cents >= 0),          -- empty: the setting's default
  add column access_code          text check (length(access_code) <= 200),     -- private, like exact_address
  add column access_notes         text check (length(access_notes) <= 2000),   -- private: how to get in
  add column ical_token           text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

create table app.tax_rule (
  id         uuid primary key default gen_random_uuid(),
  city_id    text references app.city (id) on delete cascade,     -- empty: every city
  code       text not null check (code ~ '^[a-z][a-z0-9_]{1,29}$'),
  label      text not null,
  rate_bps   integer not null check (rate_bps between 0 and 5000),   -- 1300 is 13%
  base       text not null default 'all' check (base in ('nights', 'all')),   -- nights: the nightly charge only; all: nights and fees
  max_nights integer check (max_nights >= 1),                    -- applies only to stays up to this many nights
  sort       integer not null default 100,
  active     boolean not null default true,
  unique nulls not distinct (city_id, code)
);
alter table app.tax_rule enable row level security;
revoke all on app.tax_rule from public, anon, authenticated;
-- Starting values, shown in Admin, Taxes, for the accountant to confirm before the first paid stay (OWNER_STEPS).
insert into app.tax_rule (city_id, code, label, rate_bps, base, max_nights, sort) values
  (null, 'hst', 'HST', 1300, 'all', null, 20),
  ('toronto', 'mat', 'Municipal accommodation tax', 600, 'nights', 27, 10);

insert into app.setting (key, value, label, is_public) values
  ('weekend_days',          '[5,6]',  'Nights charged at the weekend price (0 Sunday to 6 Saturday; the night of that day)', false),
  ('lead_time_rules',       '[]',     'Price change by days before check-in, first match wins: [{"within_days":3,"pct":-10}] takes 10% off stays that start within 3 days', false),
  ('deposit_default_cents', '50000',  'Damage deposit hold in cents when a listing sets none', false),
  ('deposit_hold_hours',    '48',     'Hours before check-in when the damage deposit hold is placed', false),
  ('offer_valid_hours',     '48',     'Hours an offer stays open', false),
  ('offer_lead_days',       '7',      'Days after an offer ends before the request is closed and kept as a lead', false),
  ('cancellation_tiers',    '[{"days_before":14,"refund_pct":100},{"days_before":7,"refund_pct":50},{"days_before":0,"refund_pct":0}]', 'Refund of the stay total by days before check-in, first match wins', true),
  ('checkin_soon_hours',    '24',     'Hours before check-in when the reminder goes out', false),
  ('payments_enabled',      'true',   'Guests pay on the site. Off: staff confirm stays paid another way', false),
  ('agreement_version',     '"2026-11"', 'Version of the rental agreement guests sign', false);

-- The price of a stay to the cent. One function for the form's estimate, the offer and the tests.
create function app.price_quote(p_listing uuid, p_in date, p_out date, p_guests integer, p_discount_cents integer default 0, p_discount_label text default null) returns jsonb
language plpgsql stable security definer set search_path = app as $$
declare l app.listing; v_nights integer := p_out - p_in; v_base integer := 0; v_wk integer := 0; v_we integer := 0; v_wkn integer := 0; v_wen integer := 0;
  v_lines jsonb := '[]'::jsonb; v_weekend jsonb := coalesce(app.setting('weekend_days'), '[5,6]'::jsonb); d date; v_adj integer; v_pct numeric; r jsonb;
  v_fees integer := 0; v_tax integer := 0; t record; v_amount integer; v_lead integer := p_in - current_date; v_sub integer;
begin
  select * into l from app.listing where id = p_listing;
  if not found then raise exception 'That listing was not found.'; end if;
  if v_nights < 1 then raise exception 'The check-out date must be after the check-in date.'; end if;
  if l.price_unit in ('night', 'day') then
    for d in select generate_series(p_in, p_out - 1, interval '1 day')::date loop
      if l.weekend_price_cents is not null and v_weekend @> to_jsonb(extract(dow from d)::integer) then v_we := v_we + l.weekend_price_cents; v_wen := v_wen + 1;
      else v_wk := v_wk + l.price_cents; v_wkn := v_wkn + 1; end if;
    end loop;
    if v_wkn > 0 then v_lines := v_lines || jsonb_build_object('code', 'nights', 'label', v_wkn || case when v_wkn = 1 then ' night' else ' nights' end || ' at $' || trim(to_char(l.price_cents / 100.0, 'FM999999990.00')), 'amount_cents', v_wk); end if;
    if v_wen > 0 then v_lines := v_lines || jsonb_build_object('code', 'weekend_nights', 'label', v_wen || case when v_wen = 1 then ' weekend night' else ' weekend nights' end || ' at $' || trim(to_char(l.weekend_price_cents / 100.0, 'FM999999990.00')), 'amount_cents', v_we); end if;
    v_base := v_wk + v_we;
    -- length of stay: the monthly discount from 28 nights, else the weekly one from 7
    v_pct := case when v_nights >= 28 and l.monthly_discount_pct > 0 then l.monthly_discount_pct when v_nights >= 7 and l.weekly_discount_pct > 0 then l.weekly_discount_pct else 0 end;
    if v_pct > 0 then
      v_adj := -round(v_base * v_pct / 100.0)::integer;
      v_lines := v_lines || jsonb_build_object('code', 'length_discount', 'label', case when v_nights >= 28 and l.monthly_discount_pct > 0 then 'Monthly stay' else 'Weekly stay' end || ', ' || trim(to_char(v_pct, 'FM990.0')) || '% off', 'amount_cents', v_adj);
      v_base := v_base + v_adj;
    end if;
    -- lead time: the first rule that matches
    for r in select * from jsonb_array_elements(coalesce(app.setting('lead_time_rules'), '[]'::jsonb)) loop
      if (r ? 'within_days' and v_lead <= (r ->> 'within_days')::integer) or (r ? 'beyond_days' and v_lead >= (r ->> 'beyond_days')::integer) then
        v_adj := round(v_base * (r ->> 'pct')::numeric / 100.0)::integer;
        if v_adj <> 0 then v_lines := v_lines || jsonb_build_object('code', 'lead_time', 'label', case when v_adj < 0 then 'Booking close to the date' else 'Booking far ahead' end, 'amount_cents', v_adj); v_base := v_base + v_adj; end if;
        exit;
      end if;
    end loop;
  else
    v_base := app.estimate_cents(l.price_cents, l.price_unit, v_nights, p_guests);
    v_lines := v_lines || jsonb_build_object('code', 'price', 'label', l.title, 'amount_cents', v_base);
  end if;
  if coalesce(p_discount_cents, 0) > 0 then
    v_adj := -least(p_discount_cents, v_base);
    v_lines := v_lines || jsonb_build_object('code', 'discount', 'label', coalesce(nullif(trim(p_discount_label), ''), 'Discount'), 'amount_cents', v_adj);
    v_base := v_base + v_adj;
  end if;
  if l.cleaning_fee_cents > 0 then v_fees := l.cleaning_fee_cents; v_lines := v_lines || jsonb_build_object('code', 'cleaning', 'label', 'Cleaning fee', 'amount_cents', v_fees); end if;
  v_sub := v_base + v_fees;
  for t in select * from app.tax_rule x where x.active and (x.city_id is null or x.city_id = l.city_id) and (x.max_nights is null or v_nights <= x.max_nights)
           and not (x.city_id is null and exists (select from app.tax_rule y where y.active and y.city_id = l.city_id and y.code = x.code)) order by x.sort, x.code loop
    v_amount := round((case t.base when 'nights' then v_base else v_sub end) * t.rate_bps / 10000.0)::integer;
    if v_amount > 0 then v_tax := v_tax + v_amount;
      v_lines := v_lines || jsonb_build_object('code', 'tax_' || t.code, 'label', t.label || ' ' || trim(to_char(t.rate_bps / 100.0, 'FM990.0#')) || '%', 'amount_cents', v_amount, 'tax', true); end if;
  end loop;
  return jsonb_build_object('nights', v_nights, 'guests', p_guests, 'lines', v_lines, 'nights_cents', v_base, 'subtotal_cents', v_sub, 'tax_cents', v_tax, 'total_cents', v_sub + v_tax,
    'deposit_cents', case when l.category = 'property' then coalesce(l.deposit_cents, (app.setting('deposit_default_cents'))::integer, 0) else coalesce(l.deposit_cents, 0) end, 'currency', 'CAD');
end $$;
-- The public estimate for the form (no private fields): refuses dates that have passed or a stay under the minimum.
create function app.quote_public(p_slug text, p_in date, p_out date, p_guests integer) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare l app.listing;
begin
  select * into l from app.listing where slug = p_slug and status = 'live' and not is_sample;
  if not found then return null; end if;
  if p_in < current_date or p_out <= p_in or p_out - p_in > 366 then raise exception 'Please pick your dates again.'; end if;
  if p_out - p_in < l.min_nights then raise exception 'This place takes stays of % nights or more.', l.min_nights; end if;
  return app.price_quote(l.id, p_in, p_out, greatest(p_guests, 1)) || jsonb_build_object('instant_book', l.instant_book, 'free', jsonb_array_length(app.date_conflicts(l.id, p_in, p_out)) = 0);
end $$;

-- ------------------------------------------------------------------ offers, agreement, signature
create table app.offer (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references app.booking (id) on delete cascade,
  status       text not null default 'sent' check (status in ('sent', 'accepted', 'expired', 'withdrawn', 'superseded')),
  quote        jsonb not null,
  total_cents  integer not null check (total_cents >= 0),
  deposit_cents integer not null default 0 check (deposit_cents >= 0),
  message      text check (length(message) <= 4000),
  token        text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  expires_at   timestamptz not null,
  sent_by      uuid references app.staff (id) on delete set null,
  sent_at      timestamptz not null default now(),
  accepted_at  timestamptz
);
-- one open offer per request
create unique index offer_one_open on app.offer (booking_id) where status = 'sent';
create index offer_booking on app.offer (booking_id, sent_at desc);
create index offer_sent_by on app.offer (sent_by);
create index offer_expiry on app.offer (expires_at) where status = 'sent';

create table app.agreement_template (
  version    text primary key,
  title      text not null,
  body       text not null,           -- plain text with {{tokens}}; the signed copy is stored filled in
  reviewed   boolean not null default false,   -- a lawyer has read this version
  created_at timestamptz not null default now()
);
insert into app.agreement_template (version, title, body) values ('2026-11', 'Stay agreement',
'This agreement is between BOOOK and {{guest_name}} (the guest) for a stay at {{listing_title}}.

1. The stay. Check-in is on {{check_in}} from {{check_in_time}}. Check-out is on {{check_out}} by {{check_out_time}}. The stay is for up to {{guests}} guests. Only the guests on this stay sleep at the place.

2. The price. The total for the stay is {{total}} including the taxes and fees listed in the offer. It is paid in full to confirm the stay.

3. Damage deposit. A hold of {{deposit}} is placed on the card before check-in. It is not a charge. It is released after check-out when the place is left as it was found. If there is damage or a missing item, we send photos and the cost before any part of the hold is kept.

4. Cancelling. {{cancellation_terms}}

5. House rules. The guest follows the house rules below and the rules of the building. Parties and events are not allowed unless the offer says so. Smoking is not allowed indoors.

6. Care of the place. The guest tells us about anything broken or unsafe as soon as they notice it, and leaves the place tidy at check-out.

7. Access. The address and the way in are sent before check-in to the guest named here and are not shared.

House rules for this place:
{{house_rules}}');

create table app.signature (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null references app.booking (id) on delete restrict,
  offer_id      uuid references app.offer (id) on delete set null,
  template_version text not null references app.agreement_template (version) on delete restrict,
  document      text not null,                 -- exactly what was shown and agreed to
  document_sha256 text not null,
  signer_name   text not null check (length(signer_name) between 2 and 120),
  method        text not null default 'typed' check (method in ('typed', 'paper')),
  ip_key        text,                           -- salted hash of the address, never the address
  signed_at     timestamptz not null default now(),
  recorded_by   uuid references app.staff (id) on delete set null
);
create unique index signature_booking on app.signature (booking_id);
create index signature_offer on app.signature (offer_id);
create index signature_template on app.signature (template_version);
create index signature_recorded_by on app.signature (recorded_by);
create function app.signature_no_change() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'A signed agreement cannot be changed.'; end $$;
create trigger signature_no_update before update or delete on app.signature for each row execute function app.signature_no_change();

-- ------------------------------------------------------------------ payments
create table app.payment (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null references app.booking (id) on delete restrict,
  kind          text not null check (kind in ('stay', 'deposit_hold', 'extra', 'refund')),
  method        text not null default 'card' check (method in ('card', 'etransfer', 'cash', 'other')),
  amount_cents  integer not null check (amount_cents > 0),
  captured_cents integer not null default 0 check (captured_cents >= 0),   -- deposit holds only: the part kept after a damage review
  currency      text not null default 'CAD',
  status        text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'held', 'released', 'captured', 'expired')),
  provider      text not null default 'stripe' check (provider in ('stripe', 'fake', 'manual')),
  provider_ref  text unique,                   -- checkout session, refund or hold id
  payment_intent text,
  provider_customer text,
  note          text check (length(note) <= 500),
  created_by    uuid references app.staff (id) on delete set null,
  created_at    timestamptz not null default now(),
  settled_at    timestamptz,
  check (captured_cents <= amount_cents),
  check (kind = 'deposit_hold' or status in ('pending', 'succeeded', 'failed'))
);
create index payment_booking on app.payment (booking_id, created_at);
create index payment_created_by on app.payment (created_by);
create index payment_settled on app.payment (settled_at) where status = 'succeeded';
create index payment_intent on app.payment (payment_intent);
create table app.stripe_event (id text primary key, type text not null, at timestamptz not null default now());
create table app.booking_moment (
  booking_id uuid not null references app.booking (id) on delete cascade,
  moment     text not null,
  at         timestamptz not null default now(),
  primary key (booking_id, moment)
);
alter table app.game_play add column used_booking_id uuid references app.booking (id) on delete set null;
create index game_play_used on app.game_play (used_booking_id);

-- ------------------------------------------------------------------ iCal feeds
create table app.calendar_feed (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references app.listing (id) on delete cascade,
  name        text not null check (length(name) between 2 and 60),      -- "Airbnb", "VRBO"
  url         text not null check (url ~ '^https://[^ ]+$' and length(url) between 16 and 1000),
  active      boolean not null default true,
  last_ok_at  timestamptz,
  last_try_at timestamptz,
  last_error  text,
  fails_in_row integer not null default 0,
  events      integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (listing_id, url)
);
alter table app.calendar_block add column feed_id uuid references app.calendar_feed (id) on delete cascade, add column uid text;
create unique index calendar_block_feed_uid on app.calendar_block (feed_id, uid) where feed_id is not null;
select pg_temp.patch_fn('app.date_conflicts(uuid,date,date,uuid)'::regprocedure, '''label'', b.reason) as c', '''label'', b.reason, ''feed'', b.feed_id is not null) as c');

-- ------------------------------------------------------------------ guest accounts (this site's own sign-in by emailed link)
create table app.customer_login (
  token_hash  text primary key,
  customer_id uuid not null references app.customer (id) on delete cascade,
  expires_at  timestamptz not null,
  used_at     timestamptz
);
create index customer_login_customer on app.customer_login (customer_id);
create table app.customer_session (
  token_hash  text primary key,
  customer_id uuid not null references app.customer (id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  ended_at    timestamptz,
  via         text not null default 'web' check (via in ('web', 'app'))
);
create index customer_session_customer on app.customer_session (customer_id);

do $$
declare t text;
begin
  foreach t in array array['offer', 'agreement_template', 'signature', 'payment', 'stripe_event', 'booking_moment', 'calendar_feed', 'customer_login', 'customer_session'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('offer_accepted',     'Offer accepted',                'requests', '{admin,guest_support,sales}',      'normal', 'requests', false, 'A guest signed the agreement.'),
  ('stay_paid',          'Stay paid and confirmed',       'requests', '{admin,guest_support,operations}', 'normal', 'requests', false, 'A stay is signed, paid and on the calendar.'),
  ('payment_failed',     'Payment failed',                'money',    '{admin,finance,guest_support}',    'urgent', 'money',    false, 'A card payment or a deposit hold did not go through.'),
  ('dispute_opened',     'Card dispute opened',           'money',    '{admin,finance}',                  'urgent', 'money',    true,  'A guest disputed a charge with their bank.'),
  ('feed_failing',       'Calendar feed failing',         'calendar', '{admin,operations,guest_support}', 'urgent', 'calendar', false, 'A listing site calendar could not be read three times.'),
  ('cancellation_asked', 'Guest asked to cancel',         'requests', '{admin,guest_support}',            'urgent', 'requests', false, 'A guest asked to cancel in their account.'),
  ('deposit_due',        'Deposit hold to release',       'money',    '{admin,finance}',                  'normal', 'money',    false, 'A stay ended; review and release the hold.');

-- ------------------------------------------------------------------ helpers
create function app.money(p_cents integer) returns text language sql immutable as $$ select '$' || trim(to_char(coalesce(p_cents, 0) / 100.0, 'FM999,999,990.00')) $$;
create function app.token_hash(p text) returns text language sql immutable as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
-- What every stay email needs. Ids and words only; the server renders the branded email.
create function app.booking_mail(k app.booking) returns jsonb language sql stable set search_path = app as $$
  select jsonb_build_object('to', c.email, 'name', c.name, 'number', k.number, 'listing', l.title, 'check_in', k.check_in, 'check_out', k.check_out, 'guests', k.guests,
    'token', k.token, 'total', app.money(coalesce(k.total_cents, k.estimate_cents)), 'booking_id', k.id,
    'check_in_time', coalesce(l.check_in_time, app.setting_text('check_in_time')), 'check_out_time', coalesce(l.check_out_time, app.setting_text('check_out_time')))
  from app.customer c, app.listing l where c.id = k.customer_id and l.id = k.listing_id $$;
create function app.cancellation_words() returns text language sql stable security definer set search_path = app as $$
  select coalesce(app.setting_text('cancellation_rule'), (select string_agg(case when (t ->> 'refund_pct')::integer = 0 then 'Later than that, the stay total is not refunded'
      else (t ->> 'refund_pct') || '% of the stay total is refunded when you cancel ' || (t ->> 'days_before') || ' days or more before check-in' end, '. ' order by (t ->> 'days_before')::integer desc) || '.'
    from jsonb_array_elements(app.setting('cancellation_tiers')) t)) $$;
create function app.agreement_text(k app.booking, p_total integer, p_deposit integer) returns text language sql stable security definer set search_path = app as $$
  select replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(t.body,
    '{{guest_name}}', coalesce(c.name, 'the guest')), '{{listing_title}}', l.title), '{{check_in}}', to_char(k.check_in, 'FMDay, FMMonth FMDD, YYYY')), '{{check_out}}', to_char(k.check_out, 'FMDay, FMMonth FMDD, YYYY')),
    '{{check_in_time}}', coalesce(l.check_in_time, app.setting_text('check_in_time'))), '{{check_out_time}}', coalesce(l.check_out_time, app.setting_text('check_out_time'))),
    '{{guests}}', k.guests::text), '{{total}}', app.money(p_total)), '{{deposit}}', app.money(p_deposit)), '{{cancellation_terms}}', app.cancellation_words()),
    '{{house_rules}}', coalesce(nullif(trim(l.house_rules), ''), 'No extra rules for this place.'))
  from app.agreement_template t, app.customer c, app.listing l
  where t.version = app.setting_text('agreement_version') and c.id = k.customer_id and l.id = k.listing_id $$;

-- ------------------------------------------------------------------ offers
-- One offer per request: a new one replaces the open one. Dates that run into a block or a confirmed stay get no offer.
create function app.offer_make(p_booking uuid, p_staff uuid, p_discount integer default 0, p_label text default null, p_message text default null, p_hours integer default null) returns jsonb
language plpgsql security definer set search_path = app as $$
declare k app.booking; l app.listing; q jsonb; o app.offer; v_hours integer := coalesce(p_hours, (app.setting('offer_valid_hours'))::integer, 48);
begin
  select * into k from app.booking where id = p_booking for update;
  if not found then raise exception 'That request was not found.'; end if;
  if k.status not in ('requested', 'needs_info', 'offered') then raise exception 'A request that is % cannot get a new offer.', replace(k.status, '_', ' '); end if;
  select * into l from app.listing where id = k.listing_id;
  if k.check_in < current_date then raise exception 'The check-in date has passed. Change the dates first.'; end if;
  if exists (select from jsonb_array_elements(app.date_conflicts(k.listing_id, k.check_in, k.check_out, k.id)) e where e ->> 'kind' = 'block' or e ->> 'status' in ('confirmed', 'checked_in')) then
    raise exception 'These dates clash with a block or a confirmed stay. Change the dates or remove the block first.';
  end if;
  if v_hours < 1 or v_hours > 720 then raise exception 'An offer stays open for 1 to 720 hours.'; end if;
  q := app.price_quote(k.listing_id, k.check_in, k.check_out, k.guests, coalesce(p_discount, 0), p_label);
  update app.offer set status = 'superseded' where booking_id = k.id and status = 'sent';
  insert into app.offer (booking_id, quote, total_cents, deposit_cents, message, expires_at, sent_by)
  values (k.id, q, (q ->> 'total_cents')::integer, (q ->> 'deposit_cents')::integer, nullif(trim(p_message), ''), now() + make_interval(hours => v_hours), p_staff) returning * into o;
  update app.booking set status = 'offered', total_cents = o.total_cents, estimate_cents = o.total_cents, assignee_staff_id = coalesce(assignee_staff_id, p_staff) where id = k.id returning * into k;
  perform app.activity_add('offered', 'booking', k.id::text, 'Offer sent for ' || k.number || ': ' || app.money(o.total_cents), '/staff/requests/' || k.id, p_staff);
  perform app.live_bump(array['requests', 'calendar', 'todos']);
  return app.booking_mail(k) || jsonb_build_object('offer_id', o.id, 'offer_token', o.token, 'expires_at', o.expires_at, 'message', o.message, 'lines', q -> 'lines', 'deposit', app.money(o.deposit_cents));
end $$;

create function app.d_offer_send(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_discount integer := 0; v_label text; g app.game_play; z app.game_prize; k app.booking; q jsonb; r jsonb; v_code text := upper(nullif(trim(p ->> 'code'), ''));
begin
  perform app.need_role('guest_support', 'sales');
  select * into k from app.booking where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That request was not found.'; end if;
  if nullif(p ->> 'discount', '') is not null then
    v_discount := round((p ->> 'discount')::numeric * 100)::integer; v_label := coalesce(nullif(trim(p ->> 'discount_label'), ''), 'Discount');
    if v_discount < 0 then raise exception 'A discount is zero or more.'; end if;
  end if;
  if v_code is not null then
    select * into g from app.game_play where code = v_code;
    if not found or g.claimed_at is null then raise exception 'That prize code is not known.'; end if;
    if g.expires_at < now() then raise exception 'That prize code has ended.'; end if;
    if g.used_booking_id is not null and g.used_booking_id <> k.id then raise exception 'That prize code was already used.'; end if;
    select * into z from app.game_prize where id = g.prize_id;
    q := app.price_quote(k.listing_id, k.check_in, k.check_out, k.guests);
    v_discount := case z.kind when 'percent' then round((q ->> 'nights_cents')::integer * z.value / 100.0)::integer else z.value * 100 end;
    v_label := 'Prize: ' || z.label;
    update app.game_play set used_booking_id = k.id where id = g.id;
  end if;
  r := app.offer_make(k.id, app.me(), v_discount, v_label, p ->> 'message', nullif(p ->> 'hours', '')::integer);
  return r;
end $$;

create function app.d_offer_withdraw(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare o app.offer;
begin
  perform app.need_role('guest_support', 'sales');
  update app.offer set status = 'withdrawn' where booking_id = (p ->> 'id')::uuid and status = 'sent' returning * into o;
  if not found then raise exception 'There is no open offer on this request.'; end if;
  update app.booking set status = 'requested' where id = o.booking_id and status = 'offered';
  perform app.live_bump(array['requests']);
  return jsonb_build_object('offer_id', o.id);
end $$;

-- What the guest sees by the private link: the offer, the agreement to sign and where things stand. No private fields.
create function app.offer_view(p_token text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('offer_token', o.token, 'status', o.status, 'expired', o.status = 'expired' or (o.status = 'sent' and o.expires_at < now()), 'expires_at', o.expires_at,
    'quote', o.quote, 'total_cents', o.total_cents, 'deposit_cents', o.deposit_cents, 'message', o.message,
    'number', k.number, 'booking_status', k.status, 'check_in', k.check_in, 'check_out', k.check_out, 'guests', k.guests, 'guest_name', c.name,
    'signed', k.signed_at is not null, 'paid', k.paid_at is not null, 'booking_token', k.token,
    'agreement', coalesce((select document from app.signature s where s.booking_id = k.id), app.agreement_text(k, o.total_cents, o.deposit_cents)),
    'agreement_reviewed', (select reviewed from app.agreement_template where version = app.setting_text('agreement_version')),
    'listing', app.listing_public(l), 'payments_enabled', coalesce((app.setting('payments_enabled'))::boolean, false))
  from app.offer o join app.booking k on k.id = o.booking_id join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id
  where o.token = p_token and length(p_token) >= 32 and o.status in ('sent', 'accepted', 'expired') $$;

-- The guest signs: the text shown is stored with its hash, the offer is accepted and the stay waits for payment.
create function app.offer_sign(p_token text, p_name text, p_agree boolean, p_ip_key text default null) returns jsonb language plpgsql security definer set search_path = app as $$
declare o app.offer; k app.booking; v_doc text; v_name text := trim(coalesce(p_name, ''));
begin
  select * into o from app.offer where token = p_token and length(p_token) >= 32 for update;
  if not found then raise exception 'That offer was not found.'; end if;
  select * into k from app.booking where id = o.booking_id for update;
  if k.signed_at is not null and o.status = 'accepted' then return app.booking_mail(k) || jsonb_build_object('already', true, 'offer_token', o.token); end if;
  if o.status <> 'sent' then raise exception 'This offer is no longer open. Write to us and we will send a new one.'; end if;
  if o.expires_at < now() then raise exception 'This offer has ended. Write to us and we will send a new one.'; end if;
  if not coalesce(p_agree, false) then raise exception 'Tick the box to agree to the stay agreement and the house rules.'; end if;
  if length(v_name) < 2 or length(v_name) > 120 then raise exception 'Type your full name to sign.'; end if;
  v_doc := app.agreement_text(k, o.total_cents, o.deposit_cents);
  insert into app.signature (booking_id, offer_id, template_version, document, document_sha256, signer_name, ip_key)
  values (k.id, o.id, app.setting_text('agreement_version'), v_doc, app.token_hash(v_doc), v_name, left(p_ip_key, 64));
  update app.offer set status = 'accepted', accepted_at = now() where id = o.id;
  update app.booking set status = 'accepted', signed_at = now() where id = k.id returning * into k;
  perform app.alert_raise('offer_accepted', 'Offer accepted on ' || k.number, 'The guest signed the agreement. Payment is next.', '/staff/requests/' || k.id, 'accepted:' || k.id);
  perform app.activity_add('signed', 'booking', k.id::text, 'Agreement signed for ' || k.number, '/staff/requests/' || k.id);
  perform app.live_bump(array['requests']);
  return app.booking_mail(k) || jsonb_build_object('already', false, 'offer_token', o.token);
end $$;

-- ------------------------------------------------------------------ payments
create function app.booking_paid_cents(p_booking uuid) returns integer language sql stable security definer set search_path = app as $$
  select coalesce(sum(case kind when 'refund' then -amount_cents else amount_cents end), 0)::integer from app.payment where booking_id = p_booking and status = 'succeeded' and kind in ('stay', 'extra', 'refund') $$;

-- The stay becomes confirmed when it is signed and paid in full. If the nights were taken meanwhile it stays accepted
-- and Finance is alerted to refund or move it.
create function app.booking_settle(p_booking uuid) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v_paid integer := app.booking_paid_cents(p_booking); v_confirmed boolean := false;
begin
  select * into k from app.booking where id = p_booking for update;
  if v_paid >= coalesce(k.total_cents, k.estimate_cents) and k.paid_at is null then update app.booking set paid_at = now() where id = k.id returning * into k; end if;
  if k.paid_at is not null and k.signed_at is not null and k.status = 'accepted' then
    begin
      update app.booking set status = 'confirmed' where id = k.id returning * into k;
      v_confirmed := true;
      update app.todo set done_at = now() where ref = 'booking:' || k.id and done_at is null;
      perform app.alert_raise('stay_paid', 'Stay ' || k.number || ' is paid and confirmed', 'It is on the calendar.', '/staff/requests/' || k.id, 'paid:' || k.id);
      perform app.activity_add('confirmed', 'booking', k.id::text, 'Stay ' || k.number || ' is signed, paid and confirmed', '/staff/requests/' || k.id);
    exception when exclusion_violation or raise_exception then
      perform app.alert_raise('payment_failed', 'Paid, but the nights are taken: ' || k.number, 'Another stay or a block took these nights. Move the stay or refund it today.', '/staff/requests/' || k.id, 'paidclash:' || k.id);
      perform app.todo_open('refund', 'Move or refund ' || k.number, 'The stay was paid after the nights were taken.', 'finance', '/staff/requests/' || k.id, 'paidclash:' || k.id, 1, current_date);
    end;
  end if;
  perform app.live_bump(array['requests', 'calendar', 'money']);
  return app.booking_mail(k) || jsonb_build_object('confirmed', v_confirmed, 'paid_cents', v_paid, 'status', k.status);
end $$;

-- The guest's pay step: one pending card payment for what is still owed. Signing comes first.
create function app.payment_start(p_token text) returns jsonb language plpgsql security definer set search_path = app as $$
declare o app.offer; k app.booking; v_due integer; y app.payment;
begin
  select * into o from app.offer where token = p_token and length(p_token) >= 32 and status = 'accepted';
  if not found then raise exception 'Sign the agreement first, then pay.'; end if;
  select * into k from app.booking where id = o.booking_id;
  if k.status not in ('accepted', 'confirmed') then raise exception 'This stay is %. Write to us if that is not right.', replace(k.status, '_', ' '); end if;
  if not coalesce((app.setting('payments_enabled'))::boolean, false) then raise exception 'Card payment is not open yet. We will email you how to pay.'; end if;
  v_due := o.total_cents - app.booking_paid_cents(k.id);
  if v_due <= 0 then return jsonb_build_object('paid', true, 'number', k.number, 'booking_token', k.token); end if;
  delete from app.payment where booking_id = k.id and kind = 'stay' and status = 'pending' and created_at < now() - interval '1 hour';
  select * into y from app.payment where booking_id = k.id and kind = 'stay' and status = 'pending' and amount_cents = v_due order by created_at desc limit 1;
  if not found then insert into app.payment (booking_id, kind, method, amount_cents) values (k.id, 'stay', 'card', v_due) returning * into y; end if;
  return app.booking_mail(k) || jsonb_build_object('paid', false, 'payment_id', y.id, 'amount_cents', v_due, 'provider_ref', y.provider_ref, 'booking_token', k.token);
end $$;
create function app.payment_ref_set(p_payment uuid, p_ref text, p_provider text) returns void language sql security definer set search_path = app as $$
  update app.payment set provider_ref = p_ref, provider = p_provider where id = p_payment and status = 'pending' $$;

-- One provider event, handled once. p: event_id, type (paid, failed, dispute), payment_id or provider_ref or payment_intent, payment_intent, customer.
create function app.payment_event(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare y app.payment; k app.booking; r jsonb;
begin
  insert into app.stripe_event (id, type) values (p ->> 'event_id', p ->> 'type') on conflict do nothing;
  if not found then return jsonb_build_object('seen', true); end if;
  select * into y from app.payment where (p ->> 'payment_id' is not null and id::text = p ->> 'payment_id') or (p ->> 'provider_ref' is not null and provider_ref = p ->> 'provider_ref')
     or (p ->> 'payment_id' is null and p ->> 'provider_ref' is null and payment_intent = p ->> 'payment_intent' and kind in ('stay', 'extra')) order by created_at limit 1 for update;
  if not found then return jsonb_build_object('seen', false, 'matched', false); end if;
  select * into k from app.booking where id = y.booking_id;
  if p ->> 'type' = 'paid' then
    if y.status = 'succeeded' then return jsonb_build_object('seen', false, 'matched', true, 'already', true); end if;
    update app.payment set status = 'succeeded', settled_at = now(), payment_intent = coalesce(p ->> 'payment_intent', payment_intent), provider_customer = coalesce(p ->> 'customer', provider_customer) where id = y.id;
    r := app.booking_settle(y.booking_id);
    return r || jsonb_build_object('matched', true, 'mail', 'payment_receipt', 'amount', app.money(y.amount_cents));
  elsif p ->> 'type' = 'failed' then
    if y.status = 'pending' then update app.payment set status = 'failed', settled_at = now() where id = y.id; end if;
    perform app.alert_raise('payment_failed', 'Payment failed on ' || k.number, 'The guest''s card did not go through.', '/staff/requests/' || k.id, 'payfail:' || y.id);
    return app.booking_mail(k) || jsonb_build_object('matched', true, 'mail', 'payment_failed', 'amount', app.money(y.amount_cents));
  elsif p ->> 'type' = 'dispute' then
    perform app.alert_raise('dispute_opened', 'Card dispute on ' || k.number, 'Answer it in the payment provider within the deadline.', '/staff/requests/' || k.id, 'dispute:' || (p ->> 'event_id'));
    perform app.todo_open('dispute', 'Answer the card dispute on ' || k.number, null, 'finance', '/staff/requests/' || k.id, 'dispute:' || (p ->> 'event_id'), 1, current_date);
    return jsonb_build_object('matched', true, 'notify', app.staff_to_notify(), 'number', k.number, 'mail', 'staff_dispute_opened', 'url', '/staff/requests/' || k.id);
  end if;
  return jsonb_build_object('matched', true);
end $$;

-- Money received outside the site (e-transfer, cash, a card terminal). Finance only.
create function app.d_payment_manual(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v_amount integer := round((p ->> 'amount')::numeric * 100)::integer; y app.payment;
begin
  perform app.need_role('finance');
  select * into k from app.booking where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That stay was not found.'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Type the amount received.'; end if;
  if coalesce(p ->> 'method', '') not in ('card', 'etransfer', 'cash', 'other') then raise exception 'Pick how the money arrived.'; end if;
  if k.status not in ('accepted', 'confirmed', 'checked_in', 'checked_out') then raise exception 'Money can be recorded on a stay that is accepted or later.'; end if;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, note, created_by, settled_at)
  values (k.id, case when p ->> 'kind' = 'extra' then 'extra' else 'stay' end, p ->> 'method', v_amount, 'succeeded', 'manual', nullif(trim(p ->> 'note'), ''), app.me(), now()) returning * into y;
  perform app.activity_add('paid', 'booking', k.id::text, 'Payment recorded on ' || k.number || ': ' || app.money(v_amount), '/staff/requests/' || k.id, app.me());
  return app.booking_settle(k.id) || jsonb_build_object('payment_id', y.id, 'amount', app.money(v_amount));
end $$;

-- A paper signature taken by staff (the guest could not sign on a screen). The open offer is accepted with it.
create function app.d_sign_paper(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare o app.offer; k app.booking; v_doc text; v_name text := trim(coalesce(p ->> 'name', ''));
begin
  perform app.need_role('guest_support');
  select * into o from app.offer where booking_id = (p ->> 'id')::uuid and status = 'sent' for update;
  if not found then raise exception 'There is no open offer to sign on this request.'; end if;
  if length(v_name) < 2 then raise exception 'Type the name of the person who signed.'; end if;
  select * into k from app.booking where id = o.booking_id for update;
  v_doc := app.agreement_text(k, o.total_cents, o.deposit_cents);
  insert into app.signature (booking_id, offer_id, template_version, document, document_sha256, signer_name, method, recorded_by)
  values (k.id, o.id, app.setting_text('agreement_version'), v_doc, app.token_hash(v_doc), v_name, 'paper', app.me());
  update app.offer set status = 'accepted', accepted_at = now() where id = o.id;
  update app.booking set status = 'accepted', signed_at = now() where id = k.id;
  return app.booking_settle(k.id);
end $$;

-- Refunds: never more than was received. Card refunds are sent to the provider by the server, then recorded.
create function app.d_refund(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v_amount integer := round((p ->> 'amount')::numeric * 100)::integer; v_paid integer; src app.payment; y app.payment;
begin
  perform app.need_role('finance');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;
  v_paid := app.booking_paid_cents(k.id) - coalesce((select sum(amount_cents) from app.payment where booking_id = k.id and kind = 'refund' and status = 'pending'), 0)::integer;
  if v_amount is null or v_amount <= 0 then raise exception 'Type the amount to refund.'; end if;
  if v_amount > v_paid then raise exception 'Only % was received on this stay. A refund cannot be more.', app.money(v_paid); end if;
  select * into src from app.payment where booking_id = k.id and kind in ('stay', 'extra') and status = 'succeeded' order by (provider = 'stripe') desc, amount_cents desc limit 1;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, payment_intent, note, created_by, settled_at)
  values (k.id, 'refund', src.method, v_amount, case when src.provider = 'stripe' then 'pending' else 'succeeded' end, src.provider, src.payment_intent, nullif(trim(p ->> 'note'), ''), app.me(),
          case when src.provider = 'stripe' then null else now() end) returning * into y;
  perform app.activity_add('refunded', 'booking', k.id::text, 'Refund of ' || app.money(v_amount) || ' on ' || k.number, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
  return app.booking_mail(k) || jsonb_build_object('refund_id', y.id, 'provider', src.provider, 'payment_intent', src.payment_intent, 'amount_cents', v_amount, 'amount', app.money(v_amount), 'pending', y.status = 'pending');
end $$;
create function app.refund_result(p_refund uuid, p_ok boolean, p_ref text default null) returns void language plpgsql security definer set search_path = app as $$
declare y app.payment;
begin
  update app.payment set status = case when p_ok then 'succeeded' else 'failed' end, provider_ref = p_ref, settled_at = now() where id = p_refund and kind = 'refund' and status = 'pending' returning * into y;
  if found and not p_ok then perform app.alert_raise('payment_failed', 'A refund did not go through', 'Send it again from the stay page or in the payment provider.', '/staff/requests/' || y.booking_id, 'refundfail:' || y.id); end if;
end $$;

-- ------------------------------------------------------------------ cancelling
create function app.cancel_quote(p_booking uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('days_before', k.check_in - current_date, 'paid_cents', app.booking_paid_cents(k.id), 'refund_pct', coalesce(t.pct, 0),
    'refund_cents', round(least(app.booking_paid_cents(k.id), coalesce(k.total_cents, 0)) * coalesce(t.pct, 0) / 100.0)::integer)
  from app.booking k left join lateral (select (x ->> 'refund_pct')::integer as pct from jsonb_array_elements(app.setting('cancellation_tiers')) x
    where k.check_in - current_date >= (x ->> 'days_before')::integer order by (x ->> 'days_before')::integer desc limit 1) t on true
  where k.id = p_booking $$;
create function app.d_stay_cancel(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; q jsonb; v_by_us boolean := coalesce((p ->> 'by_us')::boolean, false);
begin
  perform app.need_role('guest_support');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;
  if k.status not in ('requested', 'needs_info', 'offered', 'accepted', 'confirmed') then raise exception 'A stay that is % cannot be cancelled here.', replace(k.status, '_', ' '); end if;
  if nullif(trim(p ->> 'reason'), '') is null then raise exception 'Write the reason for cancelling.'; end if;
  q := app.cancel_quote(k.id);
  update app.offer set status = 'withdrawn' where booking_id = k.id and status = 'sent';
  update app.booking set status = 'cancelled', cancelled_at = now(), cancel_reason = left(trim(p ->> 'reason'), 500) where id = k.id returning * into k;
  update app.todo set done_at = now() where ref in ('booking:' || k.id, 'cancelask:' || k.id) and done_at is null;
  if (q ->> 'paid_cents')::integer > 0 then
    perform app.todo_open('refund', 'Refund for cancelled stay ' || k.number, case when v_by_us then 'We cancelled: refund everything, ' || app.money((q ->> 'paid_cents')::integer)
      else 'By the cancellation rule: ' || app.money((q ->> 'refund_cents')::integer) || ' of ' || app.money((q ->> 'paid_cents')::integer) end, 'finance', '/staff/requests/' || k.id, 'refund:' || k.id, 1, current_date);
  end if;
  if exists (select from app.payment where booking_id = k.id and kind = 'deposit_hold' and status = 'held') then
    perform app.alert_raise('deposit_due', 'Release the hold on ' || k.number, 'The stay was cancelled.', '/staff/requests/' || k.id, 'deposit:' || k.id); end if;
  perform app.activity_add('cancelled', 'booking', k.id::text, 'Stay ' || k.number || ' cancelled', '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests', 'calendar', 'todos']);
  return app.booking_mail(k) || q || jsonb_build_object('by_us', v_by_us, 'reason', k.cancel_reason, 'refund', app.money(case when v_by_us then (q ->> 'paid_cents')::integer else (q ->> 'refund_cents')::integer end));
end $$;

-- ------------------------------------------------------------------ damage deposit holds (never revenue)
create function app.deposits_due() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('booking_id', k.id, 'number', k.number, 'amount_cents', o.deposit_cents, 'provider', y.provider, 'customer', y.provider_customer, 'payment_intent', y.payment_intent)), '[]'::jsonb)
  from app.booking k
  join lateral (select * from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by accepted_at desc limit 1) o on true
  join lateral (select * from app.payment y where y.booking_id = k.id and y.kind = 'stay' and y.status = 'succeeded' and y.provider in ('stripe', 'fake') order by settled_at desc limit 1) y on true
  where k.status = 'confirmed' and o.deposit_cents > 0
    and (k.check_in::timestamp at time zone 'America/Toronto') <= now() + make_interval(hours => (app.setting('deposit_hold_hours'))::integer)
    and not exists (select from app.payment h where h.booking_id = k.id and h.kind = 'deposit_hold' and (h.status in ('pending', 'held', 'released', 'captured') or (h.status = 'failed' and h.created_at > now() - interval '6 hours'))) $$;
create function app.deposit_result(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v_ok boolean := coalesce((p ->> 'ok')::boolean, false);
begin
  select * into k from app.booking where id = (p ->> 'booking_id')::uuid;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, payment_intent, note, settled_at)
  values (k.id, 'deposit_hold', 'card', (p ->> 'amount_cents')::integer, case when v_ok then 'held' else 'failed' end, coalesce(p ->> 'provider', 'stripe'), p ->> 'ref', p ->> 'ref', left(p ->> 'error', 300), now());
  if not v_ok then
    perform app.alert_raise('payment_failed', 'Deposit hold failed on ' || k.number, 'The card refused the hold. Call the guest before check-in.', '/staff/requests/' || k.id, 'holdfail:' || k.id || ':' || current_date);
    perform app.todo_open('deposit', 'Deposit hold failed on ' || k.number, 'Ask the guest for another card before check-in.', 'guest_support', '/staff/requests/' || k.id, 'holdfail:' || k.id, 1, current_date);
  end if;
  perform app.live_bump(array['money', 'requests']);
  return app.booking_mail(k) || jsonb_build_object('ok', v_ok, 'mail', case when v_ok then null else 'deposit_declined' end, 'amount', app.money((p ->> 'amount_cents')::integer));
end $$;
-- Finance releases the hold after check-out. The server then cancels it at the provider.
create function app.d_deposit_release(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare y app.payment; k app.booking;
begin
  perform app.need_role('finance');
  update app.payment set status = 'released', settled_at = now(), created_by = coalesce(created_by, app.me()) where id = (p ->> 'payment_id')::uuid and kind = 'deposit_hold' and status = 'held' returning * into y;
  if not found then raise exception 'That hold is not open.'; end if;
  select * into k from app.booking where id = y.booking_id;
  update app.todo set done_at = now() where ref = 'deposit:' || k.id and done_at is null;
  perform app.activity_add('released', 'booking', k.id::text, 'Deposit hold released on ' || k.number, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
  return app.booking_mail(k) || jsonb_build_object('provider', y.provider, 'payment_intent', y.payment_intent, 'amount', app.money(y.amount_cents));
end $$;

-- ------------------------------------------------------------------ check-in details: only for a signed, paid stay, inside the window
create function app.checkin_details(p_booking uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('address', l.exact_address, 'access_code', l.access_code, 'access_notes', l.access_notes,
    'check_in_time', coalesce(l.check_in_time, app.setting_text('check_in_time')), 'check_out_time', coalesce(l.check_out_time, app.setting_text('check_out_time')))
  from app.booking k join app.listing l on l.id = k.listing_id
  where k.id = p_booking and k.signed_at is not null and k.paid_at is not null and k.status in ('confirmed', 'checked_in')
    and now() >= (k.check_in::timestamp at time zone 'America/Toronto') - make_interval(hours => (app.setting('address_reveal_hours'))::integer)
    and now() < (k.check_out::timestamp at time zone 'America/Toronto') + interval '1 day' $$;

-- ------------------------------------------------------------------ guest accounts
-- A sign-in link by email. The answer is the same whether or not the address is known; the server mails only when it is.
create function app.account_link_start(p_email text, p_rate_key text default null) returns jsonb language plpgsql security definer set search_path = app as $$
declare c app.customer; v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if p_rate_key is not null and not app.rate_limit('signin:' || p_rate_key, 8, interval '1 hour') then raise exception 'That is a lot of tries. Wait an hour, then ask for a new link.' using errcode = 'P0429'; end if;
  select * into c from app.customer where email = lower(trim(p_email)) and deleted_at is null;
  if not found or not app.rate_limit('signin-to:' || c.id, 5, interval '1 hour') then return null; end if;
  delete from app.customer_login where expires_at < now() - interval '1 day';
  insert into app.customer_login (token_hash, customer_id, expires_at) values (app.token_hash(v_token), c.id, now() + interval '30 minutes');
  return jsonb_build_object('token', v_token, 'email', c.email, 'name', c.name);
end $$;
create function app.account_link_use(p_token text, p_via text default 'web') returns jsonb language plpgsql security definer set search_path = app as $$
declare g app.customer_login; v_session text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update app.customer_login set used_at = now() where token_hash = app.token_hash(p_token) and used_at is null and expires_at > now() returning * into g;
  if not found then raise exception 'This sign-in link has ended or was already used. Ask for a new one.'; end if;
  update app.customer set email_verified = true where id = g.customer_id;
  insert into app.customer_session (token_hash, customer_id, expires_at, via) values (app.token_hash(v_session), g.customer_id, now() + interval '30 days', case when p_via = 'app' then 'app' else 'web' end);
  return jsonb_build_object('session', v_session, 'customer_id', g.customer_id);
end $$;
create function app.account_who(p_session text) returns uuid language sql stable security definer set search_path = app as $$
  select s.customer_id from app.customer_session s join app.customer c on c.id = s.customer_id
  where s.token_hash = app.token_hash(p_session) and s.ended_at is null and s.expires_at > now() and c.deleted_at is null $$;
create function app.account_me(p_session text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'email', c.email, 'phone', c.phone, 'kind', c.kind) from app.customer c where c.id = app.account_who(p_session) $$;
create function app.account_end(p_session text) returns void language sql security definer set search_path = app as $$
  update app.customer_session set ended_at = now() where token_hash = app.token_hash(p_session) and ended_at is null $$;
create function app.account_stays(p_session text) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('number', k.number, 'status', k.status, 'check_in', k.check_in, 'check_out', k.check_out, 'guests', k.guests,
    'total_cents', coalesce(k.total_cents, k.estimate_cents), 'listing', l.title, 'slug', l.slug, 'image', l.images -> 0,
    'offer_token', (select o.token from app.offer o where o.booking_id = k.id and o.status in ('sent', 'accepted') order by sent_at desc limit 1)) order by k.check_in desc), '[]'::jsonb)
  from app.booking k join app.listing l on l.id = k.listing_id where k.customer_id = app.account_who(p_session) and not k.is_placeholder $$;
-- One stay for its guest: the offer, what was signed, payments, and the check-in details when the rule allows them.
create function app.account_stay(p_session text, p_number text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('number', k.number, 'status', k.status, 'check_in', k.check_in, 'check_out', k.check_out, 'guests', k.guests, 'token', k.token,
    'total_cents', coalesce(k.total_cents, k.estimate_cents), 'paid_cents', app.booking_paid_cents(k.id), 'signed_at', k.signed_at, 'paid_at', k.paid_at, 'staff_reply', k.staff_reply,
    'secondary_contact', k.secondary_contact, 'listing', app.listing_public(l),
    'offer', (select jsonb_build_object('token', o.token, 'status', o.status, 'expires_at', o.expires_at, 'quote', o.quote, 'total_cents', o.total_cents, 'deposit_cents', o.deposit_cents)
              from app.offer o where o.booking_id = k.id and o.status in ('sent', 'accepted') order by sent_at desc limit 1),
    'agreement', (select jsonb_build_object('signed_at', s.signed_at, 'signer_name', s.signer_name, 'document', s.document) from app.signature s where s.booking_id = k.id),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', y.kind, 'method', y.method, 'amount_cents', y.amount_cents, 'status', y.status, 'at', coalesce(y.settled_at, y.created_at)) order by y.created_at), '[]'::jsonb)
                 from app.payment y where y.booking_id = k.id and y.status <> 'pending'),
    'cancel', app.cancel_quote(k.id), 'cancel_asked', exists (select from app.todo t where t.ref = 'cancelask:' || k.id),
    'checkin', app.checkin_details(k.id),
    'checkin_opens_at', (k.check_in::timestamp at time zone 'America/Toronto') - make_interval(hours => (app.setting('address_reveal_hours'))::integer))
  from app.booking k join app.listing l on l.id = k.listing_id
  where k.customer_id = app.account_who(p_session) and k.number = p_number $$;
create function app.account_contact_set(p_session text, p_number text, p jsonb) returns void language plpgsql security definer set search_path = app as $$
begin
  if p ->> 'phone' is not null and p ->> 'phone' !~ '^\+[0-9]{8,15}$' then raise exception 'That phone number does not look right. Please check it.'; end if;
  update app.booking set secondary_contact = case when nullif(trim(p ->> 'name'), '') is null then null else jsonb_build_object('name', left(trim(p ->> 'name'), 120), 'phone', p ->> 'phone') end
  where customer_id = app.account_who(p_session) and number = p_number and status in ('requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in');
  if not found then raise exception 'That stay was not found.'; end if;
end $$;
create function app.account_cancel_ask(p_session text, p_number text, p_reason text) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking;
begin
  select * into k from app.booking where customer_id = app.account_who(p_session) and number = p_number;
  if not found then raise exception 'That stay was not found.'; end if;
  if k.status not in ('requested', 'needs_info', 'offered', 'accepted', 'confirmed') then raise exception 'This stay can no longer be cancelled here. Write to us.'; end if;
  perform app.todo_open('cancel', 'Guest asked to cancel ' || k.number, left(coalesce(nullif(trim(p_reason), ''), 'No reason given'), 300), 'guest_support', '/staff/requests/' || k.id, 'cancelask:' || k.id, 1, current_date);
  perform app.alert_raise('cancellation_asked', 'Guest asked to cancel ' || k.number, 'Open the stay to cancel it and send the refund.', '/staff/requests/' || k.id, 'cancelask:' || k.id);
  return jsonb_build_object('number', k.number, 'notify', app.staff_to_notify(), 'url', '/staff/requests/' || k.id) || app.cancel_quote(k.id);
end $$;
-- Delete my account: refused while a stay is open; otherwise the person's details are removed everywhere they are not
-- a legal record (signed agreements and payments keep their own copy).
create function app.account_delete(p_session text) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid := app.account_who(p_session); v_email text;
begin
  if v is null then raise exception 'Sign in again to delete your account.'; end if;
  if exists (select from app.booking where customer_id = v and status in ('offered', 'accepted', 'confirmed', 'checked_in')) then
    raise exception 'You have a stay in progress. Once it is finished or cancelled you can delete your account.'; end if;
  if exists (select from app.payment y join app.booking k on k.id = y.booking_id where k.customer_id = v and y.kind = 'deposit_hold' and y.status = 'held') then
    raise exception 'A deposit hold is still open. Once it is released you can delete your account.'; end if;
  select email into v_email from app.customer where id = v;
  update app.booking set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Account deleted' where customer_id = v and status in ('requested', 'needs_info');
  update app.booking set message = null, purpose = null, secondary_contact = null where customer_id = v;
  update app.lead set name = null, email = null, phone = null, message = null, detail = '{}'::jsonb where customer_id = v;
  delete from app.contact_consent where email = v_email;
  update app.customer set name = 'Deleted account', email = 'deleted+' || id || '@deleted.invalid', phone = null, flags = '{}', deleted_at = now() where id = v;
  update app.customer_session set ended_at = now() where customer_id = v and ended_at is null;
  delete from app.customer_login where customer_id = v;
  insert into app.audit_log (actor, action, subject) values ('customer', 'account_deleted', v::text);
  return jsonb_build_object('deleted', true);
end $$;

-- ------------------------------------------------------------------ iCal out and in
-- Out: what a listing site may know. Confirmed stays and manual blocks as busy ranges, no names. Blocks that came from
-- a feed are left out so two sites never echo each other.
create function app.ical_export(p_token text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('name', l.title, 'events', (select coalesce(jsonb_agg(e order by e ->> 'from'), '[]'::jsonb) from (
      select jsonb_build_object('uid', 'stay-' || k.id || '@boook.ca', 'from', k.check_in, 'to', k.check_out, 'summary', 'Reserved') as e
      from app.booking k where k.listing_id = l.id and k.status in ('confirmed', 'checked_in') and k.check_out >= current_date - 1
      union all
      select jsonb_build_object('uid', 'block-' || b.id || '@boook.ca', 'from', b.start_date, 'to', b.end_date, 'summary', 'Not available')
      from app.calendar_block b where b.listing_id = l.id and b.feed_id is null and b.end_date >= current_date - 1) x))
  from app.listing l where l.ical_token = p_token and length(p_token) >= 32 $$;
create function app.feeds_due(p_limit integer default 10) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'url', f.url) order by f.last_try_at nulls first), '[]'::jsonb)
  from (select * from app.calendar_feed where active and (last_try_at is null or last_try_at < now() - interval '14 minutes') order by last_try_at nulls first limit p_limit) f $$;
-- In: one feed read. ok with its events replaces that feed's blocks; a feed block over a confirmed stay is a double
-- booking and alerts at once. Three failures in a row alert and return who to email.
create function app.feed_result(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare f app.calendar_feed; e jsonb; n integer := 0; k record; v_title text; v_notify jsonb := '[]'::jsonb;
begin
  select * into f from app.calendar_feed where id = (p ->> 'id')::uuid for update;
  if not found then return jsonb_build_object('known', false); end if;
  select title into v_title from app.listing where id = f.listing_id;
  if not coalesce((p ->> 'ok')::boolean, false) then
    update app.calendar_feed set last_try_at = now(), last_error = left(p ->> 'error', 300), fails_in_row = fails_in_row + 1 where id = f.id returning * into f;
    if f.fails_in_row = 3 then
      perform app.alert_raise('feed_failing', f.name || ' calendar is not updating', v_title || ': the feed failed three times. Nights booked there may not be blocked here.', '/admin/listings/' || f.listing_id, 'feed:' || f.id || ':' || current_date);
      perform app.todo_open('feed', 'Fix the ' || f.name || ' calendar feed', v_title, 'operations', '/admin/listings/' || f.listing_id, 'feed:' || f.id, 1, current_date);
      v_notify := app.staff_to_notify();
    end if;
    return jsonb_build_object('known', true, 'ok', false, 'fails', f.fails_in_row, 'notify', v_notify, 'feed', f.name, 'listing', v_title, 'url', '/admin/listings/' || f.listing_id);
  end if;
  for e in select * from jsonb_array_elements(coalesce(p -> 'events', '[]'::jsonb)) loop
    continue when (e ->> 'to')::date <= (e ->> 'from')::date or (e ->> 'to')::date < current_date;
    insert into app.calendar_block (listing_id, start_date, end_date, reason, feed_id, uid)
    values (f.listing_id, (e ->> 'from')::date, (e ->> 'to')::date, left(f.name || ': ' || coalesce(nullif(trim(e ->> 'summary'), ''), 'Reserved'), 200), f.id, left(e ->> 'uid', 300))
    on conflict (feed_id, uid) where feed_id is not null do update set start_date = excluded.start_date, end_date = excluded.end_date, reason = excluded.reason;
    n := n + 1;
  end loop;
  delete from app.calendar_block b where b.feed_id = f.id and not exists (select from jsonb_array_elements(coalesce(p -> 'events', '[]'::jsonb)) x where x ->> 'uid' = b.uid);
  update app.calendar_feed set last_try_at = now(), last_ok_at = now(), last_error = null, fails_in_row = 0, events = n where id = f.id;
  update app.todo set done_at = now() where ref = 'feed:' || f.id and done_at is null;
  for k in select b.id as block_id, s.id, s.number from app.calendar_block b join app.booking s on s.listing_id = b.listing_id and s.status in ('confirmed', 'checked_in') and s.check_in < b.end_date and b.start_date < s.check_out where b.feed_id = f.id loop
    perform app.alert_raise('calendar_conflict', 'Double booking: ' || k.number || ' and ' || f.name, v_title || ': a booking on ' || f.name || ' overlaps a confirmed stay here. Call both guests today.', '/staff/requests/' || k.id, 'double:' || k.block_id || ':' || k.id);
  end loop;
  perform app.live_bump(array['calendar', 'requests']);
  return jsonb_build_object('known', true, 'ok', true, 'events', n);
end $$;
create function app.d_feed_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid;
begin
  perform app.need_role('operations', 'guest_support');
  if coalesce(trim(p ->> 'url'), '') !~ '^https://[^ ]+$' or length(trim(p ->> 'url')) not between 16 and 1000 then raise exception 'Paste the calendar address from the listing site. It starts with https://'; end if;
  insert into app.calendar_feed (listing_id, name, url) values ((p ->> 'listing_id')::uuid, coalesce(nullif(trim(p ->> 'name'), ''), 'Listing site'), trim(p ->> 'url')) returning id into v;
  return jsonb_build_object('id', v);
exception when unique_violation then raise exception 'That calendar is already connected to this listing.';
end $$;
create function app.d_feed_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  perform app.need_role('operations', 'guest_support');
  delete from app.calendar_feed where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That calendar was not found.'; end if;
  perform app.live_bump(array['calendar']);
  return jsonb_build_object('removed', true);
end $$;

-- ------------------------------------------------------------------ the stay tick: offers that ended, reminders, holds
-- Returns the emails to send (each moment once per stay, kept in app.booking_moment).
create function app.tick_stays() returns jsonb language plpgsql security definer set search_path = app as $$
declare o record; k app.booking; v_mails jsonb := '[]'::jsonb; y record;
begin
  for o in update app.offer set status = 'expired' where status = 'sent' and expires_at < now() returning id, booking_id loop
    update app.booking set status = 'requested' where id = o.booking_id and status = 'offered' returning * into k;
    if found then perform app.todo_open('offer_ended', 'Offer ended on ' || k.number || ': follow up', 'Send a new offer or close the request.', 'guest_support', '/staff/requests/' || k.id, 'offerend:' || o.id, 2, current_date); end if;
  end loop;
  -- a request whose last offer ended long ago is closed; its lead stays for Sales
  for k in select b.* from app.booking b where b.status = 'requested' and exists (select from app.offer x where x.booking_id = b.id and x.status = 'expired')
           and not exists (select from app.offer x where x.booking_id = b.id and (x.status <> 'expired' or x.expires_at > now() - make_interval(days => (app.setting('offer_lead_days'))::integer))) loop
    update app.booking set status = 'cancelled', cancelled_at = now(), cancel_reason = 'The offer ended with no answer' where id = k.id;
    update app.lead set status = 'contacted', next_step = 'Offer ended with no answer: call or write' where booking_id = k.id and status in ('new', 'quoted');
  end loop;
  -- check-in details: the moment the rule opens them
  for k in select b.* from app.booking b where b.status = 'confirmed' and app.checkin_details(b.id) is not null loop
    insert into app.booking_moment (booking_id, moment) values (k.id, 'check_in_details') on conflict do nothing;
    if found then v_mails := v_mails || (app.booking_mail(k) || jsonb_build_object('mail', 'check_in_details')); end if;
  end loop;
  for k in select b.* from app.booking b where b.status = 'confirmed' and (b.check_in::timestamp at time zone 'America/Toronto') <= now() + make_interval(hours => (app.setting('checkin_soon_hours'))::integer) and b.check_in >= current_date loop
    insert into app.booking_moment (booking_id, moment) values (k.id, 'check_in_soon') on conflict do nothing;
    if found then v_mails := v_mails || (app.booking_mail(k) || jsonb_build_object('mail', 'check_in_soon')); end if;
  end loop;
  for k in select b.* from app.booking b where b.status in ('confirmed', 'checked_in') and b.check_out = (now() at time zone 'America/Toronto')::date loop
    insert into app.booking_moment (booking_id, moment) values (k.id, 'check_out_due') on conflict do nothing;
    if found then v_mails := v_mails || (app.booking_mail(k) || jsonb_build_object('mail', 'check_out_due')); end if;
  end loop;
  -- a hold the card network lets go after about a week: marked, so a fresh one is placed while the stay runs
  for y in update app.payment set status = 'expired', settled_at = now() where kind = 'deposit_hold' and status = 'held' and created_at < now() - interval '6 days' returning booking_id loop
    perform app.alert_raise('payment_failed', 'A deposit hold ran out', 'A new hold is placed by itself while the stay is confirmed. Check it went through.', '/staff/requests/' || y.booking_id, 'holdexp:' || y.booking_id || ':' || current_date);
  end loop;
  -- a stay with no open hold closes by itself three days after check-out
  update app.booking b set status = 'completed' where b.status = 'checked_out' and b.checked_out_at < now() - interval '3 days'
    and not exists (select from app.payment h where h.booking_id = b.id and h.kind = 'deposit_hold' and h.status = 'held');
  delete from app.customer_session where expires_at < now() - interval '7 days';
  return jsonb_build_object('mails', v_mails);
end $$;

-- ------------------------------------------------------------------ staff: check-in, check-out, phone bookings, reads
create function app.d_check_in(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking;
begin
  perform app.need_role('operations', 'guest_support');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found or k.status <> 'confirmed' then raise exception 'Only a confirmed stay can be checked in.'; end if;
  if k.check_in > (now() at time zone 'America/Toronto')::date + 1 then raise exception 'This stay starts on %. It is too early to check in.', k.check_in; end if;
  update app.booking set status = 'checked_in', checked_in_at = now() where id = k.id returning * into k;
  perform app.activity_add('checked_in', 'booking', k.id::text, 'Guest checked in: ' || k.number, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests', 'calendar']);
  return app.booking_mail(k);
end $$;
create function app.d_check_out(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking;
begin
  perform app.need_role('operations', 'guest_support');
  update app.booking set status = 'checked_out', checked_out_at = now() where id = (p ->> 'id')::uuid and status = 'checked_in' returning * into k;
  if not found then raise exception 'Only a stay that is checked in can be checked out.'; end if;
  if exists (select from app.payment where booking_id = k.id and kind = 'deposit_hold' and status = 'held') then
    perform app.todo_open('deposit', 'Review and release the deposit hold on ' || k.number, 'The guest has checked out.', 'finance', '/staff/requests/' || k.id, 'deposit:' || k.id, 2, current_date);
    perform app.alert_raise('deposit_due', 'Deposit hold to release: ' || k.number, 'The guest has checked out.', '/staff/requests/' || k.id, 'deposit:' || k.id);
  end if;
  perform app.activity_add('checked_out', 'booking', k.id::text, 'Guest checked out: ' || k.number, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests', 'calendar']);
  return app.booking_mail(k);
end $$;
-- A booking taken on the phone: the same rules as the form, made by staff, then an offer goes out the usual way.
create function app.d_booking_create(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare r jsonb; l app.listing;
begin
  perform app.need_role('guest_support', 'sales');
  select * into l from app.listing where id = (p ->> 'listing_id')::uuid and status = 'live' and not is_sample;
  if not found then raise exception 'Pick a listing that is live.'; end if;
  r := app.capture(jsonb_build_object('form', 'stay_request', 'listing', l.slug, 'name', p ->> 'name', 'email', p ->> 'email', 'phone', nullif(p ->> 'phone', ''),
        'check_in', p ->> 'check_in', 'check_out', p ->> 'check_out', 'guests', nullif(p ->> 'guests', '')::integer, 'message', nullif(p ->> 'message', ''), 'detail', jsonb_build_object('taken_by', 'phone')));
  update app.booking set source = 'phone', created_by = app.me(), assignee_staff_id = app.me() where id = (r ->> 'booking_id')::uuid;
  update app.lead set source = 'phone', owner_id = app.me() where id = (r ->> 'lead_id')::uuid;
  return r;
end $$;

-- Everything staff see on one stay beyond the request itself.
create function app.s_stay(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select app.s_request(p) || jsonb_build_object('source', k.source, 'total_cents', k.total_cents, 'signed_at', k.signed_at, 'paid_at', k.paid_at, 'paid_cents', app.booking_paid_cents(k.id),
    'cancel_reason', k.cancel_reason, 'secondary_contact', k.secondary_contact, 'token', k.token,
    'quote', case when k.status in ('requested', 'needs_info') and k.check_in >= current_date then app.price_quote(k.listing_id, k.check_in, k.check_out, k.guests) end,
    'offers', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'status', o.status, 'total_cents', o.total_cents, 'deposit_cents', o.deposit_cents, 'sent_at', o.sent_at, 'expires_at', o.expires_at, 'token', o.token,
                 'lines', o.quote -> 'lines', 'by', (select name from app.staff where id = o.sent_by)) order by o.sent_at desc), '[]'::jsonb) from app.offer o where o.booking_id = k.id),
    'signature', (select jsonb_build_object('signer_name', s.signer_name, 'signed_at', s.signed_at, 'method', s.method, 'sha256', s.document_sha256, 'version', s.template_version) from app.signature s where s.booking_id = k.id),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'kind', y.kind, 'method', y.method, 'amount_cents', y.amount_cents, 'captured_cents', y.captured_cents, 'status', y.status, 'provider', y.provider,
                 'note', y.note, 'at', coalesce(y.settled_at, y.created_at), 'by', (select name from app.staff where id = y.created_by)) order by y.created_at), '[]'::jsonb) from app.payment y where y.booking_id = k.id),
    'cancel', app.cancel_quote(k.id), 'checkin_open', app.checkin_details(k.id) is not null,
    'role', current_setting('app.staff_role', true))
  from app.booking k where k.id = (p ->> 'id')::uuid $$;

-- Bookings, Now: arrivals, in the house, departures and money owed.
create function app.s_now(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  with t as (select (now() at time zone 'America/Toronto')::date as d),
  row as (select k.id, k.number, k.status, k.check_in, k.check_out, k.guests, l.title as listing, c.name as customer, coalesce(k.total_cents, k.estimate_cents) as total_cents, app.booking_paid_cents(k.id) as paid_cents,
            exists (select from app.payment h where h.booking_id = k.id and h.kind = 'deposit_hold' and h.status = 'held') as hold
          from app.booking k join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id where k.status in ('accepted', 'confirmed', 'checked_in', 'checked_out'))
  select jsonb_build_object(
    'arrivals', (select coalesce(jsonb_agg(to_jsonb(r) order by r.check_in), '[]'::jsonb) from row r, t where r.status = 'confirmed' and r.check_in between t.d and t.d + 1),
    'in_house', (select coalesce(jsonb_agg(to_jsonb(r) order by r.check_out), '[]'::jsonb) from row r where r.status = 'checked_in'),
    'departures', (select coalesce(jsonb_agg(to_jsonb(r) order by r.check_out), '[]'::jsonb) from row r, t where r.status in ('confirmed', 'checked_in') and r.check_out between t.d and t.d + 1),
    'owed', (select coalesce(jsonb_agg(to_jsonb(r) order by r.check_in), '[]'::jsonb) from row r where r.status in ('accepted', 'confirmed', 'checked_in') and r.paid_cents < r.total_cents),
    'holds', (select coalesce(jsonb_agg(to_jsonb(r) order by r.check_out), '[]'::jsonb) from row r where r.hold and r.status = 'checked_out')) $$;

-- Payments view for Finance: money in, refunds and holds, newest first. Holds are listed apart and are never revenue.
create function app.s_money(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
begin
  perform app.need_role('finance');
  return jsonb_build_object(
    'payments', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc), '[]'::jsonb) from (
      select y.id, y.kind, y.method, y.amount_cents, y.captured_cents, y.status, y.provider, coalesce(y.settled_at, y.created_at) as at, k.number, k.id as booking_id
      from app.payment y join app.booking k on k.id = y.booking_id where y.status <> 'pending' order by coalesce(y.settled_at, y.created_at) desc limit 300) x),
    'month', (select jsonb_build_object('received_cents', coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra')), 0), 'refunded_cents', coalesce(sum(amount_cents) filter (where kind = 'refund'), 0))
              from app.payment where status = 'succeeded' and settled_at >= date_trunc('month', now())),
    'held_cents', (select coalesce(sum(amount_cents), 0) from app.payment where kind = 'deposit_hold' and status = 'held'));
end $$;
create function app.s_taxes(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('rules', (select coalesce(jsonb_agg(to_jsonb(t) order by t.sort, t.code), '[]'::jsonb) from app.tax_rule t),
    'cities', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb) from app.city)) $$;
create function app.d_tax_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid := nullif(p ->> 'id', '')::uuid; v_bps integer := round((p ->> 'rate')::numeric * 100)::integer;
begin
  if v_bps is null or v_bps < 0 or v_bps > 5000 then raise exception 'A tax rate is between 0 and 50 percent.'; end if;
  if v is null then
    insert into app.tax_rule (city_id, code, label, rate_bps, base, max_nights, sort, active)
    values (nullif(p ->> 'city_id', ''), lower(trim(p ->> 'code')), trim(p ->> 'label'), v_bps, coalesce(nullif(p ->> 'base', ''), 'all'), nullif(p ->> 'max_nights', '')::integer, coalesce(nullif(p ->> 'sort', '')::integer, 100), true) returning id into v;
  else
    update app.tax_rule set label = trim(p ->> 'label'), rate_bps = v_bps, base = coalesce(nullif(p ->> 'base', ''), base), max_nights = nullif(p ->> 'max_nights', '')::integer, active = coalesce((p ->> 'active')::boolean, false) where id = v;
    if not found then raise exception 'That tax rule was not found.'; end if;
  end if;
  perform app.activity_add('changed', 'tax', v::text, 'Tax rule saved: ' || trim(p ->> 'label'), '/admin/taxes', app.me());
  return jsonb_build_object('id', v);
exception when unique_violation then raise exception 'That city already has a tax with this code.';
       when check_violation then raise exception 'Check the code (small letters), the base and the nights.';
end $$;
create function app.s_feeds(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('ical_token', l.ical_token, 'feeds', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'url', f.url, 'last_ok_at', f.last_ok_at, 'last_error', f.last_error,
    'fails_in_row', f.fails_in_row, 'events', f.events) order by f.created_at), '[]'::jsonb) from app.calendar_feed f where f.listing_id = l.id))
  from app.listing l where l.id = (p ->> 'id')::uuid $$;

-- listing rates and access in the Admin form
select pg_temp.patch_fn('app.d_listing_save(jsonb)'::regprocedure, '  perform app.activity_add(''saved'', ''listing''', '  update app.listing set
    weekend_price_cents = round(nullif(p ->> ''weekend_price'', '''')::numeric * 100)::integer, cleaning_fee_cents = coalesce(round(nullif(p ->> ''cleaning_fee'', '''')::numeric * 100)::integer, 0),
    weekly_discount_pct = coalesce(nullif(p ->> ''weekly_discount_pct'', '''')::numeric, 0), monthly_discount_pct = coalesce(nullif(p ->> ''monthly_discount_pct'', '''')::numeric, 0),
    min_nights = coalesce(nullif(p ->> ''min_nights'', '''')::integer, 1), instant_book = coalesce((p ->> ''instant_book'')::boolean, false),
    deposit_cents = round(nullif(p ->> ''deposit'', '''')::numeric * 100)::integer, access_code = nullif(trim(p ->> ''access_code''), ''''), access_notes = nullif(trim(p ->> ''access_notes''), '''')
  where id = v;
  perform app.activity_add(''saved'', ''listing''');
select pg_temp.patch_fn('app.listing_public(app.listing)'::regprocedure, '''updated_at'', l.updated_at)', '''updated_at'', l.updated_at, ''instant_book'', l.instant_book, ''min_nights'', l.min_nights,
    ''cleaning_fee_cents'', l.cleaning_fee_cents, ''weekend_price_cents'', l.weekend_price_cents)');

-- instant book: a free listing that allows it gets its offer at once; the minimum stay is checked on every request
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, '      if v_guests > v_listing.max_guests then', '      if v_out - v_in < v_listing.min_nights then raise exception ''This place takes stays of % nights or more.'', v_listing.min_nights; end if;
      if v_guests > v_listing.max_guests then');
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, '      perform app.live_bump(array[''requests'', ''calendar'']);', '      if v_listing.instant_book and jsonb_array_length(v_conflicts) = 0 then
        perform app.offer_make(v_booking.id, null);
        update app.booking set source = ''instant'' where id = v_booking.id;
      end if;
      perform app.live_bump(array[''requests'', ''calendar'']);');
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, '''notify'', app.staff_to_notify());', '''notify'', app.staff_to_notify(),
    ''offer_token'', (select token from app.offer where booking_id = v_booking.id and status = ''sent''));');
-- manual status changes keep working for stays paid outside the site; the new statuses have their own actions
select pg_temp.patch_fn('app.d_booking_status(jsonb)'::regprocedure, 'or (k.status = ''confirmed'' and v_to in (''cancelled'', ''completed''))', 'or (k.status = ''offered'' and v_to in (''needs_info'', ''declined''))
       or (k.status = ''checked_out'' and v_to = ''completed'')');
select pg_temp.patch_fn('app.my_request(text)'::regprocedure, '''staff_reply'', k.staff_reply,', '''staff_reply'', k.staff_reply,
    ''offer_token'', (select o.token from app.offer o where o.booking_id = k.id and o.status in (''sent'', ''accepted'') order by sent_at desc limit 1),');

-- ------------------------------------------------------------------ the hub's read models with real money
select pg_temp.patch_fn('app.api_order_row(app.booking)'::regprocedure, '''total_cents'', k.estimate_cents, ''paid_cents'', 0, ''balance_cents'', case when k.status = ''confirmed'' then k.estimate_cents else 0 end',
  '''total_cents'', coalesce(k.total_cents, k.estimate_cents), ''paid_cents'', app.booking_paid_cents(k.id),
    ''balance_cents'', case when k.status in (''accepted'', ''confirmed'', ''checked_in'') then greatest(coalesce(k.total_cents, k.estimate_cents) - app.booking_paid_cents(k.id), 0) else 0 end');
select pg_temp.patch_fn('app.api_order(text)'::regprocedure, '''payments'', ''[]''::jsonb,', '''payments'', (select coalesce(jsonb_agg(jsonb_build_object(''at'', y.settled_at, ''method'', y.method, ''kind'', y.kind,
      ''amount_cents'', case y.kind when ''refund'' then -y.amount_cents else y.amount_cents end) order by y.settled_at), ''[]''::jsonb) from app.payment y where y.booking_id = k.id and y.status = ''succeeded'' and y.kind <> ''deposit_hold''),');
drop function app.api_money_days(date, date);
drop function app.api_money_summary(date, date);
-- Money by day from the payment ledger. Deposit holds are never in it.
create function app.api_money_days(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', to_char(d, 'YYYY-MM-DD'), 'currency', 'CAD', 'gross_cents', m.gross, 'refunds_cents', m.refunds, 'fees_cents', 0, 'net_cents', m.gross - m.refunds, 'payouts_cents', 0,
    'outstanding_cents', 0, 'orders_count', (select count(*) from app.booking k where k.placed_at::date = d)::integer, 'average_order_cents', case when m.n > 0 then m.gross / m.n else 0 end,
    'by_method', jsonb_build_object('card', m.card, 'etransfer', m.etransfer, 'cash', m.cash, 'other', m.other)) order by d), '[]'::jsonb)
  from generate_series(greatest(p_from, p_to - 399), p_to, interval '1 day') d
  cross join lateral (select coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra')), 0)::integer as gross, coalesce(sum(amount_cents) filter (where kind = 'refund'), 0)::integer as refunds,
      count(*) filter (where kind in ('stay', 'extra'))::integer as n,
      coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra') and method = 'card'), 0)::integer as card, coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra') and method = 'etransfer'), 0)::integer as etransfer,
      coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra') and method = 'cash'), 0)::integer as cash, coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra') and method = 'other'), 0)::integer as other
    from app.payment y where y.status = 'succeeded' and y.kind <> 'deposit_hold' and (y.settled_at at time zone 'America/Toronto')::date = d::date) m $$;
create function app.api_money_summary(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('currency', 'CAD', 'gross_cents', m.gross, 'refunds_cents', m.refunds, 'fees_cents', 0, 'net_cents', m.gross - m.refunds, 'payouts_cents', 0,
    'outstanding_cents', (select coalesce(sum(greatest(coalesce(k.total_cents, 0) - app.booking_paid_cents(k.id), 0)), 0)::integer from app.booking k where k.status in ('accepted', 'confirmed', 'checked_in')),
    'orders_count', (select count(*) from app.booking k where k.placed_at::date between p_from and p_to)::integer, 'average_order_cents', case when m.n > 0 then m.gross / m.n else 0 end,
    'by_method', jsonb_build_object('card', m.card, 'etransfer', m.etransfer, 'cash', m.cash, 'other', m.other))
  from (select coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra')), 0)::integer as gross, coalesce(sum(amount_cents) filter (where kind = 'refund'), 0)::integer as refunds,
      count(*) filter (where kind in ('stay', 'extra'))::integer as n,
      coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra') and method = 'card'), 0)::integer as card, coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra') and method = 'etransfer'), 0)::integer as etransfer,
      coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra') and method = 'cash'), 0)::integer as cash, coalesce(sum(amount_cents) filter (where kind in ('stay', 'extra') and method = 'other'), 0)::integer as other
    from app.payment y where y.status = 'succeeded' and y.kind <> 'deposit_hold' and (y.settled_at at time zone 'America/Toronto')::date between p_from and p_to) m $$;
select pg_temp.patch_fn('app.api_customer_lookup(jsonb)'::regprocedure, '''lifetime_cents'', 0,', '''lifetime_cents'', (select coalesce(sum(app.booking_paid_cents(k.id)), 0)::integer from app.booking k where k.customer_id = c.id),');
select pg_temp.patch_fn('app.api_customer_lookup(jsonb)'::regprocedure, '''balance_cents'', 0)', '''balance_cents'', (select coalesce(sum(greatest(coalesce(k.total_cents, 0) - app.booking_paid_cents(k.id), 0)), 0)::integer from app.booking k where k.customer_id = c.id and k.status in (''accepted'', ''confirmed'', ''checked_in'')))');

-- ------------------------------------------------------------------ the door
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:unanswered'' then return app.s_unanswered(p);', 'when ''staff_read:unanswered'' then return app.s_unanswered(p);
    when ''staff_read:stay'' then return app.s_stay(p);
    when ''staff_read:now'' then return app.s_now(p);
    when ''staff_read:money'' then return app.s_money(p);
    when ''staff_read:feeds'' then return app.s_feeds(p);
    when ''admin_read:taxes'' then return app.s_taxes(p);
    when ''admin_do:tax_save'' then return app.d_tax_save(p);
    when ''staff_do:offer_send'' then return app.d_offer_send(p);
    when ''staff_do:offer_withdraw'' then return app.d_offer_withdraw(p);
    when ''staff_do:sign_paper'' then return app.d_sign_paper(p);
    when ''staff_do:payment_manual'' then return app.d_payment_manual(p);
    when ''staff_do:refund'' then return app.d_refund(p);
    when ''staff_do:stay_cancel'' then return app.d_stay_cancel(p);
    when ''staff_do:deposit_release'' then return app.d_deposit_release(p);
    when ''staff_do:check_in'' then return app.d_check_in(p);
    when ''staff_do:check_out'' then return app.d_check_out(p);
    when ''staff_do:booking_create'' then return app.d_booking_create(p);
    when ''staff_do:feed_add'' then return app.d_feed_add(p);
    when ''staff_do:feed_remove'' then return app.d_feed_remove(p);');

update app.schema_marker set version = 20, applied_at = now();
