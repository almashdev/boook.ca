-- 0100 Saved places and "Tell me when these dates open", with the search helpers both need.
-- One rule for "taken" on the public side (app.listing_taken): blocks, confirmed and checked-in stays. The listing page's
-- calendar, the marketplace date filter, the next open dates and the date alerts all read it.
-- Test: db/tests/59_saved_dates_open.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- which nights are taken
create function app.listing_taken(p_listing uuid) returns table (f date, t date) language sql stable security definer set search_path = app, pg_temp as $$
  select b.start_date, b.end_date from app.calendar_block b where b.listing_id = p_listing and b.end_date > current_date
  union all
  select k.check_in, app.stay_until(k) from app.booking k where k.listing_id = p_listing and k.status in ('confirmed', 'checked_in') and app.stay_until(k) > current_date $$;
select pg_temp.patch_fn('app.listing_page(text)'::regprocedure, $o$select b.start_date as f, b.end_date as t from app.calendar_block b where b.listing_id = l.id and b.end_date > current_date
      union all
      select k.check_in, app.stay_until(k) as check_out from app.booking k where k.listing_id = l.id and k.status in ('confirmed', 'checked_in') and app.stay_until(k) > current_date$o$,
  $n$select x.f, x.t from app.listing_taken(l.id) x$n$);

-- the live places that have a taken night in these dates (the marketplace date filter)
create function app.taken_slugs(p_in date, p_out date) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if p_in is null or p_out is null or p_in < current_date - 1 or p_out <= p_in or p_out - p_in > 366 then raise exception 'Please pick your dates again.'; end if;
  return (select coalesce(jsonb_agg(l.slug order by l.slug), '[]'::jsonb) from app.listing l where l.status = 'live'
    and (p_out - p_in < l.min_nights and l.category = 'property' and not l.is_sample or exists (select from app.listing_taken(l.id) x where x.f < p_out and p_in < x.t)));
end $$;

-- up to three stays of the same length that are free, nearest to the dates asked for and not overlapping each other
create function app.next_open_dates(p_slug text, p_in date, p_out date) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare l app.listing; v_len integer; v_from date; v_busy datemultirange; v_out jsonb := '[]'::jsonb; d date;
begin
  select * into l from app.listing where slug = p_slug and status = 'live' and not is_sample;
  if not found or p_in is null or p_out is null or p_out <= p_in or p_out - p_in > 366 or p_in > current_date + 730 then return v_out; end if;
  v_len := greatest(p_out - p_in, l.min_nights); v_from := greatest(p_in, current_date);
  select coalesce(range_agg(daterange(x.f, x.t)), '{}'::datemultirange) into v_busy from app.listing_taken(l.id) x;
  for i in 1..3 loop
    select g::date into d from generate_series(current_date, v_from + 180, interval '1 day') g
      where not v_busy && daterange(g::date, g::date + v_len) order by abs(g::date - v_from), g limit 1;
    exit when d is null;
    v_out := v_out || jsonb_build_array(jsonb_build_object('from', d, 'to', d + v_len));
    v_busy := v_busy + datemultirange(daterange(d, d + v_len));
  end loop;
  return (select coalesce(jsonb_agg(o order by o ->> 'from'), '[]'::jsonb) from jsonb_array_elements(v_out) o);
end $$;

-- ---------------------------------------------------------------- saved places (a signed-in guest's list; a visitor's stays in the browser)
create table app.saved_place (
  customer_id uuid not null references app.customer(id) on delete cascade,
  listing_id uuid not null references app.listing(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, listing_id)
);
create index saved_place_listing on app.saved_place (listing_id);
alter table app.saved_place enable row level security;
revoke all on app.saved_place from public, anon, authenticated;

create function app.account_saved(p_session text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(l.slug order by s.created_at desc, l.slug), '[]'::jsonb) from app.saved_place s join app.listing l on l.id = s.listing_id
  where s.customer_id = app.account_who(p_session) and l.status = 'live' $$;
