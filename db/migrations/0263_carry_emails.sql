-- 0263 Emails and leads at the right moment (REQ-150): an offer that ended or was taken back, an approved ID, an e-Transfer that did not
-- arrive, a payment put right and a link to pay, notice to hosts of a fee or terms change, an alert that repeats while nobody took a request
-- or a lead, a lead that is hot or came back, a To do for an email that did not arrive, a text to somebody who left only a number, a check-in
-- with leads that went quiet, and "stay again" behind the switch of Greetings. Test: db/tests/99_zzzz_carry_emails.sql
create function pg_temp.patch_fn(p_fn regprocedure, p_old text, p_new text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_old in d) = 0 then raise exception 'patch_fn: the old text is not in %: %', p_fn, left(p_old, 90); end if;
  execute replace(d, p_old, p_new);
end $f$;

-- ---- tables
-- one row for each thing said, so nothing is said twice
create table app.notice_once (
  code  text not null check (length(code) between 3 and 80),
  key   text not null check (length(key) between 1 and 300),
  email text check (length(email) <= 254),
  at    timestamptz not null default now(),
  primary key (code, key)
);
create index notice_once_email on app.notice_once (email, at) where email is not null;
-- a guest says an e-Transfer is on its way. It is no payment: Finance records that when the money is in
create table app.etransfer_said (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references app.booking (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  status       text not null default 'waiting' check (status in ('waiting', 'arrived', 'declined')),
  reason       text check (length(reason) <= 500),
  at           timestamptz not null default now(),
  decided_at   timestamptz,
  decided_by   uuid references app.staff (id) on delete set null
);
create unique index etransfer_said_open on app.etransfer_said (booking_id) where status = 'waiting';
create index etransfer_said_booking on app.etransfer_said (booking_id, at);
create index etransfer_said_decided_by on app.etransfer_said (decided_by);
-- the management fee each owner knows of, for the properties without a signed fee
create table app.owner_fee_known (
  owner_id uuid primary key references app.owner (id) on delete cascade,
  pct      numeric,
  next_pct numeric,
  next_at  timestamptz
);
-- a fee that changes on a day. No owner: the one fee of every owner
create table app.owner_fee_plan (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid references app.owner (id) on delete cascade,
  pct          numeric not null check (pct between 0 and 100),
  reason       text not null check (length(reason) between 5 and 300),
  starts_on    date not null,
  made_by      uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  applied_at   timestamptz,
  cancelled_at timestamptz
);
create unique index owner_fee_plan_open on app.owner_fee_plan (coalesce(owner_id, '00000000-0000-0000-0000-000000000000')) where applied_at is null and cancelled_at is null;
create index owner_fee_plan_owner on app.owner_fee_plan (owner_id);
create index owner_fee_plan_made_by on app.owner_fee_plan (made_by);
do $$ declare t text; begin
  foreach t in array array['notice_once', 'etransfer_said', 'owner_fee_known', 'owner_fee_plan'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
    execute format('grant select on app.%I to service_role', t);
  end loop;
end $$;

-- ---- settings and the alert rule
insert into app.setting (key, value, label, is_public) values
  ('untaken_alert_minutes', '30', 'Minutes until the alert comes again while nobody took a request or a lead; the wait doubles, four times at most (0: never)', false),
  ('hot_lead_score', '60', 'Heat from which a lead raises an alert (0: never)', false),
  ('lead_text_daily', '30', 'Most confirmation texts a day to people who left only a phone number (0: none)', false),
  ('fee_notice_days', '14', 'Days of notice suggested before a management fee changes', false),
  ('stay_again_days', '7', 'Days after check-out when a guest who said yes to our emails is asked to stay again (0: never). Follows the switch of Holiday greetings', false);
insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint) select 'lead_hot', 'A lead is hot or came back', grp, who, tier, topic, true, false, 'A lead with a high heat that nobody answered, or a person who is on the site again.' from app.alert_rule where rule = 'lead_unassigned';

-- ---- helpers
/* true the first time only */
create function app.notice_first(p_code text, p_key text, p_email text default null, p_now timestamptz default now()) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.notice_once (code, key, email, at) values (p_code, p_key, lower(p_email), p_now) on conflict do nothing;
  return found;
end $$;
/* an email that sells something: the switch of Greetings is on, our mailing address is written and the STOP list is known */
create function app.offer_mail_on() returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select enabled from app.greeting_settings), false) and app.text_stops_known() and coalesce(btrim(app.setting_text('supply_mail_address')), '') <> '' $$;
create function app.stay_own(p_booking uuid) returns text[] language sql stable security definer set search_path = app, pg_temp as $$
  select array_remove(array[c.email, c.phone, k.secondary_contact ->> 'phone'], null) from app.booking k join app.customer c on c.id = k.customer_id where k.id = p_booking $$;
/* what staff write to a person carries our own addresses and numbers only, or that person's own */
create function app.staff_words_check(p_words text, p_own text[] default '{}') returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
declare r record; v_ours text[] := array_remove(array[lower(app.setting_text('contact_email')), lower(app.setting_text('etransfer_email'))], null);
begin
  for r in select lower(m[1]) as x from regexp_matches(coalesce(p_words, ''), '([a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+)', 'gi') m loop
    continue when r.x ~ '@([a-z0-9-]+\.)*boook\.ca$' or r.x ~ '\.(png|jpe?g|webp|gif|svg|pdf|heic)$' or r.x = any (v_ours) or r.x = any (select lower(o) from unnest(p_own) o);
    raise exception 'Leave out the address %. Use a BOOOK address.', r.x using errcode = 'P0001';
  end loop;
  -- a number counts when it is written as a phone number; a serial, order or tracking number is not
  -- while our own line is not in Settings nobody can tell which number is ours
  if coalesce(btrim(app.setting_text('phone_e164')), '') = '' then return; end if;
  for r in select right(regexp_replace(m[1], '\D', '', 'g'), 10) as x, m[1] as said from regexp_matches(coalesce(p_words, ''), '(?:^|[^0-9A-Za-z-])((?:\+?1[ .-]?)?(?:\([2-9]\d{2}\) ?|[2-9]\d{2}[ .-])[2-9]\d{2}[ .-]\d{4})(?![0-9A-Za-z-])', 'g') m loop
    continue when r.x = right(regexp_replace(coalesce(app.setting_text('phone_e164'), ''), '\D', '', 'g'), 10) or r.x = any (select right(regexp_replace(o, '\D', '', 'g'), 10) from unnest(p_own) o);
    raise exception 'Leave out the phone number %. Guests and owners reach us on our own line.', btrim(r.said) using errcode = 'P0001';
  end loop;
end $$;
select pg_temp.patch_fn('app.d_offer_send(jsonb)'::regprocedure, $o$  perform app.need_role('guest_support', 'sales');
$o$, $n$  perform app.need_role('guest_support', 'sales');
  perform app.staff_words_check(p ->> 'message', app.stay_own((p ->> 'id')::uuid));
$n$);
select pg_temp.patch_fn('app.d_booking_status(jsonb)'::regprocedure, $o$  perform app.need_role('guest_support', 'sales');
$o$, $n$  perform app.need_role('guest_support', 'sales');
  perform app.staff_words_check(v_reply, app.stay_own((p ->> 'id')::uuid));
$n$);

-- ---- an email from the page of a stay goes the same way as one from a lead: the id says 'stay:<id>'
select pg_temp.patch_fn('app.lead_email_to(uuid, text)'::regprocedure, $o$  select email into v from app.lead$o$, $n$  if p_id like 'stay:%' then
    select c.email into v from app.booking k join app.customer c on c.id = k.customer_id where k.id = substr(p_id, 6)::uuid and c.deleted_at is null;
    if not found then raise exception 'That stay was not found.' using errcode = 'P0001'; end if;
    return v;
  end if;
  select email into v from app.lead$n$);
