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

-- R4, second part: money for owners and partners. Expenses charged to an owner, the monthly owner statement (built by
-- the tick, checked and approved by Finance before it is sent), the payout of each statement through the kit's payout
-- queue (or recorded as paid by bank transfer), referral partners with a key link portal, their agreement, referral
-- links and commissions, and the staff door for everything R4 added.
-- ported from carmacars 0007, 0039, 0281 (statements), 0546, 0547 (partner invoices), 0164, 2361, 2424 (referral
-- partners), 0058, 0059 (commission ledger), 2781, 2783, 2830 (statement rules: cancellations only for what was kept,
-- the first period, the partial-month notice); re-written for property owners.

insert into app.setting (key, value, label, is_public) values
  ('owner_statement_day',          '3',     'Day of the month when last month''s owner statements are drafted for Finance', false),
  ('owner_payout_hold_days',       '2',     'Days after Finance approves a statement before its payout is sent', false),
  ('partner_guest_pct',            '5',     'Referral partners earn this percent of the nightly revenue of a referred guest''s finished stay', true),
  ('partner_owner_bounty_cents',   '25000', 'Referral partners earn this (cents) when an owner they referred has a first property go live', true),
  ('referral_cookie_days',         '30',    'Days a referral link is remembered on the visitor''s device', true);

-- ------------------------------------------------------------------ expenses
create table app.owner_expense (
  id           uuid primary key default gen_random_uuid(),
  listing_id   uuid not null references app.listing (id) on delete restrict,
  owner_id     uuid references app.owner (id) on delete restrict,         -- empty: BOOOK's own cost
  spent_on     date not null,
  amount_cents integer not null check (amount_cents > 0),
  category     text not null check (category in ('repair', 'supplies', 'cleaning', 'utilities', 'furnishing', 'other')),
  note         text not null check (length(note) between 3 and 500),
  charge_owner boolean not null default true,
  status       text not null default 'open' check (status in ('open', 'on_statement', 'void')),
  statement_id uuid,
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  check (owner_id is not null or not charge_owner)
);
create index owner_expense_listing on app.owner_expense (listing_id, spent_on);
create index owner_expense_owner on app.owner_expense (owner_id, status);
create index owner_expense_created_by on app.owner_expense (created_by);
create index owner_expense_statement on app.owner_expense (statement_id);

-- ------------------------------------------------------------------ statements
create table app.owner_statement (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references app.owner (id) on delete restrict,
  period         date not null check (extract(day from period) = 1),
  status         text not null default 'draft' check (status in ('draft', 'sent', 'void')),
  lines          jsonb not null default '[]'::jsonb,       -- one per stay: owner-safe facts and the split
  expenses       jsonb not null default '[]'::jsonb,
  stays_cents    integer not null default 0,              -- stay revenue for the owner (base)
  fee_cents      integer not null default 0,
  damage_cents   integer not null default 0,
  expense_cents  integer not null default 0,
  carried_cents  integer not null default 0,              -- a balance the owner owed from an earlier statement (negative)
  net_cents      integer not null default 0,
  first_period   boolean not null default false,
  note           text check (length(note) <= 1000),       -- Finance's note to the owner
  built_at       timestamptz not null default now(),
  approved_by    uuid references app.staff (id) on delete set null,
  sent_at        timestamptz,
  payout_id      uuid references app.payout (id) on delete set null,
  carried_into   uuid references app.owner_statement (id) on delete set null,
  voided_by      uuid references app.staff (id) on delete set null,
  void_reason    text check (length(void_reason) <= 300),
  check (net_cents = stays_cents - fee_cents + damage_cents - expense_cents + carried_cents)
);
create unique index owner_statement_one on app.owner_statement (owner_id, period) where status <> 'void';
create index owner_statement_period on app.owner_statement (period, status);
create index owner_statement_approved_by on app.owner_statement (approved_by);
create index owner_statement_payout on app.owner_statement (payout_id);
create index owner_statement_carried_into on app.owner_statement (carried_into);
create index owner_statement_voided_by on app.owner_statement (voided_by);
alter table app.owner_expense add constraint owner_expense_statement_fk foreign key (statement_id) references app.owner_statement (id) on delete set null;

-- A sent statement never changes; Finance voids it and a new one is built.
create function app.owner_statement_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'A statement is never deleted. Void it.'; end if;
  if old.status = 'sent' and (new.lines is distinct from old.lines or new.net_cents is distinct from old.net_cents or new.expenses is distinct from old.expenses) then raise exception 'A sent statement cannot be changed. Void it and build a new one.'; end if;
  if old.status = 'void' and new.status <> 'void' then raise exception 'A void statement stays void.'; end if;
  return new;
end $$;
create trigger owner_statement_guard before update or delete on app.owner_statement for each row execute function app.owner_statement_guard();

-- Build (or rebuild) the draft for one owner and month. A stay counts once, in the month its guests checked out; a
-- cancelled one in the month it was cancelled, for what was kept. Expenses charged to the owner and not yet on a sent
-- statement come with it; a balance the owner owed on an earlier statement is carried. Nothing to show: no statement.
create function app.statement_build(p_owner uuid, p_period date) returns uuid language plpgsql security definer set search_path = app as $$
declare v_from date := date_trunc('month', p_period)::date; v_to date := (date_trunc('month', p_period) + interval '1 month')::date; s app.owner_statement; v_lines jsonb; v_exp jsonb;
  v_stays integer; v_fee integer; v_damage integer; v_expc integer; v_carry integer; v_prev app.owner_statement; v_first boolean; v_id uuid;
