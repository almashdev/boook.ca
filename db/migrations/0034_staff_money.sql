create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %', p_sig; end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- R4, the people side of the money: who a stay is credited to, staff commissions, KPIs and scorecards with the Sales
-- leaderboard, payroll every two weeks, the company's monthly statement, and personal Updates for staff (the bell and
-- an email in BOOOK's theme).
-- ported from carmacars 0058 (staff commissions), 2330 (no credit for support roles, "Helped" instead), 2750 and 1152
-- (a returning guest goes to their last salesperson), 1504 (role KPIs), 1503 (payroll), the company statement of
-- /admin/reports and /admin/money; re-written for stays.
--   Credit: only Sales are credited with a stay (guest support, operations, finance and crews are thanked in "Helped",
--     never paid commission). The first Sales person to send an offer is credited; a stay Sales add by hand is theirs; a
--     returning guest's new request goes to their last salesperson while that person is active. An Admin may change the
--     credit with a reason (kept on the stay and in the audit log).
--   Commission: on the nights of a completed stay paid in full, after discounts and net of refunds; never on a guest's
--     taxes, the cleaning fee, a cancelled stay or an owner's own stay. The month's tier (by the credited nights checked
--     out that month) applies to all of that month's stays and is worked out again as stays are added or refunded. A
--     change after approval becomes an adjustment line, never an edit of a paid line. An Admin approves a month once it
--     has ended; Finance records the payment (by hand or on the pay run). Staff are told at each step.
--   Payroll: Finance prepares a run (salary by the days of the period, hours times the hourly rate, approved commissions,
--     adjustments with a reason) and sends it for approval; only an Admin approves it and records the payments.
--   Company statement: drafted by the tick on the first of the month for the month before, checked by Finance, made
--     final by an Admin; the figures come from the stays, payments, statements, expenses and pay of that month.