select pg_temp.patch_fn('app.lead_email_done(uuid, text, text, text)'::regprocedure, $o$begin
  insert into$o$, $n$begin
  if p_id like 'stay:%' then
    insert into app.booking_note (booking_id, body, author, via) values (substr(p_id, 6)::uuid, left('Emailed the guest: ' || p_subject || E'\n\n' || p_body, 2000), p_staff, 'portal');
    perform app.activity_add('emailed', 'booking', substr(p_id, 6), 'Emailed a guest: ' || left(p_subject, 120), '/staff/requests/' || substr(p_id, 6), p_staff);
    perform app.live_bump(array['requests']);
    return;
  end if;
  insert into$n$);
select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $o$  if v_to is null then raise exception 'This lead left no email address.'$o$, $n$  perform app.staff_words_check(v_subject || ' ' || v_body, case when v_id like 'stay:%' then app.stay_own(substr(v_id, 6)::uuid) else array_remove(array[v_to, (select l.phone from app.lead l where l.id::text = v_id)], null) end);
  if v_to is null then raise exception 'This lead left no email address.'$n$);

-- ---- an offer that is taken back
select pg_temp.patch_fn('app.d_offer_withdraw(jsonb)'::regprocedure, $o$declare o app.offer;
begin
  perform app.need_role('guest_support', 'sales');
$o$, $n$declare o app.offer; k app.booking; v_note text := left(nullif(btrim(p ->> 'note'), ''), 500);
begin
  perform app.need_role('guest_support', 'sales');
  perform app.staff_words_check(v_note, app.stay_own((p ->> 'id')::uuid));
$n$);
select pg_temp.patch_fn('app.d_offer_withdraw(jsonb)'::regprocedure, $o$  perform app.live_bump(array['requests']);$o$, $n$  select * into k from app.booking where id = o.booking_id;
  perform app.notice_add(k.customer_id, null, 'stay_offer_withdrawn', 'We took back our offer for ' || (select title from app.listing where id = k.listing_id), 'The offer for ' || k.number || ' is not open any more. Nothing was charged. If you still want to stay, open it and ask for a new offer.',
    '/offer/' || o.token, false, jsonb_strip_nulls(jsonb_build_object('note', v_note)), 'stay_offer_withdrawn:' || o.id);
  perform app.live_bump(array['requests']);$n$);

-- ---- an ID that is approved
select pg_temp.patch_fn('app.d_id_review(jsonb)'::regprocedure, $o$  perform app.live_bump(array['requests']);$o$, $n$  if v_ok then perform app.notice_add(k.customer_id, null, 'guest_id_approved', 'Your photo ID is approved', 'Thank you. Nothing more is needed for your ID on ' || k.number || '. The address and how to get in come by email before check-in.', '/account/stays/' || k.number, false, '{}', 'guest_id_approved:' || k.id); end if;
  perform app.live_bump(array['requests']);$n$);

-- ---- a stay request made from a lead
select pg_temp.patch_fn('app.d_booking_create(jsonb)'::regprocedure, $o$  r := app.capture(jsonb_build_object('form', 'stay_request', $o$, $n$  if nullif(p ->> 'lead_id', '') is not null then
    -- one lead, one request: who presses second waits here and is refused
    perform 1 from app.lead where id = (p ->> 'lead_id')::uuid for update;
    if exists (select from app.lead where id = (p ->> 'lead_id')::uuid and booking_id is not null) then
      raise exception 'This lead has a stay request already: %.', (select k.number from app.lead d join app.booking k on k.id = d.booking_id where d.id = (p ->> 'lead_id')::uuid); end if;
  end if;
  -- a request, also for a place that is booked at once: staff send the offer on the next page
  r := app.capture(jsonb_build_object('form', 'stay_request', 'how', 'request', $n$);
select pg_temp.patch_fn('app.d_booking_create(jsonb)'::regprocedure, $o$  return r;$o$, $n$  if nullif(p ->> 'lead_id', '') is not null then
    -- the lead stays the one record: the request hangs on it, and the row the form made is joined to it
    update app.lead set name = coalesce(name, nullif(btrim(p ->> 'name'), '')), email = coalesce(email, nullif(lower(btrim(p ->> 'email')), '')), phone = coalesce(phone, nullif(p ->> 'phone', '')), customer_id = coalesce(customer_id, (r ->> 'customer_id')::uuid),
      booking_id = (r ->> 'booking_id')::uuid, value_cents = nullif(r ->> 'estimate_cents', '')::integer, status = case when status in ('new', 'contacted', 'qualified') then 'quoted' else status end,
      owner_id = coalesce(owner_id, app.me()), last_contact_at = now(), updated_at = now() where id = (p ->> 'lead_id')::uuid and app.lead_seen(owner_id) and status not in ('spam', 'merged');
    if found then
      update app.lead set booking_id = null, status = 'merged', merged_into = (p ->> 'lead_id')::uuid where id = (r ->> 'lead_id')::uuid;
      perform app.lead_say((p ->> 'lead_id')::uuid, app.me(), 'Made stay request ' || (r ->> 'number') || ' from this lead.');
      update app.todo set done_at = now(), closed_note = 'A stay request was made' where ref = 'lead:' || (p ->> 'lead_id') and done_at is null;
    end if;
  end if;
  return r;$n$);
/* an address that cannot be a guest (a reserved test address, or one of our own staff) is no lead. Only the live site asks */
create function app.lead_not_real(p_lead uuid) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.lead l set status = 'spam', updated_at = now() where l.id = p_lead and l.booking_id is null and l.status = 'new' and (app._agent_demo(l.email) or exists (select from app.staff s where lower(s.email) = lower(l.email)));
  if not found then return false; end if;
  perform app.lead_say(p_lead, null, 'A test: the address is a test address or one of our own team.');
  update app.todo set done_at = now(), closed_note = 'A test' where ref = 'lead:' || p_lead and done_at is null;
  update app.alert set read_at = now() where ref = 'lead:' || p_lead and read_at is null;
  return true;
end $$;

-- ---- e-Transfers: the guest says it is sent, Finance says it did not work
create function app.etransfer_said_put(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; v_due integer; v uuid;
begin
  select b.* into k from app.offer o join app.booking b on b.id = o.booking_id where o.token = p_token and length(p_token) >= 32 and o.status = 'accepted' for update of b;
  if not found then raise exception 'Sign the agreement first, then pay.'; end if;
  v_due := app.booking_balance_cents(k.id);
  if v_due <= 0 then return jsonb_build_object('ok', true, 'paid', true); end if;
  if not app.rate_check('etsaid:' || k.id, 5, '1 day') then raise exception 'We have your note. Your receipt comes by email when the money is in.'; end if;
  insert into app.etransfer_said (booking_id, amount_cents) values (k.id, v_due) on conflict do nothing returning id into v;
  if v is not null then
    perform app.todo_open('etransfer_said', 'Look for an e-Transfer of ' || app.money(v_due) || ' for ' || k.number, 'The guest says they sent it. Record it on the stay when the money is in, or tell the guest it did not work.', 'finance', '/staff/requests/' || k.id, 'etsaid:' || v, 1, (now() at time zone 'America/Toronto')::date);
    perform app.activity_add('said', 'booking', k.id::text, k.number || ': the guest says an e-Transfer of ' || app.money(v_due) || ' is sent', '/staff/requests/' || k.id);
    perform app.live_bump(array['requests', 'todos', 'money']);
  end if;
  return jsonb_build_object('ok', true, 'paid', false);
end $$;
create function app.d_etransfer_declined(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; e app.etransfer_said; v_reason text := left(nullif(btrim(p ->> 'reason'), ''), 300); v_due integer; v_token text;
begin
  perform app.need_role('finance');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;
  if length(coalesce(v_reason, '')) < 5 then raise exception 'Say what went wrong. The guest reads it.'; end if;
  perform app.staff_words_check(v_reason, app.stay_own(k.id));
  v_due := app.booking_balance_cents(k.id);
  if v_due <= 0 then raise exception 'Nothing is open on this stay, so there is no e-Transfer to send again.'; end if;
  if app.stay_shut(k) is not null then raise exception '% Move the stay first.', app.stay_shut(k); end if;
  -- the money may be here: a guest told to send it again would pay twice. The stay's number, the guest's name, or the amount when no number is named
  if exists (select from app.bank_receipt b cross join lateral app._bank_candidates(b) c where b.status = 'new' and c.item = 'stay:' || k.id and (c.by_number or c.name_full or c.fits and cardinality(app._mail_numbers(b.memo)) = 0)) then
    raise exception 'An e-Transfer that may be for this stay waits on Payments. Settle that one first, so the guest does not pay twice.'; end if;
  select token into v_token from app.offer where booking_id = k.id and status = 'accepted' order by accepted_at desc nulls last limit 1;
  if v_token is null then raise exception 'This stay has no page to pay on. Write to the guest from this page.'; end if;
  if not app.rate_check('etno:' || k.id, 1, '10 minutes') then raise exception 'The guest was just told. Wait ten minutes before you tell them again.'; end if;
  update app.etransfer_said set status = 'declined', reason = v_reason, decided_at = now(), decided_by = app.me() where booking_id = k.id and status = 'waiting' returning * into e;
  update app.todo set done_at = now(), closed_note = 'The guest was told it did not work' where ref = 'etsaid:' || e.id and done_at is null;
  perform app.notice_add(k.customer_id, null, 'payment_etransfer_declined', 'Your e-Transfer for ' || k.number || ' did not work', 'We could not take the e-Transfer, so ' || app.money(v_due) || ' is still open. Look at what went wrong, then send it again with the steps on your payment page.',
    '/offer/' || v_token || '?pay=etransfer', true, jsonb_build_object('reason', v_reason, 'facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Left to pay', app.money(v_due)))), 'payment_etransfer_declined:' || k.id || ':' || extract(epoch from now())::bigint);
  perform app.activity_add('declined', 'booking', k.id::text, 'e-Transfer on ' || k.number || ' did not work: the guest was told', '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests', 'todos', 'money']);
  return jsonb_build_object('ok', true);
end $$;
-- the guest who said it is sent gets no reminder to pay while Finance looks
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$  for k in select b.* from app.booking b where b.status = 'accepted' and b.paid_at is null and b.signed_at is not null
$o$, $n$  for k in select b.* from app.booking b where b.status = 'accepted' and b.paid_at is null and b.signed_at is not null and not exists (select from app.etransfer_said e where e.booking_id = b.id and e.status = 'waiting' and e.at > now() - interval '3 days')
$n$);
select pg_temp.patch_fn('app.offer_view(text)'::regprocedure, $o$'payments_enabled', $o$, $n$'etransfer_said_at', (select e.at from app.etransfer_said e where e.booking_id = k.id and e.status = 'waiting'), 'payments_enabled', $n$);
select pg_temp.patch_fn('app.s_stay(jsonb)'::regprocedure, $o$    'role', current_setting('app.staff_role', true))$o$, $n$    'etransfer_said', (select jsonb_build_object('amount_cents', e.amount_cents, 'at', e.at) from app.etransfer_said e where e.booking_id = k.id and e.status = 'waiting'),
    'me_name', (select name from app.staff where id = app.me()),
    'role', current_setting('app.staff_role', true))$n$);