begin
  select * into s from app.owner_statement where owner_id = p_owner and period = v_from and status <> 'void' for update;
  if found and s.status = 'sent' then return s.id; end if;
  if found then update app.owner_expense set statement_id = null, status = 'open' where statement_id = s.id and status <> 'void'; end if;
  with st as (
    select k.*, app.stay_split(k.id) as sp from app.booking k join app.listing l on l.id = k.listing_id
    where l.owner_id = p_owner and k.source <> 'owner'
      and ((k.status in ('checked_out', 'completed') and k.check_out >= v_from and k.check_out < v_to)
        or (k.status = 'cancelled' and k.cancelled_at >= v_from and k.cancelled_at < v_to::timestamp))
      and not exists (select from app.owner_statement x, jsonb_array_elements(x.lines) e where x.owner_id = p_owner and x.status = 'sent' and x.id is distinct from s.id and e ->> 'booking_id' = k.id::text))
  select coalesce(jsonb_agg(jsonb_build_object('booking_id', st.id, 'number', st.number, 'listing', (select title from app.listing where id = st.listing_id), 'check_in', st.check_in, 'check_out', st.check_out,
           'nights', st.check_out - st.check_in, 'status', st.status, 'base_cents', (st.sp ->> 'base_cents')::integer, 'fee_pct', (st.sp ->> 'fee_pct')::numeric, 'fee_cents', (st.sp ->> 'fee_cents')::integer,
           'damage_cents', (st.sp ->> 'damage_cents')::integer, 'owner_cents', (st.sp ->> 'owner_cents')::integer) order by st.check_out), '[]'::jsonb),
         coalesce(sum((st.sp ->> 'base_cents')::integer), 0), coalesce(sum((st.sp ->> 'fee_cents')::integer), 0), coalesce(sum((st.sp ->> 'damage_cents')::integer), 0)
    into v_lines, v_stays, v_fee, v_damage
  from st where (st.sp ->> 'base_cents')::integer > 0 or (st.sp ->> 'damage_cents')::integer > 0;
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'spent_on', e.spent_on, 'listing', (select title from app.listing where id = e.listing_id), 'category', e.category, 'note', e.note, 'amount_cents', e.amount_cents) order by e.spent_on), '[]'::jsonb),
         coalesce(sum(e.amount_cents), 0) into v_exp, v_expc
  from app.owner_expense e where e.owner_id = p_owner and e.charge_owner and e.status = 'open' and e.spent_on < v_to;
  select * into v_prev from app.owner_statement where owner_id = p_owner and status = 'sent' and net_cents < 0 and carried_into is null and period < v_from order by period desc limit 1;
  v_carry := coalesce(v_prev.net_cents, 0);
  v_first := not exists (select from app.owner_statement where owner_id = p_owner and status = 'sent' and period < v_from);
  if jsonb_array_length(v_lines) = 0 and jsonb_array_length(v_exp) = 0 and v_carry = 0 then
    if s.id is not null then update app.owner_statement set status = 'void', void_reason = 'Nothing for this month any more' where id = s.id; end if;
    return null;
  end if;
  if s.id is null then
    insert into app.owner_statement (owner_id, period, lines, expenses, stays_cents, fee_cents, damage_cents, expense_cents, carried_cents, net_cents, first_period)
    values (p_owner, v_from, v_lines, v_exp, v_stays, v_fee, v_damage, v_expc, v_carry, v_stays - v_fee + v_damage - v_expc + v_carry, v_first) returning id into v_id;
  else
    update app.owner_statement set lines = v_lines, expenses = v_exp, stays_cents = v_stays, fee_cents = v_fee, damage_cents = v_damage, expense_cents = v_expc, carried_cents = v_carry,
      net_cents = v_stays - v_fee + v_damage - v_expc + v_carry, first_period = v_first, built_at = now() where id = s.id;
    v_id := s.id;
  end if;
  update app.owner_expense set statement_id = v_id where owner_id = p_owner and charge_owner and status = 'open' and spent_on < v_to;
  return v_id;
end $$;

-- The tick: on the statement day, last month's drafts for every owner, and one To do for Finance.
create function app.statements_due() returns jsonb language plpgsql security definer set search_path = app as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; v_period date := (date_trunc('month', (now() at time zone 'America/Toronto')::date) - interval '1 month')::date; o record; n integer := 0;
begin
  if extract(day from v_today) < (app.setting('owner_statement_day'))::integer then return jsonb_build_object('built', 0); end if;
  if exists (select from app.action_once where key = 'statements:' || v_period) then return jsonb_build_object('built', 0); end if;
  insert into app.action_once (key, answer) values ('statements:' || v_period, jsonb_build_object('at', now()));
  for o in select id from app.owner where status <> 'ended' loop
    if app.statement_build(o.id, v_period) is not null then n := n + 1; end if;
  end loop;
  if n > 0 then
    perform app.todo_open('statements', 'Check and send ' || n || ' owner statement(s) for ' || to_char(v_period, 'FMMonth YYYY'), 'Each statement is checked by Finance before it goes to the owner.', 'finance', '/staff/statements?period=' || v_period, 'statements:' || v_period, 1, v_today);
    perform app.alert_raise('statements_ready', 'Owner statements ready to check', n || ' statement(s) for ' || to_char(v_period, 'FMMonth YYYY') || '.', '/staff/statements?period=' || v_period, 'statements:' || v_period);
  end if;
  return jsonb_build_object('built', n, 'period', v_period);
end $$;

create function app.statement_view(p_id uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', s.id, 'owner_id', s.owner_id, 'owner', c.name, 'company', o.company, 'email', c.email, 'period', s.period, 'status', s.status, 'lines', s.lines, 'expenses', s.expenses,
    'stays_cents', s.stays_cents, 'fee_cents', s.fee_cents, 'damage_cents', s.damage_cents, 'expense_cents', s.expense_cents, 'carried_cents', s.carried_cents, 'net_cents', s.net_cents,
    'first_period', s.first_period, 'note', s.note, 'built_at', s.built_at, 'sent_at', s.sent_at, 'approved_by', (select name from app.staff where id = s.approved_by),
    'first_signed', (select min(signed_at) from app.party_agreement a where a.owner_id = s.owner_id and a.status in ('signed', 'superseded')),
    'payout', (select jsonb_build_object('id', y.id, 'status', y.status, 'amount_cents', y.amount_cents, 'sent_at', y.sent_at, 'eligible_at', y.eligible_at, 'manual', y.transfer_id like 'manual:%') from app.payout y where y.id = s.payout_id))
  from app.owner_statement s join app.owner o on o.id = s.owner_id join app.customer c on c.id = o.customer_id where s.id = p_id $$;

create function app.s_statements(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('period', coalesce(nullif(p ->> 'period', '')::date, (date_trunc('month', current_date) - interval '1 month')::date),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'owner', c.name, 'owner_id', s.owner_id, 'status', s.status, 'stays', jsonb_array_length(s.lines), 'net_cents', s.net_cents, 'built_at', s.built_at, 'sent_at', s.sent_at,
        'payout', (select status from app.payout where id = s.payout_id)) order by s.status = 'sent', c.name), '[]'::jsonb)
      from app.owner_statement s join app.owner o on o.id = s.owner_id join app.customer c on c.id = o.customer_id
      where s.period = coalesce(nullif(p ->> 'period', '')::date, (date_trunc('month', current_date) - interval '1 month')::date) and s.status <> 'void'),
    'owners', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', c.name) order by c.name), '[]'::jsonb) from app.owner o join app.customer c on c.id = o.customer_id where o.status <> 'ended')) $$;
