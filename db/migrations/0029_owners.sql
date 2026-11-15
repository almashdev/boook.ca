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

-- R4, first part: property owners. The owner application (a lead the Sales team works), the owner account (the same
-- sign-in by emailed link as guests), the management agreement signed online per property, the address-first property
-- add with photos, the listing review before a property goes live, the owner's own price limits, the owner's own stays
-- at $0, taking a property offline with an Admin's approval, moving a stay to another property, refunds above the
-- Finance limit approved by a second Admin, and one notice path: every notice is emailed, kept in the person's account
-- (Updates), and only urgent ones are also texted through the hub's shared line.
-- ported from carmacars 0022, 0029_owner_portal, 0067, 0135, 0156, 0196, 0205, 0238, 0264, 0344, 0820, 0821, 0823,
-- 1830_r35g_owner_fee_privacy, 2480 (visibility), 2620_r41_owner_trip_email; the notice path from the reference
-- platform's release 48 (email always, in-account always, text only when urgent); re-written for properties.

-- ------------------------------------------------------------------ settings
insert into app.setting (key, value, label, is_public) values
  ('listing_min_photos',       '5',     'Photos a property needs before it can be sent for review and go live', false),
  ('owner_fee_pct',            'null',  'Management fee percent for every owner (empty: the fee tier table by the owner''s number of live properties)', false),
  ('owner_cleaning_fee_to',    '"boook"', 'Who keeps the cleaning fee guests pay: "boook" (it pays the turnover crew) or "owner"', false),
  ('owner_damage_to_owner',    'true',  'Charges for damage taken from a guest''s deposit are passed to the property owner in full', false),
  ('owner_short_notice_days',  '2',     'A stay booked, moved or cancelled this many days or fewer before check-in is urgent for the owner (a text as well as the email)', false),
  ('refund_finance_limit_cents', '50000', 'Largest refund Finance sends alone (cents); above it a second Admin approves', false),
  ('notice_texts',             '{"enabled": true, "per_day": 3}', 'Texts for urgent notices through the shared line: on or off, and at most this many a day to one person', false);

alter table app.customer drop constraint customer_kind_check;
alter table app.customer add constraint customer_kind_check check (kind in ('guest', 'property_owner', 'vehicle_owner', 'investor', 'partner', 'owner'));
alter table app.booking drop constraint booking_source_check;
alter table app.booking add constraint booking_source_check check (source in ('site', 'instant', 'phone', 'hub', 'owner'));

-- ------------------------------------------------------------------ payouts (kit 0.1.7 sql/payments.sql.tmpl, the Connect Express part)
-- Owners and referral partners are paid through the kit's payout queue: a party is an owner's or a partner's id. BOOOK
-- keeps its own stay payments table (0020), so only the Connect accounts and the payout queue are taken; a payout is
-- claimed without reading a kit payment row (its source is a statement or a commission, never one card payment).
-- The person paid out (a host, a seller, a contractor) as a connected account.
create table app.connect_account (
  party_id          uuid primary key,
  account_id        text not null unique,
  country           text,
  charges_enabled   boolean not null default false,
  payouts_enabled   boolean not null default false,
  details_submitted boolean not null default false,
  currently_due     jsonb not null default '[]'::jsonb,
  disabled_reason   text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
-- Money owed to a person: queued when it is earned, sent as one transfer once its hold window has passed.
create table app.payout (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  party_id       uuid not null,
  reference      text not null check (length(reference) between 1 and 200),
  source_payment uuid references app.payment (id),
  amount_cents   bigint not null check (amount_cents > 0),
  reversed_cents bigint not null default 0 check (reversed_cents >= 0),
  currency       text not null default 'cad' check (currency ~ '^[a-z]{3}$'),
  eligible_at    timestamptz not null,
  -- pending: waiting for its window or for the account. held: staff stopped it. sending: claimed by a tick.
  -- sent: the transfer exists. failed: gave up after 5 tries (staff retry). reversed, canceled: not owed any more.
  status         text not null default 'pending' check (status in ('pending', 'held', 'sending', 'sent', 'failed', 'reversed', 'canceled')),
  transfer_id    text unique,
  attempts       integer not null default 0,
  claimed_at     timestamptz,
  sent_at        timestamptz,
  error          text,
  held_by        uuid references app.staff (id),
  hold_reason    text,
  unique (party_id, reference),
  check (reversed_cents <= amount_cents),
  check ((status in ('sent', 'reversed')) = (transfer_id is not null) or status = 'canceled')
);
create index payout_due on app.payout (eligible_at) where status = 'pending';
create index payout_source on app.payout (source_payment);
create index payout_held_by on app.payout (held_by);

-- ---- Connect
-- p: account_id, party_id (needed the first time), charges_enabled, payouts_enabled, details_submitted, country,
-- currently_due, disabled_reason. From the onboarding return page and from the account.updated webhook.
create function app.connect_account_sync(p jsonb) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_party uuid;
begin
  if coalesce(p ->> 'account_id', '') = '' then raise exception 'An account needs its processor id.' using errcode = '22023'; end if;
  select party_id into v_party from app.connect_account where account_id = p ->> 'account_id';
  if v_party is null then
    v_party := (p ->> 'party_id')::uuid;
    if v_party is null then return null; end if;   -- an account the site did not make: nothing to keep
    insert into app.connect_account (party_id, account_id) values (v_party, p ->> 'account_id');
  end if;
  update app.connect_account set country = coalesce(p ->> 'country', country), charges_enabled = coalesce((p ->> 'charges_enabled')::boolean, false),
      payouts_enabled = coalesce((p ->> 'payouts_enabled')::boolean, false), details_submitted = coalesce((p ->> 'details_submitted')::boolean, false),
      currently_due = coalesce(p -> 'currently_due', '[]'::jsonb), disabled_reason = p ->> 'disabled_reason', updated_at = now()
    where party_id = v_party;
  return v_party;
exception when unique_violation then
  raise exception 'This person already has another payout account.' using errcode = '23505';
end $$;
-- Queue money owed. p: party_id, reference, amount_cents, source_payment, hold (an interval as text, default 3 days)
-- or eligible_at. The same party and reference again returns the same payout (and refuses another amount).
create function app.payout_queue(p jsonb) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid; v_amount bigint := (p ->> 'amount_cents')::bigint; v_existing app.payout;
begin
  if v_amount is null or v_amount <= 0 then raise exception 'A payout needs an amount above zero.' using errcode = '22023'; end if;
  select * into v_existing from app.payout where party_id = (p ->> 'party_id')::uuid and reference = p ->> 'reference';
  if found then
    if v_existing.amount_cents <> v_amount then raise exception 'A payout for % already exists with another amount.', p ->> 'reference' using errcode = '23505'; end if;
    return v_existing.id;
  end if;
  insert into app.payout (party_id, reference, source_payment, amount_cents, currency, eligible_at)
  values ((p ->> 'party_id')::uuid, p ->> 'reference', (p ->> 'source_payment')::uuid, v_amount, coalesce(p ->> 'currency', 'cad'),
          coalesce((p ->> 'eligible_at')::timestamptz, now() + coalesce(p ->> 'hold', '3 days')::interval))
  returning id into v_id;
  return v_id;
end $$;
-- The tick: claim payouts whose window has passed and whose account can be paid. A claimed row is `sending`, so two
-- ticks never send one payout twice; a claim older than 15 minutes (a tick that died) is claimed again, and the
-- transfer's idempotency key (`payout:<id>`) makes that second try the same transfer. A payout whose source payment
-- was refunded in full or is disputed is not claimed.
create function app.payout_claim(p_limit integer default 20) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_out jsonb;
begin
  with due as (
    select o.id from app.payout o join app.connect_account a on a.party_id = o.party_id
     where ((o.status = 'pending' and o.eligible_at <= now()) or (o.status = 'sending' and o.claimed_at < now() - interval '15 minutes'))
       and a.payouts_enabled
       and not exists (select 1 from app.payment s where s.id = o.source_payment and s.status <> 'succeeded')
     order by o.eligible_at limit greatest(1, least(coalesce(p_limit, 20), 200)) for update of o skip locked
  ), claimed as (
    update app.payout o set status = 'sending', claimed_at = now(), attempts = o.attempts + 1, updated_at = now() from due where o.id = due.id
    returning o.id, o.party_id, o.reference, o.amount_cents, o.currency, o.source_payment
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'party_id', c.party_id, 'reference', c.reference, 'amount_cents', c.amount_cents, 'currency', c.currency,
      'account_id', a.account_id, 'source_charge_id', null::text, 'idempotency_key', 'payout:' || c.id)), '[]'::jsonb) into v_out
    from claimed c join app.connect_account a on a.party_id = c.party_id left join app.payment s on s.id = c.source_payment;
  return v_out;