-- ---- a link to pay what is open
-- a confirmed stay whose payment was taken back (only d_payment_fix makes a hand-typed one 'failed') owes again: the page, the link and the
-- bank emails all read this. One that staff confirmed with no payment at all still asks the guest for nothing
select pg_temp.patch_fn('app.owed_cents(app.booking)'::regprocedure, $o$app.stay_shut(k) is not null or k.status <> 'accepted' and k.paid_at is null then$o$, $n$app.stay_shut(k) is not null or k.status <> 'accepted' and k.paid_at is null
    and not exists (select from app.payment y where y.booking_id = k.id and y.provider = 'manual' and y.kind = 'stay' and y.status = 'failed') then$n$);
create function app.d_pay_link(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; v_due integer; v_token text; v_note text := left(nullif(btrim(p ->> 'note'), ''), 500);
begin
  perform app.need_role('guest_support', 'sales', 'finance');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;
  perform app.staff_words_check(v_note, app.stay_own(k.id));
  v_due := app.booking_balance_cents(k.id);
  if v_due <= 0 then raise exception 'Nothing is open on this stay.'; end if;
  if app.stay_shut(k) is not null then raise exception '% Move the stay first.', app.stay_shut(k); end if;
  select token into v_token from app.offer where booking_id = k.id and status = 'accepted' order by accepted_at desc nulls last limit 1;
  if v_token is null then raise exception 'This stay has no page to pay on. Send an offer first.'; end if;
  if not app.rate_check('paylink:' || k.id, 3, '1 day') then raise exception 'The guest got this link three times today. Call them.'; end if;
  perform app.notice_add(k.customer_id, null, 'stay_payment_link', app.money(v_due) || ' to pay for your stay ' || k.number, 'Here is the link to pay for ' || (select title from app.listing where id = k.listing_id) || '. It always shows the amount that is open.', '/offer/' || v_token, false,
    jsonb_strip_nulls(jsonb_build_object('note', v_note, 'facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Left to pay', app.money(v_due))))), 'stay_payment_link:' || k.id || ':' || floor(extract(epoch from now()) / 120));
  perform app.activity_add('sent', 'booking', k.id::text, 'Link to pay ' || app.money(v_due) || ' sent for ' || k.number, '/staff/requests/' || k.id, app.me());
  return jsonb_build_object('ok', true);
end $$;

-- the receipt says how the money came in
select pg_temp.patch_fn('app.d_payment_manual(jsonb)'::regprocedure, $o$'amount', app.money(v_amount));$o$, $n$'amount', app.money(v_amount), 'method', y.method);$n$);

-- the same money is not written down twice, and not more than is open, unless the person says so
select pg_temp.patch_fn('app.d_payment_manual(jsonb)'::regprocedure, $o$  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, note, created_by, settled_at)$o$, $n$  if coalesce(p ->> 'anyway', '') not in ('true', 'on') then
    if p ->> 'method' = 'etransfer' and exists (select from app.bank_receipt b join app.payment z on z.id::text = b.payment_ref where b.status = 'recorded' and z.booking_id = k.id and z.status = 'succeeded' and v_amount in (b.amount_cents, z.amount_cents)) then
      raise exception 'An e-Transfer of % is on this stay already, from its bank email. If this is another one, tick "Record it anyway".', app.money(v_amount); end if;
    if k.signed_at is not null and k.source <> 'owner' and coalesce(p ->> 'kind', '') <> 'extra' and v_amount > app.booking_balance_cents(k.id) then
      raise exception 'Only % is open on this stay. If the guest paid more, tick "Record it anyway".', app.money(app.booking_balance_cents(k.id)); end if;
  end if;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, note, created_by, settled_at)$n$);