create function app.s_statement(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$ select app.statement_view((p ->> 'id')::uuid) $$;

create function app.d_statement_build(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid;
begin
  perform app.need_role('finance');
  v := app.statement_build((p ->> 'owner_id')::uuid, (p ->> 'period')::date);
  if v is null then raise exception 'There is nothing to put on a statement for this owner and month.'; end if;
  perform app.live_bump(array['statements']);
  return jsonb_build_object('id', v);
end $$;

-- Finance checks the draft and sends it: the owner gets the notice and, when money is owed, its payout is queued.
create function app.d_statement_send(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare s app.owner_statement; o app.owner; v_pay uuid;
begin
  perform app.need_role('finance');
  select * into s from app.owner_statement where id = (p ->> 'id')::uuid for update;
  if not found or s.status <> 'draft' then raise exception 'Only a draft statement can be sent.'; end if;
  perform app.statement_build(s.owner_id, s.period);
  select * into s from app.owner_statement where id = s.id;
  if s.status <> 'draft' then raise exception 'This statement had nothing left on it and was voided.'; end if;
  select * into o from app.owner where id = s.owner_id;
  if s.net_cents > 0 then
    v_pay := app.payout_queue(jsonb_build_object('party_id', o.id, 'reference', 'statement:' || s.id, 'amount_cents', s.net_cents, 'hold', (app.setting('owner_payout_hold_days'))::text || ' days'));
  end if;
  update app.owner_statement set status = 'sent', sent_at = now(), approved_by = app.me(), note = left(nullif(trim(p ->> 'note'), ''), 1000), payout_id = v_pay where id = s.id;
  update app.owner_expense set status = 'on_statement' where statement_id = s.id and status = 'open';
  if s.carried_cents <> 0 then update app.owner_statement set carried_into = s.id where owner_id = s.owner_id and status = 'sent' and net_cents < 0 and carried_into is null and id <> s.id; end if;
  perform app.notice_add(o.customer_id, null, 'owner_statement_ready', 'Your statement for ' || to_char(s.period, 'FMMonth YYYY') || ' is ready',
    case when s.net_cents > 0 then app.money(s.net_cents) || ' is on its way to you.' when s.net_cents < 0 then 'This month the expenses were more than the stays: ' || app.money(-s.net_cents) || ' carries to your next statement.'
         else 'Nothing is owed either way this month.' end,
    '/owner/statements/' || s.id, false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Month', to_char(s.period, 'FMMonth YYYY')), jsonb_build_array('Stays', jsonb_array_length(s.lines)::text),
      jsonb_build_array('Stay revenue for you', app.money(s.stays_cents)), jsonb_build_array('Management fee', '-' || app.money(s.fee_cents)), jsonb_build_array('Expenses', '-' || app.money(s.expense_cents)),
      jsonb_build_array('Amount for you', case when s.net_cents < 0 then '-' || app.money(-s.net_cents) else app.money(s.net_cents) end)), 'note', nullif(trim(p ->> 'note'), '')), 'statement:' || s.id);
  update app.todo set done_at = now() where ref = 'statements:' || s.period and done_at is null and not exists (select from app.owner_statement where period = s.period and status = 'draft' and id <> s.id);
  perform app.activity_add('sent', 'owner', o.id::text, 'Statement for ' || to_char(s.period, 'FMMonth YYYY') || ' sent: ' || app.money(s.net_cents), '/staff/statements/' || s.id, app.me());
  perform app.live_bump(array['statements', 'payouts']);
  return jsonb_build_object('id', s.id, 'payout_id', v_pay);
end $$;

create function app.d_statement_void(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare s app.owner_statement; y app.payout;
begin
  perform app.need_role('finance');
  if length(coalesce(trim(p ->> 'reason'), '')) < 5 then raise exception 'Give the reason the statement is voided.'; end if;
  select * into s from app.owner_statement where id = (p ->> 'id')::uuid and status <> 'void' for update;
  if not found then raise exception 'That statement was not found.'; end if;
  select * into y from app.payout where id = s.payout_id;
  if y.status in ('sending', 'sent', 'reversed') then raise exception 'Its payout was sent. Put the difference on next month''s statement as an expense or a credit instead.'; end if;
  if y.id is not null then update app.payout set status = 'canceled', hold_reason = 'Statement voided' where id = y.id; end if;
  update app.owner_statement set status = 'void', voided_by = app.me(), void_reason = left(trim(p ->> 'reason'), 300) where id = s.id;
  update app.owner_expense set statement_id = null, status = 'open' where statement_id = s.id and status <> 'void';
  update app.owner_statement set carried_into = null where carried_into = s.id;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'statement.void', s.id::text, jsonb_build_object('reason', p ->> 'reason'));
  perform app.live_bump(array['statements']);
  return jsonb_build_object('id', s.id);
end $$;

create function app.d_expense_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare l app.listing; v uuid; v_cents integer := round(nullif(p ->> 'amount', '')::numeric * 100)::integer; v_charge boolean := coalesce((p ->> 'charge_owner')::boolean, true);
begin
  perform app.need_role('finance', 'operations');
  select * into l from app.listing where id = (p ->> 'listing_id')::uuid;
  if not found then raise exception 'Pick the property.'; end if;
  if v_cents is null or v_cents <= 0 then raise exception 'Type the amount.'; end if;
  if length(coalesce(trim(p ->> 'note'), '')) < 3 then raise exception 'Say what it was for. The owner reads it.'; end if;
  if coalesce(p ->> 'category', '') not in ('repair', 'supplies', 'cleaning', 'utilities', 'furnishing', 'other') then raise exception 'Pick what kind of expense it is.'; end if;
  insert into app.owner_expense (listing_id, owner_id, spent_on, amount_cents, category, note, charge_owner, created_by)
  values (l.id, l.owner_id, coalesce(nullif(p ->> 'spent_on', '')::date, current_date), v_cents, p ->> 'category', left(trim(p ->> 'note'), 500), v_charge and l.owner_id is not null, app.me()) returning id into v;
  if v_charge and l.owner_id is not null then
    perform app.notice_add((select customer_id from app.owner where id = l.owner_id), null, 'owner_expense_added', 'An expense for ' || l.title || ': ' || app.money(v_cents),
      left(trim(p ->> 'note'), 300) || '. It comes off your next statement.', '/owner/statements', false,
      jsonb_build_object('place', l.title, 'facts', jsonb_build_array(jsonb_build_array('Property', l.title), jsonb_build_array('Date', coalesce(nullif(p ->> 'spent_on', ''), current_date::text)), jsonb_build_array('Amount', app.money(v_cents)))), 'expense:' || v);
  end if;
  perform app.activity_add('added', 'listing', l.id::text, 'Expense ' || app.money(v_cents) || ' on ' || l.title, '/staff/expenses', app.me());
  perform app.live_bump(array['statements']);
  return jsonb_build_object('id', v);
end $$;
create function app.d_expense_void(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare e app.owner_expense;
begin
  perform app.need_role('finance');
  update app.owner_expense set status = 'void' where id = (p ->> 'id')::uuid and status = 'open' returning * into e;
  if not found then raise exception 'Only an expense not on a sent statement can be voided.'; end if;
  if e.statement_id is not null then perform app.statement_build(e.owner_id, (select period from app.owner_statement where id = e.statement_id)); end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'expense.void', e.id::text, jsonb_build_object('amount_cents', e.amount_cents));
  return jsonb_build_object('id', e.id);
end $$;
create function app.s_expenses(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'listing', l.title, 'owner', (select c.name from app.owner o join app.customer c on c.id = o.customer_id where o.id = e.owner_id),
        'spent_on', e.spent_on, 'amount_cents', e.amount_cents, 'category', e.category, 'note', e.note, 'charge_owner', e.charge_owner, 'status', e.status, 'by', (select name from app.staff where id = e.created_by)) order by e.created_at desc), '[]'::jsonb)
      from (select * from app.owner_expense order by created_at desc limit 200) e join app.listing l on l.id = e.listing_id),
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'owned', l.owner_id is not null) order by l.title), '[]'::jsonb) from app.listing l where not l.is_sample and l.category = 'property')) $$;

-- ------------------------------------------------------------------ referral partners
create table app.partner (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(name) between 2 and 120),
  business       text check (length(business) <= 120),
  email          text not null unique check (email = lower(email)),
  phone          text check (phone ~ '^\+[0-9]{8,15}$'),
  kind           text not null default 'agent' check (kind in ('agent', 'cleaner', 'concierge', 'host', 'other')),
  code           text not null unique check (code ~ '^[a-z0-9]{4,24}$'),
  key_hash       text not null,                                    -- the portal link's key, hashed
  status         text not null default 'active' check (status in ('active', 'paused', 'ended')),
  guest_pct      numeric(5, 2) check (guest_pct between 0 and 50),   -- empty: the setting
  owner_bounty_cents integer check (owner_bounty_cents >= 0),        -- empty: the setting
  lead_id        uuid references app.lead (id) on delete set null,
  created_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index partner_lead on app.partner (lead_id);