end $$;
create function app.payout_sent(p_id uuid, p_transfer text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if coalesce(p_transfer, '') = '' then raise exception 'A sent payout needs its transfer id.' using errcode = '22023'; end if;
  update app.payout set status = 'sent', transfer_id = p_transfer, sent_at = now(), error = null, updated_at = now() where id = p_id and status = 'sending';
  if not found and not exists (select 1 from app.payout where id = p_id and transfer_id = p_transfer) then raise exception 'This payout was not being sent.' using errcode = '22023'; end if;
end $$;
-- A try that failed: back to pending an hour later; after 5 tries it stops and staff decide.
create function app.payout_failed(p_id uuid, p_error text) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_status text;
begin
  update app.payout set status = case when attempts >= 5 then 'failed' else 'pending' end, eligible_at = greatest(eligible_at, now() + interval '1 hour'),
      error = left(p_error, 300), claimed_at = null, updated_at = now()
    where id = p_id and status = 'sending' returning status into v_status;
  return v_status;
end $$;
-- Staff stop a payout (a complaint, a claim) or let it go again; a failed one is put back in the queue the same way.
create function app.payout_hold(p_staff uuid, p_id uuid, p_hold boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (owner or role in ('admin', 'finance'))) then raise exception 'This is for Finance.' using errcode = '42501'; end if;
  if p_hold then
    update app.payout set status = 'held', held_by = p_staff, hold_reason = left(p_reason, 300), updated_at = now() where id = p_id and status in ('pending', 'failed');
  else
    update app.payout set status = 'pending', attempts = 0, error = null, held_by = null, hold_reason = null, updated_at = now() where id = p_id and status in ('held', 'failed');
  end if;
  if not found then raise exception 'This payout cannot be changed now.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, case when p_hold then 'payout.hold' else 'payout.release' end, p_id::text, jsonb_build_object('reason', p_reason));
end $$;
create function app.payout_cancel(p_staff uuid, p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and (owner or role = 'admin')) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  update app.payout set status = 'canceled', hold_reason = left(p_reason, 300), updated_at = now() where id = p_id and status in ('pending', 'held', 'failed');
  if not found then raise exception 'A payout that was sent cannot be cancelled. Reverse its transfer.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'payout.cancel', p_id::text, jsonb_build_object('reason', p_reason));
end $$;
-- transfer.created / updated / reversed. p: transfer_id, amount_reversed, reversed, payout_id (the transfer's metadata).
create function app.payout_transfer_event(p jsonb) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  -- the webhook can arrive before the tick wrote the transfer id: the payout is found by the id in the transfer's metadata
  update app.payout set transfer_id = p ->> 'transfer_id', status = 'sent', sent_at = coalesce(sent_at, now()), updated_at = now()
    where id::text = p ->> 'payout_id' and status = 'sending' and transfer_id is null;
  update app.payout set reversed_cents = least(amount_cents, coalesce((p ->> 'amount_reversed')::bigint, 0)),
      status = case when coalesce((p ->> 'reversed')::boolean, false) or coalesce((p ->> 'amount_reversed')::bigint, 0) >= amount_cents then 'reversed' else status end, updated_at = now()
    where transfer_id = p ->> 'transfer_id' and coalesce((p ->> 'amount_reversed')::bigint, 0) > reversed_cents;
end $$;


-- ------------------------------------------------------------------ owners
create table app.owner (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null unique references app.customer (id) on delete restrict,
  status       text not null default 'active' check (status in ('active', 'paused', 'ended')),
  company      text check (length(company) <= 120),
  fee_pct      numeric(5, 2) check (fee_pct between 0 and 100),    -- empty: the setting, then the tier table
  fee_reason   text check (length(fee_reason) <= 300),             -- why this owner's fee differs from the table
  notes        text check (length(notes) <= 4000),                 -- staff only
  lead_id      uuid references app.lead (id) on delete set null,
  partner_id   uuid,                                               -- the referral partner who brought the owner (0030)
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index owner_lead on app.owner (lead_id);
create index owner_created_by on app.owner (created_by);
create trigger owner_touch before update on app.owner for each row execute function app.touch_updated_at();

alter table app.listing
  add column owner_id        uuid references app.owner (id) on delete restrict,   -- empty: BOOOK's own place
  add column owner_min_cents integer check (owner_min_cents >= 0),                -- the owner's lowest nightly price
  add column owner_max_cents integer check (owner_max_cents >= 0),                -- and highest
  add column review          text not null default 'none' check (review in ('none', 'draft', 'submitted', 'changes', 'approved')),
  add column review_note     text check (length(review_note) <= 2000),
  add column submitted_at    timestamptz,
  add constraint listing_owner_limits check (owner_min_cents is null or owner_max_cents is null or owner_min_cents <= owner_max_cents);
create index listing_owner on app.listing (owner_id);
create index listing_review on app.listing (submitted_at) where review = 'submitted';

-- The photos of a property. Files are private in storage and served by /api/photos/<id>: to anyone once the place is
-- live, before that only to its owner and to staff. The listing's image list follows these rows (cover first).
create table app.listing_photo (
  id           uuid primary key default gen_random_uuid(),
  listing_id   uuid not null references app.listing (id) on delete cascade,
  storage_key  text not null unique check (length(storage_key) between 8 and 300),
  content_type text not null check (content_type in ('image/jpeg', 'image/png')),
  bytes        integer not null check (bytes between 1 and 15000000),
  sort         integer not null default 0,
  is_cover     boolean not null default false,
  by_customer  uuid references app.customer (id) on delete set null,
  by_staff     uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index listing_photo_listing on app.listing_photo (listing_id, sort);
create unique index listing_photo_one_cover on app.listing_photo (listing_id) where is_cover;
create index listing_photo_by_customer on app.listing_photo (by_customer);
create index listing_photo_by_staff on app.listing_photo (by_staff);

create function app.listing_photos_sync() returns trigger language plpgsql security definer set search_path = app as $$
declare v_listing uuid := coalesce(new.listing_id, old.listing_id);
begin
  update app.listing set images = (select coalesce(jsonb_agg('/api/photos/' || p.id order by p.is_cover desc, p.sort, p.created_at), '[]'::jsonb) from app.listing_photo p where p.listing_id = v_listing)
  where id = v_listing;
  return null;
end $$;
create trigger listing_photo_sync after insert or update or delete on app.listing_photo for each row execute function app.listing_photos_sync();

-- ------------------------------------------------------------------ agreements with owners (and partners, 0030)
alter table app.agreement_template add column kind text not null default 'stay' check (kind in ('stay', 'management', 'partner'));
insert into app.agreement_template (version, title, kind, body) values ('mgmt-2026-11', 'Property management agreement', 'management',
'This agreement is between BOOOK and {{owner_name}} (the owner) for the property at {{address}} ({{listing_title}}).

1. What BOOOK does. BOOOK lists the property, sets the nightly rates within the owner''s limits, answers guests, takes bookings and payments, checks guests in and out, arranges cleaning between stays and looks after the property during stays.

2. The owner''s limits. The nightly price is never set below {{owner_min}} or above {{owner_max}} without the owner''s written agreement. When no limit is given, BOOOK sets the price.

3. The management fee. BOOOK keeps {{fee_pct}}% of the nightly revenue of each stay, after discounts. {{cleaning_terms}} Taxes guests pay are sent to the government and are not revenue for either side. A damage charge taken from a guest''s deposit {{damage_terms}}.

4. Statements and payouts. Each month BOOOK sends a statement of the stays that ended in the month, the fee, any expenses charged to the owner and the amount owed. A statement is checked by our Finance team before it is sent. The amount owed is paid within {{payout_days}} days of the statement, to the payout account the owner sets up in their owner account.

5. Expenses. BOOOK may spend up to {{expense_limit}} on one repair or supply needed for guests without asking first, and charges it to the owner on the next statement with the receipt. Anything larger is asked first.

6. The owner''s own stays. The owner may block their own dates in their owner account when the nights are free. Their own stays cost nothing and are not on the statement.

7. Taking the property offline. The owner asks in their owner account. Stays already confirmed are kept, moved to a similar place or cancelled by BOOOK with a full refund to the guest, as BOOOK decides with the owner.

8. Insurance and the law. The owner keeps the property insured for short stays and follows the building''s rules and the city''s short-term rental rules, including any registration the city asks for.

9. Ending this agreement. Either side may end this agreement with 30 days'' notice in writing. Stays confirmed before the notice ends are hosted as booked unless both sides agree otherwise.

10. Electronic signature. Typing a full name and pressing Sign is the owner''s signature. The signed text is kept unchanged and a copy is in the owner''s account.');

create table app.party_agreement (
  id              uuid primary key default gen_random_uuid(),
  party_kind      text not null check (party_kind in ('owner', 'partner')),
  owner_id        uuid references app.owner (id) on delete restrict,
  partner_id      uuid,                                                   -- 0030
  listing_id      uuid references app.listing (id) on delete restrict,    -- empty: covers every property of the owner
  template_version text not null references app.agreement_template (version) on delete restrict,
  fee_pct         numeric(5, 2) check (fee_pct between 0 and 100),
  terms           jsonb not null default '{}'::jsonb,
  document        text not null,                                          -- exactly what the person reads and signs
  document_sha256 text not null,
  status          text not null default 'sent' check (status in ('sent', 'signed', 'superseded', 'void')),
  token           text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  signer_name     text check (length(signer_name) between 2 and 120),
  ip_key          text,
  sent_by         uuid references app.staff (id) on delete set null,
  sent_at         timestamptz not null default now(),
  signed_at       timestamptz,
  ended_at        timestamptz,
  end_reason      text check (length(end_reason) <= 300),
  check ((party_kind = 'owner') = (owner_id is not null)),
  check ((status = 'signed') <= (signed_at is not null and signer_name is not null))
);
create index party_agreement_owner on app.party_agreement (owner_id, status);
create index party_agreement_partner on app.party_agreement (partner_id, status);
create index party_agreement_listing on app.party_agreement (listing_id);
create index party_agreement_template on app.party_agreement (template_version);
create index party_agreement_sent_by on app.party_agreement (sent_by);
-- the text never changes once made; a signed agreement only ever becomes superseded (a newer one was signed)
create function app.party_agreement_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'An agreement cannot be deleted.'; end if;
  if new.document is distinct from old.document or new.document_sha256 is distinct from old.document_sha256 or new.template_version is distinct from old.template_version
     or new.fee_pct is distinct from old.fee_pct or new.terms is distinct from old.terms then raise exception 'The text of an agreement cannot be changed. Send a new one.'; end if;
  if old.status = 'signed' and (new.signer_name is distinct from old.signer_name or new.signed_at is distinct from old.signed_at or new.status not in ('signed', 'superseded')) then
    raise exception 'A signed agreement cannot be changed.';
  end if;
  if old.status in ('superseded', 'void') and new.status is distinct from old.status then raise exception 'That agreement has ended.'; end if;
  return new;
end $$;
create trigger party_agreement_guard before update or delete on app.party_agreement for each row execute function app.party_agreement_guard();

-- ------------------------------------------------------------------ notices: email, the account's Updates, urgent texts
create table app.notice (
  id          bigserial primary key,
  customer_id uuid references app.customer (id) on delete cascade,
  partner_id  uuid,                                            -- 0030: partners have no account, their portal is a key link
  code        text not null check (code ~ '^[a-z_]{3,60}$'),
  title       text not null check (length(title) between 3 and 160),
  body        text not null check (length(body) <= 1000),
  url         text check (url ~ '^/'),
  urgent      boolean not null default false,
  data        jsonb not null default '{}'::jsonb,            -- what the email shows (facts, amounts)
  once_key    text unique,
  emailed     boolean not null default false,              -- false: the minute tick renders and queues the email
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  check (customer_id is not null or partner_id is not null)
);
create index notice_customer on app.notice (customer_id, created_at desc);
create index notice_partner on app.notice (partner_id, created_at desc);
create index notice_to_email on app.notice (created_at) where not emailed;

-- Texts leave through the Almash hub's gateway on the shared line; this site holds no phone key.
create table app.text_outbox (
  id         uuid primary key default gen_random_uuid(),
  notice_id  bigint references app.notice (id) on delete set null,
  to_e164    text not null check (to_e164 ~ '^\+[0-9]{8,15}$'),
  body       text not null check (length(body) between 5 and 320),
  status     text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'held', 'failed')),
  attempts   integer not null default 0,
  hub_id     text,
  error      text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index text_outbox_queued on app.text_outbox (created_at) where status in ('queued', 'sending');
create index text_outbox_notice on app.text_outbox (notice_id);
create index text_outbox_to on app.text_outbox (to_e164, created_at);

-- One notice. Urgent ones are also texted when the person has a phone, texts are on and today's count allows it.
create function app.notice_add(p_customer uuid, p_partner uuid, p_code text, p_title text, p_body text, p_url text, p_urgent boolean, p_data jsonb, p_once text, p_emailed boolean default false)
returns bigint language plpgsql security definer set search_path = app as $$
declare v bigint; v_phone text; v_cfg jsonb := coalesce(app.setting('notice_texts'), '{}'::jsonb);
begin
  insert into app.notice (customer_id, partner_id, code, title, body, url, urgent, data, once_key, emailed)
  values (p_customer, p_partner, p_code, left(p_title, 160), left(coalesce(p_body, ''), 1000), p_url, coalesce(p_urgent, false), coalesce(p_data, '{}'::jsonb), p_once, coalesce(p_emailed, false))
  on conflict (once_key) do nothing returning id into v;
  if v is null then return null; end if;
  if p_urgent and coalesce((v_cfg ->> 'enabled')::boolean, true) then
    v_phone := coalesce((select phone from app.customer where id = p_customer and deleted_at is null), (select phone from app.partner where id = p_partner));
    if v_phone is not null and (select count(*) from app.text_outbox where to_e164 = v_phone and created_at > now() - interval '1 day') < coalesce((v_cfg ->> 'per_day')::integer, 3) then
      insert into app.text_outbox (notice_id, to_e164, body) values (v, v_phone, left(p_title || '. ' || coalesce(p_body, '') || case when p_url is not null then ' ' || app.site_origin() || p_url else '' end, 320));
    end if;
  end if;
  perform app.live_bump(array['notices']);
  return v;
end $$;

create function app.site_origin() returns text language sql stable set search_path = app as $$ select coalesce(app.setting_text('site_origin'), 'https://boook.ca') $$;
insert into app.setting (key, value, label, is_public) values ('site_origin', '"https://boook.ca"', 'The site address used in texts', false) on conflict (key) do nothing;

-- The server already emailed a guest about their stay: the same moment is kept in their account (and texted when urgent).
create function app.notice_log(p_customer uuid, p_code text, p_title text, p_body text, p_url text, p_urgent boolean, p_once text) returns bigint
language sql security definer set search_path = app as $$
  select app.notice_add(p_customer, null, p_code, p_title, p_body, p_url, p_urgent, '{}'::jsonb, p_once, true) $$;

-- The minute tick: notices whose email is not queued yet, with the address and the name, then marked.
create function app.notices_to_email(p_limit integer default 50) returns jsonb language plpgsql security definer set search_path = app as $$
declare v jsonb;
begin
  with due as (
    select n.id from app.notice n where not n.emailed order by n.created_at limit greatest(1, least(coalesce(p_limit, 50), 200)) for update skip locked
  ), marked as (update app.notice n set emailed = true from due where n.id = due.id returning n.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'title', m.title, 'body', m.body, 'url', m.url, 'data', m.data,
      'to', coalesce(c.email, (select email from app.partner where id = m.partner_id)), 'name', coalesce(c.name, (select name from app.partner where id = m.partner_id)), 'customer_id', m.customer_id)), '[]'::jsonb)
  into v from marked m left join app.customer c on c.id = m.customer_id and c.deleted_at is null;
  return v;
end $$;

create function app.texts_take(p_limit integer default 10) returns jsonb language plpgsql security definer set search_path = app as $$
declare v jsonb;
begin
  with c as (
    update app.text_outbox t set status = 'sending', attempts = t.attempts + 1 where t.id in (
      select id from app.text_outbox where status = 'queued' or (status = 'sending' and created_at < now() - interval '15 minutes' and attempts < 5)
      order by created_at limit greatest(1, least(coalesce(p_limit, 10), 50)) for update skip locked) returning t.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'to', c.to_e164, 'body', c.body, 'kind', 'transactional', 'signer', coalesce(app.setting_text('text_signer'), 'The BOOOK team'), 'from_number_id', 'shared')), '[]'::jsonb) into v from c;
  return v;