-- ------------------------------------------------------------------ settings (Admin, Settings)
insert into app.setting (key, value, label, is_public) values
  ('commission_rules', '{"sales_low_bps": 1000, "sales_mid_bps": 1500, "sales_high_bps": 2000, "mid_nights": 50, "high_nights": 100}',
   'Sales commission: the share of a stay''s nights (in hundredths of a percent) by the credited nights checked out in the month', false),
  ('kpi_targets', '{"rate_pct": 90, "first_reply_minutes": 5, "support_conversations_week": 40, "support_requests_week": 10, "ops_on_time_pct": 95, "ops_maintenance_week": 5, "finance_review_hours": 48, "finance_statement_day": 5, "crew_turnovers_week": 10, "sales_offers_week": 20}',
   'KPI targets for each role (weekly unless the name says otherwise); the month''s Sales target is the top commission tier', false),
  ('payroll_period_days', '14', 'Days in one pay period', false),
  ('payroll_currency', '"USD"', 'The currency staff salaries and hourly rates are paid in, unless a person has their own', false),
  ('company_statement_day', '1', 'Day of the month when last month''s company statement is drafted', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ tables
-- Pay terms an Admin sets per person (the staff list itself comes from the hub).
create table app.staff_pay (
  staff_id             uuid primary key references app.staff (id) on delete cascade,
  monthly_salary_cents integer check (monthly_salary_cents is null or monthly_salary_cents between 100 and 5000000),
  hourly_cents         integer check (hourly_cents is null or hourly_cents between 100 and 50000),
  currency             text check (currency is null or currency in ('USD', 'CAD')),
  commission_bps       integer check (commission_bps is null or commission_bps between 0 and 5000),
  note                 text check (length(note) <= 300),
  updated_by           uuid references app.staff (id) on delete set null,
  updated_at           timestamptz not null default now()
);
create index staff_pay_updated_by on app.staff_pay (updated_by);

alter table app.booking add column sales_staff_id uuid references app.staff (id) on delete set null;
create index booking_sales_staff on app.booking (sales_staff_id, check_out) where sales_staff_id is not null;

create table app.payroll_run (
  id           uuid primary key default gen_random_uuid(),
  period_start date not null,
  period_end   date not null,
  status       text not null default 'draft' check (status in ('draft', 'for_approval', 'approved', 'paid')),
  created_by   uuid references app.staff (id) on delete set null,
  sent_by      uuid references app.staff (id) on delete set null,
  approved_by  uuid references app.staff (id) on delete set null,
  approved_at  timestamptz,
  paid_at      timestamptz,
  created_at   timestamptz not null default now(),
  check (period_end >= period_start and period_end - period_start <= 45)
);
create unique index payroll_run_start on app.payroll_run (period_start);
create index payroll_run_created_by on app.payroll_run (created_by);
create index payroll_run_sent_by on app.payroll_run (sent_by);
create index payroll_run_approved_by on app.payroll_run (approved_by);

create table app.payroll_line (
  id               uuid primary key default gen_random_uuid(),
  run_id           uuid not null references app.payroll_run (id) on delete cascade,
  staff_id         uuid not null references app.staff (id) on delete restrict,
  salary_cents     integer not null default 0 check (salary_cents >= 0),
  hours            numeric(6, 2) not null default 0 check (hours between 0 and 400),
  hourly_cents     integer not null default 0 check (hourly_cents >= 0),
  commission_cents integer not null default 0,
  adjust_cents     integer not null default 0,
  adjust_note      text check (length(adjust_note) <= 300),
  currency         text not null default 'USD' check (currency in ('USD', 'CAD')),
  total_cents      integer not null default 0,
  paid_at          timestamptz,
  paid_method      text check (paid_method in ('bank', 'etransfer', 'wise', 'cash', 'other')),
  paid_ref         text check (length(paid_ref) <= 120),
  unique (run_id, staff_id),
  check (adjust_cents = 0 or adjust_note is not null)
);
create index payroll_line_staff on app.payroll_line (staff_id);

create table app.staff_commission (
  id             uuid primary key default gen_random_uuid(),
  staff_id       uuid not null references app.staff (id) on delete restrict,
  booking_id     uuid not null references app.booking (id) on delete restrict,
  kind           text not null default 'earn' check (kind in ('earn', 'adjust')),
  month          date not null check (extract(day from month) = 1),
  nights         integer not null default 0,
  base_cents     integer not null default 0,
  bps            integer not null default 0,
  amount_cents   integer not null check (amount_cents <> 0),
  status         text not null default 'accrued' check (status in ('accrued', 'approved', 'paid', 'void')),
  approved_by    uuid references app.staff (id) on delete set null,
  approved_at    timestamptz,
  paid_at        timestamptz,
  paid_method    text check (paid_method in ('bank', 'etransfer', 'wise', 'cash', 'payroll', 'other')),
  paid_ref       text check (length(paid_ref) <= 120),
  payroll_line_id uuid references app.payroll_line (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index staff_commission_earn on app.staff_commission (staff_id, booking_id) where kind = 'earn' and status <> 'void';
create index staff_commission_month on app.staff_commission (month, staff_id, status);
create index staff_commission_booking on app.staff_commission (booking_id);
create index staff_commission_approved_by on app.staff_commission (approved_by);
create index staff_commission_line on app.staff_commission (payroll_line_id);

create table app.company_statement (
  id         uuid primary key default gen_random_uuid(),
  period     date not null unique check (extract(day from period) = 1),
  figures    jsonb not null,
  status     text not null default 'draft' check (status in ('draft', 'final')),
  note       text check (length(note) <= 1000),
  built_at   timestamptz not null default now(),
  final_by   uuid references app.staff (id) on delete set null,
  final_at   timestamptz
);
create index company_statement_final_by on app.company_statement (final_by);

-- A personal email for one staff member (the bell row is the Update in their portal); the minute tick renders it.
create table app.staff_mail (
  id         bigserial primary key,
  staff_id   uuid not null references app.staff (id) on delete cascade,
  title      text not null check (length(title) between 3 and 160),
  line       text not null check (length(line) <= 600),
  url        text not null check (url ~ '^/'),
  once_key   text unique,
  queued     boolean not null default false,
  created_at timestamptz not null default now()
);
create index staff_mail_due on app.staff_mail (created_at) where not queued;
create index staff_mail_staff on app.staff_mail (staff_id);

do $$
declare t text;
begin
  foreach t in array array['staff_pay', 'payroll_run', 'payroll_line', 'staff_commission', 'company_statement', 'staff_mail'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('staff_update',      'Something about your own pay',          'money', '{admin,sales,guest_support,operations,finance,crew}', 'normal', 'money', true,  'Your commission or pay statement changed. Open My pay.'),
  ('payroll_approval',  'A pay run waits for approval',          'money', '{admin}',                                           'normal', 'money', false, 'Finance sent a pay run. Check the lines and approve it.'),
  ('company_statement', 'Last month''s company statement is ready', 'money', '{admin,finance}',                                 'normal', 'money', false, 'The tick drafted the company statement. Check it and make it final.'),
  ('commissions_month', 'A month of commissions can be approved', 'money', '{admin}',                                           'digest', 'money', false, 'Last month has ended. Approve the Sales commissions.')
on conflict (rule) do nothing;

-- ------------------------------------------------------------------ staff Updates
-- One personal moment: a bell row for that person and an email (staff_note, BOOOK's theme). Never texted: nothing about
-- pay is urgent.
create function app.staff_tell(p_staff uuid, p_title text, p_line text, p_url text, p_once text) returns void language plpgsql security definer set search_path = app as $$
begin
  if p_staff is null or not exists (select from app.staff where id = p_staff and active) then return; end if;
  insert into app.staff_mail (staff_id, title, line, url, once_key) values (p_staff, left(p_title, 160), left(p_line, 600), p_url, p_once) on conflict (once_key) do nothing;
  if not found then return; end if;
  insert into app.alert (staff_id, code, tier, title, body, url, grp) values (p_staff, 'staff_update', 'normal', left(p_title, 160), left(p_line, 600), p_url, 'money');
  perform app.live_bump(array['alerts']);
end $$;

create function app.staff_mail_take(p_limit integer default 30) returns jsonb language plpgsql security definer set search_path = app as $$
declare v jsonb;
begin
  with due as (select id from app.staff_mail where not queued order by created_at limit greatest(1, least(coalesce(p_limit, 30), 100)) for update skip locked),
  m as (update app.staff_mail x set queued = true from due where x.id = due.id returning x.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'email', s.email, 'title', m.title, 'line', m.line, 'url', m.url)), '[]'::jsonb) into v
  from m join app.staff s on s.id = m.staff_id and s.active;
  return v;
end $$;

-- ------------------------------------------------------------------ who a stay is credited to
-- Only Sales are credited (2330): support, operations, finance and crews are thanked in Helped, never paid commission.
create function app.credit_ok(p_staff uuid) returns boolean language sql stable security definer set search_path = app as $$
  select exists (select from app.staff where id = p_staff and active and role = 'sales') $$;

-- A new stay: added by a Sales person, it is theirs; a returning guest goes to their last salesperson while active.
create function app.booking_credit_new() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.sales_staff_id is null and new.source <> 'owner' then
    if app.credit_ok(new.created_by) then new.sales_staff_id := new.created_by;
    else
      new.sales_staff_id := (select b.sales_staff_id from app.booking b where b.customer_id = new.customer_id and b.sales_staff_id is not null and app.credit_ok(b.sales_staff_id)
                             order by b.placed_at desc limit 1);
      if new.sales_staff_id is not null and new.assignee_staff_id is null then new.assignee_staff_id := new.sales_staff_id; end if;
    end if;
  end if;
  if new.sales_staff_id is not null and not app.credit_ok(new.sales_staff_id) then new.sales_staff_id := null; end if;
  return new;
end $$;
create trigger booking_credit_new before insert on app.booking for each row execute function app.booking_credit_new();

-- The first Sales person to send an offer is credited when nobody is yet.
create function app.offer_credit() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if app.credit_ok(new.sent_by) then
    update app.booking set sales_staff_id = new.sent_by where id = new.booking_id and sales_staff_id is null and source <> 'owner';
  end if;
  return new;
end $$;
create trigger offer_credit after insert on app.offer for each row execute function app.offer_credit();

-- An Admin changes the credit, with a reason (kept on the stay and in the audit log).
create function app.d_credit_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v_to uuid := nullif(p ->> 'staff_id', '')::uuid; v_reason text := nullif(trim(p ->> 'reason'), '');
begin
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay is not known.'; end if;
  if k.source = 'owner' then raise exception 'An owner''s own stay is credited to nobody.'; end if;
  if v_reason is null or length(v_reason) < 5 then raise exception 'Give the reason for the change.'; end if;
  if v_to is not null and not app.credit_ok(v_to) then raise exception 'Only an active Sales person can be credited with a stay. Support, operations, finance and crews are thanked in Helped instead.'; end if;
  if v_to is not distinct from k.sales_staff_id then raise exception 'That person is credited already.'; end if;
  update app.booking set sales_staff_id = v_to where id = k.id;
  insert into app.booking_note (booking_id, author, body) values (k.id, app.me(), left('Credit: ' || coalesce((select name from app.staff where id = k.sales_staff_id), 'nobody') || ' to '
    || coalesce((select name from app.staff where id = v_to), 'nobody') || '. ' || v_reason, 2000));
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'credit_set', 'booking:' || k.id, jsonb_build_object('from', k.sales_staff_id, 'to', v_to, 'reason', v_reason));
  return jsonb_build_object('ok', true);
end $$;

-- Who helped with a stay: everyone whose work is in the logs (offers, notes, ID checks, turnovers, problems, chat).
create function app.stay_helped(p_booking uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(distinct s.name), '[]'::jsonb) from app.staff s where s.id in (
    select sent_by from app.offer where booking_id = p_booking
    union select author from app.booking_note where booking_id = p_booking
    union select reviewed_by from app.guest_id where booking_id = p_booking
    union select done_by from app.turnover where booking_id = p_booking
    union select by_staff from app.stay_issue where booking_id = p_booking
    union select m.staff_id from app.chat_message m join app.chat_thread t on t.id = m.thread_id where t.booking_id = p_booking) $$;

-- ------------------------------------------------------------------ commissions
-- What a stay's commission is counted on: the nights after discounts, net of refunds, once completed and paid in full.
create function app.commission_base(p_booking uuid) returns integer language plpgsql stable security definer set search_path = app as $$
declare k app.booking; q jsonb; v_refunds integer;
begin
  select * into k from app.booking where id = p_booking;
  if k.status not in ('checked_out', 'completed') or k.source = 'owner' then return 0; end if;
  select o.quote into q from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by o.accepted_at desc nulls last limit 1;
  if coalesce((select sum(amount_cents) from app.payment where booking_id = k.id and kind in ('stay', 'extra') and status = 'succeeded'), 0) < coalesce((q ->> 'total_cents')::integer, k.total_cents, 0) then return 0; end if;
  v_refunds := coalesce((select sum(amount_cents) from app.payment where booking_id = k.id and kind = 'refund' and status = 'succeeded'), 0)::integer;
  return greatest(coalesce((q ->> 'nights_cents')::integer, k.total_cents, 0) - v_refunds, 0);
end $$;

create function app.commission_bps(p_staff uuid, p_nights integer) returns integer language sql stable security definer set search_path = app as $$
  select coalesce((select commission_bps from app.staff_pay where staff_id = p_staff),
    case when p_nights >= coalesce((r ->> 'high_nights')::integer, 100) then coalesce((r ->> 'sales_high_bps')::integer, 2000)
         when p_nights >= coalesce((r ->> 'mid_nights')::integer, 50) then coalesce((r ->> 'sales_mid_bps')::integer, 1500)
         else coalesce((r ->> 'sales_low_bps')::integer, 1000) end)
  from (select coalesce(app.setting('commission_rules'), '{}'::jsonb) as r) x $$;

-- Work out one month again: the tier from the month's credited nights, then each stay's line. An accrued line is
-- changed in place; an approved or paid one is never edited, the difference becomes an adjustment line.
create function app.commissions_refresh(p_month date) returns integer language plpgsql security definer set search_path = app as $$
declare m date := date_trunc('month', p_month)::date; r record; v_have integer; v_open app.staff_commission; v_n integer := 0;
begin
  create temp table if not exists pg_temp.cm_target (staff_id uuid, booking_id uuid, nights integer, base_cents integer, bps integer, amount integer) on commit drop;
  truncate pg_temp.cm_target;
  insert into pg_temp.cm_target (staff_id, booking_id, nights, base_cents)
    select k.sales_staff_id, k.id, k.check_out - k.check_in, app.commission_base(k.id) from app.booking k
    where k.sales_staff_id is not null and k.check_out >= m and k.check_out < (m + interval '1 month')::date;
  delete from pg_temp.cm_target where base_cents <= 0;
  update pg_temp.cm_target t set bps = app.commission_bps(t.staff_id, (select sum(nights) from pg_temp.cm_target x where x.staff_id = t.staff_id)::integer);
  update pg_temp.cm_target set amount = round(base_cents * bps / 10000.0)::integer;
  for r in
    select coalesce(t.staff_id, c.staff_id) as staff_id, coalesce(t.booking_id, c.booking_id) as booking_id, coalesce(t.amount, 0) as amount, t.nights, t.base_cents, t.bps
    from pg_temp.cm_target t full join (select distinct staff_id, booking_id from app.staff_commission where month = m and status <> 'void') c on c.staff_id = t.staff_id and c.booking_id = t.booking_id
  loop
    select coalesce(sum(amount_cents), 0)::integer into v_have from app.staff_commission where staff_id = r.staff_id and booking_id = r.booking_id and month = m and status <> 'void';
    continue when v_have = r.amount and not exists (select from app.staff_commission where staff_id = r.staff_id and booking_id = r.booking_id and month = m and status = 'accrued' and (bps, base_cents) is distinct from (coalesce(r.bps, bps), coalesce(r.base_cents, base_cents)));
    select * into v_open from app.staff_commission where staff_id = r.staff_id and booking_id = r.booking_id and month = m and status = 'accrued' order by created_at desc limit 1;
    if found then
      if v_open.amount_cents + r.amount - v_have = 0 then update app.staff_commission set status = 'void', updated_at = now() where id = v_open.id;
      else update app.staff_commission set amount_cents = v_open.amount_cents + r.amount - v_have, nights = coalesce(r.nights, nights), base_cents = coalesce(r.base_cents, base_cents), bps = coalesce(r.bps, bps), updated_at = now() where id = v_open.id; end if;
      v_n := v_n + 1;
    elsif r.amount - v_have <> 0 then
      insert into app.staff_commission (staff_id, booking_id, kind, month, nights, base_cents, bps, amount_cents)
      values (r.staff_id, r.booking_id, case when exists (select from app.staff_commission where staff_id = r.staff_id and booking_id = r.booking_id and kind = 'earn' and status <> 'void') then 'adjust' else 'earn' end,
              m, coalesce(r.nights, 0), coalesce(r.base_cents, 0), coalesce(r.bps, 0), r.amount - v_have);
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;

create function app.comm_row(c app.staff_commission) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', c.id, 'staff_id', c.staff_id, 'staff', (select name from app.staff where id = c.staff_id), 'number', k.number, 'booking_id', k.id, 'listing', l.title,
    'check_out', k.check_out, 'kind', c.kind, 'month', c.month, 'nights', c.nights, 'base_cents', c.base_cents, 'bps', c.bps, 'amount_cents', c.amount_cents, 'status', c.status,
    'approved_at', c.approved_at, 'paid_at', c.paid_at, 'paid_method', c.paid_method, 'paid_ref', c.paid_ref)
  from app.booking k join app.listing l on l.id = k.listing_id where k.id = c.booking_id $$;

-- Finance and Admin: one month, every person.
create function app.s_commissions(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare m date := date_trunc('month', coalesce(nullif(p ->> 'month', '')::date, current_date))::date;
begin
  perform app.need_role('finance');
  return jsonb_build_object('month', m, 'ended', m < date_trunc('month', current_date)::date,
    'rows', (select coalesce(jsonb_agg(app.comm_row(c) order by c.staff_id, c.created_at), '[]'::jsonb) from app.staff_commission c where c.month = m and c.status <> 'void'),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('staff_id', x.staff_id, 'name', s.name, 'nights', x.nights, 'accrued', x.accrued, 'approved', x.approved, 'paid', x.paid) order by s.name), '[]'::jsonb)
      from (select staff_id, sum(nights) filter (where kind = 'earn')::integer as nights, sum(amount_cents) filter (where status = 'accrued')::integer as accrued,
                   sum(amount_cents) filter (where status = 'approved')::integer as approved, sum(amount_cents) filter (where status = 'paid')::integer as paid
            from app.staff_commission where month = m and status <> 'void' group by staff_id) x join app.staff s on s.id = x.staff_id),
    'sales', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb) from app.staff where active and role = 'sales'));