create index partner_created_by on app.partner (created_by);
alter table app.owner add constraint owner_partner_fk foreign key (partner_id) references app.partner (id) on delete set null;
create index owner_partner on app.owner (partner_id);
alter table app.party_agreement add constraint party_agreement_partner_fk foreign key (partner_id) references app.partner (id) on delete restrict;
alter table app.party_agreement add constraint party_agreement_partner_check check ((party_kind = 'partner') = (partner_id is not null));
alter table app.notice add constraint notice_partner_fk foreign key (partner_id) references app.partner (id) on delete cascade;
alter table app.customer add column partner_id uuid references app.partner (id) on delete set null;
alter table app.booking add column partner_id uuid references app.partner (id) on delete set null;
alter table app.lead add column partner_id uuid references app.partner (id) on delete set null;
create index customer_partner on app.customer (partner_id);
create index booking_partner on app.booking (partner_id);
create index lead_partner on app.lead (partner_id);

insert into app.agreement_template (version, title, kind, body) values ('partner-2026-11', 'Referral partner agreement', 'partner',
'This agreement is between BOOOK and {{partner_name}} (the partner).

1. Referrals. The partner shares their own link ({{link}}). A guest or a property owner who arrives through the link within {{cookie_days}} days, or who names the partner when they first contact us, is the partner''s referral.

2. What the partner earns. {{guest_pct}}% of the nightly revenue of each finished stay of a referred guest, and {{owner_bounty}} when a referred owner''s first property goes live on BOOOK. Nothing is earned on taxes, deposits or cancelled stays, and nothing on a stay the partner books for themselves.

3. Payment. Earnings are checked by our Finance team and paid to the payout account the partner sets up through their partner page.

4. Honest promotion. The partner describes BOOOK truthfully, never promises prices or dates we have not confirmed, never sends messages people did not ask for, and never uses the BOOOK name in ads that bid on our name.

5. Ending. Either side may end this agreement at any time in writing. Earnings already approved are still paid.

6. Electronic signature. Typing a full name and pressing Sign is the partner''s signature. The signed text is kept unchanged.');

create table app.partner_commission (
  id          uuid primary key default gen_random_uuid(),
  partner_id  uuid not null references app.partner (id) on delete restrict,
  kind        text not null check (kind in ('stay', 'owner')),
  booking_id  uuid unique references app.booking (id) on delete restrict,
  owner_id    uuid unique references app.owner (id) on delete restrict,
  base_cents  integer not null default 0,
  amount_cents integer not null check (amount_cents >= 0),
  status      text not null default 'earned' check (status in ('earned', 'approved', 'void')),
  decided_by  uuid references app.staff (id) on delete set null,
  decided_at  timestamptz,
  void_reason text check (length(void_reason) <= 300),
  payout_id   uuid references app.payout (id) on delete set null,
  created_at  timestamptz not null default now(),
  check ((kind = 'stay') = (booking_id is not null)), check ((kind = 'owner') = (owner_id is not null))
);
create index partner_commission_partner on app.partner_commission (partner_id, status);
create index partner_commission_decided_by on app.partner_commission (decided_by);
create index partner_commission_payout on app.partner_commission (payout_id);

-- The referral: the partner's code from the link (kept on the device) or typed in a form. First touch wins.
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, '  v_source := case v_form', '  update app.customer set partner_id = (select id from app.partner where code = lower(nullif(trim(p ->> ''ref''), '''')) and status = ''active'')
    where id = v_customer and partner_id is null and nullif(trim(p ->> ''ref''), '''') is not null and v_form <> ''partner_application'';
  v_source := case v_form');
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, '  returning id into v_lead;', '  returning id into v_lead;
  update app.lead set partner_id = (select partner_id from app.customer where id = v_customer) where id = v_lead and v_form <> ''partner_application'';');
create function app.booking_partner_set() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.partner_id is null and new.source <> 'owner' then new.partner_id := (select partner_id from app.customer where id = new.customer_id); end if;
  return new;
end $$;
create trigger booking_partner_set before insert on app.booking for each row execute function app.booking_partner_set();
-- an owner made from a referred lead keeps the partner
create function app.owner_partner_set() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.partner_id is null then new.partner_id := coalesce((select partner_id from app.lead where id = new.lead_id), (select partner_id from app.customer where id = new.customer_id)); end if;
  return new;
end $$;
create trigger owner_partner_set before insert on app.owner for each row execute function app.owner_partner_set();

-- Earned when a referred guest checks out (the nightly revenue, never taxes or deposits) and when a referred owner's
-- first property goes live.
create function app.partner_pct(p_partner uuid) returns numeric language sql stable security definer set search_path = app as $$
  select coalesce((select guest_pct from app.partner where id = p_partner), (app.setting('partner_guest_pct'))::text::numeric, 0) $$;
create function app.booking_commission() returns trigger language plpgsql security definer set search_path = app as $$
declare q jsonb; v_base integer; v_partner app.partner;
begin
  select * into v_partner from app.partner where id = new.partner_id and status = 'active';
  if not found or exists (select from app.customer c where c.id = new.customer_id and lower(c.email) = v_partner.email) then return null; end if;
  select o.quote into q from app.offer o where o.booking_id = new.id and o.status = 'accepted' order by o.accepted_at desc nulls last limit 1;
  v_base := coalesce((q ->> 'nights_cents')::integer, new.total_cents, 0);
  if v_base <= 0 then return null; end if;
  insert into app.partner_commission (partner_id, kind, booking_id, base_cents, amount_cents) values (v_partner.id, 'stay', new.id, v_base, round(v_base * app.partner_pct(v_partner.id) / 100.0)::integer)
  on conflict (booking_id) do nothing;
  if found then
    perform app.notice_add(null, v_partner.id, 'partner_commission_earned', 'You earned a referral commission', 'A guest you referred finished their stay. Our Finance team checks it and then it is paid.',
      null, false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', new.number), jsonb_build_array('Earned', app.money(round(v_base * app.partner_pct(v_partner.id) / 100.0)::integer)))), 'commission:' || new.id);
    perform app.todo_open('commission', 'Check a referral commission on ' || new.number, null, 'finance', '/staff/partners', 'commission:' || new.id, 3, current_date);
  end if;
  return null;
end $$;
create trigger booking_commission after update of status on app.booking for each row when (new.status = 'checked_out' and old.status is distinct from 'checked_out' and new.partner_id is not null) execute function app.booking_commission();
create function app.listing_owner_bounty() returns trigger language plpgsql security definer set search_path = app as $$
declare o app.owner; v_partner app.partner; v_amount integer;
begin
  select * into o from app.owner where id = new.owner_id;
  if o.partner_id is null then return null; end if;
  select * into v_partner from app.partner where id = o.partner_id and status = 'active';
  if not found then return null; end if;
  v_amount := coalesce(v_partner.owner_bounty_cents, (app.setting('partner_owner_bounty_cents'))::integer, 0);
  if v_amount <= 0 then return null; end if;
  insert into app.partner_commission (partner_id, kind, owner_id, amount_cents) values (v_partner.id, 'owner', o.id, v_amount) on conflict (owner_id) do nothing;
  if found then
    perform app.notice_add(null, v_partner.id, 'partner_commission_earned', 'You earned a referral commission', 'A property owner you referred has their first property live on BOOOK. Our Finance team checks it and then it is paid.',
      null, false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('For', 'A property owner you referred'), jsonb_build_array('Earned', app.money(v_amount)))), 'bounty:' || o.id);
    perform app.todo_open('commission', 'Check a referral commission for an owner', null, 'finance', '/staff/partners', 'bounty:' || o.id, 3, current_date);
  end if;
  return null;