end $$;
insert into app.setting (key, value, label, is_public) values ('text_signer', '"The BOOOK team"', 'How texts on the shared line are signed', false) on conflict (key) do nothing;
create function app.text_result(p_id uuid, p_state text, p_hub_id text, p_error text) returns void language sql security definer set search_path = app as $$
  update app.text_outbox set status = case p_state when 'retry' then case when attempts >= 5 then 'failed' else 'queued' end else p_state end,
    hub_id = p_hub_id, error = left(p_error, 300), sent_at = case when p_state = 'sent' then now() end where id = p_id $$;

-- ------------------------------------------------------------------ owner fee and the split of a stay
-- The fee percent for one stay: the signed agreement for that property first, then one for every property of the owner,
-- then the owner's own fee, then the setting, then the tier table by the owner's number of live properties.
create function app.owner_fee_pct(p_owner uuid, p_listing uuid) returns numeric language sql stable security definer set search_path = app as $$
  select coalesce(
    (select a.fee_pct from app.party_agreement a where a.owner_id = p_owner and a.listing_id = p_listing and a.status = 'signed' order by a.signed_at desc limit 1),
    (select a.fee_pct from app.party_agreement a where a.owner_id = p_owner and a.listing_id is null and a.status = 'signed' order by a.signed_at desc limit 1),
    (select fee_pct from app.owner where id = p_owner),
    (select (app.setting('owner_fee_pct'))::text::numeric where jsonb_typeof(app.setting('owner_fee_pct')) = 'number'),
    (select (t ->> 'pct')::numeric from jsonb_array_elements(app.setting('fee_tiers')) t
      where greatest(1, (select count(*) from app.listing l where l.owner_id = p_owner and l.status = 'live')) between (t ->> 'from')::integer and coalesce((t ->> 'to')::integer, 100000)
      order by (t ->> 'from')::integer limit 1),
    20) $$;

-- What one stay is worth to the owner. Nightly revenue after discounts (and the cleaning fee when the setting gives it
-- to the owner); a cancelled stay counts only what was kept, in the same proportion; taxes are never revenue.
create function app.stay_split(p_booking uuid) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare k app.booking; l app.listing; q jsonb; v_base integer; v_total integer; v_kept integer; v_pct numeric; v_fee integer; v_damage integer := 0;
begin
  select * into k from app.booking where id = p_booking;
  select * into l from app.listing where id = k.listing_id;
  if l.owner_id is null or k.source = 'owner' then return jsonb_build_object('base_cents', 0, 'fee_pct', 0, 'fee_cents', 0, 'owner_cents', 0, 'damage_cents', 0, 'own', k.source = 'owner'); end if;
  select o.quote into q from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by o.accepted_at desc nulls last limit 1;
  v_total := coalesce((q ->> 'total_cents')::integer, k.total_cents, 0);
  v_base := coalesce((q ->> 'nights_cents')::integer, k.total_cents, 0)
            + case when app.setting_text('owner_cleaning_fee_to') = 'owner' then coalesce((select sum((x ->> 'amount_cents')::integer) from jsonb_array_elements(q -> 'lines') x where x ->> 'code' = 'cleaning'), 0) else 0 end;
  if k.status = 'cancelled' then
    v_kept := greatest(app.booking_paid_cents(k.id) - coalesce((select sum(amount_cents) from app.payment where booking_id = k.id and kind = 'extra' and status = 'succeeded'), 0)::integer, 0);
    v_base := case when v_total > 0 then least(v_base, round(v_kept::numeric * v_base / v_total)::integer) else 0 end;
  elsif k.status not in ('confirmed', 'checked_in', 'checked_out', 'completed') then v_base := 0;
  end if;
  v_pct := app.owner_fee_pct(l.owner_id, l.id);
  v_fee := round(v_base * v_pct / 100.0)::integer;
  if coalesce((app.setting('owner_damage_to_owner'))::boolean, true) then
    v_damage := coalesce((select sum(amount_cents) from app.stay_charge where booking_id = k.id and kind = 'damage' and status = 'captured'), 0)::integer;
  end if;
  return jsonb_build_object('base_cents', v_base, 'fee_pct', v_pct, 'fee_cents', v_fee, 'owner_cents', v_base - v_fee, 'damage_cents', v_damage, 'own', false);
end $$;

-- The owner-safe facts of a stay: never the guest's contact, the taxes, the cleaning fee or the guest's total.
create function app.owner_stay_row(k app.booking) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('number', k.number, 'listing_id', k.listing_id, 'listing', l.title, 'check_in', k.check_in, 'check_out', k.check_out, 'nights', k.check_out - k.check_in,
    'guests', k.guests, 'guest', case when k.source = 'owner' then 'Your own stay' else coalesce(split_part(c.name, ' ', 1), 'Guest') end, 'own', k.source = 'owner',
    'status', k.status, 'split', app.stay_split(k.id))
  from app.listing l, app.customer c where l.id = k.listing_id and c.id = k.customer_id $$;

-- ------------------------------------------------------------------ owner notices for stays at their properties
create function app.owner_notice_stay(p_booking uuid, p_what text, p_extra text default null) returns void language plpgsql security definer set search_path = app as $$
declare k app.booking; l app.listing; o app.owner; s jsonb; v_urgent boolean; v_code text; v_title text; v_body text; v_facts jsonb;
begin
  select * into k from app.booking where id = p_booking;
  select * into l from app.listing where id = k.listing_id;
  if l.owner_id is null or k.source = 'owner' then return; end if;
  select * into o from app.owner where id = l.owner_id;
  s := app.stay_split(k.id);
  v_urgent := k.check_in - (now() at time zone 'America/Toronto')::date <= (app.setting('owner_short_notice_days'))::integer and p_what in ('new', 'cancelled', 'moved_away');
  v_facts := jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Place', l.title), jsonb_build_array('Check-in', to_char(k.check_in, 'Dy Mon DD, YYYY')),
    jsonb_build_array('Check-out', to_char(k.check_out, 'Dy Mon DD, YYYY')), jsonb_build_array('Nights', (k.check_out - k.check_in)::text), jsonb_build_array('Guests', k.guests::text));
  case p_what
    when 'new' then v_code := 'owner_stay_new'; v_title := 'New stay at ' || l.title;
      v_body := 'A ' || (k.check_out - k.check_in) || ' night stay from ' || to_char(k.check_in, 'Mon DD') || ' is confirmed. Your share is about ' || app.money((s ->> 'owner_cents')::integer) || '.';
      v_facts := v_facts || jsonb_build_array(jsonb_build_array('Your share (estimate)', app.money((s ->> 'owner_cents')::integer)));
    when 'cancelled' then v_code := 'owner_stay_changed'; v_title := 'A stay at ' || l.title || ' was cancelled';
      v_body := 'The stay from ' || to_char(k.check_in, 'Mon DD') || ' to ' || to_char(k.check_out, 'Mon DD') || ' is cancelled and the nights are free again.'
        || case when (s ->> 'owner_cents')::integer > 0 then ' What the guest paid and did not get back counts for you: about ' || app.money((s ->> 'owner_cents')::integer) || '.' else '' end;
    when 'moved_away' then v_code := 'owner_stay_changed'; v_title := 'A stay moved away from ' || l.title;
      v_body := 'We moved the stay from ' || to_char(k.check_in, 'Mon DD') || ' to another place' || coalesce(': ' || p_extra, '') || '. The nights are free again at your property.';
    when 'completed' then v_code := 'owner_stay_completed'; v_title := 'A stay at ' || l.title || ' has ended';
      v_body := 'The guests checked out on ' || to_char(k.check_out, 'Mon DD') || '. Your share of ' || app.money((s ->> 'owner_cents')::integer) || ' goes on this month''s statement.';
      v_facts := v_facts || jsonb_build_array(jsonb_build_array('Stay revenue for you', app.money((s ->> 'base_cents')::integer)), jsonb_build_array('Management fee (' || trim(to_char((s ->> 'fee_pct')::numeric, 'FM990.##')) || '%)', '-' || app.money((s ->> 'fee_cents')::integer)),
        jsonb_build_array('Your share', app.money((s ->> 'owner_cents')::integer)));
    else return;
  end case;
  perform app.notice_add(o.customer_id, null, v_code, v_title, v_body, '/owner/stays', v_urgent, jsonb_build_object('facts', v_facts, 'place', l.title), v_code || ':' || p_what || ':' || k.id || ':' || k.listing_id);