-- add: slugs to keep; remove: slugs to drop. The newest 60 are kept. Answers with the list.
create function app.account_saved_set(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.account_who(p_session);
begin
  if v is null then raise exception 'Sign in to keep places in your account.'; end if;
  if jsonb_typeof(coalesce(p -> 'add', '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p -> 'remove', '[]'::jsonb)) <> 'array' then raise exception 'Pick a place to save.'; end if;
  if jsonb_array_length(coalesce(p -> 'add', '[]'::jsonb)) > 60 then raise exception 'You can keep 60 places at a time.'; end if;
  delete from app.saved_place s using app.listing l where l.id = s.listing_id and s.customer_id = v and l.slug in (select jsonb_array_elements_text(coalesce(p -> 'remove', '[]'::jsonb)));
  insert into app.saved_place (customer_id, listing_id) select v, l.id from app.listing l where l.status = 'live' and l.slug in (select jsonb_array_elements_text(coalesce(p -> 'add', '[]'::jsonb))) on conflict do nothing;
  delete from app.saved_place s where s.customer_id = v and s.listing_id in (select x.listing_id from app.saved_place x where x.customer_id = v order by x.created_at desc, x.listing_id offset 60);
  return app.account_saved(p_session);
end $$;

-- ---------------------------------------------------------------- tell me when these dates open
create table app.date_watch (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references app.listing(id) on delete cascade,
  customer_id uuid references app.customer(id) on delete cascade,
  email text not null check (email = lower(email) and length(email) <= 254),
  check_in date not null, check_out date not null,
  status text not null default 'waiting' check (status in ('waiting', 'sent', 'stopped', 'past')),
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(), done_at timestamptz,
  check (check_out > check_in and check_out - check_in <= 366)
);
create unique index date_watch_one on app.date_watch (listing_id, email, check_in, check_out) where status = 'waiting';
create index date_watch_listing on app.date_watch (listing_id, status);
create index date_watch_customer on app.date_watch (customer_id);
create index date_watch_email on app.date_watch (email) where status = 'waiting';
alter table app.date_watch enable row level security;
revoke all on app.date_watch from public, anon, authenticated;

create function app.date_watch_add(p jsonb, p_rate_key text, p_session text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.listing; v_email text := lower(trim(coalesce(p ->> 'email', ''))); v_in date; v_out date; v_who uuid; w app.date_watch;
begin
  if not app.rate_check('datewatch:' || coalesce(p_rate_key, 'none'), 10, '1 hour') then raise exception 'You asked for many alerts this hour. Please try again later.'; end if;
  begin v_in := (p ->> 'check_in')::date; v_out := (p ->> 'check_out')::date; exception when others then raise exception 'Please pick your dates again.'; end;
  select * into l from app.listing where slug = p ->> 'listing' and status = 'live' and not is_sample;
  if not found then raise exception 'This place is not available.'; end if;
  if v_in is null or v_out is null or v_in < current_date or v_out <= v_in or v_out - v_in > 366 then raise exception 'Please pick your dates again.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' or length(v_email) > 254 then raise exception 'That email address does not look right.'; end if;
  if not exists (select from app.listing_taken(l.id) x where x.f < v_out and v_in < x.t) then raise exception 'Good news: these dates are open now. Send your request.'; end if;
  select id into v_who from app.customer where id = app.account_who(p_session) and lower(email) = v_email;
  if (select count(*) from app.date_watch where email = v_email and status = 'waiting') >= 10 then raise exception 'This email already waits for 10 sets of dates. Stop one first.'; end if;
  insert into app.date_watch (listing_id, customer_id, email, check_in, check_out) values (l.id, v_who, v_email, v_in, v_out)
    on conflict (listing_id, email, check_in, check_out) where status = 'waiting' do nothing;
  return jsonb_build_object('ok', true, 'title', l.title, 'check_in', v_in, 'check_out', v_out);
end $$;

-- one click in the email: every wait of that address stops. Unknown token: false.
create function app.date_watch_stop(p_token text) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text;
begin
  select email into v_email from app.date_watch where token = p_token;
  if not found then return false; end if;
  update app.date_watch set status = 'stopped', done_at = now() where email = v_email and status = 'waiting';
  return true;
end $$;

-- the minute tick: waits whose nights are all free now. Each is taken once (marked sent) and handed back to be emailed; a
-- signed-in guest gets the update in the account too, and their email choice holds. Waits whose check-in has passed close.
create function app.date_watch_due(p_limit integer default 50) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; v jsonb := '[]'::jsonb; v_mail boolean;
begin
  update app.date_watch set status = 'past', done_at = now() where status = 'waiting' and check_in < current_date;
  delete from app.date_watch where status <> 'waiting' and done_at < now() - interval '90 days';
  for r in select w.*, l.slug, l.title, l.location_label from app.date_watch w join app.listing l on l.id = w.listing_id
      where w.status = 'waiting' and l.status = 'live' and not exists (select from app.listing_taken(l.id) x where x.f < w.check_out and w.check_in < x.t)
      order by w.created_at limit greatest(1, least(coalesce(p_limit, 50), 200)) for update of w skip locked loop
    update app.date_watch set status = 'sent', done_at = now() where id = r.id;
    v_mail := true;
    if r.customer_id is not null then
      v_mail := app.notify_email_ok(r.customer_id, 'dates_open');
      perform app.notice_add(r.customer_id, null, 'dates_open', 'Your dates are open at ' || r.title, 'The nights you asked about are free again. Others may be waiting too, so send your request soon.',
        '/book/' || r.slug || '?from=' || r.check_in || '&to=' || r.check_out, false, '{}'::jsonb, 'dates:' || r.id, true);
    end if;
    if v_mail then v := v || jsonb_build_array(jsonb_build_object('id', r.id, 'email', r.email, 'token', r.token, 'slug', r.slug, 'title', r.title, 'location', r.location_label, 'check_in', r.check_in, 'check_out', r.check_out)); end if;
  end loop;
  return v;
end $$;

-- the alert follows the person's "Rewards and news" choice, not the locked booking kind
select pg_temp.patch_fn('app.notify_type_of(text)'::regprocedure, $o$'reward|birthday|digest'$o$, $n$'reward|birthday|digest|dates_open'$n$);
-- staff see how many people wait for a place's dates
select pg_temp.patch_fn('app.s_listings(jsonb)'::regprocedure, $o$'updated_at', l.updated_at)$o$, $n$'updated_at', l.updated_at,
    'waiting', (select count(*) from app.date_watch w where w.listing_id = l.id and w.status = 'waiting'))$n$);
select pg_temp.patch_fn('app.s_listing(jsonb)'::regprocedure, $o$where l.id = (p ->> 'id')::uuid),$o$, $n$where l.id = (p ->> 'id')::uuid),
    'waits', (select coalesce(jsonb_agg(jsonb_build_object('check_in', w.check_in, 'check_out', w.check_out, 'people', w.n) order by w.check_in, w.check_out), '[]'::jsonb)
      from (select check_in, check_out, count(*) as n from app.date_watch where listing_id = (p ->> 'id')::uuid and status = 'waiting' group by 1, 2) w),$n$);
