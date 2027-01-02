-- 0281_expense_receipts: the receipt on an expense, and an expense that comes back every month with a To do (almash REQ-150). See docs/changes.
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


alter table app.owner_expense add column receipt_key text unique, add column receipt_type text check (receipt_type in ('image/jpeg', 'image/png', 'application/pdf')), add column receipt_at timestamptz;

/** A cost that comes back every month. The site never records it: on its day Finance gets a To do and presses Record or Skip. */
create table app.expense_repeat (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references app.listing (id) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  category text not null check (category in ('repair', 'supplies', 'cleaning', 'utilities', 'furnishing', 'other')),
  note text not null check (length(note) between 3 and 500),
  charge_owner boolean not null default false,
  day integer not null check (day between 1 and 31),
  next_on date not null,
  active boolean not null default true,
  created_by uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now()
);
create index expense_repeat_listing on app.expense_repeat (listing_id);
create index expense_repeat_due on app.expense_repeat (next_on) where active;
create index expense_repeat_created_by on app.expense_repeat (created_by);
alter table app.expense_repeat enable row level security;
revoke all on app.expense_repeat from public, anon, authenticated;
grant all on app.expense_repeat to service_role;

/** The day of the month a cost comes back; the last day of a shorter month. */
create function app.month_day(p_month date, p_day integer) returns date
language sql immutable set search_path = app, pg_temp as $$
  select least(date_trunc('month', p_month)::date + p_day - 1, (date_trunc('month', p_month) + interval '1 month')::date - 1) $$;