end $$;

create function app.booking_owner_notice() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status not in ('confirmed', 'checked_in')) then perform app.owner_notice_stay(new.id, 'new');
  elsif new.status = 'cancelled' and tg_op = 'UPDATE' and old.status in ('confirmed', 'checked_in') then perform app.owner_notice_stay(new.id, 'cancelled');
  elsif new.status = 'checked_out' and tg_op = 'UPDATE' and old.status <> 'checked_out' then perform app.owner_notice_stay(new.id, 'completed');
  end if;
  return null;
end $$;
create trigger booking_owner_notice after insert or update of status on app.booking for each row when (new.status in ('confirmed', 'cancelled', 'checked_out')) execute function app.booking_owner_notice();

-- ------------------------------------------------------------------ the owner account (sign-in by emailed link)
create function app.owner_of(p_session text) returns app.owner language sql stable security definer set search_path = app as $$
  select o.* from app.owner o where o.customer_id = app.account_who(p_session) and o.status <> 'ended' $$;
create function app.owner_need(p_session text) returns app.owner language plpgsql stable security definer set search_path = app as $$
declare o app.owner;
begin
  o := app.owner_of(p_session);
  if o.id is null then raise exception 'Sign in with the email address of your owner account.' using errcode = '42501'; end if;
  return o;
end $$;
create function app.owner_listing(p_session text, p_listing uuid) returns app.listing language plpgsql stable security definer set search_path = app as $$
declare o app.owner := app.owner_need(p_session); l app.listing;
begin
  select * into l from app.listing where id = p_listing and owner_id = o.id;
  if not found then raise exception 'That property is not in your account.' using errcode = '42501'; end if;
  return l;
end $$;

-- Why a property is not on the site yet, in the owner's words (empty when nothing is missing).
create function app.listing_blockers(p_listing uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select 'Add the street address' as r from app.listing l where l.id = p_listing and coalesce(l.exact_address, '') = ''
    union all select 'Write a description of at least 80 characters' from app.listing l where l.id = p_listing and length(coalesce(l.description, '')) < 80
    union all select 'Add ' || (app.setting('listing_min_photos'))::text || ' photos or more (' || (select count(*) from app.listing_photo where listing_id = p_listing) || ' so far)'
      from app.listing l where l.id = p_listing and (select count(*) from app.listing_photo where listing_id = p_listing) < (app.setting('listing_min_photos'))::integer
    union all select 'Set the nightly price' from app.listing l where l.id = p_listing and l.price_cents <= 0
    union all select 'Sign the management agreement' from app.listing l where l.id = p_listing and l.owner_id is not null
      and not exists (select from app.party_agreement a where a.owner_id = l.owner_id and a.status = 'signed' and (a.listing_id = l.id or a.listing_id is null))
  ) x $$;

create function app.owner_home(p_session text) returns jsonb language sql stable security definer set search_path = app as $$
  with o as (select * from app.owner_need(p_session))
  select jsonb_build_object('id', o.id, 'name', c.name, 'email', c.email, 'phone', c.phone, 'company', o.company, 'status', o.status,
    'fee_pct', (select app.owner_fee_pct(o.id, null)),
    'properties', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'status', l.status, 'review', l.review, 'review_note', l.review_note, 'slug', l.slug, 'location', l.location_label,
        'cover', (l.images ->> 0), 'blockers', app.listing_blockers(l.id)) order by l.created_at), '[]'::jsonb) from app.listing l where l.owner_id = o.id),
    'upcoming', (select coalesce(jsonb_agg(app.owner_stay_row(k) order by k.check_in), '[]'::jsonb) from app.booking k join app.listing l on l.id = k.listing_id
        where l.owner_id = o.id and k.status in ('confirmed', 'checked_in') and k.check_out >= current_date),
    'month_cents', (select coalesce(sum((app.stay_split(k.id) ->> 'owner_cents')::integer), 0) from app.booking k join app.listing l on l.id = k.listing_id
        where l.owner_id = o.id and k.status in ('checked_out', 'completed') and date_trunc('month', k.check_out) = date_trunc('month', current_date)),
    'to_sign', (select coalesce(jsonb_agg(jsonb_build_object('token', a.token, 'title', t.title, 'listing', (select title from app.listing where id = a.listing_id), 'sent_at', a.sent_at) order by a.sent_at), '[]'::jsonb)
        from app.party_agreement a join app.agreement_template t on t.version = a.template_version where a.owner_id = o.id and a.status = 'sent'),
    'unread', (select count(*) from app.notice n where n.customer_id = o.customer_id and n.read_at is null),
    'payouts_ready', exists (select from app.connect_account x where x.party_id = o.id and x.payouts_enabled))
  from o join app.customer c on c.id = o.customer_id $$;

-- Address first: the street address and the city make the draft; the rooms, the words and the photos follow.
create function app.owner_property_add(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare o app.owner := app.owner_need(p_session); v_addr text := nullif(trim(p ->> 'address'), ''); v_city text := nullif(p ->> 'city_id', ''); v_type text := coalesce(nullif(p ->> 'property_type', ''), 'condo');
  v_title text; v_slug text; v_id uuid;
begin
  if v_addr is null or length(v_addr) < 6 then raise exception 'Type the street address of the property.'; end if;
  if length(v_addr) > 300 then raise exception 'That address is too long.'; end if;
  if v_city is null or not exists (select from app.city where id = v_city) then raise exception 'Pick the city the property is in.'; end if;
  if not exists (select from app.property_type where id = v_type) then raise exception 'Pick the kind of property.'; end if;
  if (select count(*) from app.listing where owner_id = o.id and review = 'draft') >= 5 then raise exception 'Finish the drafts you have before adding another property.'; end if;
  v_title := initcap(replace(v_type, '-', ' ')) || ' in ' || (select name from app.city where id = v_city);
  v_slug := left(regexp_replace(lower(v_title), '[^a-z0-9]+', '-', 'g'), 80) || '-' || substr(md5(random()::text), 1, 6);
  insert into app.listing (slug, category, status, title, location_label, market, city_id, price_cents, price_unit, property_type, max_guests, exact_address, owner_id, review, images)
  values (v_slug, 'property', 'draft', v_title, (select name from app.city where id = v_city), case when v_city = 'toronto' then 'Toronto' else 'GTA' end, v_city, 0, 'night', v_type, 2, v_addr, o.id, 'draft', '[]')
  returning id into v_id;
  perform app.activity_add('added', 'listing', v_id::text, 'Owner added a property: ' || v_title, '/staff/owners/' || o.id);
  return jsonb_build_object('id', v_id);
end $$;

-- The owner edits the words and rooms of a draft (or one sent back for changes); a live place changes through staff.
create function app.owner_property_save(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'id')::uuid); v_min integer := round(nullif(p ->> 'owner_min', '')::numeric * 100)::integer; v_max integer := round(nullif(p ->> 'owner_max', '')::numeric * 100)::integer;
begin
  if v_min is not null and v_min < 0 or v_max is not null and v_max < 0 then raise exception 'Prices cannot be below zero.'; end if;
  if v_min is not null and v_max is not null and v_min > v_max then raise exception 'The lowest nightly price must be below the highest.'; end if;
  if l.review in ('draft', 'changes') then
    if length(coalesce(trim(p ->> 'title'), '')) not between 3 and 120 then raise exception 'Give the property a title of 3 to 120 characters.'; end if;
    update app.listing set title = trim(p ->> 'title'), description = coalesce(left(nullif(trim(p ->> 'description'), ''), 4000), description),
      bedrooms = coalesce(nullif(p ->> 'bedrooms', '')::integer, bedrooms), beds = coalesce(nullif(p ->> 'beds', '')::integer, beds), baths = coalesce(nullif(p ->> 'baths', '')::numeric, baths),
      max_guests = coalesce(nullif(p ->> 'max_guests', '')::integer, max_guests),
      amenities = coalesce((select array_agg(distinct trim(a)) from unnest(string_to_array(p ->> 'amenities', ',')) a where trim(a) <> ''), amenities),
      house_rules = coalesce(left(nullif(trim(p ->> 'house_rules'), ''), 4000), house_rules),
      price_cents = coalesce(round(nullif(p ->> 'price', '')::numeric * 100)::integer, price_cents)
    where id = l.id;
  end if;
  update app.listing set owner_min_cents = v_min, owner_max_cents = v_max where id = l.id;
  select * into l from app.listing where id = l.id;
  if l.price_cents > 0 and (l.price_cents < coalesce(l.owner_min_cents, 0) or l.price_cents > coalesce(l.owner_max_cents, l.price_cents)) and l.review in ('draft', 'changes') then
    raise exception 'Set the nightly price between your lowest and highest price.';
  end if;
  return jsonb_build_object('id', l.id);
end $$;

create function app.owner_property_submit(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'id')::uuid); v_missing jsonb;
begin
  if l.review not in ('draft', 'changes') then raise exception 'This property is already with our team.'; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_missing from jsonb_array_elements_text(app.listing_blockers(l.id)) x where x <> 'Sign the management agreement';
  if jsonb_array_length(v_missing) > 0 then raise exception 'Before sending it: %.', (select string_agg(x, '; ') from jsonb_array_elements_text(v_missing) x); end if;
  update app.listing set review = 'submitted', submitted_at = now(), review_note = null where id = l.id;
  perform app.todo_open('listing_review', 'Review the property ' || l.title, 'An owner sent a property for review.', 'operations', '/staff/owners/listing/' || l.id, 'review:' || l.id || ':' || extract(epoch from now())::bigint, 2, current_date);
  perform app.alert_raise('listing_review', 'Property to review: ' || l.title, 'An owner sent a property for review.', '/staff/owners/listing/' || l.id, 'review:' || l.id || ':' || extract(epoch from now())::bigint);
  perform app.notice_add((select customer_id from app.owner where id = l.owner_id), null, 'owner_property_submitted', 'We are reviewing ' || l.title,
    'Our team checks the details and the photos, usually within two business days. You will hear from us either way.', '/owner/properties/' || l.id, false,
    jsonb_build_object('place', l.title), 'submitted:' || l.id || ':' || extract(epoch from now())::bigint);
  perform app.live_bump(array['owners']);
  return jsonb_build_object('id', l.id);
end $$;

-- photos: the server stored the file (type read from the bytes, key made by the server)
create function app.owner_photo_add(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'listing_id')::uuid); v uuid;
begin
  if (select count(*) from app.listing_photo where listing_id = l.id) >= 60 then raise exception 'A property can have 60 photos.'; end if;
  insert into app.listing_photo (listing_id, storage_key, content_type, bytes, sort, is_cover, by_customer)
  values (l.id, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, coalesce((select max(sort) + 1 from app.listing_photo where listing_id = l.id), 0),
          not exists (select from app.listing_photo where listing_id = l.id), app.account_who(p_session)) returning id into v;
  return jsonb_build_object('id', v);