-- ---- a payment typed on the wrong stay, or with a wrong amount
/* Takes a hand-typed payment back, and puts it on another stay when one is named. No money moves: only what the books and the stays say */
create function app.d_payment_fix(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare y app.payment; k app.booking; t app.booking; n app.payment; v_reason text := left(nullif(btrim(p ->> 'reason'), ''), 300); v_to text := upper(nullif(btrim(p ->> 'to'), '')); v_ref text; v_left integer; v_other uuid; r jsonb := '{}'; j app.journal;
begin
  perform app.need_role('finance');
  if length(coalesce(v_reason, '')) < 5 then raise exception 'Say why it is put right.'; end if;
  if v_to is not null then select id into v_other from app.booking where number = v_to; if v_other is null then raise exception 'There is no stay %.', v_to; end if; end if;
  perform 1 from app.booking where id in ((select booking_id from app.payment where id = (p ->> 'payment_id')::uuid), v_other) order by id for update;
  select * into y from app.payment where id = (p ->> 'payment_id')::uuid and booking_id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That payment was not found.'; end if;
  select * into k from app.booking where id = y.booking_id;
  if y.provider <> 'manual' or y.kind not in ('stay', 'extra') or y.status <> 'succeeded' or y.claim_id is not null then raise exception 'Only a payment that a person recorded on the stay is put right here. A card payment is refunded.'; end if;
  if k.status not in ('accepted', 'confirmed', 'checked_in', 'checked_out') then raise exception 'This stay is closed. Ask an Admin to put it right in Accounting.'; end if;
  if exists (select from app.payment where booking_id = k.id and kind = 'refund' and status = 'pending') or exists (select from app.refund_ask where booking_id = k.id and status = 'waiting') then raise exception 'A refund on this stay is still open. Finish that first.'; end if;
  -- what is paid for the stay itself: a damage claim or an extra that was paid does not count for it
  v_left := app.stay_paid_cents(k.id) - case y.kind when 'stay' then y.amount_cents else 0 end;
  if v_left < 0 or app.booking_paid_cents(k.id) < y.amount_cents then raise exception 'Part of this money was refunded, so it cannot be taken back.'; end if;
  if v_other is not null then
    if v_other = k.id then raise exception 'That is the same stay.'; end if;
    select * into t from app.booking where id = v_other;
    if t.status not in ('accepted', 'confirmed', 'checked_in', 'checked_out') then raise exception 'Money can be recorded on a stay that is accepted or later.'; end if;
    if y.amount_cents > app.booking_balance_cents(t.id) then raise exception 'Only % is open on %.', app.money(app.booking_balance_cents(t.id)), t.number; end if;
  end if;
  v_ref := y.provider_ref;
  update app.payment set status = 'failed', provider_ref = null, note = left('Taken back: ' || v_reason || coalesce('. ' || note, ''), 500) where id = y.id;
  if y.kind = 'stay' and v_left < coalesce(k.total_cents, k.estimate_cents) then
    update app.booking set paid_at = null where id = k.id;
    -- the balance is open from now: the reminders count from today, as after a new price
    update app.offer set accepted_at = now() where id = (select o.id from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by o.accepted_at desc nulls last limit 1);
  end if;
  -- the books: what was posted is turned round today, in the open month
  select * into j from app.journal where source_key in ('pay:' || y.id, 'charge:' || y.id);
  if j.id is not null then
    perform app.ledger_post('payback:' || y.id, 'reversal', (now() at time zone 'America/Toronto')::date, j.ref, 'Payment put right on ' || k.number || ': ' || v_reason,
      (select jsonb_agg(jsonb_build_object('a', l.account_code, 'party', l.party_id, 'cents', l.credit_cents - l.debit_cents)) from app.journal_line l where l.journal_id = j.id), app.me());
  end if;
  if t.id is not null then
    insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, note, created_by, settled_at) values (t.id, 'stay', y.method, y.amount_cents, 'succeeded', 'manual', v_ref, left('Moved from ' || k.number || ': ' || v_reason, 500), app.me(), coalesce(y.settled_at, now())) returning * into n;
    update app.bank_receipt set payment_ref = n.id::text, item = 'stay:' || t.id, payer_of = app._bank_name((select c.name from app.customer c where c.id = t.customer_id)) where payment_ref = y.id::text;
    r := app.booking_settle(t.id) || jsonb_build_object('payment_id', n.id, 'amount', app.money(n.amount_cents), 'method', n.method, 'moved', true);
  else
    -- the e-Transfer behind it stays closed: a person records it where it belongs
    update app.bank_receipt set status = 'ignored', payment_ref = null, note = left('Taken back: ' || v_reason, 500) where payment_ref = y.id::text;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'payment.put_right', y.id::text, jsonb_build_object('amount_cents', y.amount_cents, 'stay', k.number, 'to', t.number, 'reason', v_reason));
  perform app.activity_add('changed', 'booking', k.id::text, app.money(y.amount_cents) || ' taken back on ' || k.number || coalesce(', recorded on ' || t.number, '') || ': ' || v_reason, '/staff/requests/' || k.id, app.me());
  perform app.notice_add(k.customer_id, null, 'payment_corrected', 'We put a payment right on your stay ' || k.number, 'A payment of ' || app.money(y.amount_cents) || ' was written on your stay by mistake, so we took it off. No money was taken from you.' || case when app.booking_balance_cents(k.id) > 0 then ' Your stay now has ' || app.money(app.booking_balance_cents(k.id)) || ' left to pay.' else '' end,
    '/account/stays/' || k.number, false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Received', app.money(v_left)))), 'payment_corrected:' || y.id);
  perform app.live_bump(array['requests', 'money', 'calendar']);
  return r;
end $$;

-- ---- an email that did not arrive
/* One To do for the person the address belongs to, where staff can put it right. p_what: bounce, complaint or failed */
create function app.mail_lost(p_address text, p_what text) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v_a text := lower(btrim(p_address)); v_who text; v_url text; v_role text := 'guest_support';
begin
  if exists (select from app.staff where lower(email) = v_a) then return false; end if;
  select 'the guest of ' || k.number, '/staff/requests/' || k.id into v_who, v_url from app.booking k join app.customer c on c.id = k.customer_id where c.email = v_a and k.status in ('requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out') order by k.placed_at desc limit 1;
  if v_who is null then select 'an owner', '/staff/owners/' || o.id into v_who, v_url from app.owner o join app.customer c on c.id = o.customer_id where c.email = v_a and o.status <> 'ended' limit 1; end if;
  if v_who is null then select 'a partner', '/staff/partners' into v_who, v_url from app.partner where lower(email) = v_a and status = 'active' limit 1; end if;
  if v_who is null then select 'a lead', '/staff/leads/' || l.id, 'sales' into v_who, v_url, v_role from app.lead l where lower(l.email) = v_a and l.status in ('new', 'contacted', 'qualified', 'quoted') order by l.created_at desc limit 1; end if;
  if v_who is null then return false; end if;
  return app.todo_open('email_lost', case p_what when 'complaint' then 'Our emails are marked as spam by ' else 'An email did not reach ' end || v_who, case p_what when 'bounce' then 'The address does not exist or is full. Call them and ask for the right one: they get no offer, receipt or check-in email now.'
    when 'complaint' then 'We send nothing more to this address. Call them when something is open.' else 'It could not be sent. Call them, then look at Admin, Email.' end,
    coalesce(v_role, 'guest_support'), v_url, 'maillost:' || md5(v_a) || ':' || case p_what when 'failed' then (now() at time zone 'America/Toronto')::date::text else p_what end, 1, (now() at time zone 'America/Toronto')::date) is not null;
end $$;
/* Amazon tells every business on the server about every email: only one that this site sent counts */
create function app.mail_event(p_address text, p_kind text) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v_mail app.notification_outbox;
begin
  select * into v_mail from app.notification_outbox where lower(btrim(to_address)) = lower(btrim(p_address)) and status = 'sent' and coalesce(sent_at, created_at) > now() - interval '30 days' order by coalesce(sent_at, created_at) desc limit 1;
  if v_mail.id is null then return false; end if;
  perform app.email_suppress(p_address, p_kind);
  perform app.mail_lost(p_address, p_kind);
  return true;
end $$;

-- ---- hosts: the management fee
/* what an owner pays for a property without a signed fee; null when every property has one */
create function app.owner_fee_open(p_owner uuid) returns numeric language sql stable security definer set search_path = app, pg_temp as $$
  select app.owner_fee_pct(p_owner, l.id) from app.listing l where l.owner_id = p_owner and l.status = 'live'
     and not exists (select from app.party_agreement a where a.owner_id = p_owner and a.status = 'signed' and (a.listing_id = l.id or a.listing_id is null)) order by l.created_at, l.id limit 1 $$;
insert into app.owner_fee_known (owner_id, pct) select id, app.owner_fee_open(id) from app.owner;
/* the fee before a planned change, for each owner it changed: a stay that ended before that day keeps it, whenever its statement is made */
create table app.owner_fee_was (
  plan_id  uuid not null references app.owner_fee_plan (id) on delete cascade,
  owner_id uuid not null references app.owner (id) on delete cascade,
  until    date not null,
  pct      numeric not null,
  primary key (plan_id, owner_id)
);
create index owner_fee_was_owner on app.owner_fee_was (owner_id, until);
alter table app.owner_fee_was enable row level security;
revoke all on app.owner_fee_was from public, anon, authenticated;
grant select on app.owner_fee_was to service_role;
/* the fee for a stay that ends on this day. A signed agreement comes first, then the plan that starts by then, then what it was */
create function app.owner_fee_at(p_owner uuid, p_listing uuid, p_day date) returns numeric language sql stable security definer set search_path = app, pg_temp as $$
  select case when exists (select from app.party_agreement a where a.owner_id = p_owner and a.status = 'signed' and a.fee_pct is not null and (a.listing_id = p_listing or a.listing_id is null)) then app.owner_fee_pct(p_owner, p_listing) else coalesce(
    (select w.pct from app.owner_fee_was w where w.owner_id = p_owner and w.until > p_day order by w.until limit 1),
    (select f.pct from app.owner_fee_plan f where f.applied_at is null and f.cancelled_at is null and f.starts_on <= p_day and (f.owner_id = p_owner or f.owner_id is null and (select o.fee_pct is null from app.owner o where o.id = p_owner)) order by f.owner_id nulls last limit 1),
    app.owner_fee_pct(p_owner, p_listing)) end $$;
/* the day that counts: check-out, or the day it was cancelled, as on the statement */
create function app.stay_fee_day(k app.booking) returns date language sql stable security definer set search_path = app, pg_temp as $$
  select case when k.status = 'cancelled' and k.cancelled_at is not null then (k.cancelled_at at time zone 'America/Toronto')::date else k.check_out end $$;
select pg_temp.patch_fn('app.stay_split(uuid)'::regprocedure, 'app.owner_fee_pct(l.owner_id, l.id)', 'app.owner_fee_at(l.owner_id, l.id, app.stay_fee_day(k))');
select pg_temp.patch_fn('app.ledger_charge_parts(uuid)'::regprocedure, 'app.owner_fee_pct(l.owner_id, l.id)', 'app.owner_fee_at(l.owner_id, l.id, app.stay_fee_day(k))');
create function app.owner_fee_say(p_owner uuid, p_pct numeric, p_was numeric, p_from date, p_stays boolean, p_once text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.owner; v_day text := to_char(p_from, 'FMMonth FMDD, YYYY'); v_new text := trim_scale(p_pct) || '%'; v_was text := trim_scale(p_was) || '%';
begin
  select * into o from app.owner where id = p_owner;
  perform app.notice_add(o.customer_id, null, 'owner_terms_fee', case when p_stays then 'Your management fee stays ' || v_was else 'Your management fee changes to ' || v_new end,
    case when p_stays then 'The change we wrote about for ' || v_day || ' is off. Nothing changes for you.'
      else 'From ' || v_day || ', our management fee is ' || v_new || ' of the nightly revenue. It was ' || v_was || '. A property with a signed agreement keeps the fee in that agreement. Reply to this email with any question.' end,
    '/owner', false, case when p_stays then '{}' else jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('From', v_day), jsonb_build_array('New fee', v_new), jsonb_build_array('Fee before', v_was))) end, p_once);