end $$;
create trigger listing_owner_bounty after update of status on app.listing for each row when (new.status = 'live' and old.status is distinct from 'live' and new.owner_id is not null) execute function app.listing_owner_bounty();

-- staff make a partner (from an application lead, or typed); the portal key is shown once, in the welcome email
create function app.d_partner_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare d app.lead; v_name text := nullif(trim(p ->> 'name'), ''); v_email text := nullif(lower(trim(p ->> 'email')), ''); v_phone text := nullif(trim(p ->> 'phone'), '');
  v_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); v_code text; x app.partner;
begin
  perform app.need_role('sales');
  if nullif(p ->> 'lead_id', '') is not null then
    select * into d from app.lead where id = (p ->> 'lead_id')::uuid;
    if not found then raise exception 'That lead was not found.'; end if;
    v_name := coalesce(v_name, d.name); v_email := coalesce(v_email, d.email); v_phone := coalesce(v_phone, d.phone);
  end if;
  if v_name is null or length(v_name) < 2 then raise exception 'Type the partner''s name.'; end if;
  if v_email is null or v_email !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' then raise exception 'The partner needs an email address.'; end if;
  if exists (select from app.partner where email = v_email) then raise exception 'This email address is already a partner.'; end if;
  if coalesce(p ->> 'kind', 'agent') not in ('agent', 'cleaner', 'concierge', 'host', 'other') then raise exception 'Pick the kind of partner.'; end if;
  v_code := left(regexp_replace(lower(split_part(v_name, ' ', 1)), '[^a-z0-9]', '', 'g'), 12);
  if length(v_code) < 2 then v_code := 'partner'; end if;
  v_code := v_code || lpad((floor(random() * 10000))::integer::text, 4, '0');
  while exists (select from app.partner where code = v_code) loop v_code := left(v_code, length(v_code) - 4) || lpad((floor(random() * 10000))::integer::text, 4, '0'); end loop;
  insert into app.partner (name, business, email, phone, kind, code, key_hash, lead_id, created_by) values (v_name, coalesce(nullif(trim(p ->> 'business'), ''), d.detail ->> 'business'), v_email, v_phone,
    coalesce(p ->> 'kind', 'agent'), v_code, app.token_hash(v_key), d.id, app.me()) returning * into x;
  if d.id is not null then update app.lead set status = 'won' where id = d.id; update app.todo set done_at = now() where ref = 'lead:' || d.id and done_at is null; end if;
  perform app.party_agreement_partner(x.id, app.me());
  perform app.notice_add(null, x.id, 'partner_welcome', 'Welcome to the BOOOK referral programme', 'Your own link and your partner page are below. Sign the short agreement on your page first.',
    null, false, '{}'::jsonb, 'partner_welcome:' || x.id, true);
  perform app.activity_add('created', 'partner', x.id::text, 'Referral partner ' || v_name, '/staff/partners', app.me());
  perform app.live_bump(array['partners', 'leads']);
  return jsonb_build_object('id', x.id, 'code', x.code, 'key', v_key, 'email', x.email, 'name', x.name);
