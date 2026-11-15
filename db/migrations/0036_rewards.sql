create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %', p_sig; end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- R4: BOOOK Rewards, the guest loyalty programme.
-- ported from carmacars 0214 (points, ways to earn, redeeming, expiry), 1305 (points for a review), 2421 (tiers by points
-- earned in 12 months, perks kept by every tier above, the top tier's yearly credit paid from the company's share) and the
-- owner's later rule for the second and top tiers (a discount on the guest's birthday and on holidays); re-written for stays.
--   1. Points: rewards.points_per_dollar (1) per dollar of a completed stay's nights after discounts and refunds (never
--      taxes, the cleaning fee or the deposit). More ways to earn are rows of app.reward_action (on or off, with points):
--      first stay 100, a review on boook.ca 100 (once per stay, whatever the rating), the birthday 100 (date of birth on
--      file). Every award has a unique source key, so it is given once whatever runs twice.
--   2. Tiers by points earned in the last 12 months (redeeming never lowers a tier): Member 0, Gold 1,000, Platinum
--      15,000, Black 60,000 (app.reward_tier, edited by an Admin). Perks are kept by every tier above. Platinum and Black
--      get occasion_pct off the nights of a stay that includes the guest's birthday or a holiday (rewards.holidays).
--      Black gets a yearly credit (rewards.black_credit_cents) as a code of their own.
--   3. Redeeming: points become a one-time code (100 points = $1, at least 500), valid rewards.code_days (90). The guest
--      gives it with a request or staff type it in the offer. An unused code that ends gives the points back.
--   4. Rewards discounts (codes and occasions) come out of BOOOK's share: the owner's split is counted before them.
--   5. Expiry: points end 12 months after the last earn or redeem; a reminder goes 30 days before.
-- Every moment is a notice: emailed in BOOOK's theme and kept in the account's Updates. None is urgent (no text).

insert into app.setting (key, value, label, is_public) values
  ('rewards', '{"on": true, "points_per_dollar": 1, "cents_per_100_points": 100, "min_redeem": 500, "code_days": 90, "expire_months": 12, "expire_notice_days": 30, "black_credit_cents": 20000, "holidays": ["01-01", "02-14", "07-01", "10-31", "12-24", "12-25", "12-31"]}',
   'BOOOK Rewards: points per dollar of nights, the value of 100 points in cents, the smallest redeem, code days, expiry months, the Black yearly credit and the holiday dates (MM-DD)', true)
on conflict (key) do nothing;

alter table app.customer add column birthday date check (birthday is null or birthday between '1900-01-01' and current_date);

create table app.reward_tier (
  code        text primary key check (code ~ '^[a-z]{3,20}$'),
  name        text not null check (length(name) between 2 and 30),
  min_points  integer not null check (min_points >= 0),
  occasion_pct integer not null default 0 check (occasion_pct between 0 and 50),
  perks       text[] not null default '{}' check (cardinality(perks) <= 8),
  sort        integer not null,
  updated_by  uuid references app.staff (id) on delete set null,
  updated_at  timestamptz not null default now()
);
create index reward_tier_updated_by on app.reward_tier (updated_by);
insert into app.reward_tier (code, name, min_points, occasion_pct, perks, sort) values
  ('member',   'Member',   0,     0,  '{"Points on every stay","Turn 500 points into $5 off"}', 1),
  ('gold',     'Gold',     1000,  0,  '{"Early check-in or late check-out when the place is free","Your requests answered first"}', 2),
  ('platinum', 'Platinum', 15000, 10, '{"10% off the nights of a stay over your birthday or a holiday"}', 3),
  ('black',    'Black',    60000, 15, '{"15% off over your birthday or a holiday","A yearly stay credit"}', 4);