end $$;
-- move, make the cover or remove one photo; a live place keeps at least the minimum
create function app.photo_change(p_listing uuid, p_photo uuid, p_action text) returns jsonb language plpgsql security definer set search_path = app as $$
declare f app.listing_photo; l app.listing; v_key text;
begin
  select * into f from app.listing_photo where id = p_photo and listing_id = p_listing;
  if not found then raise exception 'That photo was not found.'; end if;
  select * into l from app.listing where id = p_listing;
  if p_action = 'cover' then
    update app.listing_photo set is_cover = false where listing_id = p_listing and is_cover;
    update app.listing_photo set is_cover = true where id = f.id;
  elsif p_action in ('up', 'down') then
    update app.listing_photo x set sort = f.sort from (select id, sort from app.listing_photo where listing_id = p_listing and id <> f.id
      and case when p_action = 'up' then sort <= f.sort else sort >= f.sort end order by case when p_action = 'up' then -sort else sort end, created_at limit 1) n where x.id = n.id;
    update app.listing_photo set sort = f.sort + case when p_action = 'up' then -1 else 1 end where id = f.id;
  elsif p_action = 'remove' then
    if l.status = 'live' and (select count(*) from app.listing_photo where listing_id = p_listing) <= (app.setting('listing_min_photos'))::integer then
      raise exception 'A live property keeps at least % photos. Add another before removing this one.', (app.setting('listing_min_photos'))::integer;
    end if;
    v_key := f.storage_key;
    delete from app.listing_photo where id = f.id;
    if f.is_cover then update app.listing_photo set is_cover = true where id = (select id from app.listing_photo where listing_id = p_listing order by sort, created_at limit 1); end if;
  else raise exception 'That change is not known.';
  end if;
  return jsonb_build_object('removed_key', v_key);
end $$;
create function app.owner_photo_change(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'listing_id')::uuid);
begin
  return app.photo_change(l.id, (p ->> 'photo_id')::uuid, p ->> 'action');
end $$;
-- one photo for /api/photos/<id>: to anyone once the place is live, else to its owner or to signed-in staff
create function app.photo_get(p_id uuid, p_session text default null, p_staff uuid default null) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('key', f.storage_key, 'content_type', f.content_type, 'public', l.status = 'live')
  from app.listing_photo f join app.listing l on l.id = f.listing_id
  where f.id = p_id and (l.status = 'live' or (p_staff is not null and exists (select from app.staff s where s.id = p_staff and s.active))
    or (p_session is not null and l.owner_id = (select o.id from app.owner o where o.customer_id = app.account_who(p_session)))) $$;

create function app.owner_property(p_session text, p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'id')::uuid);
begin
  return jsonb_build_object('id', l.id, 'title', l.title, 'status', l.status, 'review', l.review, 'review_note', l.review_note, 'slug', l.slug, 'address', l.exact_address,
    'city_id', l.city_id, 'property_type', l.property_type, 'description', l.description, 'bedrooms', l.bedrooms, 'beds', l.beds, 'baths', l.baths, 'max_guests', l.max_guests,
    'amenities', l.amenities, 'house_rules', l.house_rules, 'price_cents', l.price_cents, 'owner_min_cents', l.owner_min_cents, 'owner_max_cents', l.owner_max_cents,
    'blockers', app.listing_blockers(l.id), 'min_photos', (app.setting('listing_min_photos'))::integer,
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'cover', f.is_cover) order by f.is_cover desc, f.sort, f.created_at), '[]'::jsonb) from app.listing_photo f where f.listing_id = l.id),
    'calendar', (select coalesce(jsonb_agg(jsonb_build_object('from', x.f, 'to', x.t, 'what', x.w, 'id', x.id, 'mine', x.mine) order by x.f), '[]'::jsonb) from (
        select k.check_in as f, k.check_out as t, case when k.source = 'owner' then 'Your own stay' else 'Guest stay' end as w, case when k.source = 'owner' then k.id end as id, k.source = 'owner' as mine
          from app.booking k where k.listing_id = l.id and k.status in ('confirmed', 'checked_in') and k.check_out >= current_date
        union all select b.start_date, b.end_date, 'Not available', null, false from app.calendar_block b where b.listing_id = l.id and b.end_date >= current_date) x),
    'offline', (select coalesce(jsonb_agg(jsonb_build_object('from', r.from_date, 'to', r.to_date, 'status', r.status, 'note', r.note) order by r.created_at desc), '[]'::jsonb) from app.offline_request r where r.listing_id = l.id and r.created_at > now() - interval '1 year'),
    'agreement', (select jsonb_build_object('status', a.status, 'token', a.token, 'fee_pct', a.fee_pct, 'signed_at', a.signed_at) from app.party_agreement a
        where a.owner_id = l.owner_id and (a.listing_id = l.id or a.listing_id is null) and a.status in ('sent', 'signed') order by (a.listing_id is not null) desc, a.sent_at desc limit 1));
end $$;

-- ------------------------------------------------------------------ the owner's own stays
create function app.owner_own_stay(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'listing_id')::uuid); o app.owner := app.owner_need(p_session); v_in date; v_out date; k app.booking;
begin
  begin v_in := (p ->> 'check_in')::date; v_out := (p ->> 'check_out')::date; exception when others then raise exception 'Pick your dates again.'; end;
  if v_in is null or v_out is null or v_out <= v_in then raise exception 'The last day must be after the first day.'; end if;
  if v_in < (now() at time zone 'America/Toronto')::date then raise exception 'The first day has passed.'; end if;
  if v_out - v_in > 90 then raise exception 'Block up to 90 nights at a time.'; end if;
  if jsonb_array_length(app.date_conflicts(l.id, v_in, v_out)) > 0 then raise exception 'Some of these nights are already booked or blocked. Pick free nights.'; end if;
  insert into app.booking (listing_id, customer_id, check_in, check_out, guests, purpose, estimate_cents, total_cents, status, source, signed_at, paid_at)
  values (l.id, o.customer_id, v_in, v_out, greatest(coalesce(nullif(p ->> 'guests', '')::integer, 1), 1), 'Owner stay', 0, 0, 'confirmed', 'owner', now(), now()) returning * into k;
  perform app.activity_add('blocked', 'booking', k.id::text, 'Owner''s own stay ' || k.number || ' at ' || l.title, '/staff/requests/' || k.id);
  perform app.live_bump(array['calendar', 'requests']);
  return jsonb_build_object('number', k.number);