-- a deleted account takes its saved places and waits with it (the customer row itself is kept, emptied)
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$delete from app.contact_consent where email = v_email;$o$, $n$delete from app.contact_consent where email = v_email;
  delete from app.saved_place where customer_id = v;
  delete from app.date_watch where customer_id = v or email = lower(v_email);$n$);

-- the income calculator follows the same rule as the owner's statement: who keeps the cleaning fee (it is in the agreement too)
update app.setting set is_public = true where key = 'owner_cleaning_fee_to';

-- a tax line read "HST 13.0#%" on every price: # is not a digit place in a database number format
select pg_temp.patch_fn('app.price_quote'::regproc::regprocedure, $o$trim(to_char(t.rate_bps / 100.0, 'FM990.0#'))$o$, $n$trim_scale(t.rate_bps / 100.0)$n$);

revoke all on function app.listing_taken(uuid), app.taken_slugs(date,date), app.next_open_dates(text,date,date), app.account_saved(text), app.account_saved_set(text,jsonb),
  app.date_watch_add(jsonb,text,text), app.date_watch_stop(text), app.date_watch_due(integer) from public, anon, authenticated;
grant execute on function app.listing_taken(uuid), app.taken_slugs(date,date), app.next_open_dates(text,date,date), app.account_saved(text), app.account_saved_set(text,jsonb),
  app.date_watch_add(jsonb,text,text), app.date_watch_stop(text), app.date_watch_due(integer) to service_role;

update app.schema_marker set version = 100, applied_at = now();