end $$;

-- An Admin approves the month's accrued lines (all, or one person's) once the month has ended.
create function app.d_commission_approve(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare m date := date_trunc('month', (p ->> 'month')::date)::date; v_staff uuid := nullif(p ->> 'staff_id', '')::uuid; r record; v_n integer := 0;
begin
  if m >= date_trunc('month', current_date)::date then raise exception 'A month is approved once it has ended, so its tier is final.'; end if;
  perform app.commissions_refresh(m);
  for r in update app.staff_commission set status = 'approved', approved_by = app.me(), approved_at = now(), updated_at = now()
           where month = m and status = 'accrued' and (v_staff is null or staff_id = v_staff) returning staff_id, amount_cents loop
    v_n := v_n + 1;
  end loop;
  if v_n = 0 then raise exception 'Nothing is waiting for approval in that month.'; end if;
  for r in select staff_id, sum(amount_cents)::integer as total from app.staff_commission where month = m and status = 'approved' and approved_at > now() - interval '1 minute' group by staff_id loop
    perform app.staff_tell(r.staff_id, 'Your commission for ' || to_char(m, 'FMMonth YYYY') || ' is approved',
      app.money(r.total) || ' is approved. It is paid on your next pay statement, or sooner by our Finance team.', '/staff/pay', 'comm_ok:' || r.staff_id || ':' || m || ':' || extract(epoch from now())::bigint);
  end loop;
  return jsonb_build_object('approved', v_n);
end $$;

-- Finance records a payment of approved lines made outside the pay run (bank, e-Transfer, Wise, cash).
create function app.d_commission_pay(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_ids uuid[] := array(select jsonb_array_elements_text(p -> 'ids')::uuid); v_ref text := nullif(trim(p ->> 'reference'), ''); r record; v_n integer := 0;
begin
  perform app.need_role('finance');
  if p ->> 'method' not in ('bank', 'etransfer', 'wise', 'cash', 'other') then raise exception 'Pick how it was paid.'; end if;
  if v_ref is null then raise exception 'Give the payment reference.'; end if;
  if cardinality(v_ids) = 0 then raise exception 'Pick the lines that were paid.'; end if;
  if exists (select from app.staff_commission where id = any (v_ids) and status <> 'approved') then raise exception 'Only approved lines that are not paid yet can be marked paid.'; end if;
  update app.staff_commission set status = 'paid', paid_at = now(), paid_method = p ->> 'method', paid_ref = v_ref, updated_at = now() where id = any (v_ids);
  for r in select staff_id, sum(amount_cents)::integer as total from app.staff_commission where id = any (v_ids) group by staff_id loop
    v_n := v_n + 1;
    perform app.staff_tell(r.staff_id, 'Your commission of ' || app.money(r.total) || ' is paid', 'Paid by ' || replace(p ->> 'method', 'etransfer', 'e-Transfer') || ', reference ' || v_ref || '.', '/staff/pay', 'comm_paid:' || r.staff_id || ':' || v_ref);
  end loop;
  return jsonb_build_object('people', v_n);
end $$;

-- ------------------------------------------------------------------ KPIs and scorecards
-- One KPI: a rate with no cases is neither met nor missed.
create function app.kpi(p_key text, p_label text, p_value numeric, p_target numeric, p_unit text, p_lower_better boolean default false) returns jsonb language sql immutable as $$
  select jsonb_build_object('key', p_key, 'label', p_label, 'value', p_value, 'target', p_target, 'unit', p_unit,
    'met', case when p_value is null or p_target is null then null when p_lower_better then p_value <= p_target else p_value >= p_target end) $$;

-- A person's week (Monday to Sunday, Toronto) for their role, with "Helped": every piece of work they logged.
create function app.staff_scorecard(p_staff uuid, p_week date default null) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare s app.staff; t jsonb := coalesce(app.setting('kpi_targets'), '{}'::jsonb); r jsonb := coalesce(app.setting('commission_rules'), '{}'::jsonb);
  w0 date := date_trunc('week', coalesce(p_week, (now() at time zone 'America/Toronto')::date))::date; a timestamptz; b timestamptz; m0 date; v jsonb := '[]'::jsonb;
  v_first numeric; v_rate numeric; v_n numeric; v_cases numeric;
begin
  select * into s from app.staff where id = p_staff;
  if not found then return null; end if;
  a := (w0::timestamp at time zone 'America/Toronto'); b := a + interval '7 days'; m0 := date_trunc('month', w0 + 6)::date;
  -- the first staff answer in each chat that started this week
  if s.role in ('guest_support', 'sales', 'admin') then
    select count(*), count(*) filter (where extract(epoch from (f.first_at - th.created_at)) / 60 <= coalesce((t ->> 'first_reply_minutes')::numeric, 5))
      into v_cases, v_n
    from app.chat_thread th join lateral (select min(m.created_at) as first_at, (array_agg(m.staff_id order by m.created_at))[1] as who from app.chat_message m where m.thread_id = th.id and m.author = 'staff') f on true
    where th.created_at >= a and th.created_at < b and f.who = p_staff;
    v_rate := case when v_cases > 0 then round(100 * v_n / v_cases) end;
  end if;
  if s.role = 'sales' then
    v := v || app.kpi('nights_month', 'Credited nights this month', (select coalesce(sum(check_out - check_in), 0) from app.booking where sales_staff_id = p_staff and status in ('confirmed', 'checked_in', 'checked_out', 'completed') and check_in >= m0 and check_in < (m0 + interval '1 month')::date), coalesce((r ->> 'high_nights')::numeric, 100), 'nights')
           || app.kpi('offers', 'Offers sent', (select count(*) from app.offer where sent_by = p_staff and sent_at >= a and sent_at < b), coalesce((t ->> 'sales_offers_week')::numeric, 20), 'count')
           || app.kpi('won', 'Stays confirmed', (select count(*) from app.booking where sales_staff_id = p_staff and paid_at >= a and paid_at < b), null, 'count')
           || app.kpi('first_reply', 'Chats answered within ' || coalesce(t ->> 'first_reply_minutes', '5') || ' minutes', v_rate, coalesce((t ->> 'rate_pct')::numeric, 90), 'pct');
  elsif s.role = 'guest_support' then
    v := v || app.kpi('first_reply', 'Chats answered within ' || coalesce(t ->> 'first_reply_minutes', '5') || ' minutes', v_rate, coalesce((t ->> 'rate_pct')::numeric, 90), 'pct')
           || app.kpi('conversations', 'Conversations handled', (select count(distinct m.thread_id) from app.chat_message m where m.staff_id = p_staff and m.created_at >= a and m.created_at < b), coalesce((t ->> 'support_conversations_week')::numeric, 40), 'count')
           || app.kpi('requests', 'Requests answered with an offer', (select count(*) from app.offer where sent_by = p_staff and sent_at >= a and sent_at < b), coalesce((t ->> 'support_requests_week')::numeric, 10), 'count')
           || app.kpi('ids', 'Guest IDs checked', (select count(*) from app.guest_id where reviewed_by = p_staff and reviewed_at >= a and reviewed_at < b), null, 'count');
  elsif s.role = 'operations' then
    select count(*), count(*) filter (where done_at <= due_at) into v_cases, v_n from app.turnover where done_at >= a and done_at < b;
    v := v || app.kpi('on_time', 'Turnovers done before the next check-in (team)', case when v_cases > 0 then round(100 * v_n / v_cases) end, coalesce((t ->> 'ops_on_time_pct')::numeric, 95), 'pct')
           || app.kpi('maintenance', 'Maintenance jobs done', (select count(*) from app.maintenance_item where done_by = p_staff and done_at >= a and done_at < b), coalesce((t ->> 'ops_maintenance_week')::numeric, 5), 'count');
    select count(*), count(*) filter (where resolved_at <= created_at + interval '24 hours') into v_cases, v_n from app.stay_issue where created_at >= a and created_at < b;
    v := v || app.kpi('problems', 'Guest problems fixed within a day (team)', case when v_cases > 0 then round(100 * v_n / v_cases) end, coalesce((t ->> 'rate_pct')::numeric, 90), 'pct');
  elsif s.role = 'finance' then
    select count(*), count(*) filter (where c.decided_at <= c.created_at + make_interval(hours => coalesce((t ->> 'finance_review_hours')::integer, 48))) into v_cases, v_n
      from app.stay_charge c where c.decided_by = p_staff and c.decided_at >= a and c.decided_at < b;
    v := v || app.kpi('reviews', 'Deposit charges decided within ' || coalesce(t ->> 'finance_review_hours', '48') || ' hours', case when v_cases > 0 then round(100 * v_n / v_cases) end, coalesce((t ->> 'rate_pct')::numeric, 90), 'pct');
    select count(*), count(*) filter (where sent_at is not null and sent_at < ((period + interval '1 month')::date + coalesce((t ->> 'finance_statement_day')::integer, 5))::timestamp at time zone 'America/Toronto')
      into v_cases, v_n from app.owner_statement where status <> 'void' and period = (date_trunc('month', w0)::date - interval '1 month')::date;
    v := v || app.kpi('statements', 'Owner statements sent by day ' || coalesce(t ->> 'finance_statement_day', '5') || ' (team)', case when v_cases > 0 then round(100 * v_n / v_cases) end, 100, 'pct')
           || app.kpi('claims', 'Damage claims settled', (select count(*) from app.stay_claim where settled_by = p_staff and settled_at >= a and settled_at < b), null, 'count');
  elsif s.role = 'crew' then
    select count(*), count(*) filter (where done_at <= due_at) into v_cases, v_n from app.turnover where done_by = p_staff and done_at >= a and done_at < b;
    v := v || app.kpi('turnovers', 'Turnovers done', v_cases, coalesce((t ->> 'crew_turnovers_week')::numeric, 10), 'count')
           || app.kpi('on_time', 'Done before the next check-in', case when v_cases > 0 then round(100 * v_n / v_cases) end, coalesce((t ->> 'ops_on_time_pct')::numeric, 95), 'pct');
  end if;
  return jsonb_build_object('staff_id', s.id, 'name', s.name, 'role', s.role, 'week', w0, 'kpis', v,
    'helped', (select count(*) from app.audit_log where actor = p_staff::text and action like '%\_do' and at >= a and at < b));
end $$;

-- The Sales leaderboard: credited nights and confirmed stays this month. No money of other people.
create function app.sales_leaderboard(p_month date default null) returns jsonb language sql stable security definer set search_path = app as $$
  with m as (select date_trunc('month', coalesce(p_month, (now() at time zone 'America/Toronto')::date))::date as m0)
  select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'nights', x.nights, 'stays', x.stays, 'me', s.id = app.me()) order by x.nights desc, s.name), '[]'::jsonb)
  from app.staff s cross join m
  join lateral (select coalesce(sum(k.check_out - k.check_in), 0)::integer as nights, count(*)::integer as stays from app.booking k
                where k.sales_staff_id = s.id and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed') and k.check_in >= m.m0 and k.check_in < (m.m0 + interval '1 month')::date) x on true
  where s.active and s.role = 'sales' $$;

-- My pay: my scorecard, my commissions (12 months) and my pay statements once approved.
create function app.s_my_pay(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('card', app.staff_scorecard(app.me(), nullif(p ->> 'week', '')::date),
    'leaderboard', case when current_setting('app.staff_role', true) in ('sales', 'admin') then app.sales_leaderboard(null) end,
    'commissions', (select coalesce(jsonb_agg(app.comm_row(c) order by c.month desc, c.created_at desc), '[]'::jsonb) from app.staff_commission c where c.staff_id = app.me() and c.status <> 'void' and c.month > current_date - interval '13 months'),
    'stubs', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'start', r.period_start, 'end', r.period_end, 'salary_cents', l.salary_cents, 'hours', l.hours, 'hourly_cents', l.hourly_cents,
        'commission_cents', l.commission_cents, 'adjust_cents', l.adjust_cents, 'adjust_note', l.adjust_note, 'total_cents', l.total_cents, 'currency', l.currency, 'paid_at', l.paid_at, 'paid_method', l.paid_method) order by r.period_start desc), '[]'::jsonb)
      from app.payroll_line l join app.payroll_run r on r.id = l.run_id where l.staff_id = app.me() and r.status in ('approved', 'paid'))) $$;