end $$;
create function app.owner_own_stay_cancel(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare o app.owner := app.owner_need(p_session); k app.booking;
begin
  update app.booking b set status = 'cancelled', cancelled_at = now(), cancel_reason = 'The owner cancelled their own stay'
  from app.listing l where b.id = (p ->> 'id')::uuid and b.source = 'owner' and l.id = b.listing_id and l.owner_id = o.id and b.status = 'confirmed' returning b.* into k;
  if not found then raise exception 'That stay of yours was not found or has started.'; end if;
  perform app.live_bump(array['calendar', 'requests']);
  return jsonb_build_object('number', k.number);
end $$;

-- ------------------------------------------------------------------ taking a property offline
create table app.offline_request (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references app.listing (id) on delete cascade,
  owner_id    uuid references app.owner (id) on delete cascade,
  from_date   date not null,
  to_date     date,                                   -- empty: until further notice (the place is hidden)
  reason      text not null check (length(reason) between 3 and 1000),
  status      text not null default 'asked' check (status in ('asked', 'approved', 'declined', 'withdrawn')),
  note        text check (length(note) <= 1000),        -- the Admin's answer, shown to the owner
  decided_by  uuid references app.staff (id) on delete set null,
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  check (to_date is null or to_date > from_date)
);
create index offline_request_listing on app.offline_request (listing_id);
create index offline_request_owner on app.offline_request (owner_id);
create index offline_request_decided_by on app.offline_request (decided_by);
create unique index offline_request_one_open on app.offline_request (listing_id) where status = 'asked';

create function app.owner_offline_ask(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare l app.listing := app.owner_listing(p_session, (p ->> 'listing_id')::uuid); v_from date; v_to date; v uuid; v_n integer;
begin
  begin v_from := (p ->> 'from')::date; v_to := nullif(p ->> 'to', '')::date; exception when others then raise exception 'Pick the dates again.'; end;
  if v_from is null or v_from < (now() at time zone 'America/Toronto')::date then raise exception 'Pick a first day from today on.'; end if;
  if v_to is not null and v_to <= v_from then raise exception 'The last day must be after the first day.'; end if;
  if length(coalesce(trim(p ->> 'reason'), '')) < 3 then raise exception 'Tell us why, in a few words.'; end if;
  if exists (select from app.offline_request where listing_id = l.id and status = 'asked') then raise exception 'You already asked. We will answer soon.'; end if;
  insert into app.offline_request (listing_id, owner_id, from_date, to_date, reason) values (l.id, l.owner_id, v_from, v_to, left(trim(p ->> 'reason'), 1000)) returning id into v;
  select count(*) into v_n from app.booking k where k.listing_id = l.id and k.status in ('offered', 'accepted', 'confirmed') and k.source <> 'owner' and k.check_out > v_from and (v_to is null or k.check_in < v_to);
  perform app.todo_open('offline', 'Owner asks to take ' || l.title || ' offline', v_from || ' to ' || coalesce(v_to::text, 'further notice') || '. ' || v_n || ' stay(s) on these dates.', 'admin', '/staff/approvals', 'offline:' || v, 1, current_date);
  perform app.alert_raise('owner_offline', 'Owner asks to take a property offline', l.title || ': ' || v_n || ' stay(s) on these dates.', '/staff/approvals', 'offline:' || v);
  perform app.live_bump(array['approvals']);
  return jsonb_build_object('id', v, 'stays', v_n);
end $$;

create function app.d_offline_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare r app.offline_request; l app.listing; v_ok boolean := coalesce((p ->> 'approve')::boolean, false); v_note text := nullif(trim(p ->> 'note'), ''); k record; v_stays jsonb := '[]'::jsonb;
begin
  perform app.need_role('admin');
  if not v_ok and (v_note is null or length(v_note) < 5) then raise exception 'Tell the owner why, in a sentence.'; end if;
  update app.offline_request set status = case when v_ok then 'approved' else 'declined' end, note = left(v_note, 1000), decided_by = app.me(), decided_at = now()
  where id = (p ->> 'id')::uuid and status = 'asked' returning * into r;
  if not found then raise exception 'That request is already answered.'; end if;
  select * into l from app.listing where id = r.listing_id;
  if v_ok then
    if r.to_date is null then update app.listing set status = 'hidden' where id = l.id;
    else insert into app.calendar_block (listing_id, start_date, end_date, reason, created_by) values (l.id, r.from_date, r.to_date, 'Offline at the owner''s request', app.me());
    end if;
    for k in select b.id, b.number from app.booking b where b.listing_id = l.id and b.status in ('offered', 'accepted', 'confirmed') and b.source <> 'owner' and b.check_out > r.from_date and (r.to_date is null or b.check_in < r.to_date) loop
      perform app.todo_open('move_stay', 'Move or cancel ' || k.number || ': ' || l.title || ' goes offline', 'Move the guests to a similar place, or cancel by us with a full refund.', 'operations', '/staff/requests/' || k.id, 'offline_stay:' || k.id, 1, current_date);
      v_stays := v_stays || jsonb_build_object('id', k.id, 'number', k.number);
    end loop;
  end if;
  update app.todo set done_at = now() where ref = 'offline:' || r.id and done_at is null;
  if r.owner_id is not null then
    perform app.notice_add((select customer_id from app.owner where id = r.owner_id), null, 'owner_offline_decided',
      case when v_ok then l.title || ' goes offline as you asked' else 'About taking ' || l.title || ' offline' end,
      case when v_ok then 'From ' || to_char(r.from_date, 'Mon DD') || coalesce(' to ' || to_char(r.to_date, 'Mon DD'), ' until you tell us') || ' no new guests can book. ' ||
           case when jsonb_array_length(v_stays) > 0 then 'We are moving or cancelling the ' || jsonb_array_length(v_stays) || ' stay(s) already on these dates and will tell you each one.' else 'No stays were booked on these dates.' end
           else 'We cannot take the property offline on these dates. ' || v_note end,
      '/owner/properties/' || l.id, false, jsonb_build_object('place', l.title, 'reason', v_note), 'offline:' || r.id);
  end if;
  perform app.activity_add(case when v_ok then 'approved' else 'declined' end, 'listing', l.id::text, 'Offline request ' || case when v_ok then 'approved' else 'declined' end || ': ' || l.title, '/staff/approvals', app.me());
  perform app.live_bump(array['approvals', 'calendar']);
  return jsonb_build_object('approved', v_ok, 'stays', v_stays);
end $$;

-- ------------------------------------------------------------------ moving a stay to another property
create function app.d_stay_move(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v_from app.listing; v_to app.listing; v_reason text := nullif(trim(p ->> 'reason'), '');
begin
  perform app.need_role('operations', 'guest_support');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found or k.status not in ('offered', 'accepted', 'confirmed') or k.source = 'owner' then raise exception 'Only a stay that has not started can be moved.'; end if;
  select * into v_to from app.listing where id = (p ->> 'listing_id')::uuid and status = 'live' and not is_sample and category = 'property';
  if not found then raise exception 'Pick a live place to move the stay to.'; end if;
  if v_to.id = k.listing_id then raise exception 'The stay is already at that place.'; end if;
  if v_to.max_guests < k.guests then raise exception 'That place sleeps %. The stay has % guests.', v_to.max_guests, k.guests; end if;
  if jsonb_array_length(app.date_conflicts(v_to.id, k.check_in, k.check_out, k.id)) > 0 then raise exception 'That place is not free on these nights.'; end if;
  if v_reason is null or length(v_reason) < 5 then raise exception 'Say why the stay moves. The guest reads it.'; end if;
  select * into v_from from app.listing where id = k.listing_id;
  perform app.owner_notice_stay(k.id, 'moved_away', v_to.location_label);
  update app.booking set listing_id = v_to.id where id = k.id returning * into k;
  update app.turnover set listing_id = v_to.id, due_at = app.turnover_due(v_to.id, k.check_out, k.id) where booking_id = k.id and status = 'open';
  insert into app.booking_note (booking_id, author, body) values (k.id, app.me(), 'Moved from ' || v_from.title || ' to ' || v_to.title || ': ' || v_reason);
  if k.status = 'confirmed' then perform app.owner_notice_stay(k.id, 'new'); end if;
  update app.todo set done_at = now() where ref = 'offline_stay:' || k.id and done_at is null;
  perform app.activity_add('moved', 'booking', k.id::text, k.number || ' moved from ' || v_from.title || ' to ' || v_to.title, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests', 'calendar']);
  return app.booking_mail(k) || jsonb_build_object('from', v_from.title, 'reason', v_reason);
end $$;

-- ------------------------------------------------------------------ refunds above the Finance limit: a second Admin
alter function app.d_refund(jsonb) rename to refund_do;
create table app.refund_ask (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references app.booking (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  note         text check (length(note) <= 500),
  status       text not null default 'waiting' check (status in ('waiting', 'approved', 'declined')),
  asked_by     uuid not null references app.staff (id) on delete restrict,
  decided_by   uuid references app.staff (id) on delete set null,
  decided_at   timestamptz,
  reason       text check (length(reason) <= 500),
  created_at   timestamptz not null default now(),
  check (decided_by is distinct from asked_by)
);
create index refund_ask_booking on app.refund_ask (booking_id);
create index refund_ask_asked_by on app.refund_ask (asked_by);
create index refund_ask_decided_by on app.refund_ask (decided_by);
create index refund_ask_waiting on app.refund_ask (created_at) where status = 'waiting';

create function app.d_refund(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v_amount integer := round((p ->> 'amount')::numeric * 100)::integer; v uuid; v_paid integer;
begin
  perform app.need_role('finance');
  if v_amount is null or v_amount <= 0 or v_amount <= (app.setting('refund_finance_limit_cents'))::integer then return app.refund_do(p); end if;
  select * into k from app.booking where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That stay was not found.'; end if;
  v_paid := app.booking_paid_cents(k.id);
  if v_amount > v_paid then raise exception 'Only % was received on this stay. A refund cannot be more.', app.money(v_paid); end if;
  if exists (select from app.refund_ask where booking_id = k.id and status = 'waiting') then raise exception 'A refund on this stay already waits for an Admin.'; end if;
  insert into app.refund_ask (booking_id, amount_cents, note, asked_by) values (k.id, v_amount, left(nullif(trim(p ->> 'note'), ''), 500), app.me()) returning id into v;
  perform app.todo_open('refund_approval', 'Approve or decline a refund of ' || app.money(v_amount) || ' on ' || k.number, 'Above the Finance limit: an Admin other than the person who asked decides.', 'admin', '/staff/approvals', 'refundask:' || v, 1, current_date);
  perform app.alert_raise('refund_approval', 'A refund of ' || app.money(v_amount) || ' waits for approval', k.number || ': ' || coalesce(nullif(trim(p ->> 'note'), ''), 'no note'), '/staff/approvals', 'refundask:' || v);
  perform app.activity_add('asked', 'booking', k.id::text, 'Refund of ' || app.money(v_amount) || ' on ' || k.number || ' waits for an Admin', '/staff/approvals', app.me());
  perform app.live_bump(array['approvals', 'money']);
  return jsonb_build_object('waiting', true, 'ask_id', v, 'amount', app.money(v_amount), 'number', k.number,
    'notify', (select coalesce(jsonb_agg(jsonb_build_object('email', s.email)), '[]'::jsonb) from app.staff s where s.active and (s.owner or s.role = 'admin') and s.id <> app.me()));
end $$;

create function app.d_refund_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare a app.refund_ask; v_ok boolean := coalesce((p ->> 'approve')::boolean, false); r jsonb;
begin
  perform app.need_role('admin');
  select * into a from app.refund_ask where id = (p ->> 'id')::uuid and status = 'waiting' for update;
  if not found then raise exception 'That refund is already decided.'; end if;
  if a.asked_by = app.me() then raise exception 'You asked for this refund, so another Admin approves it.' using errcode = '42501'; end if;
  if not v_ok and length(coalesce(trim(p ->> 'reason'), '')) < 3 then raise exception 'Say why it is declined. The person who asked reads it.'; end if;
  update app.refund_ask set status = case when v_ok then 'approved' else 'declined' end, decided_by = app.me(), decided_at = now(), reason = left(nullif(trim(p ->> 'reason'), ''), 500) where id = a.id;
  update app.todo set done_at = now() where ref = 'refundask:' || a.id and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, case when v_ok then 'refund.approve' else 'refund.decline' end, a.id::text, jsonb_build_object('amount_cents', a.amount_cents, 'asked_by', a.asked_by));
  perform app.live_bump(array['approvals', 'money']);
  if not v_ok then
    return jsonb_build_object('approved', false, 'asker', (select email from app.staff where id = a.asked_by), 'number', (select number from app.booking where id = a.booking_id), 'amount', app.money(a.amount_cents));
  end if;
  r := app.refund_do(jsonb_build_object('id', a.booking_id, 'amount', (a.amount_cents / 100.0)::text, 'note', a.note));
  return r || jsonb_build_object('approved', true);
end $$;

-- What waits for an Admin: refunds above the Finance limit and owners' requests to go offline.
create function app.s_approvals(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'refunds', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'booking_id', a.booking_id, 'number', k.number, 'amount_cents', a.amount_cents, 'note', a.note, 'asked_by', s.name,
        'mine', a.asked_by = app.me(), 'at', a.created_at, 'paid_cents', app.booking_paid_cents(k.id)) order by a.created_at), '[]'::jsonb)
      from app.refund_ask a join app.booking k on k.id = a.booking_id join app.staff s on s.id = a.asked_by where a.status = 'waiting'),
    'offline', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'listing_id', r.listing_id, 'listing', l.title, 'from', r.from_date, 'to', r.to_date, 'reason', r.reason, 'at', r.created_at,
        'owner', (select c.name from app.owner o join app.customer c on c.id = o.customer_id where o.id = r.owner_id),
        'stays', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'number', k.number, 'check_in', k.check_in, 'status', k.status)), '[]'::jsonb) from app.booking k
                  where k.listing_id = r.listing_id and k.status in ('offered', 'accepted', 'confirmed') and k.source <> 'owner' and k.check_out > r.from_date and (r.to_date is null or k.check_in < r.to_date))) order by r.created_at), '[]'::jsonb)
      from app.offline_request r join app.listing l on l.id = r.listing_id where r.status = 'asked'),
    'recent', (select coalesce(jsonb_agg(x order by x ->> 'at' desc), '[]'::jsonb) from (
        select jsonb_build_object('what', 'Refund ' || app.money(a.amount_cents) || ' on ' || k.number, 'status', a.status, 'by', (select name from app.staff where id = a.decided_by), 'at', a.decided_at) x
        from app.refund_ask a join app.booking k on k.id = a.booking_id where a.status <> 'waiting' and a.decided_at > now() - interval '30 days'
        union all select jsonb_build_object('what', 'Offline: ' || l.title, 'status', r.status, 'by', (select name from app.staff where id = r.decided_by), 'at', r.decided_at)
        from app.offline_request r join app.listing l on l.id = r.listing_id where r.status in ('approved', 'declined') and r.decided_at > now() - interval '30 days') y)) $$;

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('refund_approval',     'Refund waits for an Admin',          'money',    '{admin}',                          'urgent', 'approvals', false, 'A refund above the Finance limit waits for an Admin other than the person who asked.'),
  ('owner_offline',       'Owner asks to take a place offline', 'requests', '{admin}',                          'urgent', 'approvals', false, 'An owner asked to take a property offline. Approve or decline, then move or cancel the stays on those dates.'),
  ('listing_review',      'Property sent for review',           'requests', '{admin,operations}',               'normal', 'owners',    false, 'An owner sent a property for review. Check the details and photos, then publish it or ask for changes.'),
  ('owner_application',   'New property owner application',     'leads',    '{admin,sales}',                    'normal', 'leads',     false, 'Someone applied to list their property. Call them, then approve the owner when it is a fit.');