/** The receipt of an expense: a photo or a PDF. Finance may put a better one in its place; the one before comes back so its file is removed. */
create function app.d_expense_receipt(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare e app.owner_expense;
begin
  perform app.need_role('finance', 'operations');
  select * into e from app.owner_expense where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That expense was not found.'; end if;
  if e.status = 'void' then raise exception 'This expense is void.'; end if;
  if e.receipt_key is not null and current_setting('app.staff_role', true) not in ('finance', 'admin') then raise exception 'It has a receipt already. Finance can put another one in its place.'; end if;
  if coalesce(p ->> 'content_type', '') not in ('image/jpeg', 'image/png', 'application/pdf') or coalesce(p ->> 'key', '') not like 'expenses/%' then raise exception 'Send a photo or a PDF.'; end if;
  update app.owner_expense set receipt_key = p ->> 'key', receipt_type = p ->> 'content_type', receipt_at = now() where id = e.id;
  perform app.activity_add('added', 'listing', e.listing_id::text, 'Receipt added to an expense of ' || app.money(e.amount_cents), '/staff/expenses?on=' || e.id, app.me());
  perform app.live_bump(array['statements']);
  return jsonb_build_object('id', e.id, 'before', nullif(e.receipt_key, p ->> 'key'));
end $$;

create function app.d_expense_repeat_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare l app.listing; v uuid; v_cents integer := app.typed_cents(p ->> 'amount'); v_day integer; v_today date := (now() at time zone 'America/Toronto')::date; v_next date;
begin
  perform app.need_role('finance');
  select * into l from app.listing where id = nullif(p ->> 'listing_id', '')::uuid;
  if not found then raise exception 'Pick the property.'; end if;
  if v_cents is null or v_cents <= 0 then raise exception 'Type the amount.'; end if;
  if length(coalesce(trim(p ->> 'note'), '')) < 3 then raise exception 'Say what it is for.'; end if;
  if coalesce(p ->> 'category', '') not in ('repair', 'supplies', 'cleaning', 'utilities', 'furnishing', 'other') then raise exception 'Pick what kind of expense it is.'; end if;
  begin v_day := (nullif(p ->> 'day', ''))::integer; exception when others then v_day := null; end;
  if v_day is null or v_day not between 1 and 31 then raise exception 'Pick the day of the month, 1 to 31.'; end if;
  v_next := app.month_day(v_today, v_day);
  if v_next < v_today then v_next := app.month_day((v_today + interval '1 month')::date, v_day); end if;
  insert into app.expense_repeat (listing_id, amount_cents, category, note, charge_owner, day, next_on, created_by)
  values (l.id, v_cents, p ->> 'category', left(trim(p ->> 'note'), 500), coalesce(nullif(p ->> 'charge_owner', '')::boolean, false) and l.owner_id is not null, v_day, v_next, app.me()) returning id into v;
  perform app.activity_add('added', 'listing', l.id::text, 'Monthly expense of ' || app.money(v_cents) || ' on ' || l.title, '/staff/expenses?on=' || v, app.me());
  perform app.live_bump(array['statements']);
  return jsonb_build_object('id', v);
end $$;

/** On its day: record it (the bill may be another amount this month), skip this month, or stop it for good. */
create function app.d_expense_repeat_do(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.expense_repeat; v_do text := p ->> 'do'; v_cents integer := app.typed_cents(p ->> 'amount'); x jsonb := '{}';
begin
  perform app.need_role('finance');
  select * into r from app.expense_repeat where id = (p ->> 'id')::uuid for update;
  if not found or not r.active then raise exception 'That monthly expense was not found.'; end if;
  if coalesce(v_do, '') not in ('record', 'skip', 'stop') then raise exception 'Pick what to do.'; end if;
  if v_do <> 'stop' and r.next_on > (now() at time zone 'America/Toronto')::date then raise exception 'It is done for this month. It comes back on %.', to_char(r.next_on, 'FMMonth FMDD'); end if;
  if v_do = 'record' then
    x := app.d_expense_add(jsonb_build_object('listing_id', r.listing_id, 'amount', (coalesce(v_cents, r.amount_cents) / 100.0)::text, 'category', r.category, 'note', r.note, 'charge_owner', r.charge_owner, 'spent_on', r.next_on, 'paid_with', 'company'));
  end if;
  update app.todo set done_at = now(), closed_note = case v_do when 'record' then 'It is recorded' when 'skip' then 'Skipped this month' else 'It is stopped' end where ref = 'exprepeat:' || r.id || ':' || r.next_on and done_at is null;
  if v_do = 'stop' then update app.expense_repeat set active = false where id = r.id;
  else update app.expense_repeat set next_on = app.month_day((date_trunc('month', r.next_on) + interval '1 month')::date, r.day) where id = r.id; end if;
  perform app.activity_add(case v_do when 'record' then 'added' else 'changed' end, 'listing', r.listing_id::text, 'Monthly expense (' || left(r.note, 100) || '): ' || case v_do when 'record' then 'recorded' when 'skip' then 'skipped this month' else 'stopped' end, '/staff/expenses?on=' || r.id, app.me());
  perform app.live_bump(array['statements', 'todos']);
  return jsonb_build_object('ok', true, 'expense_id', x ->> 'id');
end $$;

/** Once an hour: each monthly expense whose day came is one To do of Finance. */
create function app.expense_repeat_due() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare r record; n integer := 0;
begin
  for r in select x.*, l.title from app.expense_repeat x join app.listing l on l.id = x.listing_id where x.active and x.next_on <= (now() at time zone 'America/Toronto')::date loop
    if app.todo_open('expense_due', 'Record the monthly expense: ' || app.money(r.amount_cents) || ' for ' || r.title, r.note || '. Check the bill, then press Record it or Skip this month.', 'finance', '/staff/expenses?on=' || r.id, 'exprepeat:' || r.id || ':' || r.next_on, 2, r.next_on) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

do $$ declare f text; begin
  foreach f in array array['month_day(date,integer)', 'd_expense_receipt(jsonb)', 'd_expense_repeat_add(jsonb)', 'd_expense_repeat_do(jsonb)', 'expense_repeat_due()'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function app.' || f || ' to service_role';
  end loop;
end $$;

select pg_temp.patch_fn('app.s_expenses(jsonb)'::regprocedure, $o$'reimburse_note', e.reimburse_note, 'mine'$o$, $n$'reimburse_note', e.reimburse_note, 'receipt', e.receipt_type, 'mine'$n$);
select pg_temp.patch_fn('app.s_expenses(jsonb)'::regprocedure, $o$    'listings', ($o$, $n$    'repeats', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'listing', l.title, 'amount_cents', r.amount_cents, 'category', r.category, 'note', r.note, 'charge_owner', r.charge_owner, 'next_on', r.next_on, 'due', r.next_on <= (now() at time zone 'America/Toronto')::date) order by r.next_on, l.title), '[]'::jsonb)
      from app.expense_repeat r join app.listing l on l.id = r.listing_id where r.active),
    'listings', ($n$);
-- the file opens for the roles that see the expenses
select pg_temp.patch_fn('app.s_file(jsonb)'::regprocedure, $o$  if not found then return app.s_supply_claim_doc($o$, $n$  if not found and exists (select from app.owner_expense where id = (p ->> 'id')::uuid and receipt_key is not null) then
    perform app.need_role('finance', 'operations');
    return (select jsonb_build_object('key', receipt_key, 'content_type', receipt_type) from app.owner_expense where id = (p ->> 'id')::uuid);
  end if;
  if f.id is null then return app.s_supply_claim_doc($n$);
select pg_temp.patch_fn('app.upload_known(text)'::regprocedure, $o$where storage_key = p_key limit 1$o$, $n$where storage_key = p_key union all select id from app.owner_expense where receipt_key = p_key limit 1$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_do:expense_void' then$o$, $n$when 'staff_do:expense_receipt' then return app.d_expense_receipt(p);
    when 'staff_do:expense_repeat_add' then return app.d_expense_repeat_add(p);
    when 'staff_do:expense_repeat_do' then return app.d_expense_repeat_do(p);
    when 'staff_do:expense_void' then$n$);

update app.schema_marker set version = 281, applied_at = now();