end $$;
create function app.d_owner_fee_plan(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_owner uuid := nullif(p ->> 'owner_id', '')::uuid; v_pct numeric; v_from date; v_reason text := left(nullif(btrim(p ->> 'reason'), ''), 300); v uuid;
begin
  perform app.need_role('admin');
  begin v_pct := nullif(p ->> 'pct', '')::numeric; v_from := nullif(p ->> 'from', '')::date; exception when others then raise exception 'Check the fee and the day.'; end;
  if v_pct is null or v_pct < 0 or v_pct > 100 then raise exception 'The fee is a percent from 0 to 100.'; end if;
  if v_from is null or v_from <= (now() at time zone 'America/Toronto')::date or v_from > (now() at time zone 'America/Toronto')::date + 365 then raise exception 'Pick a day after today, within a year.'; end if;
  if length(coalesce(v_reason, '')) < 5 then raise exception 'Give the reason. Staff read it, the owner does not.'; end if;
  if v_owner is not null and not exists (select from app.owner where id = v_owner) then raise exception 'That owner was not found.'; end if;
  if exists (select from app.owner_fee_plan where owner_id is not distinct from v_owner and applied_at is null and cancelled_at is null) then raise exception 'A change is already planned. Take it back first.'; end if;
  insert into app.owner_fee_plan (owner_id, pct, reason, starts_on, made_by) values (v_owner, v_pct, v_reason, v_from, app.me()) returning id into v;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'fee.planned', v::text, jsonb_build_object('owner', v_owner, 'pct', v_pct, 'from', v_from));
  return jsonb_build_object('id', v);
end $$;
create function app.d_owner_fee_plan_cancel(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare f app.owner_fee_plan; r record;
begin
  perform app.need_role('admin');
  update app.owner_fee_plan set cancelled_at = now() where id = (p ->> 'id')::uuid and applied_at is null and cancelled_at is null returning * into f;
  if f.id is null then raise exception 'That change already started or was taken back.'; end if;
  for r in select o.owner_id from app.owner_fee_known o join app.notice_once z on z.code = 'owner_fee_plan' and z.key = f.id || ':' || o.owner_id where o.pct is not null loop
    perform app.owner_fee_say(r.owner_id, f.pct, (select pct from app.owner_fee_known where owner_id = r.owner_id), f.starts_on, true, 'owner_fee_off:' || f.id || ':' || r.owner_id);
  end loop;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'fee.plan_cancelled', f.id::text, '{}');
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.s_owner(jsonb)'::regprocedure, $o$'lead_id', o.lead_id,$o$, $n$'lead_id', o.lead_id,
    'fee_plans', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'pct', f.pct, 'starts_on', f.starts_on, 'reason', f.reason)), '[]'::jsonb) from app.owner_fee_plan f where f.owner_id = o.id and f.applied_at is null and f.cancelled_at is null), 'fee_notice_days', app.setting_int('fee_notice_days'),$n$);
create function app.s_owner_fee_plans(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('notice_days', app.setting_int('fee_notice_days'), 'plans', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'owner_id', f.owner_id, 'who', coalesce((select c.name from app.owner o join app.customer c on c.id = o.customer_id where o.id = f.owner_id), 'Every owner without a fee of their own'),
      'pct', f.pct, 'starts_on', f.starts_on, 'reason', f.reason) order by f.starts_on, f.id) from app.owner_fee_plan f where f.applied_at is null and f.cancelled_at is null and (nullif(p ->> 'owner_id', '') is null or f.owner_id = (p ->> 'owner_id')::uuid)), '[]'::jsonb)) $$;

-- ---- hosts: a terms notice with the day it starts
select pg_temp.patch_fn('app.d_terms_publish(jsonb)'::regprocedure, $o$declare v integer;
begin$o$, $n$declare v integer; v_from date;
begin
  begin v_from := nullif(btrim(p ->> 'starts_on'), '')::date; exception when others then raise exception 'Check the day it starts.'; end;
  if v_from is not null and (v_from < (now() at time zone 'America/Toronto')::date or v_from > (now() at time zone 'America/Toronto')::date + 365) then raise exception 'Pick a day from today, within a year.'; end if;$n$);
select pg_temp.patch_fn('app.d_terms_publish(jsonb)'::regprocedure, $o$title, summary, url, published_by) values ($o$, $n$title, summary, url, starts_on, mail_hosts, published_by) values ($n$);
select pg_temp.patch_fn('app.d_terms_publish(jsonb)'::regprocedure, $o$'/terms'), app.me())$o$, $n$'/terms'), v_from, coalesce(nullif(p ->> 'audience', ''), 'all') in ('all', 'owner', 'partner'), app.me())$n$);

-- ---- leads that went quiet: staff read the list first, then send
/* did this person come back after our last contact: an email, a text, a call, the chat or another form */
create function app.lead_came_back(l app.lead) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  with me as (select lower(l.email) as email, nullif(right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10), '') as phone)
  select exists (select 1 from app.inbound_mail m where lower(m.from_address) = me.email and m.received_at > l.last_contact_at)
      or exists (select 1 from app.phone_thread t where right(t.phone, 10) = me.phone and (exists (select 1 from app.phone_message m where m.thread_id = t.id and m.direction = 'in' and m.at > l.last_contact_at)
           or exists (select 1 from app.phone_call c where c.thread_id = t.id and c.direction = 'in' and c.started_at > l.last_contact_at)))
      or exists (select 1 from app.chat_thread c join app.chat_message m on m.thread_id = c.id and m.author in ('guest', 'visitor') and m.created_at > l.last_contact_at where lower(c.email) = me.email)
      or exists (select 1 from app.lead o where o.id <> l.id and o.created_at > l.last_contact_at and (lower(o.email) = me.email or right(regexp_replace(coalesce(o.phone, ''), '\D', '', 'g'), 10) = me.phone))
    from me $$;