end $$;
-- a new partner page link (the old one stops working at once)
create function app.d_partner_newkey(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare x app.partner; v_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform app.need_role('sales');
  update app.partner set key_hash = app.token_hash(v_key) where id = (p ->> 'id')::uuid and status <> 'ended' returning * into x;
  if not found then raise exception 'That partner was not found.'; end if;
  insert into app.audit_log (actor, action, subject) values (app.me()::text, 'partner.newkey', x.id::text);
  return jsonb_build_object('id', x.id, 'code', x.code, 'key', v_key, 'email', x.email, 'name', x.name);
end $$;
create function app.party_agreement_partner(p_partner uuid, p_by uuid) returns uuid language plpgsql security definer set search_path = app as $$
declare x app.partner; v_doc text; v_template text; v uuid;
begin
  select * into x from app.partner where id = p_partner;
  select version into v_template from app.agreement_template where kind = 'partner' order by created_at desc limit 1;
  v_doc := app.agreement_text(v_template, jsonb_build_object('partner_name', x.name, 'link', app.site_origin() || '/r/' || x.code, 'cookie_days', app.setting_text('referral_cookie_days'),
    'guest_pct', trim(to_char(app.partner_pct(x.id), 'FM990.##')), 'owner_bounty', app.money(coalesce(x.owner_bounty_cents, (app.setting('partner_owner_bounty_cents'))::integer))));
  update app.party_agreement set status = 'void', ended_at = now(), end_reason = 'A new agreement was made' where partner_id = x.id and status = 'sent';
  insert into app.party_agreement (party_kind, partner_id, template_version, terms, document, document_sha256, sent_by)
  values ('partner', x.id, v_template, jsonb_build_object('guest_pct', app.partner_pct(x.id)), v_doc, encode(sha256(convert_to(v_doc, 'UTF8')), 'hex'), p_by) returning id into v;
  return v;
end $$;

-- The partner page: a key link, no sign-in. The key is checked against its hash on every read and write.
create function app.partner_by_key(p_id uuid, p_key text) returns app.partner language sql stable security definer set search_path = app as $$
  select * from app.partner where id = p_id and key_hash = app.token_hash(p_key) and status <> 'ended' $$;
create function app.partner_portal(p_id uuid, p_key text, p_rate_key text default null) returns jsonb language plpgsql security definer set search_path = app as $$
declare x app.partner;
begin
  if p_rate_key is not null and not app.rate_limit('partner:' || p_rate_key, 120, interval '1 hour') then raise exception 'Too many tries. Wait an hour.' using errcode = 'P0429'; end if;
  x := app.partner_by_key(p_id, p_key);
  if x.id is null then return null; end if;
  return jsonb_build_object('id', x.id, 'name', x.name, 'code', x.code, 'status', x.status, 'guest_pct', app.partner_pct(x.id),
    'owner_bounty_cents', coalesce(x.owner_bounty_cents, (app.setting('partner_owner_bounty_cents'))::integer),
    'agreement', (select jsonb_build_object('status', a.status, 'document', a.document, 'sha256', a.document_sha256, 'signed_at', a.signed_at, 'signer_name', a.signer_name) from app.party_agreement a
        where a.partner_id = x.id and a.status in ('sent', 'signed') order by a.sent_at desc limit 1),
    'referred', jsonb_build_object('leads', (select count(*) from app.lead where partner_id = x.id), 'stays', (select count(*) from app.booking where partner_id = x.id and status in ('confirmed', 'checked_in', 'checked_out', 'completed')),
        'owners', (select count(*) from app.owner where partner_id = x.id)),
    'commissions', (select coalesce(jsonb_agg(jsonb_build_object('kind', c.kind, 'amount_cents', c.amount_cents, 'status', c.status, 'at', c.created_at,
        'paid', (select status from app.payout where id = c.payout_id)) order by c.created_at desc), '[]'::jsonb) from app.partner_commission c where c.partner_id = x.id and c.status <> 'void'),
    'payouts_ready', exists (select from app.connect_account a where a.party_id = x.id and a.payouts_enabled),
    'updates', (select coalesce(jsonb_agg(jsonb_build_object('title', n.title, 'body', n.body, 'at', n.created_at) order by n.created_at desc), '[]'::jsonb) from (select * from app.notice where partner_id = x.id order by created_at desc limit 20) n));
end $$;
create function app.partner_sign(p_id uuid, p_key text, p_name text, p_agree boolean, p_sha text, p_ip_key text) returns jsonb language plpgsql security definer set search_path = app as $$
declare x app.partner := app.partner_by_key(p_id, p_key); a app.party_agreement;
begin
  if x.id is null then raise exception 'This partner link is not valid.' using errcode = '42501'; end if;
  select * into a from app.party_agreement where partner_id = x.id and status = 'sent' order by sent_at desc limit 1 for update;
  if not found then return jsonb_build_object('already', true); end if;
  if not coalesce(p_agree, false) then raise exception 'Tick that you have read and agree to the agreement.'; end if;
  if length(coalesce(trim(p_name), '')) < 2 then raise exception 'Type your full name to sign.'; end if;
  if p_sha is distinct from a.document_sha256 then raise exception 'The agreement changed while it was open. Reload the page and read it again.'; end if;
  update app.party_agreement set status = 'superseded', ended_at = now(), end_reason = 'A newer agreement was signed' where partner_id = x.id and status = 'signed';
  update app.party_agreement set status = 'signed', signer_name = left(trim(p_name), 120), signed_at = now(), ip_key = p_ip_key where id = a.id;
  perform app.activity_add('signed', 'partner', x.id::text, 'Partner signed the referral agreement: ' || x.name, '/staff/partners');
  return jsonb_build_object('already', false);
end $$;
-- The referral link: only a known, active code is kept on the device.
create function app.partner_code_ok(p_code text) returns boolean language sql stable security definer set search_path = app as $$
  select exists (select from app.partner where code = lower(p_code) and status = 'active') $$;

create function app.s_partners(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'partners', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'business', x.business, 'email', x.email, 'kind', x.kind, 'code', x.code, 'status', x.status, 'guest_pct', app.partner_pct(x.id),
        'signed', exists (select from app.party_agreement a where a.partner_id = x.id and a.status = 'signed'), 'leads', (select count(*) from app.lead where partner_id = x.id),
        'earned_cents', (select coalesce(sum(amount_cents), 0) from app.partner_commission where partner_id = x.id and status <> 'void')) order by x.created_at desc), '[]'::jsonb) from app.partner x),
    'commissions', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'partner', x.name, 'kind', c.kind, 'number', (select number from app.booking where id = c.booking_id), 'amount_cents', c.amount_cents,
        'status', c.status, 'at', c.created_at, 'signed', exists (select from app.party_agreement a where a.partner_id = x.id and a.status = 'signed'), 'payout', (select status from app.payout where id = c.payout_id)) order by c.status = 'earned' desc, c.created_at desc), '[]'::jsonb)
      from (select * from app.partner_commission order by created_at desc limit 200) c join app.partner x on x.id = c.partner_id),
    'applications', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'email', d.email, 'detail', d.detail, 'message', d.message, 'at', d.created_at, 'form', d.form) order by d.created_at desc), '[]'::jsonb)
      from app.lead d where d.form in ('partner_application', 'concierge_partner') and d.status in ('new', 'contacted', 'qualified') and app.lead_seen(d.owner_id))) $$;

create function app.d_partner_update(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare x app.partner;
begin
  perform app.need_role('admin');
  update app.partner set status = coalesce(nullif(p ->> 'status', ''), status), guest_pct = nullif(p ->> 'guest_pct', '')::numeric,
    owner_bounty_cents = round(nullif(p ->> 'owner_bounty', '')::numeric * 100)::integer where id = (p ->> 'id')::uuid returning * into x;
  if not found then raise exception 'That partner was not found.'; end if;
  if x.status not in ('active', 'paused', 'ended') then raise exception 'Pick active, paused or ended.'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'partner.update', x.id::text, p - 'id');
  return jsonb_build_object('id', x.id);
end $$;