-- The team's board (Admin): everyone's week and the leaderboard.
create function app.s_kpis(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('week', date_trunc('week', coalesce(nullif(p ->> 'week', '')::date, (now() at time zone 'America/Toronto')::date))::date,
    'cards', (select coalesce(jsonb_agg(app.staff_scorecard(s.id, nullif(p ->> 'week', '')::date) order by s.role, s.name), '[]'::jsonb) from app.staff s where s.active and s.role <> 'admin'),
    'leaderboard', app.sales_leaderboard(null), 'targets', app.setting('kpi_targets')) $$;

-- ------------------------------------------------------------------ pay terms and payroll
create function app.s_pay_terms(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('currency', app.setting_text('payroll_currency'), 'rules', app.setting('commission_rules'),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'salary_cents', x.monthly_salary_cents, 'hourly_cents', x.hourly_cents, 'currency', x.currency,
      'commission_bps', x.commission_bps, 'note', x.note, 'updated_at', x.updated_at) order by s.role, s.name), '[]'::jsonb) from app.staff s left join app.staff_pay x on x.staff_id = s.id where s.active and not s.owner)) $$;

create function app.d_staff_pay_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_staff uuid := (p ->> 'staff_id')::uuid; v_reason text := nullif(trim(p ->> 'reason'), '');
  v_sal integer := round(nullif(p ->> 'salary', '')::numeric * 100)::integer; v_hr integer := round(nullif(p ->> 'hourly', '')::numeric * 100)::integer; v_bps integer := round(nullif(p ->> 'commission_pct', '')::numeric * 100)::integer;