/* leads we contacted and who did not come back or ask for a stay since, each asked once */
create function app.lead_followups() returns table (id uuid, name text, email text, form text, last_contact_at timestamptz) language sql stable security definer set search_path = app, pg_temp as $$
  select distinct on (lower(l.email)) l.id, l.name, lower(l.email), l.form, l.last_contact_at from app.lead l
   where l.status in ('contacted', 'qualified', 'quoted') and l.email is not null and l.merged_into is null and l.booking_id is null and l.last_contact_at between now() - interval '30 days' and now() - interval '2 days'
     and app.email_may_send(l.email, 'marketing') and coalesce((select c.status from app.contact_consent c where lower(c.email) = lower(l.email) and c.channel = 'email' order by c.at desc, c.id desc limit 1), 'granted') <> 'withdrawn'
     and not exists (select 1 from app.notice_once o where o.code = 'lead_follow_up' and (o.key = l.id::text or (o.email = lower(l.email) and o.at > now() - interval '60 days')))
     and not exists (select 1 from app.booking k join app.customer c on c.id = k.customer_id where c.email = lower(l.email) and k.placed_at > l.created_at)
     and not app.lead_came_back(l)
   order by lower(l.email), l.last_contact_at desc $$;
create function app.s_lead_followups(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('sales', 'guest_support');
  return jsonb_build_object('ready', coalesce(btrim(app.setting_text('supply_mail_address')), '') <> '', 'people', (select coalesce(jsonb_agg(to_jsonb(x) - 'email' order by x.last_contact_at), '[]'::jsonb) from (select f.* from app.lead_followups() f join app.lead l on l.id = f.id where app.lead_seen(l.owner_id) order by f.last_contact_at limit 50) x));
end $$;
create function app.d_lead_followup_send(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; v_n jsonb := '[]'; v_ids uuid[]; v_address text := btrim(coalesce(app.setting_text('supply_mail_address'), ''));
begin
  perform app.need_role('sales', 'guest_support');
  if v_address = '' then raise exception 'Our mailing address is not in Settings yet. The law asks for it in this email.'; end if;
  begin v_ids := string_to_array(nullif(btrim(coalesce(p ->> 'ids', '')), ''), ',')::uuid[]; exception when others then raise exception 'Choose who to write to.'; end;
  if coalesce(cardinality(v_ids), 0) not between 1 and 50 then raise exception 'Choose 1 to 50 people.'; end if;
  for r in select f.* from app.lead_followups() f join app.lead l on l.id = f.id where f.id = any (v_ids) and app.lead_seen(l.owner_id) loop
    continue when not app.notice_first('lead_follow_up', r.id::text, r.email);
    perform app.lead_say(r.id, app.me(), 'We asked by email if they still need help.');
    update app.lead set last_contact_at = now(), updated_at = now() where id = r.id;
    v_n := v_n || jsonb_build_object('to', r.email, 'id', r.id, 'form', r.form, 'address', v_address);
  end loop;
  return jsonb_build_object('ok', true, 'sent', v_n);
end $$;

-- ---- every minute: what is about now
-- one row that fails is written down and stops nothing else: each section, and each row in it, stands by itself
create function app.carry_moments(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; d app.lead; v_hour integer := extract(hour from p_now at time zone 'America/Toronto'); v_day date := (p_now at time zone 'America/Toronto')::date; v_awake boolean; v_n integer; v_wait integer; v_once text; v_offers integer := 0; v_alerts integer := 0; v_texts integer := 0; v_hosts integer := 0; v_bad jsonb := '[]';
  v_cfg jsonb := coalesce(app.setting('notice_texts'), '{}'::jsonb); v_cap integer := coalesce(app.setting_int('lead_text_daily'), 0); v_hot integer := coalesce(app.setting_int('hot_lead_score'), 0);
begin
  perform pg_advisory_xact_lock(hashtextextended('app.carry_moments', 0));
  v_awake := v_hour between 8 and 20;
  -- 1. an offer ended with no answer: what to do now. Not when a newer offer is open or the guest asked again already
  begin
  if v_awake then
    for r in select o.id, o.token, k.id as booking, k.number, k.customer_id, l.title, l.slug, (app.offer_view(o.token) ->> 'can_ask_again')::boolean as again from app.offer o join app.booking k on k.id = o.booking_id join app.listing l on l.id = k.listing_id
               where o.status = 'expired' and o.expires_at between p_now - interval '1 day' and p_now and k.signed_at is null and k.status in ('requested', 'needs_info')
                 and not exists (select from app.offer n where n.booking_id = k.id and (n.status in ('sent', 'accepted') or n.status = 'expired' and n.expires_at > o.expires_at)) and not exists (select from app.todo t where t.ref = 'offeragain:' || o.id)
                 and not exists (select from app.notice n where n.once_key = 'stay_offer_ended:' || o.id) order by o.expires_at limit 50 loop
    begin
      perform app.notice_add(r.customer_id, null, 'stay_offer_ended', 'Your offer for ' || r.title || ' has ended', 'Nothing was charged. ' || case when r.again then 'Do you still want these dates? Open the offer and ask for a new one. It takes one press.' else 'These dates are not open any more. Pick other dates for the same place.' end,
        case when r.again then '/offer/' || r.token else '/book/' || r.slug end, false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', r.number))), 'stay_offer_ended:' || r.id);
      v_offers := v_offers + 1;
      exception when others then v_bad := v_bad || to_jsonb('1, one row: ' || sqlerrm); end;
    end loop;
  end if;
  exception when others then v_bad := v_bad || to_jsonb('1: ' || sqlerrm);
  end;
  -- 2. an e-Transfer the guest told us about is in: one was recorded after it, also for a part, or the stay has nothing open
  begin
  for r in update app.etransfer_said e set status = 'arrived', decided_at = p_now where e.status = 'waiting' and (app.booking_balance_cents(e.booking_id) <= 0
             or exists (select from app.payment y where y.booking_id = e.booking_id and y.kind = 'stay' and y.method = 'etransfer' and y.status = 'succeeded' and y.created_at >= e.at)) returning e.id loop
    begin
    update app.todo set done_at = p_now, closed_note = 'The e-Transfer is recorded' where ref = 'etsaid:' || r.id and done_at is null;
    exception when others then v_bad := v_bad || to_jsonb('2, one row: ' || sqlerrm); end;
  end loop;
  exception when others then v_bad := v_bad || to_jsonb('2: ' || sqlerrm);
  end;
  -- 3. a person who left only a phone number hears that we have it: one text a day for a number, no name and none of their words.
  --    Only while texts are on, the STOP list is known and the number is not on it
  begin
  if v_hour between 9 and 20 and v_cap > 0 and coalesce((v_cfg ->> 'enabled')::boolean, true) and coalesce((v_cfg ->> 'per_day')::integer, 3) > 0 and app.text_stops_known() then
    for r in select l.id, l.phone from app.lead l where l.email is null and l.phone ~ '^\+[0-9]{8,15}$' and l.source = 'phone_box' and l.status = 'new' and l.last_contact_at is null and l.created_at between p_now - interval '30 minutes' and p_now
               and not exists (select from app.text_stop s where s.phone_key = app.text_stop_key(l.phone)) and not app.only_person_writes(null, l.phone)
               and not exists (select from app.notice_once z where z.code = 'lead_text' and z.key = l.phone || ':' || v_day) order by l.created_at limit 20 loop
    begin
      exit when (select count(*) from app.notice_once z where z.code = 'lead_text' and z.key like '%:' || v_day) >= v_cap;
      continue when not app.notice_first('lead_text', r.phone || ':' || v_day, null, p_now);
      insert into app.text_outbox (to_e164, body) values (r.phone, 'We have your number, thank you. A person on our team calls or texts you back. See every place here: ' || app.site_origin() || '/book');
      perform app.lead_say(r.id, null, 'They got a text that we have their number.');
      v_texts := v_texts + 1;
      exception when others then v_bad := v_bad || to_jsonb('3, one row: ' || sqlerrm); end;
    end loop;
  end if;
  exception when others then v_bad := v_bad || to_jsonb('3: ' || sqlerrm);
  end;
  -- 4. nobody took it: the alert comes again after 30 minutes, then after twice as long each time, four times at most, in the daytime. The one before is read, so each person sees one line
  begin
  v_wait := coalesce(app.setting_int('untaken_alert_minutes'), 0);
  if v_wait > 0 and v_awake then
    for r in select 'request_waiting' as rule, 'waiting:' || k.id as ref, k.placed_at + make_interval(hours => app.setting_int('request_waiting_hours')) as since, 'Nobody took stay request ' || k.number as title, 'The guest still waits. Take it and answer.' as body, '/staff/requests/' || k.id as url
                 from app.booking k where k.status = 'requested' and k.assignee_staff_id is null and k.answered_at is null and k.source <> 'owner' and k.placed_at > p_now - interval '3 days' and not exists (select from app.offer o where o.booking_id = k.id)
             union all select 'lead_unassigned', 'lead:' || l.id, l.unassigned_alerted_at, 'Nobody took a new lead', 'A person waits for an answer. Open it and take it.', '/staff/leads/' || l.id
                 from app.lead l where l.status = 'new' and l.owner_id is null and l.last_contact_at is null and l.booking_id is null and l.source <> 'unfinished_form' and l.unassigned_alerted_at > p_now - interval '3 days' loop
    begin
      v_n := least(floor(log(2, greatest(extract(epoch from p_now - r.since) / 60 / v_wait + 1, 1)::numeric))::integer, 4);
      continue when v_n < 1 or not app.notice_first('untaken_' || r.rule, r.ref || ':' || v_n, null, p_now);
      update app.alert set read_at = p_now where code = r.rule and ref like r.ref || '%' and read_at is null;
      v_alerts := v_alerts + app.alert_raise(r.rule, r.title, r.body, r.url, r.ref || ':again' || v_n);
      exception when others then v_bad := v_bad || to_jsonb('4, one row: ' || sqlerrm); end;
    end loop;
  end if;
  exception when others then v_bad := v_bad || to_jsonb('4: ' || sqlerrm);
  end;
  -- 5. a lead that is hot and nobody answered, once; and one that is on the site again a day or more later, at most three times. One somebody holds tells that person
  begin
  if v_hot > 0 then
    for r in select l.id, l.owner_id, 'hot' as what from app.lead l where l.status = 'new' and l.last_contact_at is null and l.booking_id is null and l.created_at between p_now - interval '2 days' and p_now - interval '1 minute' and not exists (select from app.notice_once z where z.code = 'lead_hot' and z.key = l.id::text)
             union all select l.id, l.owner_id, 'back' from app.lead l where l.status in ('new', 'contacted', 'qualified', 'quoted') and l.visitor is not null and l.created_at between p_now - interval '60 days' and p_now - interval '1 day'
                 and exists (select from app.visitor_signal v where v.visitor = l.visitor and v.at between p_now - interval '10 minutes' and p_now and v.kind in ('page_view', 'dates_picked', 'contact_click')) and not exists (select from app.notice_once z where z.code = 'lead_back' and z.key = l.id || ':' || v_day)
                 and (select count(*) from app.notice_once z where z.code = 'lead_back' and z.key like l.id || ':%') < 3 loop
    begin
      select * into d from app.lead where id = r.id;
      continue when r.what = 'hot' and coalesce((app.lead_heat(d) ->> 'score')::integer, 0) < v_hot;
      v_once := case r.what when 'hot' then r.id::text else r.id || ':' || v_day end;
      continue when not app.notice_first('lead_' || r.what, v_once, null, p_now);
      if r.owner_id is null then
        v_alerts := v_alerts + app.alert_raise('lead_hot', case r.what when 'hot' then 'A hot lead waits' else 'A lead is back on the site' end, case r.what when 'hot' then 'The heat is ' || (app.lead_heat(d) ->> 'score') || '. Open it and call now.' else 'They look at the site now. A good moment to call.' end, '/staff/leads/' || r.id, 'hot:' || v_once);
      else
        insert into app.alert (staff_id, code, tier, title, body, url, grp, ref) select s.id, a.rule, a.tier, case r.what when 'hot' then 'Your lead is hot' else 'Your lead is back on the site' end, 'A good moment to call.', '/staff/leads/' || r.id, a.grp, 'hot:' || v_once
          from app.staff s, app.alert_rule a where s.id = r.owner_id and s.active and not app.is_agent(s.id) and a.rule = 'lead_hot' and a.enabled on conflict do nothing;
      end if;
      exception when others then v_bad := v_bad || to_jsonb('5, one row: ' || sqlerrm); end;
    end loop;
  end if;
  exception when others then v_bad := v_bad || to_jsonb('5: ' || sqlerrm);
  end;
  -- 6. a planned fee starts on its day. Who read about it knows
  begin
  for r in select * from app.owner_fee_plan where applied_at is null and cancelled_at is null and starts_on <= v_day order by starts_on, owner_id for update loop
    begin
    insert into app.owner_fee_was (plan_id, owner_id, until, pct) select r.id, o.id, r.starts_on, app.owner_fee_pct(o.id, null) from app.owner o where o.id = r.owner_id or r.owner_id is null and o.fee_pct is null;
    if r.owner_id is null then update app.setting set value = to_jsonb(r.pct), updated_at = p_now, updated_by = r.made_by where key = 'owner_fee_pct';
    else update app.owner set fee_pct = r.pct, fee_reason = r.reason where id = r.owner_id; end if;
    update app.owner_fee_plan set applied_at = p_now where id = r.id;
    update app.owner_fee_known o set pct = app.owner_fee_open(o.owner_id), next_pct = null, next_at = null where exists (select from app.notice_once z where z.code = 'owner_fee_plan' and z.key = r.id || ':' || o.owner_id);
    exception when others then v_bad := v_bad || to_jsonb('6, one row: ' || sqlerrm); end;
  end loop;
  exception when others then v_bad := v_bad || to_jsonb('6: ' || sqlerrm);
  end;
  -- 7. the owners of a planned fee, ten minutes after it was saved so a slip can be taken back
  begin
  for r in select f.id, f.pct, f.starts_on, o.id as owner_id, n.pct as was from app.owner_fee_plan f join app.owner o on o.status = 'active' and (f.owner_id = o.id or f.owner_id is null and o.fee_pct is null) join app.owner_fee_known n on n.owner_id = o.id
             where f.applied_at is null and f.cancelled_at is null and f.created_at <= p_now - interval '10 minutes' and n.pct is not null and n.pct <> f.pct and not exists (select from app.notice_once z where z.code = 'owner_fee_plan' and z.key = f.id || ':' || o.id) order by o.id limit 100 loop
    begin
    continue when not app.notice_first('owner_fee_plan', r.id || ':' || r.owner_id, null, p_now);
    perform app.owner_fee_say(r.owner_id, r.pct, r.was, r.starts_on, false, 'owner_fee_plan:' || r.id || ':' || r.owner_id);
    v_hosts := v_hosts + 1;
    exception when others then v_bad := v_bad || to_jsonb('7, one row: ' || sqlerrm); end;
  end loop;
  exception when others then v_bad := v_bad || to_jsonb('7: ' || sqlerrm);
  end;
  -- 8. owners and partners of a terms notice
  begin
  for r in select t.id, t.title, t.summary, t.url, t.starts_on, o.customer_id, null::uuid as partner_id, 'owner_terms_change' as code, o.id::text as who from app.terms_notice t join app.owner o on o.status = 'active' and o.created_at < t.published_at
             where t.mail_hosts and t.audience in ('all', 'owner') and t.published_at between p_now - interval '3 days' and p_now and not exists (select from app.notice n where n.once_key = 'owner_terms_change:' || t.id || ':' || o.id)
           union all select t.id, t.title, t.summary, t.url, t.starts_on, null, x.id, 'partner_terms_change', x.id::text from app.terms_notice t join app.partner x on x.status = 'active' and x.created_at < t.published_at
             where t.mail_hosts and t.audience in ('all', 'partner') and t.published_at between p_now - interval '3 days' and p_now and not exists (select from app.notice n where n.once_key = 'partner_terms_change:' || t.id || ':' || x.id) limit 100 loop
    begin
    perform app.notice_add(r.customer_id, r.partner_id, r.code, r.title, r.summary || case when r.starts_on is not null then ' This starts on ' || to_char(r.starts_on, 'FMMonth FMDD, YYYY') || '.' else '' end, r.url, false, '{}', r.code || ':' || r.id || ':' || r.who);
    v_hosts := v_hosts + 1;
    exception when others then v_bad := v_bad || to_jsonb('8, one row: ' || sqlerrm); end;
  end loop;
  exception when others then v_bad := v_bad || to_jsonb('8: ' || sqlerrm);
  end;
  return jsonb_build_object('offers', v_offers, 'alerts', v_alerts, 'texts', v_texts, 'hosts', v_hosts, 'bad', v_bad);
end $$;

-- ---- every quarter of an hour. What it returns is emailed by the site, with the link to unsubscribe
create function app.carry_rounds(p_now timestamptz default now(), p_mail boolean default true) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; v_hour integer := extract(hour from p_now at time zone 'America/Toronto'); v_day date := (p_now at time zone 'America/Toronto')::date; v_days integer := coalesce(app.setting_int('stay_again_days'), 0); v_mail jsonb := '[]'; v_lost integer := 0; v_bad jsonb := '[]';
begin
  perform pg_advisory_xact_lock(hashtextextended('app.carry_rounds', 0));
  -- 1. a fee that is not the one the owner knows, whatever changed it: told when it stood for ten minutes. A new owner, or one with a first open property, just knows it
  begin
  for r in select o.id, o.status, n.owner_id, n.pct, n.next_pct, n.next_at, app.owner_fee_open(o.id) as now_pct from app.owner o left join app.owner_fee_known n on n.owner_id = o.id loop
    begin
    if r.owner_id is null or r.pct is null or r.now_pct is null then
      insert into app.owner_fee_known (owner_id, pct) values (r.id, r.now_pct) on conflict (owner_id) do update set pct = excluded.pct, next_pct = null, next_at = null where owner_fee_known.pct is distinct from excluded.pct;
    elsif r.pct = r.now_pct then update app.owner_fee_known set next_pct = null, next_at = null where owner_id = r.id and next_at is not null;
    elsif r.next_pct is distinct from r.now_pct then update app.owner_fee_known set next_pct = r.now_pct, next_at = p_now where owner_id = r.id;
    elsif r.next_at <= p_now - interval '10 minutes' then
      if r.status = 'active' then perform app.owner_fee_say(r.id, r.now_pct, r.pct, v_day, false, 'owner_fee_now:' || r.id || ':' || extract(epoch from r.next_at)::bigint); end if;
      update app.owner_fee_known set pct = r.now_pct, next_pct = null, next_at = null where owner_id = r.id;
    end if;
    exception when others then v_bad := v_bad || to_jsonb('1, one row: ' || sqlerrm); end;
  end loop;
  exception when others then v_bad := v_bad || to_jsonb('1: ' || sqlerrm);
  end;
  -- 2. an email that could not be sent
  begin
  for r in select distinct lower(btrim(m.to_address)) as a from app.notification_outbox m where m.status = 'failed' and m.category <> 'marketing' and m.created_at between p_now - interval '2 days' and p_now and not exists (select from app.notice_once z where z.code = 'mail_failed' and z.key = lower(btrim(m.to_address)) || ':' || v_day) limit 50 loop
    begin
    continue when not app.notice_first('mail_failed', r.a || ':' || v_day, null, p_now);
    if app.mail_lost(r.a, 'failed') then v_lost := v_lost + 1; end if;
    exception when others then v_bad := v_bad || to_jsonb('2, one row: ' || sqlerrm); end;
  end loop;
  exception when others then v_bad := v_bad || to_jsonb('2: ' || sqlerrm);
  end;
  -- 3. a guest who stayed is asked to stay again, once for a stay and once in 60 days: only behind the switch of Greetings, to people who said yes, and never after a low review
  begin
  if p_mail and v_days > 0 and v_hour between 10 and 18 and app.offer_mail_on() then
    for r in select k.id, c.email, l.title, l.slug, l.status as listing from app.booking k join app.customer c on c.id = k.customer_id join app.listing l on l.id = k.listing_id
               where k.status in ('checked_out', 'completed') and k.source <> 'owner' and k.check_out between v_day - v_days - 7 and v_day - v_days
                 and not exists (select from app.notice_once z where z.code = 'stay_again' and (z.key = k.id::text or z.email = c.email and z.at > p_now - interval '60 days'))
                 and not exists (select from app.booking n where n.customer_id = c.id and n.id <> k.id and (n.placed_at > k.placed_at and n.check_out > k.check_out or n.status in ('requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in')))
                 and not exists (select from app.review v where v.booking_id = k.id and v.rating <= 3) and app.greeting_may(c.email) and app.email_may_send(c.email, 'marketing') and c.email in (select g.email from app.greeting_people() g) order by k.check_out limit 30 loop
    begin
      continue when not app.notice_first('stay_again', r.id::text, r.email, p_now);
      v_mail := v_mail || jsonb_build_object('to', r.email, 'id', r.id, 'title', r.title, 'path', case when r.listing = 'live' then '/book/' || r.slug else '/book' end, 'address', app.setting_text('supply_mail_address'));
      exception when others then v_bad := v_bad || to_jsonb('3, one row: ' || sqlerrm); end;
    end loop;
  end if;
  exception when others then v_bad := v_bad || to_jsonb('3: ' || sqlerrm);
  end;
  delete from app.notice_once where at < p_now - interval '400 days';
  return jsonb_build_object('again', v_mail, 'lost', v_lost, 'bad', v_bad);
end $$;

-- ---- who may call what
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'admin_do:terms_publish' then return app.d_terms_publish(p);$o$, $n$    when 'admin_do:terms_publish' then return app.d_terms_publish(p);
    when 'admin_read:owner_fee_plans' then return app.s_owner_fee_plans(p);
    when 'admin_do:owner_fee_plan' then return app.d_owner_fee_plan(p);
    when 'admin_do:owner_fee_plan_cancel' then return app.d_owner_fee_plan_cancel(p);
    when 'staff_read:lead_followups' then return app.s_lead_followups(p);
    when 'staff_do:lead_followup_send' then return app.d_lead_followup_send(p);
    when 'staff_do:etransfer_declined' then return app.d_etransfer_declined(p);
    when 'staff_do:pay_link' then return app.d_pay_link(p);
    when 'staff_do:payment_fix' then return app.d_payment_fix(p);$n$);
do $$
declare f regprocedure;
begin
  foreach f in array array['app.notice_first(text, text, text, timestamptz)', 'app.offer_mail_on()', 'app.stay_own(uuid)', 'app.staff_words_check(text, text[])', 'app.lead_not_real(uuid)', 'app.etransfer_said_put(text)', 'app.d_etransfer_declined(jsonb)', 'app.d_pay_link(jsonb)', 'app.d_payment_fix(jsonb)',
    'app.mail_lost(text, text)', 'app.mail_event(text, text)', 'app.owner_fee_open(uuid)', 'app.owner_fee_at(uuid, uuid, date)', 'app.stay_fee_day(app.booking)', 'app.owner_fee_say(uuid, numeric, numeric, date, boolean, text)', 'app.d_owner_fee_plan(jsonb)', 'app.d_owner_fee_plan_cancel(jsonb)', 'app.s_owner_fee_plans(jsonb)', 'app.lead_came_back(app.lead)', 'app.lead_followups()',
    'app.s_lead_followups(jsonb)', 'app.d_lead_followup_send(jsonb)', 'app.carry_moments(timestamptz)', 'app.carry_rounds(timestamptz, boolean)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
-- notices published before today are not emailed now. Last, so the pages that read the table do not wait
alter table app.terms_notice add column starts_on date, add column mail_hosts boolean not null default false;
select pg_temp.patch_fn('app.s_terms_notices(jsonb)'::regprocedure, $o$'published_at', n.published_at,$o$, $n$'published_at', n.published_at, 'starts_on', n.starts_on,$n$);
update app.schema_marker set version = 263, applied_at = now();