create table app.reward_action (
  code    text primary key check (code ~ '^[a-z_]{3,30}$'),
  label   text not null,
  points  integer not null check (points between 0 and 100000),
  on_off  boolean not null default true
);
insert into app.reward_action (code, label, points) values
  ('first_stay', 'Your first stay with us', 100),
  ('review',     'A review of your stay on boook.ca', 100),
  ('birthday',   'Your birthday', 100);

create table app.reward_ledger (
  id          bigserial primary key,
  customer_id uuid not null references app.customer (id) on delete cascade,
  kind        text not null check (kind in ('earn', 'redeem', 'refund', 'expire', 'adjust')),
  points      integer not null check (points <> 0),
  label       text not null check (length(label) between 3 and 160),
  source_key  text unique,
  booking_id  uuid references app.booking (id) on delete set null,
  staff_id    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index reward_ledger_customer on app.reward_ledger (customer_id, created_at desc);
create index reward_ledger_booking on app.reward_ledger (booking_id);
create index reward_ledger_staff on app.reward_ledger (staff_id);

create table app.reward_code (
  code        text primary key check (code ~ '^RW-[A-Z0-9]{6}$'),
  customer_id uuid not null references app.customer (id) on delete cascade,
  value_cents integer not null check (value_cents > 0),
  points      integer not null default 0 check (points >= 0),   -- 0: a credit (the Black yearly one), nothing to give back
  kind        text not null default 'points' check (kind in ('points', 'credit')),
  expires_at  timestamptz not null,
  used_booking_id uuid references app.booking (id) on delete set null,
  status      text not null default 'open' check (status in ('open', 'used', 'ended', 'cancelled')),
  created_at  timestamptz not null default now()
);
create index reward_code_customer on app.reward_code (customer_id, status);
create index reward_code_booking on app.reward_code (used_booking_id);
create index reward_code_open_end on app.reward_code (expires_at) where status = 'open';

do $$
declare t text;
begin
  foreach t in array array['reward_tier', 'reward_action', 'reward_ledger', 'reward_code'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ the rules
create function app.rw(p_key text) returns jsonb language sql stable security definer set search_path = app as $$ select coalesce(app.setting('rewards'), '{}'::jsonb) -> p_key $$;
create function app.rewards_on() returns boolean language sql stable security definer set search_path = app as $$ select coalesce((app.rw('on'))::boolean, true) $$;
create function app.rewards_balance(p_customer uuid) returns integer language sql stable security definer set search_path = app as $$
  select coalesce(sum(points), 0)::integer from app.reward_ledger where customer_id = p_customer $$;
-- earned in the last 12 months (what the tier reads); redeeming and expiry never lower it, a reversed earn does
create function app.rewards_points_12m(p_customer uuid) returns integer language sql stable security definer set search_path = app as $$
  select greatest(coalesce(sum(points), 0), 0)::integer from app.reward_ledger where customer_id = p_customer and kind in ('earn', 'adjust') and created_at > now() - interval '12 months' $$;
create function app.rewards_tier_of(p_customer uuid) returns app.reward_tier language sql stable security definer set search_path = app as $$
  select * from app.reward_tier where min_points <= app.rewards_points_12m(p_customer) order by min_points desc limit 1 $$;

-- One award. Nothing when the programme or the way to earn is off, or the source was used.
create function app.rewards_award(p_customer uuid, p_points integer, p_label text, p_key text, p_booking uuid default null) returns integer language plpgsql security definer set search_path = app as $$
declare v_before app.reward_tier; v_after app.reward_tier; v_id bigint;
begin
  if not app.rewards_on() or p_customer is null or coalesce(p_points, 0) <= 0 then return 0; end if;
  if exists (select from app.customer where id = p_customer and (deleted_at is not null or kind <> 'guest')) then return 0; end if;
  v_before := app.rewards_tier_of(p_customer);
  insert into app.reward_ledger (customer_id, kind, points, label, source_key, booking_id) values (p_customer, 'earn', p_points, left(p_label, 160), p_key, p_booking)
  on conflict (source_key) do nothing returning id into v_id;
  if v_id is null then return 0; end if;
  v_after := app.rewards_tier_of(p_customer);
  if v_after.min_points > v_before.min_points then
    perform app.notice_add(p_customer, null, 'rewards_tier_up', 'Welcome to ' || v_after.name, 'You reached ' || v_after.name || ' in BOOOK Rewards. Your new perks: ' || array_to_string(v_after.perks, '; ') || '.',
      '/account/rewards', false, '{}'::jsonb, 'rwtier:' || p_customer || ':' || v_after.code || ':' || to_char(now(), 'YYYY'));
    perform app.rewards_black_credit(p_customer);
  end if;
  return p_points;
end $$;

-- A code of the guest's own: RW- and six letters or digits, never one that exists.
create function app.rewards_new_code() returns text language plpgsql volatile set search_path = app as $$
declare v text;
begin
  loop
    v := 'RW-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when length(v) = 9 and not exists (select from app.reward_code where code = v);
  end loop;
  return v;
end $$;

-- Black: one yearly credit while the guest is in the tier, paid from BOOOK's share.
create function app.rewards_black_credit(p_customer uuid) returns text language plpgsql security definer set search_path = app as $$
declare v text; v_cents integer := coalesce((app.rw('black_credit_cents'))::integer, 0);
begin
  if v_cents <= 0 or (app.rewards_tier_of(p_customer)).code <> 'black' then return null; end if;
  if exists (select from app.reward_code where customer_id = p_customer and kind = 'credit' and created_at > now() - interval '12 months') then return null; end if;
  v := app.rewards_new_code();
  insert into app.reward_code (code, customer_id, value_cents, kind, expires_at) values (v, p_customer, v_cents, 'credit', now() + interval '12 months');
  perform app.notice_add(p_customer, null, 'rewards_code', 'Your yearly stay credit: ' || app.money(v_cents), 'Your code ' || v || ' takes ' || app.money(v_cents) || ' off the nights of a stay in the next 12 months. Write it in the message of your next stay request.',
    '/account/rewards', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Code', v), jsonb_build_array('Value', app.money(v_cents)))), 'rwcredit:' || v);
  return v;
end $$;

-- Points when a stay completes: the nights after discounts and refunds; the first stay and the birthday too.
create function app.rewards_on_stay() returns trigger language plpgsql security definer set search_path = app as $$
declare q jsonb; v_cents integer; v_pts integer; v_first app.reward_action;
begin
  if new.status <> 'completed' or old.status = 'completed' or new.source = 'owner' or not app.rewards_on() then return new; end if;
  select o.quote into q from app.offer o where o.booking_id = new.id and o.status = 'accepted' order by o.accepted_at desc nulls last limit 1;
  v_cents := greatest(coalesce((q ->> 'nights_cents')::integer, new.total_cents, 0) - coalesce((select sum(amount_cents) from app.payment where booking_id = new.id and kind = 'refund' and status = 'succeeded'), 0)::integer, 0);
  v_pts := floor(v_cents / 100.0 * coalesce((app.rw('points_per_dollar'))::numeric, 1))::integer;
  if app.rewards_award(new.customer_id, v_pts, 'Your stay ' || new.number, 'stay:' || new.id, new.id) > 0 then
    perform app.notice_add(new.customer_id, null, 'rewards_earned', 'You earned ' || v_pts || ' points', 'Thank you for staying with us. Your stay ' || new.number || ' earned ' || v_pts || ' points. You have '
      || app.rewards_balance(new.customer_id) || ' points to use.', '/account/rewards', false, '{}'::jsonb, 'rwearn:' || new.id);
  end if;
  select * into v_first from app.reward_action where code = 'first_stay' and on_off;
  if found and not exists (select from app.booking where customer_id = new.customer_id and status = 'completed' and id <> new.id) then
    perform app.rewards_award(new.customer_id, v_first.points, v_first.label, 'first:' || new.customer_id, new.id);
  end if;
  return new;
end $$;
create trigger booking_rewards after update of status on app.booking for each row execute function app.rewards_on_stay();

create function app.rewards_on_review() returns trigger language plpgsql security definer set search_path = app as $$
declare a app.reward_action;
begin
  select * into a from app.reward_action where code = 'review' and on_off;
  if found and new.source = 'boook' and new.booking_id is not null and new.customer_id is not null then
    perform app.rewards_award(new.customer_id, a.points, a.label, 'review:' || new.booking_id, new.booking_id);
  end if;
  return new;
end $$;
create trigger review_rewards after insert on app.review for each row execute function app.rewards_on_review();

-- The occasion discount of a stay: Platinum and up, when the nights include the guest's birthday or a holiday.
create function app.rewards_occasion(p_booking uuid) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare k app.booking; t app.reward_tier; b date; d date; v_hit text;
begin
  select * into k from app.booking where id = p_booking;
  if not found or not app.rewards_on() or k.source = 'owner' then return null; end if;
  t := app.rewards_tier_of(k.customer_id);
  if t.occasion_pct <= 0 then return null; end if;
  select birthday into b from app.customer where id = k.customer_id;
  d := k.check_in;
  while d < k.check_out loop
    if b is not null and to_char(d, 'MM-DD') = to_char(b, 'MM-DD') then v_hit := 'birthday'; exit; end if;
    if to_char(d, 'MM-DD') in (select jsonb_array_elements_text(coalesce(app.rw('holidays'), '[]'::jsonb))) then v_hit := 'holiday'; exit; end if;
    d := d + 1;
  end loop;
  if v_hit is null then return null; end if;
  return jsonb_build_object('pct', t.occasion_pct, 'tier', t.name, 'why', v_hit);
end $$;

-- What a code or an occasion takes off an offer (the server adds it to the offer as one discount line, paid by BOOOK).
create function app.rewards_for_offer(p_booking uuid, p_code text) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; c app.reward_code; q jsonb; v_cents integer := 0; v_labels text[] := '{}'; o jsonb;
begin
  select * into k from app.booking where id = p_booking;
  if p_code is not null then
    select * into c from app.reward_code where code = p_code for update;
    if not found or c.customer_id <> k.customer_id then raise exception 'That reward code is not this guest''s.'; end if;
    if c.status <> 'open' and c.used_booking_id is distinct from k.id then raise exception 'That reward code was used or has ended.'; end if;
    if c.expires_at < now() then raise exception 'That reward code has ended.'; end if;
    update app.reward_code set status = 'used', used_booking_id = k.id where code = c.code;
    v_cents := c.value_cents; v_labels := v_labels || ('Rewards code ' || c.code);
  end if;
  o := app.rewards_occasion(k.id);
  if o is not null then
    q := app.price_quote(k.listing_id, k.check_in, k.check_out, k.guests);
    v_cents := v_cents + round((q ->> 'nights_cents')::integer * (o ->> 'pct')::integer / 100.0)::integer;
    v_labels := v_labels || ((o ->> 'tier') || ' ' || case when o ->> 'why' = 'birthday' then 'birthday' else 'holiday' end || ' ' || (o ->> 'pct') || '% off');
  end if;
  return jsonb_build_object('cents', v_cents, 'label', array_to_string(v_labels, ', '));
end $$;

-- the offer: reward codes (RW-) and occasions join any discount staff type; BOOOK pays for them, not the owner
select pg_temp.patch_fn('app.d_offer_send(jsonb)'::regprocedure, '  r := app.offer_make(k.id, app.me(), v_discount, v_label, p ->> ''message'', nullif(p ->> ''hours'', '''')::integer);',
'  q := app.rewards_for_offer(k.id, case when v_code like ''RW-%'' then v_code end);
  if (q ->> ''cents'')::integer > 0 then
    v_discount := v_discount + (q ->> ''cents'')::integer;
    v_label := concat_ws('', '', nullif(v_label, ''Discount''), q ->> ''label'');
  end if;
  r := app.offer_make(k.id, app.me(), v_discount, v_label, p ->> ''message'', nullif(p ->> ''hours'', '''')::integer);
  if (q ->> ''cents'')::integer > 0 then
    update app.offer set quote = quote || jsonb_build_object(''company_funded_cents'', least((q ->> ''cents'')::integer, v_discount)) where id = (r ->> ''offer_id'')::uuid;
  end if;');
select pg_temp.patch_fn('app.d_offer_send(jsonb)'::regprocedure, '  if v_code is not null then
    select * into g from app.game_play where code = v_code;', '  if v_code is not null and v_code not like ''RW-%'' then
    select * into g from app.game_play where code = v_code;');
select pg_temp.patch_fn('app.stay_split(uuid)'::regprocedure, '  v_base := coalesce((q ->> ''nights_cents'')::integer, k.total_cents, 0)', '  v_base := coalesce((q ->> ''nights_cents'')::integer, k.total_cents, 0) + coalesce((q ->> ''company_funded_cents'')::integer, 0)');

-- ------------------------------------------------------------------ the guest
create function app.account_rewards(p_session text) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare v uuid := app.account_who(p_session); t app.reward_tier; v_next app.reward_tier; v_12 integer;
begin
  if v is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  t := app.rewards_tier_of(v); v_12 := app.rewards_points_12m(v);
  select * into v_next from app.reward_tier where min_points > v_12 order by min_points limit 1;
  return jsonb_build_object('on', app.rewards_on(), 'balance', app.rewards_balance(v), 'points_12m', v_12, 'tier', to_jsonb(t) - 'updated_by' - 'updated_at',
    'next', case when v_next.code is not null then jsonb_build_object('name', v_next.name, 'needs', v_next.min_points - v_12) end,
    'ladder', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'min_points', min_points, 'perks', perks, 'occasion_pct', occasion_pct) order by sort), '[]'::jsonb) from app.reward_tier),
    'ways', (select coalesce(jsonb_agg(jsonb_build_object('label', label, 'points', points) order by points desc), '[]'::jsonb) from app.reward_action where on_off),
    'rules', jsonb_build_object('points_per_dollar', app.rw('points_per_dollar'), 'cents_per_100', app.rw('cents_per_100_points'), 'min_redeem', app.rw('min_redeem'), 'code_days', app.rw('code_days'), 'expire_months', app.rw('expire_months')),
    'birthday', (select birthday from app.customer where id = v),
    'codes', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'value_cents', value_cents, 'kind', kind, 'status', status, 'expires_at', expires_at) order by created_at desc), '[]'::jsonb) from app.reward_code where customer_id = v and created_at > now() - interval '18 months'),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'points', points, 'label', label, 'at', created_at) order by created_at desc), '[]'::jsonb) from (select * from app.reward_ledger where customer_id = v order by created_at desc limit 50) x));