begin
  if not exists (select from app.staff where id = v_staff and active) then raise exception 'That person is not on the team.'; end if;
  if v_reason is null or length(v_reason) < 5 then raise exception 'Give the reason for the change.'; end if;
  if v_bps is not null and not app.credit_ok(v_staff) then raise exception 'Only Sales earn commission. Support, operations, finance and crews are thanked in Helped instead.'; end if;
  insert into app.staff_pay (staff_id, monthly_salary_cents, hourly_cents, currency, commission_bps, note, updated_by, updated_at)
  values (v_staff, v_sal, v_hr, nullif(p ->> 'currency', ''), v_bps, v_reason, app.me(), now())
  on conflict (staff_id) do update set monthly_salary_cents = excluded.monthly_salary_cents, hourly_cents = excluded.hourly_cents, currency = excluded.currency,
    commission_bps = excluded.commission_bps, note = excluded.note, updated_by = excluded.updated_by, updated_at = now();
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'staff_pay_set', 'staff:' || v_staff, jsonb_build_object('salary_cents', v_sal, 'hourly_cents', v_hr, 'commission_bps', v_bps, 'reason', v_reason));
  return jsonb_build_object('ok', true);
end $$;

create function app.payroll_line_total(l app.payroll_line) returns integer language sql immutable as $$
  select l.salary_cents + round(l.hours * l.hourly_cents)::integer + l.commission_cents + l.adjust_cents $$;

