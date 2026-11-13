-- Customers, stay requests (the hub's orders of kind "booking"), the stay calendar with manual blocks, and the
-- conflict rules. Nights are half-open ranges [check_in, check_out): the check-out day is free for the next guest.
-- ported from carmacars 0016_request_to_book, 0283_placeholder_bookings, 0284_conflicting_dates (re-written for stays).
create table app.customer (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null default 'guest' check (kind in ('guest', 'property_owner', 'vehicle_owner', 'investor', 'partner')),
  name           text,
  email          text check (email = lower(email)),
  phone          text check (phone ~ '^\+[0-9]{8,15}$'),
  email_verified boolean not null default false,
  phone_verified boolean not null default false,
  flags          text[] not null default '{}',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  check (email is not null or phone is not null)
);
create unique index customer_email on app.customer (email) where email is not null and deleted_at is null;
create index customer_phone on app.customer (phone) where phone is not null;
create index customer_updated on app.customer (updated_at, id);
create trigger customer_touch before update on app.customer for each row execute function app.touch_updated_at();

create sequence app.booking_number start 10001;
create table app.booking (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique default 'BK-' || nextval('app.booking_number'),
  listing_id    uuid not null references app.listing (id) on delete restrict,
  customer_id   uuid not null references app.customer (id) on delete restrict,
  status        text not null default 'requested' check (status in ('requested', 'needs_info', 'confirmed', 'declined', 'cancelled', 'completed')),
  check_in      date not null,
  check_out     date not null,
  guests        integer not null default 1 check (guests between 1 and 500),
  purpose       text check (length(purpose) <= 200),
  message       text check (length(message) <= 4000),
  estimate_cents integer not null default 0 check (estimate_cents >= 0),
  currency      text not null default 'CAD',
  is_placeholder boolean not null default false,   -- staff holding dates for a guest before the request exists
  token         text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  assignee_staff_id uuid references app.staff (id) on delete set null,
  staff_reply   text check (length(staff_reply) <= 4000),
  placed_at     timestamptz not null default now(),
  answered_at   timestamptz,
  updated_at    timestamptz not null default now(),
  check (check_out > check_in),
  check (check_out - check_in <= 366),
  -- two confirmed stays can never share a night at one listing
  constraint booking_no_double exclude using gist (listing_id with =, daterange(check_in, check_out) with &&) where (status = 'confirmed')
);
create index booking_listing_dates on app.booking (listing_id, check_in, check_out);
create index booking_customer on app.booking (customer_id);
create index booking_status on app.booking (status, placed_at desc);
create index booking_assignee on app.booking (assignee_staff_id);
create trigger booking_touch before update on app.booking for each row execute function app.touch_updated_at();

create table app.booking_note (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid not null references app.booking (id) on delete cascade,
  body       text not null check (length(body) between 1 and 2000),
  author     uuid references app.staff (id) on delete set null,
  via        text not null default 'portal',
  at         timestamptz not null default now()
);
create index booking_note_booking on app.booking_note (booking_id, at);
create index booking_note_author on app.booking_note (author);

create table app.calendar_block (
  id         uuid primary key default gen_random_uuid(),
  listing_id uuid not null references app.listing (id) on delete cascade,
  start_date date not null,
  end_date   date not null,                          -- exclusive, like check_out
  reason     text not null default 'Blocked' check (length(reason) between 1 and 200),
  created_by uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_date > start_date)
);
create index calendar_block_listing on app.calendar_block (listing_id, start_date, end_date);
create index calendar_block_created_by on app.calendar_block (created_by);

do $$
declare t text;
begin
  foreach t in array array['customer', 'booking', 'booking_note', 'calendar_block'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence app.booking_number from public, anon, authenticated;

-- Statuses that hold nights on the calendar.
create function app.booking_holds(p_status text) returns boolean language sql immutable as $$ select p_status in ('requested', 'needs_info', 'confirmed') $$;

-- The hub's five groups (contract: orders.status_group).
create function app.booking_status_group(p_status text) returns text language sql immutable as $$
  select case p_status when 'requested' then 'new' when 'needs_info' then 'waiting' when 'confirmed' then 'active'
                       when 'completed' then 'done' else 'cancelled' end $$;

-- What a date range runs into at a listing: manual blocks and other stays that hold nights. Staff see names of things,
-- never another guest's details.
create function app.date_conflicts(p_listing uuid, p_in date, p_out date, p_except uuid default null) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(c order by c ->> 'from'), '[]'::jsonb) from (
    select jsonb_build_object('kind', 'block', 'id', b.id, 'from', b.start_date, 'to', b.end_date, 'label', b.reason) as c
    from app.calendar_block b where b.listing_id = p_listing and b.start_date < p_out and p_in < b.end_date
    union all
    select jsonb_build_object('kind', 'booking', 'id', k.id, 'from', k.check_in, 'to', k.check_out, 'label', k.number, 'status', k.status)
    from app.booking k where k.listing_id = p_listing and app.booking_holds(k.status) and k.check_in < p_out and p_in < k.check_out
      and k.id is distinct from p_except
  ) x $$;

-- A confirmed stay may not sit on a manual block either (the exclusion constraint covers stay against stay).
create function app.booking_guard() returns trigger language plpgsql set search_path = app as $$
begin
  if new.status = 'confirmed' and exists (select from app.calendar_block b where b.listing_id = new.listing_id and b.start_date < new.check_out and new.check_in < b.end_date) then
    raise exception 'These dates are blocked on the calendar. Remove the block or change the dates first.';
  end if;
  return new;
end $$;
create trigger booking_guard before insert or update of status, check_in, check_out, listing_id on app.booking for each row execute function app.booking_guard();

-- The estimate shown beside the form and stored on the request: per night, per person or per unit by the price unit.
create function app.estimate_cents(p_price_cents integer, p_unit text, p_nights integer, p_guests integer) returns integer
language sql immutable as $$
  select case p_unit when 'night' then p_price_cents * greatest(p_nights, 1)
                     when 'day' then p_price_cents * greatest(p_nights, 1)
                     when 'person' then p_price_cents * greatest(p_guests, 1)
                     else p_price_cents end $$;

-- One listing page: the public shape plus the nights already taken in the next 365 days (ranges only, no names).
create function app.listing_page(p_slug text) returns jsonb
language sql stable security definer set search_path = app as $$
  select app.listing_public(l) || jsonb_build_object('taken', (
    select coalesce(jsonb_agg(jsonb_build_array(r.f, r.t) order by r.f), '[]'::jsonb) from (
      select b.start_date as f, b.end_date as t from app.calendar_block b where b.listing_id = l.id and b.end_date > current_date
      union all
      select k.check_in, k.check_out from app.booking k where k.listing_id = l.id and k.status = 'confirmed' and k.check_out > current_date
    ) r))
  from app.listing l
  where l.slug = p_slug and l.status = 'live' and (not l.is_sample or coalesce((app.setting('samples_visible'))::boolean, false))
$$;

-- "My request": what the guest sees by the private link in the email. No staff notes, no exact address.
create function app.my_request(p_token text) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('number', k.number, 'status', k.status, 'check_in', k.check_in, 'check_out', k.check_out, 'guests', k.guests,
    'purpose', k.purpose, 'estimate_cents', k.estimate_cents, 'currency', k.currency, 'placed_at', k.placed_at, 'answered_at', k.answered_at,
    'staff_reply', k.staff_reply, 'listing', app.listing_public(l))
  from app.booking k join app.listing l on l.id = k.listing_id
  where k.token = p_token and length(p_token) >= 32 $$;

update app.schema_marker set version = 8, applied_at = now();