end $$;

-- Points become a code of the guest's own.
create function app.account_rewards_redeem(p_session text, p_points integer) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid := app.account_who(p_session); v_code text; v_cents integer;
begin
  if v is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  if not app.rewards_on() then raise exception 'BOOOK Rewards is paused. Your points are kept.'; end if;
  perform pg_advisory_xact_lock(hashtext('rewards:' || v));
  if coalesce(p_points, 0) < coalesce((app.rw('min_redeem'))::integer, 500) then raise exception 'Use at least % points.', coalesce((app.rw('min_redeem'))::integer, 500); end if;
  if p_points % 100 <> 0 then raise exception 'Use points in hundreds.'; end if;
  if p_points > app.rewards_balance(v) then raise exception 'You have % points.', app.rewards_balance(v); end if;
  v_cents := p_points / 100 * coalesce((app.rw('cents_per_100_points'))::integer, 100);
  v_code := app.rewards_new_code();
  insert into app.reward_code (code, customer_id, value_cents, points, expires_at) values (v_code, v, v_cents, p_points, now() + make_interval(days => coalesce((app.rw('code_days'))::integer, 90)));
  insert into app.reward_ledger (customer_id, kind, points, label, source_key) values (v, 'redeem', -p_points, 'Code ' || v_code, 'redeem:' || v_code);
  perform app.notice_add(v, null, 'rewards_code', 'Your code for ' || app.money(v_cents) || ' off', 'Write ' || v_code || ' in the message of your next stay request and we take '
    || app.money(v_cents) || ' off the nights in your offer. It is yours for ' || coalesce(app.rw('code_days')::text, '90') || ' days.', '/account/rewards', false,
    jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Code', v_code), jsonb_build_array('Value', app.money(v_cents)))), 'rwcode:' || v_code);
  return jsonb_build_object('code', v_code, 'value_cents', v_cents);
end $$;

-- An unused code given back for its points.
create function app.account_rewards_cancel(p_session text, p_code text) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid := app.account_who(p_session); c app.reward_code;
begin
  if v is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  update app.reward_code set status = 'cancelled' where code = upper(trim(p_code)) and customer_id = v and status = 'open' and kind = 'points' returning * into c;
  if not found then raise exception 'That code is used, ended or not yours.'; end if;
  insert into app.reward_ledger (customer_id, kind, points, label, source_key) values (v, 'refund', c.points, 'Code ' || c.code || ' given back', 'cancel:' || c.code);
  return jsonb_build_object('points', c.points);
end $$;

create function app.account_birthday(p_session text, p_day date) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid := app.account_who(p_session); v_old date;
begin
  if v is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  select birthday into v_old from app.customer where id = v;
  if v_old is not null then raise exception 'Your birthday is on file. Write to us if it is wrong.'; end if;
  if p_day is null or p_day > current_date - interval '18 years' or p_day < '1900-01-01' then raise exception 'Give your date of birth. You need to be 18 or older to book.'; end if;
  update app.customer set birthday = p_day where id = v;
  return jsonb_build_object('ok', true);
end $$;

-- The public page: the ladder, the ways to earn and the rules. Nothing about any person.
create function app.rewards_public() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('on', app.rewards_on(),
    'ladder', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'min_points', min_points, 'perks', perks, 'occasion_pct', occasion_pct) order by sort), '[]'::jsonb) from app.reward_tier),
    'ways', (select coalesce(jsonb_agg(jsonb_build_object('label', label, 'points', points) order by points desc), '[]'::jsonb) from app.reward_action where on_off),
    'rules', jsonb_build_object('points_per_dollar', app.rw('points_per_dollar'), 'cents_per_100', app.rw('cents_per_100_points'), 'min_redeem', app.rw('min_redeem'), 'code_days', app.rw('code_days'), 'expire_months', app.rw('expire_months'), 'black_credit_cents', app.rw('black_credit_cents'))) $$;