-- ------------------------------------------------------------------ the owner application on the public site
insert into app.setting (key, value, label, is_public) values
  ('owner_payout_days',        '10',    'Days after a statement is sent within which the owner is paid (the agreement says so)', false),
  ('owner_expense_limit_cents', '25000', 'Largest single repair or supply BOOOK buys for an owner''s property without asking first (cents)', false);
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, 'if v_form not in (''stay_request'', ''contact'', ''concierge_partner'', ''game_claim'', ''missed_call'')',
  'if v_form not in (''stay_request'', ''contact'', ''concierge_partner'', ''game_claim'', ''missed_call'', ''owner_application'', ''partner_application'')');
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, 'if v_form in (''stay_request'', ''contact'', ''concierge_partner'', ''game_claim'') and v_email is null',
  'if v_form in (''stay_request'', ''contact'', ''concierge_partner'', ''game_claim'', ''owner_application'', ''partner_application'') and v_email is null');
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, 'v_kind := case when v_form = ''concierge_partner'' then ''partner''',
  'v_kind := case when v_form in (''concierge_partner'', ''partner_application'') then ''partner'' when v_form = ''owner_application'' then ''property_owner''');
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, 'when ''concierge_partner'' then ''concierge_partner''',
  'when ''concierge_partner'' then ''concierge_partner'' when ''owner_application'' then ''owner_application'' when ''partner_application'' then ''partner_application''');
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, 'when ''concierge_partner'' then ''Answer a concierge partner enquiry''',
  'when ''concierge_partner'' then ''Answer a concierge partner enquiry'' when ''owner_application'' then ''Call a property owner who applied'' when ''partner_application'' then ''Answer a referral partner application''');
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, 'perform app.alert_raise(case when v_form = ''missed_call'' then ''missed_call'' else ''lead_new'' end,',
  'perform app.alert_raise(case when v_form = ''missed_call'' then ''missed_call'' when v_form = ''owner_application'' then ''owner_application'' else ''lead_new'' end,');

-- ------------------------------------------------------------------ staff: owners
-- An owner from an application (a lead) or typed by staff. The account is the same sign-in by emailed link as guests;
-- the welcome email carries a first link that works for 7 days.
create function app.d_owner_approve(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare d app.lead; c app.customer; o app.owner; v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_email text := nullif(lower(trim(p ->> 'email')), ''); v_name text := nullif(trim(p ->> 'name'), ''); v_phone text := nullif(trim(p ->> 'phone'), '');
begin
  perform app.need_role('sales');
  if nullif(p ->> 'lead_id', '') is not null then
    select * into d from app.lead where id = (p ->> 'lead_id')::uuid;
    if not found then raise exception 'That lead was not found.'; end if;
    v_email := coalesce(v_email, d.email); v_name := coalesce(v_name, d.name); v_phone := coalesce(v_phone, d.phone);
  end if;
  if v_email is null or v_email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' then raise exception 'The owner needs an email address to sign in.'; end if;
  if v_name is null or length(v_name) < 2 then raise exception 'Type the owner''s name.'; end if;
  if v_phone is not null and v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'That phone number does not look right.'; end if;
  select * into c from app.customer where email = v_email and deleted_at is null;
  if not found then insert into app.customer (kind, name, email, phone) values ('owner', v_name, v_email, v_phone) returning * into c;
  else update app.customer set kind = case when kind = 'guest' or kind = 'property_owner' then 'owner' else kind end, name = coalesce(name, v_name), phone = coalesce(phone, v_phone) where id = c.id returning * into c;
  end if;
  if exists (select from app.owner where customer_id = c.id) then raise exception 'This person is already an owner.'; end if;
  insert into app.owner (customer_id, company, lead_id, created_by) values (c.id, nullif(trim(p ->> 'company'), ''), d.id, app.me()) returning * into o;
  if d.id is not null then update app.lead set status = 'won', customer_id = c.id where id = d.id; update app.todo set done_at = now() where ref = 'lead:' || d.id and done_at is null; end if;
  insert into app.customer_login (token_hash, customer_id, expires_at) values (app.token_hash(v_token), c.id, now() + interval '7 days');
  perform app.activity_add('created', 'owner', o.id::text, 'Owner account for ' || v_name, '/staff/owners/' || o.id, app.me());
  perform app.notice_add(c.id, null, 'owner_welcome', 'Welcome to BOOOK, your owner account is ready', 'Sign in to add your property, sign the management agreement and set up your payouts.', '/owner', false,
    '{}'::jsonb, 'welcome:' || o.id, true);
  perform app.live_bump(array['owners', 'leads']);
  return jsonb_build_object('id', o.id, 'email', c.email, 'name', c.name, 'token', v_token);
end $$;

create function app.d_owner_update(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare o app.owner; v_fee numeric := nullif(p ->> 'fee_pct', '')::numeric;
begin
  perform app.need_role('admin');
  select * into o from app.owner where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That owner was not found.'; end if;
  if v_fee is not null and (v_fee < 0 or v_fee > 100) then raise exception 'The fee is a percent from 0 to 100.'; end if;
  if v_fee is distinct from o.fee_pct and v_fee is not null and length(coalesce(trim(p ->> 'fee_reason'), '')) < 5 then raise exception 'Give the reason this owner''s fee differs from the table.'; end if;
  if coalesce(p ->> 'status', o.status) not in ('active', 'paused', 'ended') then raise exception 'Pick active, paused or ended.'; end if;
  update app.owner set fee_pct = v_fee, fee_reason = case when v_fee is null then null else left(coalesce(nullif(trim(p ->> 'fee_reason'), ''), fee_reason), 300) end,
    status = coalesce(nullif(p ->> 'status', ''), status), company = left(nullif(trim(p ->> 'company'), ''), 120), notes = left(nullif(trim(p ->> 'notes'), ''), 4000) where id = o.id;
  perform app.activity_add('updated', 'owner', o.id::text, 'Owner details changed', '/staff/owners/' || o.id, app.me());
  return jsonb_build_object('id', o.id);
end $$;

-- staff put a property under an owner (or back to BOOOK's own with no owner)
create function app.d_listing_owner(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare l app.listing;
begin
  perform app.need_role('admin');
  update app.listing set owner_id = nullif(p ->> 'owner_id', '')::uuid where id = (p ->> 'listing_id')::uuid returning * into l;
  if not found then raise exception 'That listing was not found.'; end if;
  perform app.activity_add('updated', 'listing', l.id::text, 'Owner of ' || l.title || ' changed', '/admin/listings/' || l.id, app.me());
  return jsonb_build_object('id', l.id);
end $$;

-- The management agreement: the text is made and frozen when it is sent; the owner signs exactly that text.
create function app.agreement_text(p_template text, p_fields jsonb) returns text language plpgsql stable set search_path = app as $$
declare v text; k text;
begin
  select body into v from app.agreement_template where version = p_template;
  for k in select jsonb_object_keys(p_fields) loop v := replace(v, '{{' || k || '}}', coalesce(p_fields ->> k, '')); end loop;
  if v ~ '\{\{[a-z_]+\}\}' then raise exception 'The agreement is missing a value: %', substring(v from '\{\{[a-z_]+\}\}'); end if;
  return v;
end $$;

create function app.d_agreement_send(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare o app.owner; c app.customer; l app.listing; v_default numeric; v_fee numeric; v_doc text; a app.party_agreement; v_template text;
begin
  perform app.need_role('sales');
  select * into o from app.owner where id = (p ->> 'owner_id')::uuid;
  if not found or o.status = 'ended' then raise exception 'That owner was not found.'; end if;
  select * into c from app.customer where id = o.customer_id;
  if nullif(p ->> 'listing_id', '') is not null then
    select * into l from app.listing where id = (p ->> 'listing_id')::uuid and owner_id = o.id;
    if not found then raise exception 'That property is not this owner''s.'; end if;
  end if;
  v_default := app.owner_fee_pct(o.id, l.id);
  v_fee := coalesce(nullif(p ->> 'fee_pct', '')::numeric, v_default);
  if v_fee < 0 or v_fee > 100 then raise exception 'The fee is a percent from 0 to 100.'; end if;
  if v_fee > v_default and length(coalesce(trim(p ->> 'reason'), '')) < 5 then raise exception 'A fee above % needs a reason.', trim(to_char(v_default, 'FM990.##')) || '%'; end if;
  select version into v_template from app.agreement_template where kind = 'management' order by created_at desc limit 1;
  v_doc := app.agreement_text(v_template, jsonb_build_object('owner_name', c.name, 'address', coalesce(l.exact_address, 'every property the owner lists with BOOOK'),
    'listing_title', coalesce(l.title, 'all properties'), 'owner_min', coalesce(app.money(l.owner_min_cents), 'no lowest price given'), 'owner_max', coalesce(app.money(l.owner_max_cents), 'no highest price given'),
    'fee_pct', trim(to_char(v_fee, 'FM990.##')),
    'cleaning_terms', case when app.setting_text('owner_cleaning_fee_to') = 'owner' then 'The cleaning fee guests pay is the owner''s and is added to the nightly revenue.' else 'The cleaning fee guests pay is kept by BOOOK and pays for the cleaning between stays.' end,
    'damage_terms', case when coalesce((app.setting('owner_damage_to_owner'))::boolean, true) then 'is passed to the owner in full' else 'is kept by BOOOK to pay for the repair' end,
    'payout_days', app.setting_text('owner_payout_days'), 'expense_limit', app.money((app.setting('owner_expense_limit_cents'))::integer)));
  update app.party_agreement set status = 'void', ended_at = now(), end_reason = 'A new agreement was sent' where owner_id = o.id and listing_id is not distinct from l.id and status = 'sent';
  insert into app.party_agreement (party_kind, owner_id, listing_id, template_version, fee_pct, terms, document, document_sha256, sent_by)
  values ('owner', o.id, l.id, v_template, v_fee, jsonb_build_object('reason', nullif(trim(p ->> 'reason'), ''), 'owner_min_cents', l.owner_min_cents, 'owner_max_cents', l.owner_max_cents),
          v_doc, encode(sha256(convert_to(v_doc, 'UTF8')), 'hex'), app.me()) returning * into a;
  perform app.notice_add(o.customer_id, null, 'owner_agreement_ready', 'Your management agreement is ready to sign', 'Read it and sign it in your owner account' || coalesce(' for ' || l.title, '') || '. It takes two minutes.',
    '/owner/agreements/' || a.token, false, jsonb_build_object('place', l.title, 'facts', jsonb_build_array(jsonb_build_array('Management fee', trim(to_char(v_fee, 'FM990.##')) || '% of nightly revenue'), jsonb_build_array('Property', coalesce(l.title, 'All your properties')))),
    'agreement:' || a.id);
  perform app.activity_add('sent', 'owner', o.id::text, 'Management agreement sent' || coalesce(' for ' || l.title, ''), '/staff/owners/' || o.id, app.me());
  return jsonb_build_object('id', a.id, 'token', a.token);
end $$;

create function app.owner_agreement(p_session text, p_token text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('token', a.token, 'title', t.title, 'status', a.status, 'document', a.document, 'sha256', a.document_sha256, 'fee_pct', a.fee_pct, 'listing', (select title from app.listing where id = a.listing_id),
    'signer_name', a.signer_name, 'signed_at', a.signed_at, 'sent_at', a.sent_at, 'reviewed', t.reviewed)
  from app.party_agreement a join app.agreement_template t on t.version = a.template_version
  where a.token = p_token and a.owner_id = (select id from app.owner_need(p_session)) $$;

create function app.owner_agreement_sign(p_session text, p_token text, p_name text, p_agree boolean, p_sha text, p_ip_key text) returns jsonb language plpgsql security definer set search_path = app as $$
declare o app.owner := app.owner_need(p_session); a app.party_agreement;
begin
  select * into a from app.party_agreement where token = p_token and owner_id = o.id for update;
  if not found then raise exception 'That agreement is not in your account.' using errcode = '42501'; end if;
  if a.status = 'signed' then return jsonb_build_object('already', true); end if;
  if a.status <> 'sent' then raise exception 'This agreement was replaced. Open the newest one in your account.'; end if;
  if not coalesce(p_agree, false) then raise exception 'Tick that you have read and agree to the agreement.'; end if;
  if length(coalesce(trim(p_name), '')) < 2 then raise exception 'Type your full name to sign.'; end if;
  if p_sha is distinct from a.document_sha256 then raise exception 'The agreement changed while it was open. Reload the page and read it again.'; end if;
  update app.party_agreement set status = 'superseded', ended_at = now(), end_reason = 'A newer agreement was signed' where owner_id = o.id and listing_id is not distinct from a.listing_id and status = 'signed';
  update app.party_agreement set status = 'signed', signer_name = left(trim(p_name), 120), signed_at = now(), ip_key = p_ip_key where id = a.id;
  perform app.notice_add(o.customer_id, null, 'owner_agreement_signed', 'You signed the management agreement', 'Thank you. Your signed copy is kept in your owner account under Documents.',
    '/owner/agreements/' || a.token, false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Signed by', left(trim(p_name), 120)), jsonb_build_array('Document fingerprint', left(a.document_sha256, 16)))), 'agreement_signed:' || a.id);
  perform app.activity_add('signed', 'owner', o.id::text, 'Owner signed the management agreement', '/staff/owners/' || o.id);
  perform app.live_bump(array['owners']);
  return jsonb_build_object('already', false);
end $$;

-- Operations publish a property sent for review, or send it back with what to change.
create function app.d_listing_review(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare l app.listing; v_note text := nullif(trim(p ->> 'note'), ''); v_customer uuid;
begin
  perform app.need_role('operations');
  select * into l from app.listing where id = (p ->> 'id')::uuid for update;
  if not found or l.owner_id is null then raise exception 'That owner property was not found.'; end if;
  select customer_id into v_customer from app.owner where id = l.owner_id;
  if p ->> 'decision' = 'publish' then
    if jsonb_array_length(app.listing_blockers(l.id)) > 0 then raise exception 'Not yet: %.', (select string_agg(x, '; ') from jsonb_array_elements_text(app.listing_blockers(l.id)) x); end if;
    update app.listing set status = 'live', review = 'approved', review_note = null where id = l.id;
    perform app.notice_add(v_customer, null, 'owner_property_live', l.title || ' is live on BOOOK', 'Guests can find and book it now. We tell you about every stay.', '/owner/properties/' || l.id, false,
      jsonb_build_object('place', l.title, 'page', '/book/' || l.slug), 'live:' || l.id);
  elsif p ->> 'decision' = 'changes' then
    if v_note is null or length(v_note) < 5 then raise exception 'Tell the owner what to change.'; end if;
    update app.listing set review = 'changes', review_note = left(v_note, 2000) where id = l.id;
    perform app.notice_add(v_customer, null, 'owner_property_changes', 'A few changes before ' || l.title || ' goes live', v_note, '/owner/properties/' || l.id, false,
      jsonb_build_object('place', l.title, 'reason', v_note), 'changes:' || l.id || ':' || extract(epoch from now())::bigint);
  else raise exception 'Choose to publish it or to ask for changes.';
  end if;
  update app.todo set done_at = now() where ref like 'review:' || l.id || ':%' and done_at is null;
  perform app.activity_add(case when p ->> 'decision' = 'publish' then 'published' else 'returned' end, 'listing', l.id::text, case when p ->> 'decision' = 'publish' then 'Published ' else 'Asked for changes on ' end || l.title, '/staff/owners/listing/' || l.id, app.me());
  perform app.live_bump(array['owners', 'listings']);
  return jsonb_build_object('id', l.id);
end $$;

-- staff add, move or remove a photo on any property (the server stored the file)
create function app.d_photo_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid;
begin
  perform app.need_role('operations');
  if not exists (select from app.listing where id = (p ->> 'listing_id')::uuid) then raise exception 'That listing was not found.'; end if;
  insert into app.listing_photo (listing_id, storage_key, content_type, bytes, sort, is_cover, by_staff)
  values ((p ->> 'listing_id')::uuid, p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, coalesce((select max(sort) + 1 from app.listing_photo where listing_id = (p ->> 'listing_id')::uuid), 0),
          not exists (select from app.listing_photo where listing_id = (p ->> 'listing_id')::uuid), app.me()) returning id into v;
  return jsonb_build_object('id', v);
end $$;
create function app.d_photo_change(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  perform app.need_role('operations');
  return app.photo_change((p ->> 'listing_id')::uuid, (p ->> 'photo_id')::uuid, p ->> 'action');
end $$;

create function app.s_owners(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'owners', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', c.name, 'email', c.email, 'company', o.company, 'status', o.status, 'created_at', o.created_at,
        'live', (select count(*) from app.listing l where l.owner_id = o.id and l.status = 'live'), 'drafts', (select count(*) from app.listing l where l.owner_id = o.id and l.status <> 'live'),
        'signed', exists (select from app.party_agreement a where a.owner_id = o.id and a.status = 'signed'), 'fee_pct', app.owner_fee_pct(o.id, null)) order by o.created_at desc), '[]'::jsonb)
      from app.owner o join app.customer c on c.id = o.customer_id),
    'applications', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'email', d.email, 'phone', case when current_setting('app.staff_role', true) in ('admin', 'sales') then d.phone end,
        'status', d.status, 'detail', d.detail, 'message', d.message, 'at', d.created_at, 'assignee', (select name from app.staff where id = d.owner_id)) order by d.created_at desc), '[]'::jsonb)
      from app.lead d where d.form = 'owner_application' and d.status in ('new', 'contacted', 'qualified', 'quoted') and app.lead_seen(d.owner_id)),
    'review', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'submitted_at', l.submitted_at, 'owner', c.name) order by l.submitted_at), '[]'::jsonb)
      from app.listing l join app.owner o on o.id = l.owner_id join app.customer c on c.id = o.customer_id where l.review = 'submitted')) $$;