-- Finance approves a commission (the partner's agreement must be signed) and its payout is queued, or voids it.
create function app.d_commission_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare c app.partner_commission; x app.partner; v_pay uuid;
begin
  perform app.need_role('finance');
  select * into c from app.partner_commission where id = (p ->> 'id')::uuid and status = 'earned' for update;
  if not found then raise exception 'That commission is already decided.'; end if;
  select * into x from app.partner where id = c.partner_id;
  if p ->> 'decision' = 'void' then
    if length(coalesce(trim(p ->> 'reason'), '')) < 5 then raise exception 'Give the reason. The partner reads it.'; end if;
    update app.partner_commission set status = 'void', void_reason = left(trim(p ->> 'reason'), 300), decided_by = app.me(), decided_at = now() where id = c.id;
  elsif p ->> 'decision' = 'approve' then
    if not exists (select from app.party_agreement a where a.partner_id = x.id and a.status = 'signed') then raise exception 'The partner has not signed the referral agreement yet.'; end if;
    if c.amount_cents > 0 then v_pay := app.payout_queue(jsonb_build_object('party_id', x.id, 'reference', 'commission:' || c.id, 'amount_cents', c.amount_cents, 'hold', '1 day')); end if;
    update app.partner_commission set status = 'approved', decided_by = app.me(), decided_at = now(), payout_id = v_pay where id = c.id;
    perform app.notice_add(null, x.id, 'partner_commission_approved', 'Your commission of ' || app.money(c.amount_cents) || ' is approved', 'It is paid to the payout account on your partner page.', null, false,
      jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Amount', app.money(c.amount_cents)))), 'commission_ok:' || c.id);
  else raise exception 'Choose approve or void.';
  end if;
  update app.todo set done_at = now() where ref in ('commission:' || c.booking_id, 'bounty:' || c.owner_id) and done_at is null;
  perform app.live_bump(array['partners', 'payouts']);
  return jsonb_build_object('id', c.id);
end $$;

-- ------------------------------------------------------------------ payouts: staff view, manual record, notices
create function app.payout_party(p_party uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(
    (select jsonb_build_object('kind', 'owner', 'name', c.name, 'customer_id', c.id, 'url', '/staff/owners/' || o.id) from app.owner o join app.customer c on c.id = o.customer_id where o.id = p_party),
    (select jsonb_build_object('kind', 'partner', 'name', x.name, 'partner_id', x.id, 'url', '/staff/partners') from app.partner x where x.id = p_party)) $$;
create function app.s_payouts(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'reference', y.reference, 'party', app.payout_party(y.party_id), 'amount_cents', y.amount_cents, 'status', y.status, 'eligible_at', y.eligible_at,
      'sent_at', y.sent_at, 'error', y.error, 'hold_reason', y.hold_reason, 'manual', y.transfer_id like 'manual:%',
      'account', exists (select from app.connect_account a where a.party_id = y.party_id and a.payouts_enabled)) order by y.status in ('sent', 'canceled', 'reversed'), y.eligible_at desc), '[]'::jsonb)
  from (select * from app.payout order by created_at desc limit 200) y $$;
create function app.d_payout_hold(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  perform app.need_role('finance');
  perform app.payout_hold(app.me(), (p ->> 'id')::uuid, coalesce((p ->> 'hold')::boolean, true), nullif(trim(p ->> 'reason'), ''));
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('id', p ->> 'id');
end $$;
-- Paid by bank transfer outside the site: Finance records the reference; the payout is then sent and never claimed.
create function app.d_payout_manual(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare y app.payout; v_ref text := nullif(trim(p ->> 'reference'), '');
begin
  perform app.need_role('finance');
  if v_ref is null or length(v_ref) < 3 then raise exception 'Type the bank transfer reference.'; end if;
  update app.payout set status = 'sent', transfer_id = 'manual:' || id || ':' || left(v_ref, 80), sent_at = now(), error = null, updated_at = now()
  where id = (p ->> 'id')::uuid and status in ('pending', 'held', 'failed') returning * into y;
  if not found then raise exception 'That payout was sent already or is being sent.'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'payout.manual', y.id::text, jsonb_build_object('reference', v_ref, 'amount_cents', y.amount_cents));
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('id', y.id);
end $$;
create function app.payout_notice() returns trigger language plpgsql security definer set search_path = app as $$
declare who jsonb := app.payout_party(new.party_id);
begin
  if who is null then return null; end if;
  if new.status = 'sent' and old.status is distinct from 'sent' then
    perform app.notice_add((who ->> 'customer_id')::uuid, (who ->> 'partner_id')::uuid, case when who ->> 'kind' = 'owner' then 'owner_payout_sent' else 'partner_payout_sent' end,
      app.money(new.amount_cents::integer) || ' is on its way to you', case when new.transfer_id like 'manual:%' then 'We sent it by bank transfer. It shows in your bank account within two business days.'
        else 'We sent it to your payout account. Banks usually show it within two business days.' end,
      case when who ->> 'kind' = 'owner' then '/owner/statements' end, false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Amount', app.money(new.amount_cents::integer)))), 'payout_sent:' || new.id);
  elsif new.status = 'failed' and old.status is distinct from 'failed' then
    perform app.notice_add((who ->> 'customer_id')::uuid, (who ->> 'partner_id')::uuid, case when who ->> 'kind' = 'owner' then 'owner_payout_failed' else 'partner_payout_failed' end,
      'Your payout of ' || app.money(new.amount_cents::integer) || ' did not go through', 'Please check your payout account details. We try again as soon as they are fixed.',
      case when who ->> 'kind' = 'owner' then '/owner/payouts' end, true, '{}'::jsonb, 'payout_failed:' || new.id);
    perform app.todo_open('payout', 'A payout to ' || (who ->> 'name') || ' failed', left(new.error, 300), 'finance', '/staff/payouts', 'payout_failed:' || new.id, 1, current_date);
    perform app.alert_raise('payout_failed', 'A payout failed', (who ->> 'name') || ': ' || app.money(new.amount_cents::integer), '/staff/payouts', 'payout_failed:' || new.id);
  end if;
  return null;
end $$;
create trigger payout_notice after update of status on app.payout for each row execute function app.payout_notice();

-- Daily: a payout whose time has come but whose person has no payout account yet. The person is asked once to set one
-- up; Finance gets a To do to pay by bank transfer instead.
create function app.payouts_waiting() returns integer language plpgsql security definer set search_path = app as $$
declare y record; n integer := 0; who jsonb;
begin
  for y in select o.* from app.payout o where o.status = 'pending' and o.eligible_at <= now() and not exists (select from app.connect_account a where a.party_id = o.party_id and a.payouts_enabled) loop
    who := app.payout_party(y.party_id);
    perform app.notice_add((who ->> 'customer_id')::uuid, (who ->> 'partner_id')::uuid, case when who ->> 'kind' = 'owner' then 'owner_payout_setup' else 'partner_payout_setup' end,
      'Set up your payout account to receive ' || app.money(y.amount_cents::integer), 'It takes a few minutes with our payment provider. Until then our Finance team can send it by bank transfer.',
      case when who ->> 'kind' = 'owner' then '/owner/payouts' end, false, '{}'::jsonb, 'payout_setup:' || y.party_id);
    if app.todo_open('payout', 'Pay ' || (who ->> 'name') || ' ' || app.money(y.amount_cents::integer) || ' by bank transfer', 'They have no payout account yet. Record the transfer reference on Payouts.', 'finance', '/staff/payouts', 'payout_manual:' || y.id, 2, current_date) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ the owner's statements and payouts
create function app.owner_statements(p_session text) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'period', s.period, 'net_cents', s.net_cents, 'stays', jsonb_array_length(s.lines), 'sent_at', s.sent_at,
      'payout', (select status from app.payout where id = s.payout_id)) order by s.period desc), '[]'::jsonb)
  from app.owner_statement s where s.owner_id = (select id from app.owner_need(p_session)) and s.status = 'sent' $$;
create function app.owner_statement(p_session text, p_id uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select app.statement_view(s.id) - 'approved_by' - 'email' from app.owner_statement s where s.id = p_id and s.status = 'sent' and s.owner_id = (select id from app.owner_need(p_session)) $$;
create function app.owner_stays(p_session text) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(app.owner_stay_row(k) order by k.check_in desc), '[]'::jsonb)
  from app.booking k join app.listing l on l.id = k.listing_id
  where l.owner_id = (select id from app.owner_need(p_session)) and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed', 'cancelled') and k.check_in > current_date - 400 $$;
create function app.owner_payouts(p_session text) returns jsonb language sql stable security definer set search_path = app as $$
  with o as (select * from app.owner_need(p_session))
  select jsonb_build_object('account', (select jsonb_build_object('enabled', a.payouts_enabled, 'submitted', a.details_submitted, 'due', a.currently_due) from app.connect_account a, o where a.party_id = o.id),
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('amount_cents', y.amount_cents, 'status', y.status, 'eligible_at', y.eligible_at, 'sent_at', y.sent_at, 'manual', y.transfer_id like 'manual:%',
        'statement', (select s.id from app.owner_statement s where s.payout_id = y.id)) order by y.created_at desc), '[]'::jsonb) from app.payout y, o where y.party_id = o.id),
    'party_id', (select id from o), 'email', (select c.email from o join app.customer c on c.id = o.customer_id)) $$;
create function app.owner_documents(p_session text) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('token', a.token, 'title', t.title, 'status', a.status, 'listing', (select title from app.listing where id = a.listing_id), 'sent_at', a.sent_at, 'signed_at', a.signed_at) order by a.sent_at desc), '[]'::jsonb)
  from app.party_agreement a join app.agreement_template t on t.version = a.template_version where a.owner_id = (select id from app.owner_need(p_session)) and a.status <> 'void' $$;