-- Lines for everyone with pay terms or approved commissions not yet paid; adjustments and hours are kept.
create function app.payroll_refresh(p_run uuid) returns void language plpgsql security definer set search_path = app as $$
declare r app.payroll_run; v_days integer;
begin
  select * into r from app.payroll_run where id = p_run for update;
  if r.status <> 'draft' then raise exception 'Only a draft pay run changes. Send it back to draft first.'; end if;
  v_days := r.period_end - r.period_start + 1;
  insert into app.payroll_line (run_id, staff_id, currency)
    select r.id, s.id, coalesce(x.currency, app.setting_text('payroll_currency'), 'USD') from app.staff s left join app.staff_pay x on x.staff_id = s.id
    where s.active and not s.owner and (x.monthly_salary_cents is not null or x.hourly_cents is not null
      or exists (select from app.staff_commission c where c.staff_id = s.id and c.status = 'approved' and (c.payroll_line_id is null or c.payroll_line_id in (select id from app.payroll_line where run_id = r.id))))
  on conflict (run_id, staff_id) do nothing;
  update app.staff_commission set payroll_line_id = null where payroll_line_id in (select id from app.payroll_line where run_id = r.id) and status = 'approved';
  update app.staff_commission c set payroll_line_id = l.id from app.payroll_line l where l.run_id = r.id and c.staff_id = l.staff_id and c.status = 'approved' and c.payroll_line_id is null;
  update app.payroll_line l set salary_cents = coalesce(round(x.monthly_salary_cents * 12.0 / 365 * v_days)::integer, 0), hourly_cents = coalesce(x.hourly_cents, 0),
    commission_cents = coalesce((select sum(amount_cents) from app.staff_commission c where c.payroll_line_id = l.id), 0)::integer
  from app.staff s left join app.staff_pay x on x.staff_id = s.id where l.run_id = r.id and s.id = l.staff_id;
  update app.payroll_line l set total_cents = app.payroll_line_total(l) where l.run_id = r.id;
end $$;

create function app.payroll_run_row(r app.payroll_run) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', r.id, 'start', r.period_start, 'end', r.period_end, 'status', r.status, 'approved_at', r.approved_at, 'paid_at', r.paid_at,
    'by', (select name from app.staff where id = r.created_by), 'sent_by', (select name from app.staff where id = r.sent_by), 'mine', r.created_by = app.me() or r.sent_by = app.me(),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'staff_id', l.staff_id, 'name', s.name, 'role', s.role, 'salary_cents', l.salary_cents, 'hours', l.hours, 'hourly_cents', l.hourly_cents,
       'commission_cents', l.commission_cents, 'adjust_cents', l.adjust_cents, 'adjust_note', l.adjust_note, 'total_cents', l.total_cents, 'currency', l.currency, 'paid_at', l.paid_at, 'paid_method', l.paid_method, 'paid_ref', l.paid_ref) order by s.role, s.name), '[]'::jsonb)
       from app.payroll_line l join app.staff s on s.id = l.staff_id where l.run_id = r.id)) $$;