create function app.s_owner(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', o.id, 'name', c.name, 'email', c.email, 'phone', c.phone, 'company', o.company, 'status', o.status, 'fee_pct', o.fee_pct, 'fee_reason', o.fee_reason, 'notes', o.notes,
    'fee_now', app.owner_fee_pct(o.id, null), 'created_at', o.created_at, 'lead_id', o.lead_id,
    'payout_account', (select jsonb_build_object('enabled', x.payouts_enabled, 'due', x.currently_due) from app.connect_account x where x.party_id = o.id),
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'status', l.status, 'review', l.review, 'slug', l.slug, 'blockers', app.listing_blockers(l.id),
        'min', l.owner_min_cents, 'max', l.owner_max_cents, 'price', l.price_cents) order by l.created_at), '[]'::jsonb) from app.listing l where l.owner_id = o.id),
    'agreements', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'status', a.status, 'listing', (select title from app.listing where id = a.listing_id), 'fee_pct', a.fee_pct, 'sent_at', a.sent_at,
        'signed_at', a.signed_at, 'signer', a.signer_name, 'sha', left(a.document_sha256, 16)) order by a.sent_at desc), '[]'::jsonb) from app.party_agreement a where a.owner_id = o.id),
    'stays', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'number', k.number, 'listing', l.title, 'check_in', k.check_in, 'check_out', k.check_out, 'status', k.status, 'own', k.source = 'owner',
        'split', app.stay_split(k.id)) order by k.check_in desc), '[]'::jsonb) from (select k.* from app.booking k join app.listing l on l.id = k.listing_id where l.owner_id = o.id
        and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed', 'cancelled') order by k.check_in desc limit 60) k join app.listing l on l.id = k.listing_id),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('title', n.title, 'at', n.created_at, 'urgent', n.urgent, 'read', n.read_at is not null) order by n.created_at desc), '[]'::jsonb)
      from (select * from app.notice where customer_id = o.customer_id order by created_at desc limit 20) n))
  from app.owner o join app.customer c on c.id = o.customer_id where o.id = (p ->> 'id')::uuid $$;

create function app.s_listing_review(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', l.id, 'title', l.title, 'status', l.status, 'review', l.review, 'review_note', l.review_note, 'submitted_at', l.submitted_at, 'address', l.exact_address,
    'city', (select name from app.city where id = l.city_id), 'property_type', l.property_type, 'description', l.description, 'bedrooms', l.bedrooms, 'beds', l.beds, 'baths', l.baths, 'max_guests', l.max_guests,
    'amenities', l.amenities, 'house_rules', l.house_rules, 'price_cents', l.price_cents, 'owner_min_cents', l.owner_min_cents, 'owner_max_cents', l.owner_max_cents, 'slug', l.slug,
    'owner_id', l.owner_id, 'owner', (select c.name from app.owner o join app.customer c on c.id = o.customer_id where o.id = l.owner_id), 'blockers', app.listing_blockers(l.id),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'cover', f.is_cover) order by f.is_cover desc, f.sort, f.created_at), '[]'::jsonb) from app.listing_photo f where f.listing_id = l.id),
    'similar', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'status', x.status)), '[]'::jsonb) from app.listing x where x.id <> l.id
      and lower(regexp_replace(coalesce(x.exact_address, ''), '[^a-z0-9]', '', 'gi')) = lower(regexp_replace(coalesce(l.exact_address, ''), '[^a-z0-9]', '', 'gi')) and coalesce(l.exact_address, '') <> ''))
  from app.listing l where l.id = (p ->> 'id')::uuid $$;

-- the owner's Updates
create function app.owner_notices(p_session text) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'url', n.url, 'urgent', n.urgent, 'at', n.created_at, 'read', n.read_at is not null) order by n.created_at desc), '[]'::jsonb)
  from (select * from app.notice where customer_id = app.account_who(p_session) and app.account_who(p_session) is not null order by created_at desc limit 100) n $$;
create function app.notices_read(p_session text) returns integer language sql security definer set search_path = app as $$
  with u as (update app.notice set read_at = now() where customer_id = app.account_who(p_session) and read_at is null returning 1) select count(*)::integer from u $$;

update app.schema_marker set version = 29, applied_at = now();