create function app.owner_profile_save(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare o app.owner := app.owner_need(p_session); v_phone text := nullif(trim(p ->> 'phone'), '');
begin
  if v_phone is not null and v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'That phone number does not look right. Please check it.'; end if;
  if length(coalesce(trim(p ->> 'name'), '')) < 2 then raise exception 'Type your name.'; end if;
  update app.customer set name = left(trim(p ->> 'name'), 120), phone = v_phone where id = o.customer_id;
  update app.owner set company = left(nullif(trim(p ->> 'company'), ''), 120) where id = o.id;
  return jsonb_build_object('id', o.id);
end $$;
-- the party id for the payout account (owner or partner): who to make the payout account for
create function app.payout_who(p_session text, p_partner uuid default null, p_key text default null) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(
    (select jsonb_build_object('party_id', o.id, 'email', c.email, 'account_id', (select account_id from app.connect_account where party_id = o.id)) from app.owner o join app.customer c on c.id = o.customer_id
      where p_session is not null and o.customer_id = app.account_who(p_session) and o.status <> 'ended'),
    (select jsonb_build_object('party_id', x.id, 'email', x.email, 'account_id', (select account_id from app.connect_account where party_id = x.id)) from app.partner x
      where p_partner is not null and x.id = p_partner and x.key_hash = app.token_hash(p_key) and x.status <> 'ended')) $$;

-- the weekly summary for owners with live properties (Monday morning, Toronto)
create function app.owner_weekly() returns integer language plpgsql security definer set search_path = app as $$
declare o record; n integer := 0; v_week text := to_char((now() at time zone 'America/Toronto')::date, 'IYYY-IW'); v_up integer; v_month integer;
begin
  if extract(isodow from (now() at time zone 'America/Toronto')) <> 1 or extract(hour from (now() at time zone 'America/Toronto')) < 8 then return 0; end if;
  for o in select ow.* from app.owner ow where ow.status = 'active' and exists (select from app.listing l where l.owner_id = ow.id and l.status = 'live') loop
    select count(*) into v_up from app.booking k join app.listing l on l.id = k.listing_id where l.owner_id = o.id and k.status = 'confirmed' and k.source <> 'owner' and k.check_in between current_date and current_date + 30;
    select coalesce(sum((app.stay_split(k.id) ->> 'owner_cents')::integer), 0) into v_month from app.booking k join app.listing l on l.id = k.listing_id
      where l.owner_id = o.id and k.status in ('checked_out', 'completed') and date_trunc('month', k.check_out) = date_trunc('month', current_date);
    if app.notice_add(o.customer_id, null, 'owner_weekly_summary', 'Your week at BOOOK', v_up || ' stay(s) start in the next 30 days. You have earned ' || app.money(v_month) || ' so far this month.',
        '/owner', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stays starting in 30 days', v_up::text), jsonb_build_array('Earned this month so far', app.money(v_month)))), 'weekly:' || o.id || ':' || v_week) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ guest Updates (the same notices, in the guest account)
create function app.account_notices(p_session text) returns jsonb language sql stable security definer set search_path = app as $$ select app.owner_notices(p_session) $$;

-- price limits: the nightly and weekend prices stay inside the owner's own lowest and highest price
select pg_temp.patch_fn('app.d_listing_save(jsonb)'::regprocedure, '  perform app.activity_add(''saved'', ''listing'', v::text,', '  if exists (select from app.listing l where l.id = v and l.category = ''property'' and ((l.owner_min_cents is not null and (l.price_cents < l.owner_min_cents or l.weekend_price_cents < l.owner_min_cents))
      or (l.owner_max_cents is not null and (l.price_cents > l.owner_max_cents or l.weekend_price_cents > l.owner_max_cents)))) then
    raise exception ''The owner set their nightly price between % and %. Keep the price and the weekend price inside it.'', (select app.money(owner_min_cents) from app.listing where id = v), (select app.money(owner_max_cents) from app.listing where id = v);
  end if;
  perform app.activity_add(''saved'', ''listing'', v::text,');

-- the cities an owner can pick for a property, by name
create function app.city_options() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb) from app.city $$;

-- ------------------------------------------------------------------ alerts
insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('statements_ready', 'Owner statements ready to check', 'money', '{admin,finance}', 'normal', 'statements', false, 'Last month''s owner statements are drafted. Check each one and send it.'),
  ('payout_failed',    'A payout failed',                  'money', '{admin,finance}', 'urgent', 'payouts',    false, 'A payout to an owner or a partner did not go through. Check the account or pay by bank transfer.');

-- ------------------------------------------------------------------ every new table: row-level security, no browser role
do $$
declare t text;
begin
  foreach t in array array['owner', 'listing_photo', 'party_agreement', 'notice', 'text_outbox', 'offline_request', 'refund_ask', 'connect_account', 'payout', 'owner_expense', 'owner_statement', 'partner', 'partner_commission'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence app.notice_id_seq from public, anon, authenticated;

-- ------------------------------------------------------------------ the door
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:stay'' then return app.s_stay(p);', 'when ''staff_read:stay'' then return app.s_stay(p);
    when ''staff_read:owners'' then return app.s_owners(p);
    when ''staff_read:owner'' then return app.s_owner(p);
    when ''staff_read:listing_review'' then return app.s_listing_review(p);
    when ''staff_read:approvals'' then return app.s_approvals(p);
    when ''staff_read:statements'' then return app.s_statements(p);
    when ''staff_read:statement'' then return app.s_statement(p);
    when ''staff_read:expenses'' then return app.s_expenses(p);
    when ''staff_read:payouts'' then return app.s_payouts(p);
    when ''staff_read:partners'' then return app.s_partners(p);
    when ''staff_do:owner_approve'' then return app.d_owner_approve(p);
    when ''staff_do:agreement_send'' then return app.d_agreement_send(p);
    when ''staff_do:listing_review'' then return app.d_listing_review(p);
    when ''staff_do:photo_add'' then return app.d_photo_add(p);
    when ''staff_do:photo_change'' then return app.d_photo_change(p);
    when ''staff_do:stay_move'' then return app.d_stay_move(p);
    when ''staff_do:statement_build'' then return app.d_statement_build(p);
    when ''staff_do:statement_send'' then return app.d_statement_send(p);
    when ''staff_do:statement_void'' then return app.d_statement_void(p);
    when ''staff_do:expense_add'' then return app.d_expense_add(p);
    when ''staff_do:expense_void'' then return app.d_expense_void(p);
    when ''staff_do:payout_hold'' then return app.d_payout_hold(p);
    when ''staff_do:payout_manual'' then return app.d_payout_manual(p);
    when ''staff_do:partner_add'' then return app.d_partner_add(p);
    when ''staff_do:partner_newkey'' then return app.d_partner_newkey(p);
    when ''staff_do:commission_decide'' then return app.d_commission_decide(p);
    when ''admin_do:owner_update'' then return app.d_owner_update(p);
    when ''admin_do:listing_owner'' then return app.d_listing_owner(p);
    when ''admin_do:offline_decide'' then return app.d_offline_decide(p);
    when ''admin_do:refund_decide'' then return app.d_refund_decide(p);
    when ''admin_do:partner_update'' then return app.d_partner_update(p);');

update app.schema_marker set version = 30, applied_at = now();