-- ------------------------------------------------------------------ staff and Admin
-- The guest's rewards on the stay page (any staff role), so a code or a perk is honoured.
create function app.stay_rewards(p_booking uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('tier', t.name, 'balance', app.rewards_balance(k.customer_id), 'perks', t.perks, 'occasion', app.rewards_occasion(k.id),
    'codes', (select coalesce(jsonb_agg(c.code order by c.expires_at), '[]'::jsonb) from app.reward_code c where c.customer_id = k.customer_id and c.status = 'open' and c.expires_at > now()))
  from app.booking k cross join lateral app.rewards_tier_of(k.customer_id) t where k.id = p_booking $$;

create function app.s_rewards(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('settings', app.setting('rewards'),
    'tiers', (select coalesce(jsonb_agg(to_jsonb(t) order by t.sort), '[]'::jsonb) from app.reward_tier t),
    'actions', (select coalesce(jsonb_agg(to_jsonb(a) order by a.code), '[]'::jsonb) from app.reward_action a),
    'members', (select coalesce(jsonb_agg(x order by (x ->> 'points_12m')::integer desc), '[]'::jsonb) from (
       select jsonb_build_object('id', c.id, 'name', c.name, 'email', c.email, 'balance', app.rewards_balance(c.id), 'points_12m', app.rewards_points_12m(c.id), 'tier', (app.rewards_tier_of(c.id)).name) as x
       from app.customer c where c.deleted_at is null and exists (select from app.reward_ledger l where l.customer_id = c.id) limit 200) m),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', c.name, 'kind', l.kind, 'points', l.points, 'label', l.label, 'at', l.created_at, 'by', (select name from app.staff where id = l.staff_id)) order by l.created_at desc), '[]'::jsonb)
       from (select * from app.reward_ledger order by created_at desc limit 60) l join app.customer c on c.id = l.customer_id)) $$;

-- An Admin adds or takes points with a reason (audited).
create function app.d_rewards_adjust(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_c uuid; v_pts integer := (p ->> 'points')::integer; v_reason text := nullif(trim(p ->> 'reason'), '');
begin
  select id into v_c from app.customer where lower(email) = lower(trim(p ->> 'email')) and deleted_at is null;
  if v_c is null then raise exception 'No guest with that email.'; end if;
  if coalesce(v_pts, 0) = 0 or abs(v_pts) > 100000 then raise exception 'Give the points to add or take (up to 100,000).'; end if;
  if v_reason is null or length(v_reason) < 5 then raise exception 'Give the reason.'; end if;
  if v_pts < 0 and app.rewards_balance(v_c) + v_pts < 0 then raise exception 'The guest has only % points.', app.rewards_balance(v_c); end if;
  insert into app.reward_ledger (customer_id, kind, points, label, staff_id) values (v_c, 'adjust', v_pts, left(v_reason, 160), app.me());
  if v_pts > 0 then perform app.notice_add(v_c, null, 'rewards_earned', 'You received ' || v_pts || ' points', v_reason || '. You have ' || app.rewards_balance(v_c) || ' points to use.', '/account/rewards', false, '{}'::jsonb, 'rwadj:' || currval('app.reward_ledger_id_seq')); end if;
  return jsonb_build_object('balance', app.rewards_balance(v_c));
end $$;

create function app.d_rewards_tier(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_perks text[] := array(select trim(x) from unnest(string_to_array(coalesce(p ->> 'perks', ''), E'\n')) x where trim(x) <> '');
begin
  update app.reward_tier set name = coalesce(nullif(trim(p ->> 'name'), ''), name), min_points = case when code = 'member' then 0 else (p ->> 'min_points')::integer end,
    occasion_pct = coalesce(nullif(p ->> 'occasion_pct', '')::integer, 0), perks = v_perks, updated_by = app.me(), updated_at = now() where code = p ->> 'code';
  if not found then raise exception 'That tier is not known.'; end if;
  if exists (select from app.reward_tier a join app.reward_tier b on a.sort < b.sort and a.min_points >= b.min_points) then raise exception 'Each tier needs more points than the one below it.'; end if;
  return jsonb_build_object('ok', true);
end $$;

create function app.d_rewards_action(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  update app.reward_action set points = (p ->> 'points')::integer, on_off = coalesce((p ->> 'on')::boolean, false) where code = p ->> 'code';
  if not found then raise exception 'That way to earn is not known.'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ the tick: birthdays, ending codes, expiry, the Black credit
create function app.tick_rewards() returns jsonb language plpgsql security definer set search_path = app as $$
declare r record; a app.reward_action; v_n integer := 0; v_months integer := coalesce((app.rw('expire_months'))::integer, 12); v_notice integer := coalesce((app.rw('expire_notice_days'))::integer, 30); v_bal integer;
begin
  if not app.rewards_on() then return jsonb_build_object('off', true); end if;
  -- birthday points, on the day (Toronto)
  select * into a from app.reward_action where code = 'birthday' and on_off;
  if found then
    for r in select id from app.customer where birthday is not null and deleted_at is null and kind = 'guest' and to_char(birthday, 'MM-DD') = to_char((now() at time zone 'America/Toronto')::date, 'MM-DD') loop
      if app.rewards_award(r.id, a.points, a.label, 'bday:' || r.id || ':' || to_char(now(), 'YYYY')) > 0 then
        perform app.notice_add(r.id, null, 'rewards_earned', 'Happy birthday from BOOOK', 'We added ' || a.points || ' points to your account. '
          || case when (app.rewards_tier_of(r.id)).occasion_pct > 0 then 'A stay over your birthday also gets ' || (app.rewards_tier_of(r.id)).occasion_pct || '% off the nights.' else 'Enjoy your day.' end,
          '/account/rewards', false, '{}'::jsonb, 'rwbday:' || r.id || ':' || to_char(now(), 'YYYY'));
        v_n := v_n + 1;
      end if;
    end loop;
  end if;
  -- unused codes that ended give their points back
  for r in update app.reward_code set status = 'ended' where status = 'open' and expires_at < now() returning * loop
    if r.points > 0 then insert into app.reward_ledger (customer_id, kind, points, label, source_key) values (r.customer_id, 'refund', r.points, 'Code ' || r.code || ' ended unused', 'ended:' || r.code) on conflict (source_key) do nothing; end if;
  end loop;
  -- expiry: a reminder before, then the balance ends 12 months after the last earn or redeem
  for r in select customer_id, max(created_at) as last_at from app.reward_ledger where kind in ('earn', 'redeem', 'adjust') group by customer_id loop
    v_bal := app.rewards_balance(r.customer_id);
    continue when v_bal <= 0;
    if r.last_at < now() - make_interval(months => v_months) then
      insert into app.reward_ledger (customer_id, kind, points, label, source_key) values (r.customer_id, 'expire', -v_bal, 'Points ended after ' || v_months || ' months without a stay', 'expire:' || r.customer_id || ':' || r.last_at) on conflict (source_key) do nothing;
    elsif r.last_at < now() - make_interval(months => v_months) + make_interval(days => v_notice) then
      perform app.notice_add(r.customer_id, null, 'rewards_expiring', 'Your ' || v_bal || ' points end soon', 'Book a stay or turn them into a code before ' || to_char(r.last_at + make_interval(months => v_months), 'FMMonth DD, YYYY') || ' to keep them.',
        '/account/rewards', false, '{}'::jsonb, 'rwexp:' || r.customer_id || ':' || r.last_at);
    end if;
  end loop;
  for r in select distinct customer_id from app.reward_ledger where created_at > now() - interval '12 months' loop perform app.rewards_black_credit(r.customer_id); end loop;
  return jsonb_build_object('birthdays', v_n);
end $$;

-- ------------------------------------------------------------------ the door and the stay page
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:whoami'' then', 'when ''admin_read:rewards'' then return app.s_rewards(p);
    when ''admin_do:rewards_adjust'' then return app.d_rewards_adjust(p);
    when ''admin_do:rewards_tier'' then return app.d_rewards_tier(p);
    when ''admin_do:rewards_action'' then return app.d_rewards_action(p);
    when ''staff_read:whoami'' then');
select pg_temp.patch_fn('app.stay_ops(uuid)'::regprocedure, '''helped'', app.stay_helped(p_booking),', '''helped'', app.stay_helped(p_booking),
    ''rewards'', app.stay_rewards(p_booking),');

update app.schema_marker set version = 36, applied_at = now();