create function app.s_payroll(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare v_last date := (select max(period_end) from app.payroll_run); v_days integer := coalesce((app.setting('payroll_period_days'))::integer, 14);
begin
  perform app.need_role('finance');
  return jsonb_build_object('runs', (select coalesce(jsonb_agg(app.payroll_run_row(r) order by r.period_start desc), '[]'::jsonb) from (select * from app.payroll_run order by period_start desc limit 12) r),
    'next_start', coalesce(v_last + 1, date_trunc('week', current_date)::date - v_days), 'next_end', coalesce(v_last + v_days, date_trunc('week', current_date)::date - 1),
    'currency', app.setting_text('payroll_currency'));
end $$;

create function app.d_payroll(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_step text := p ->> 'step'; r app.payroll_run; l app.payroll_line; v_admin boolean := current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true';
  v_ref text := nullif(trim(p ->> 'reference'), ''); x record;
begin
  perform app.need_role('finance');
  if v_step = 'start' then
    if (p ->> 'end')::date < (p ->> 'start')::date then raise exception 'The period ends after it starts.'; end if;
    if exists (select from app.payroll_run where daterange(period_start, period_end, '[]') && daterange((p ->> 'start')::date, (p ->> 'end')::date, '[]')) then raise exception 'A pay run already covers some of those days.'; end if;
    insert into app.payroll_run (period_start, period_end, created_by) values ((p ->> 'start')::date, (p ->> 'end')::date, app.me()) returning * into r;
    perform app.payroll_refresh(r.id);
    return jsonb_build_object('id', r.id);
  end if;
  select * into r from app.payroll_run where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That pay run is not known.'; end if;
  case v_step
    when 'refresh' then perform app.payroll_refresh(r.id);
    when 'line' then
      if r.status <> 'draft' then raise exception 'Only a draft pay run changes. Send it back to draft first.'; end if;
      update app.payroll_line set hours = coalesce(nullif(p ->> 'hours', '')::numeric, 0), adjust_cents = coalesce(round(nullif(p ->> 'adjust', '')::numeric * 100)::integer, 0),
        adjust_note = nullif(trim(p ->> 'adjust_note'), '') where id = (p ->> 'line_id')::uuid and run_id = r.id returning * into l;
      if not found then raise exception 'That line is not on this pay run.'; end if;
      update app.payroll_line set total_cents = app.payroll_line_total(l) where id = l.id;
    when 'send' then
      if r.status <> 'draft' then raise exception 'This pay run was sent already.'; end if;
      perform app.payroll_refresh(r.id);
      if not exists (select from app.payroll_line where run_id = r.id) then raise exception 'The pay run has no lines. Set pay terms on the team first.'; end if;
      update app.payroll_run set status = 'for_approval', sent_by = app.me() where id = r.id;
      perform app.alert_raise('payroll_approval', 'Pay run ' || to_char(r.period_start, 'FMMon DD') || ' to ' || to_char(r.period_end, 'FMMon DD') || ' waits for approval',
        (select count(*) from app.payroll_line where run_id = r.id) || ' people.', '/staff/payroll', 'payroll:' || r.id);
    when 'back' then
      if r.status <> 'for_approval' then raise exception 'Only a pay run waiting for approval goes back to draft.'; end if;
      update app.payroll_run set status = 'draft' where id = r.id;
    when 'approve' then
      if not v_admin then raise exception 'Only an Admin approves a pay run.'; end if;
      if r.status <> 'for_approval' then raise exception 'Finance sends the pay run for approval first.'; end if;
      update app.payroll_run set status = 'approved', approved_by = app.me(), approved_at = now() where id = r.id;
      for x in select staff_id, total_cents, currency from app.payroll_line where run_id = r.id loop
        perform app.staff_tell(x.staff_id, 'Your pay statement is ready', 'For ' || to_char(r.period_start, 'FMMon DD') || ' to ' || to_char(r.period_end, 'FMMon DD, YYYY') || ': '
          || app.money(x.total_cents) || ' ' || x.currency || '. Open My pay for the lines.', '/staff/pay', 'stub:' || r.id || ':' || x.staff_id);
      end loop;
    when 'paid' then
      if not v_admin then raise exception 'Only an Admin records pay as paid.'; end if;
      if r.status not in ('approved', 'paid') then raise exception 'Approve the pay run first.'; end if;
      if p ->> 'method' not in ('bank', 'etransfer', 'wise', 'cash', 'other') then raise exception 'Pick how it was paid.'; end if;
      if v_ref is null then raise exception 'Give the payment reference.'; end if;
      for x in update app.payroll_line set paid_at = now(), paid_method = p ->> 'method', paid_ref = v_ref
               where run_id = r.id and paid_at is null and (nullif(p ->> 'line_id', '') is null or id = (p ->> 'line_id')::uuid) returning id, staff_id, total_cents, currency loop
        update app.staff_commission set status = 'paid', paid_at = now(), paid_method = 'payroll', paid_ref = v_ref, updated_at = now() where payroll_line_id = x.id and status = 'approved';
        perform app.staff_tell(x.staff_id, 'Your pay of ' || app.money(x.total_cents) || ' ' || x.currency || ' is on its way', 'Sent by ' || replace(p ->> 'method', 'etransfer', 'e-Transfer') || ', reference ' || v_ref || '.', '/staff/pay', 'stubpaid:' || x.id);
      end loop;
      if not exists (select from app.payroll_line where run_id = r.id and paid_at is null) then update app.payroll_run set status = 'paid', paid_at = now() where id = r.id; end if;
    else raise exception 'That step is not known.';
  end case;
  return jsonb_build_object('id', r.id);
end $$;

-- ------------------------------------------------------------------ the company's monthly statement
-- The month in figures. Booked: stays checked out in the month. Cash: payments, refunds and payouts dated in the month.
create function app.company_month(p_month date) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare m date := date_trunc('month', p_month)::date; e date := (date_trunc('month', p_month) + interval '1 month')::date; v jsonb; k record;
  v_stays integer := 0; v_nights integer := 0; v_nights_c bigint := 0; v_clean bigint := 0; v_tax bigint := 0; v_owner bigint := 0; v_fee bigint := 0; v_own bigint := 0; v_damage bigint := 0; q jsonb; s jsonb;
begin
  for k in select b.*, l.owner_id from app.booking b join app.listing l on l.id = b.listing_id
           where b.check_out >= m and b.check_out < e and b.status in ('checked_out', 'completed') and b.source <> 'owner' loop
    select o.quote into q from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by o.accepted_at desc nulls last limit 1;
    v_stays := v_stays + 1; v_nights := v_nights + (k.check_out - k.check_in);
    v_nights_c := v_nights_c + coalesce((q ->> 'nights_cents')::integer, k.total_cents, 0);
    v_clean := v_clean + coalesce((select sum((x ->> 'amount_cents')::integer) from jsonb_array_elements(q -> 'lines') x where x ->> 'code' = 'cleaning'), 0);
    v_tax := v_tax + coalesce((q ->> 'tax_cents')::integer, 0);
    if k.owner_id is not null then s := app.stay_split(k.id); v_owner := v_owner + (s ->> 'owner_cents')::integer; v_fee := v_fee + (s ->> 'fee_cents')::integer;
    else v_own := v_own + coalesce((q ->> 'nights_cents')::integer, k.total_cents, 0); end if;
  end loop;
  v_damage := coalesce((select sum(amount_cents) from app.stay_charge where status = 'captured' and decided_at >= m and decided_at < e), 0);
  v := jsonb_build_object('period', m,
    'booked', jsonb_build_object('stays', v_stays, 'nights', v_nights, 'nights_cents', v_nights_c, 'cleaning_cents', v_clean, 'tax_cents', v_tax,
      'owner_share_cents', v_owner, 'fee_cents', v_fee, 'own_places_cents', v_own, 'damage_cents', v_damage),
    'cash', jsonb_build_object(
      'received_cents', coalesce((select sum(amount_cents) from app.payment where status = 'succeeded' and kind in ('stay', 'extra') and coalesce(settled_at, created_at) >= m and coalesce(settled_at, created_at) < e), 0),
      'refunded_cents', coalesce((select sum(amount_cents) from app.payment where status = 'succeeded' and kind = 'refund' and coalesce(settled_at, created_at) >= m and coalesce(settled_at, created_at) < e), 0),
      'payouts_cents', coalesce((select sum(amount_cents - reversed_cents) from app.payout where status = 'sent' and sent_at >= m and sent_at < e), 0)),
    'costs', jsonb_build_object(
      'expenses_cents', coalesce((select sum(amount_cents) from app.owner_expense where not charge_owner and status <> 'void' and spent_on >= m and spent_on < e), 0),
      'staff_commission_cents', coalesce((select sum(amount_cents) from app.staff_commission where month = m and status <> 'void'), 0),
      'partner_commission_cents', coalesce((select sum(amount_cents) from app.partner_commission where status <> 'void' and created_at >= m and created_at < e), 0),
      'payroll', (select coalesce(jsonb_object_agg(currency, cents), '{}'::jsonb) from (select currency, sum(total_cents) as cents from app.payroll_line where paid_at >= m and paid_at < e group by currency) x)),
    'statements', jsonb_build_object('owners', (select count(*) from app.owner_statement where period = m and status <> 'void'), 'sent', (select count(*) from app.owner_statement where period = m and status = 'sent'),
      'net_to_owners_cents', coalesce((select sum(net_cents) from app.owner_statement where period = m and status <> 'void'), 0)));
  -- BOOOK's own result in CAD: the fees, its own places, cleaning and damage kept, less its costs (pay is in its own currency, shown apart)
  v := v || jsonb_build_object('earned_cents', v_fee + v_own + case when app.setting_text('owner_cleaning_fee_to') = 'owner' then 0 else v_clean end
    + case when coalesce((app.setting('owner_damage_to_owner'))::boolean, true) then 0 else v_damage end,
    'stays', (select coalesce(jsonb_agg(jsonb_build_object('number', b.number, 'listing', l.title, 'check_in', b.check_in, 'check_out', b.check_out, 'owned', l.owner_id is not null,
      'sales', (select name from app.staff where id = b.sales_staff_id)) order by b.check_out), '[]'::jsonb)
      from app.booking b join app.listing l on l.id = b.listing_id where b.check_out >= m and b.check_out < e and b.status in ('checked_out', 'completed') and b.source <> 'owner'));
  return v || jsonb_build_object('result_cents', (v ->> 'earned_cents')::bigint - (v #>> '{costs,expenses_cents}')::bigint - (v #>> '{costs,staff_commission_cents}')::bigint - (v #>> '{costs,partner_commission_cents}')::bigint);
end $$;

create function app.company_statement_build(p_month date) returns uuid language plpgsql security definer set search_path = app as $$
declare m date := date_trunc('month', p_month)::date; v uuid;
begin
  if m >= date_trunc('month', current_date)::date then raise exception 'A month is drafted once it has ended.'; end if;
  insert into app.company_statement (period, figures) values (m, app.company_month(m))
  on conflict (period) do update set figures = excluded.figures, built_at = now() where app.company_statement.status = 'draft'
  returning id into v;
  if v is null then raise exception 'That month''s statement is final. It does not change.'; end if;
  return v;
end $$;

create function app.s_company(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare m date := date_trunc('month', coalesce(nullif(p ->> 'month', '')::date, (date_trunc('month', current_date) - interval '1 month')::date))::date; c app.company_statement;
begin
  perform app.need_role('finance');
  select * into c from app.company_statement where period = m;
  return jsonb_build_object('month', m, 'ended', m < date_trunc('month', current_date)::date, 'status', coalesce(c.status, 'live'), 'note', c.note, 'built_at', c.built_at, 'final_at', c.final_at,
    'final_by', (select name from app.staff where id = c.final_by), 'figures', coalesce(c.figures, app.company_month(m)),
    'months', (select coalesce(jsonb_agg(jsonb_build_object('period', period, 'status', status) order by period desc), '[]'::jsonb) from app.company_statement));
end $$;

create function app.d_company(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare m date := date_trunc('month', (p ->> 'month')::date)::date; v_admin boolean := current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true';
begin
  perform app.need_role('finance');
  if p ->> 'step' = 'build' then perform app.company_statement_build(m);
    update app.company_statement set note = coalesce(nullif(trim(p ->> 'note'), ''), note) where period = m;
  elsif p ->> 'step' = 'final' then
    if not v_admin then raise exception 'Only an Admin makes the company statement final.'; end if;
    perform app.company_statement_build(m);
    update app.company_statement set status = 'final', final_by = app.me(), final_at = now() where period = m and status = 'draft';
  else raise exception 'That step is not known.'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ the tick (hourly with owner money)
create function app.tick_staff_money() returns jsonb language plpgsql security definer set search_path = app as $$
declare v_this date := date_trunc('month', current_date)::date; v_last date := (date_trunc('month', current_date) - interval '1 month')::date; v_n integer := 0;
begin
  v_n := app.commissions_refresh(v_this);
  if extract(day from current_date) <= 10 then v_n := v_n + app.commissions_refresh(v_last); end if;
  if extract(day from current_date) >= coalesce((app.setting('company_statement_day'))::integer, 1) and not exists (select from app.company_statement where period = v_last) then
    perform app.company_statement_build(v_last);
    perform app.alert_raise('company_statement', 'The company statement for ' || to_char(v_last, 'FMMonth YYYY') || ' is drafted', 'Check it and make it final.', '/staff/company?month=' || v_last, 'company:' || v_last);
  end if;
  if exists (select from app.staff_commission where month = v_last and status = 'accrued') then
    perform app.alert_raise('commissions_month', 'Approve the commissions for ' || to_char(v_last, 'FMMonth YYYY'), 'The month has ended and its tiers are final.', '/staff/commissions?month=' || v_last, 'commmonth:' || v_last);
  end if;
  return jsonb_build_object('commission_lines', v_n);
end $$;

-- ------------------------------------------------------------------ the door
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:whoami'' then', 'when ''staff_read:my_pay'' then return app.s_my_pay(p);
    when ''staff_read:commissions'' then return app.s_commissions(p);
    when ''staff_read:payroll'' then return app.s_payroll(p);
    when ''staff_read:company'' then return app.s_company(p);
    when ''staff_do:commission_pay'' then return app.d_commission_pay(p);
    when ''staff_do:payroll'' then return app.d_payroll(p);
    when ''staff_do:company'' then return app.d_company(p);
    when ''admin_read:kpis'' then return app.s_kpis(p);
    when ''admin_read:pay_terms'' then return app.s_pay_terms(p);
    when ''admin_do:commission_approve'' then return app.d_commission_approve(p);
    when ''admin_do:staff_pay_set'' then return app.d_staff_pay_set(p);
    when ''admin_do:credit_set'' then return app.d_credit_set(p);
    when ''staff_read:whoami'' then');

-- the stay page shows who it is credited to and who helped
select pg_temp.patch_fn('app.stay_ops(uuid)'::regprocedure, '''claims'', (select', '''sales'', (select jsonb_build_object(''id'', s.id, ''name'', s.name) from app.booking b join app.staff s on s.id = b.sales_staff_id where b.id = p_booking),
    ''helped'', app.stay_helped(p_booking),
    ''sales_people'', (select coalesce(jsonb_agg(jsonb_build_object(''id'', id, ''name'', name) order by name), ''[]''::jsonb) from app.staff where active and role = ''sales''),
    ''claims'', (select');

update app.schema_marker set version = 34, applied_at = now();
