-- 0280_invoices_gift_cards: an invoice to any person or company with a page to pay it, and gift cards that pay for a stay (almash REQ-150). See docs/changes.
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


-- ---------------------------------------------------------------- emails to people who have no account here
/** Written here with the money, sent by the site right after and by the minute tick. `once` keeps one email one email. */
create table app.money_mail (
  once text primary key,
  to_email text not null,
  code text not null check (code in ('invoice_sent', 'invoice_receipt', 'invoice_overdue', 'invoice_refund', 'gift_card')),
  data jsonb not null,
  send_after timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index money_mail_due on app.money_mail (send_after) where sent_at is null;

-- ---------------------------------------------------------------- invoices
create sequence app.invoice_number start 1001;
create table app.invoice (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default 'BKI-' || nextval('app.invoice_number'),
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  kind text not null default 'invoice' check (kind in ('invoice', 'gift_card')),
  to_name text not null check (length(to_name) between 2 and 120),
  company text check (length(company) <= 120),
  email text not null check (length(email) <= 200),
  lines jsonb not null default '[]',
  tax_bps integer not null default 0 check (tax_bps between 0 and 3000),
  subtotal_cents integer not null check (subtotal_cents > 0),
  tax_cents integer not null default 0 check (tax_cents >= 0),
  total_cents integer not null check (total_cents = subtotal_cents + tax_cents),
  due_on date not null,
  note text check (length(note) <= 500),
  status text not null default 'draft' check (status in ('draft', 'sent', 'paid', 'void')),
  said_at timestamptz,
  sent_at timestamptz,
  paid_at timestamptz,
  created_by uuid references app.staff (id) on delete set null,
  created_at timestamptz not null default now()
);
create index invoice_list on app.invoice (created_at desc);
create index invoice_open on app.invoice (due_on) where status = 'sent';
create index invoice_created_by on app.invoice (created_by);
create table app.invoice_payment (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references app.invoice (id) on delete restrict,
  kind text not null check (kind in ('payment', 'refund')),
  method text not null check (method in ('etransfer', 'cash', 'other')),
  amount_cents integer not null check (amount_cents > 0),
  bank_ref text check (length(bank_ref) <= 80),
  note text check (length(note) <= 500),
  created_by uuid references app.staff (id) on delete set null,
  at timestamptz not null default now()
);
create index invoice_payment_invoice on app.invoice_payment (invoice_id, at);
create index invoice_payment_at on app.invoice_payment (at);
create index invoice_payment_created_by on app.invoice_payment (created_by);

-- ---------------------------------------------------------------- gift cards
/** The balance can never go below zero or above what was paid: the table itself refuses it, and every use locks the card first. */
create table app.gift_card (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null unique references app.invoice (id) on delete restrict,
  code text not null unique,
  amount_cents integer not null check (amount_cents > 0),
  balance_cents integer not null default 0 check (balance_cents between 0 and amount_cents),
  from_name text not null check (length(from_name) between 2 and 120),
  to_name text check (length(to_name) <= 120),
  to_email text check (length(to_email) <= 200),
  message text check (length(message) <= 300),
  send_on date,
  status text not null default 'waiting' check (status in ('waiting', 'active', 'void')),
  activated_at timestamptz,
  created_at timestamptz not null default now()
);
create table app.gift_move (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references app.gift_card (id) on delete restrict,
  what text not null check (what in ('paid_in', 'used', 'back', 'refunded')),
  amount_cents integer not null check (amount_cents > 0),
  payment_id uuid unique references app.payment (id) on delete restrict,
  staff_id uuid references app.staff (id) on delete set null,
  at timestamptz not null default now()
);
create index gift_move_card on app.gift_move (card_id, at);
create index gift_move_staff on app.gift_move (staff_id);
do $$ declare t text; begin
  foreach t in array array['money_mail', 'invoice', 'invoice_payment', 'gift_card', 'gift_move'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
    execute format('grant all on app.%I to service_role', t);
  end loop;
end $$;
revoke all on sequence app.invoice_number from public, anon, authenticated;
grant usage on sequence app.invoice_number to service_role;

-- a stay may be paid with a gift card: it is a payment of its own kind, never cash that came in
alter table app.payment drop constraint payment_method_check, add constraint payment_method_check check (method in ('card', 'etransfer', 'cash', 'other', 'gift'));
alter table app.payment drop constraint payment_provider_check, add constraint payment_provider_check check (provider in ('stripe', 'helcim', 'airwallex', 'fake', 'manual', 'gift'));
alter table app.payment add constraint payment_gift check ((method = 'gift') = (provider = 'gift'));

insert into app.setting (key, value, label, is_public) values
  ('gift_cards', '{"on": false, "min_cents": 2500, "max_cents": 100000}', 'Gift cards: sell them on the site, and the smallest and largest amount. Cards already sold keep working while this is off', false),
  ('invoice_reminders', '{"on": false, "days_after": 1}', 'Invoices: one reminder by email when an invoice is not paid after its due day. While it is off nobody gets one', false)
on conflict (key) do nothing;
insert into app.ledger_account (code, name, type, cra_line) values ('2300', 'Gift cards not used yet', 'liability', null), ('4300', 'Other invoices', 'revenue', '101') on conflict (code) do nothing;

-- ---------------------------------------------------------------- how it works
create function app.money_mail_add(p_once text, p_to text, p_code text, p_name text, p_title text, p_body text, p_url text, p_facts jsonb, p_note text default null, p_after timestamptz default now()) returns void
language sql security definer set search_path = app, pg_temp as $$
  insert into app.money_mail (once, to_email, code, data, send_after) values (p_once, p_to, p_code, jsonb_strip_nulls(jsonb_build_object('name', p_name, 'title', p_title, 'body', p_body, 'url', p_url, 'facts', p_facts, 'note', nullif(p_note, ''))), coalesce(p_after, now())) on conflict (once) do nothing $$;
create function app.money_mails() returns jsonb
language sql security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('once', m.once, 'to', m.to_email, 'code', m.code, 'data', m.data) order by m.send_after), '[]'::jsonb) from (select * from app.money_mail where sent_at is null and send_after <= now() order by send_after limit 50) m $$;
create function app.money_mail_sent(p_once text) returns void
language sql security definer set search_path = app, pg_temp as $$ update app.money_mail set sent_at = now() where once = p_once and sent_at is null $$;

/** What came in on an invoice, less what went back. */
create function app.invoice_paid_cents(p_invoice uuid) returns integer
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(sum(case kind when 'refund' then -amount_cents else amount_cents end), 0)::integer from app.invoice_payment where invoice_id = p_invoice $$;
create function app.invoice_open_cents(i app.invoice) returns integer
language sql stable security definer set search_path = app, pg_temp as $$ select case when i.status = 'sent' then greatest(i.total_cents - app.invoice_paid_cents(i.id), 0) else 0 end $$;

/** A card that is paid for starts to work, and is sent: to the person it is for, on the day the buyer picked, or else to the buyer. */
create function app.gift_start(i app.invoice, p_staff uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.gift_card;
begin
  update app.gift_card set status = 'active', balance_cents = amount_cents, activated_at = now() where invoice_id = i.id and status = 'waiting' returning * into g;
  if not found then return; end if;
  insert into app.gift_move (card_id, what, amount_cents, staff_id) values (g.id, 'paid_in', g.amount_cents, p_staff);
  perform app.gift_mail(g, 'gift:' || g.id, case when g.send_on is not null then (g.send_on + time '09:00') at time zone 'America/Toronto' end);
end $$;
/** The email with the code. It says what is on the card now: part of it may be refunded before the day it goes out. */
create function app.gift_mail(g app.gift_card, p_once text, p_after timestamptz default null) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice;
begin
  select * into i from app.invoice where id = g.invoice_id;
  perform app.money_mail_add(p_once, coalesce(g.to_email, i.email), 'gift_card', case when g.to_email is null then i.to_name else g.to_name end,
    case when g.to_email is null then 'Your BOOOK gift card of ' || app.money(g.balance_cents) else g.from_name || ' sent you a BOOOK gift card of ' || app.money(g.balance_cents) end,
    'It pays for a stay with us. Ask for your dates and sign the agreement. Then type the code on your offer page, under Use a gift card. What is left stays on the card for next time. Keep this email: who has the code can use the card.',
    '/book', jsonb_build_array(jsonb_build_array('Code', g.code), jsonb_build_array('Worth', app.money(g.balance_cents))), g.message, greatest(p_after, now()));
end $$;

/** Money recorded on an invoice, by a person in Finance. Never more than is open. The last of it closes the invoice, and starts a gift card. */
create function app.invoice_pay(p_invoice uuid, p_method text, p_cents integer, p_bank_ref text, p_note text, p_staff uuid) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v_open integer; y app.invoice_payment;
begin
  select * into i from app.invoice where id = p_invoice for update;
  if i.id is null then raise exception 'That invoice was not found.'; end if;
  v_open := app.invoice_open_cents(i);
  if v_open <= 0 then raise exception 'Nothing is open on this invoice.'; end if;
  if p_cents is null or p_cents <= 0 then raise exception 'Type the amount received.'; end if;
  if p_cents > v_open then raise exception 'Only % is open on this invoice.', app.money(v_open); end if;
  insert into app.invoice_payment (invoice_id, kind, method, amount_cents, bank_ref, note, created_by) values (i.id, 'payment', p_method, p_cents, left(p_bank_ref, 80), left(p_note, 500), p_staff) returning * into y;
  -- what they said they sent is here, or a part of it: for the rest they can say it again
  update app.invoice set said_at = null where id = i.id;
  update app.todo set done_at = now(), closed_note = 'The money is recorded' where done_at is null and ref like 'invsaid:' || i.id || ':%';
  if p_cents = v_open then
    update app.invoice set status = 'paid', paid_at = now() where id = i.id returning * into i;
    update app.todo set done_at = now(), closed_note = 'The invoice is paid' where done_at is null and ref = 'invlate:' || i.id;
    if i.kind = 'gift_card' then perform app.gift_start(i, p_staff); end if;
  end if;
  perform app.money_mail_add('invpaid:' || y.id, i.email, 'invoice_receipt', i.to_name, 'We received ' || app.money(p_cents) || ' for ' || i.number, 'Thank you. ' || case when i.status = 'paid' then 'Nothing is open any more.' else app.money(v_open - p_cents) || ' is still open.' end, '/invoice/' || i.token,
    jsonb_build_array(jsonb_build_array('Invoice', i.number), jsonb_build_array('Received', app.money(p_cents)), jsonb_build_array('How', case p_method when 'etransfer' then 'Interac e-Transfer' when 'cash' then 'Cash' else 'Another way, recorded by our team' end)));
  perform app.activity_add('paid', 'invoice', i.id::text, 'Payment recorded on ' || i.number || ': ' || app.money(p_cents), '/staff/invoices?on=' || i.id, p_staff);
  perform app.live_bump(array['money', 'todos']);
  return y.id;
end $$;

-- what Finance does
create function app.s_invoices(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('finance');
  return jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'kind', i.kind, 'to_name', i.to_name, 'company', i.company, 'email', i.email, 'lines', i.lines, 'tax_bps', i.tax_bps, 'subtotal_cents', i.subtotal_cents, 'tax_cents', i.tax_cents, 'total_cents', i.total_cents,
        'due_on', i.due_on, 'note', i.note, 'status', i.status, 'token', i.token, 'said_at', i.said_at, 'sent_at', i.sent_at, 'created_at', i.created_at, 'paid_cents', app.invoice_paid_cents(i.id), 'open_cents', app.invoice_open_cents(i), 'late', i.status = 'sent' and i.due_on < (now() at time zone 'America/Toronto')::date,
        'by', (select name from app.staff where id = i.created_by), 'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', y.kind, 'method', y.method, 'amount_cents', y.amount_cents, 'note', y.note, 'at', y.at, 'by', (select name from app.staff where id = y.created_by)) order by y.at), '[]'::jsonb) from app.invoice_payment y where y.invoice_id = i.id),
        'gift', (select jsonb_build_object('last4', right(g.code, 4), 'amount_cents', g.amount_cents, 'balance_cents', g.balance_cents, 'status', g.status, 'to_name', g.to_name, 'to_email', g.to_email, 'send_on', g.send_on) from app.gift_card g where g.invoice_id = i.id)) order by i.created_at desc), '[]'::jsonb) from (select * from app.invoice order by created_at desc limit 300) i),
    'open_cents', (select coalesce(sum(app.invoice_open_cents(i)), 0) from app.invoice i where i.status = 'sent' and i.kind = 'invoice'),
    'gift_cents', (select coalesce(sum(balance_cents), 0) from app.gift_card where status = 'active'), 'gift_on', coalesce((app.setting('gift_cards') ->> 'on')::boolean, false),
    'reminders_on', coalesce((app.setting('invoice_reminders') ->> 'on')::boolean, false), 'would_remind', (select count(*) from app.invoice_late()),
    'partners', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', coalesce(r.business, r.name)) order by coalesce(r.business, r.name)), '[]'::jsonb) from app.partner r where r.status = 'active'));
end $$;
/** Invoices whose day went by and that got no reminder yet: who would get one. */
create function app.invoice_late() returns setof app.invoice
language sql stable security definer set search_path = app, pg_temp as $$
  select i.* from app.invoice i where i.status = 'sent' and i.kind = 'invoice' and i.due_on + greatest(coalesce((app.setting('invoice_reminders') ->> 'days_after')::integer, 1), 1) <= (now() at time zone 'America/Toronto')::date and i.said_at is null
    and not exists (select from app.money_mail m where m.once = 'invlate:' || i.id) $$;

/** A draft, new or changed. An invoice that is sent keeps its words and amounts: void it and write a new one. */
create function app.d_invoice_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v_lines jsonb := '[]'; v_sub integer := 0; v_cents integer; v_word text; v_bps integer; v_tax integer; n integer; r app.partner; v_name text := nullif(btrim(p ->> 'to_name'), ''); v_company text := nullif(btrim(p ->> 'company'), ''); v_email text := lower(nullif(btrim(p ->> 'email'), '')); v_due date;
begin
  perform app.need_role('finance');
  if nullif(p ->> 'partner_id', '') is not null then
    select * into r from app.partner where id = (p ->> 'partner_id')::uuid;
    if not found then raise exception 'That partner was not found.'; end if;
    v_name := coalesce(v_name, r.name); v_company := coalesce(v_company, r.business); v_email := coalesce(v_email, lower(r.email));
  end if;
  if length(coalesce(v_name, '')) < 2 then raise exception 'Type who the invoice is for.'; end if;
  if coalesce(v_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Type the email the invoice goes to.'; end if;
  for n in 1 .. 5 loop
    v_word := nullif(btrim(p ->> ('item' || n)), ''); v_cents := app.typed_cents(p ->> ('amount' || n));
    continue when v_word is null and v_cents is null;
    if v_word is null or v_cents is null or v_cents <= 0 then raise exception 'Line % needs words and an amount above zero.', n; end if;
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('label', left(v_word, 200), 'amount_cents', v_cents)); v_sub := v_sub + v_cents;
  end loop;
  if v_sub <= 0 then raise exception 'Write at least one line with an amount.'; end if;
  if v_sub > 50000000 then raise exception 'That is more than one invoice can hold.'; end if;
  begin v_bps := round(coalesce(nullif(btrim(p ->> 'tax_pct'), ''), '0')::numeric * 100)::integer; v_due := coalesce(nullif(p ->> 'due_on', '')::date, (now() at time zone 'America/Toronto')::date + 14); exception when others then raise exception 'Check the tax and the due day.'; end;
  if v_bps < 0 or v_bps > 3000 then raise exception 'The tax is a percent from 0 to 30.'; end if;
  if v_due < (now() at time zone 'America/Toronto')::date then raise exception 'The due day is today or later.'; end if;
  perform app.staff_words_check(concat_ws(' ', p ->> 'note', (select string_agg(x ->> 'label', ' ') from jsonb_array_elements(v_lines) x)), array[v_email]);
  v_tax := round(v_sub * v_bps / 10000.0)::integer;
  if nullif(p ->> 'id', '') is null then
    insert into app.invoice (to_name, company, email, lines, tax_bps, subtotal_cents, tax_cents, total_cents, due_on, note, created_by)
    values (left(v_name, 120), left(v_company, 120), v_email, v_lines, v_bps, v_sub, v_tax, v_sub + v_tax, v_due, nullif(btrim(p ->> 'note'), ''), app.me()) returning * into i;
  else
    update app.invoice set to_name = left(v_name, 120), company = left(v_company, 120), email = v_email, lines = v_lines, tax_bps = v_bps, subtotal_cents = v_sub, tax_cents = v_tax, total_cents = v_sub + v_tax, due_on = v_due, note = nullif(btrim(p ->> 'note'), '')
     where id = (p ->> 'id')::uuid and status = 'draft' returning * into i;
    if not found then raise exception 'An invoice that is sent keeps its amounts. Void it and write a new one.'; end if;
  end if;
  perform app.activity_add('saved', 'invoice', i.id::text, 'Invoice ' || i.number || ' written: ' || app.money(i.total_cents), '/staff/invoices?on=' || i.id, app.me());
  return jsonb_build_object('id', i.id, 'number', i.number);
end $$;
create function app.invoice_mail(i app.invoice, p_once text) returns void
language sql security definer set search_path = app, pg_temp as $$
  select app.money_mail_add(p_once, i.email, 'invoice_sent', i.to_name, case i.kind when 'gift_card' then 'Pay for your BOOOK gift card: ' || app.money(i.total_cents) else 'Invoice ' || i.number || ' from BOOOK: ' || app.money(app.invoice_open_cents(i)) end,
    case i.kind when 'gift_card' then 'Your gift card starts to work when your payment is in. The page below shows how to pay.' else 'The page below shows the invoice and how to pay it.' end, '/invoice/' || i.token,
    jsonb_build_array(jsonb_build_array(case i.kind when 'gift_card' then 'Number' else 'Invoice' end, i.number), jsonb_build_array('To pay', app.money(app.invoice_open_cents(i))), jsonb_build_array('Due', to_char(i.due_on, 'FMMonth FMDD, YYYY'))), i.note) $$;
/** Sends it, or sends the same one again. */
create function app.d_invoice_send(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice;
begin
  perform app.need_role('finance');
  select * into i from app.invoice where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That invoice was not found.'; end if;
  if i.status not in ('draft', 'sent') then raise exception 'This invoice is %. There is nothing to send.', i.status; end if;
  if not app.rate_check('invoice:' || i.id, 3, '1 day') then raise exception 'It went out three times today. Call them.'; end if;
  update app.invoice set status = 'sent', sent_at = coalesce(sent_at, now()) where id = i.id returning * into i;
  perform app.invoice_mail(i, 'invoice:' || i.id || ':' || extract(epoch from clock_timestamp())::bigint);
  perform app.activity_add('sent', 'invoice', i.id::text, 'Invoice ' || i.number || ' sent', '/staff/invoices?on=' || i.id, app.me());
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true);
end $$;
create function app.d_invoice_pay(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; v_cents integer := app.typed_cents(p ->> 'amount'); v_method text := p ->> 'method';
begin
  perform app.need_role('finance');
  if coalesce(v_method, '') not in ('etransfer', 'cash', 'other') then raise exception 'Pick how the money arrived.'; end if;
  select * into i from app.invoice where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That invoice was not found.'; end if;
  if exists (select from app.invoice_payment where invoice_id = i.id and kind = 'payment' and method = v_method and amount_cents = v_cents and at > now() - interval '1 minute') then raise exception 'A payment of % was just recorded here. If the same amount came twice, wait one minute.', app.money(v_cents); end if;
  return jsonb_build_object('ok', true, 'payment_id', app.invoice_pay(i.id, v_method, v_cents, null, nullif(btrim(p ->> 'note'), ''), app.me()));
end $$;
/** Finance writes down money that a person sent back, or a payment that was recorded by mistake (then the invoice is open again). */
create function app.d_invoice_refund(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; g app.gift_card; v_cents integer := app.typed_cents(p ->> 'amount'); v_note text := left(nullif(btrim(p ->> 'note'), ''), 300); v_wrong boolean := coalesce(nullif(p ->> 'mistake', '')::boolean, false); v_method text := coalesce(nullif(p ->> 'method', ''), 'etransfer'); y app.invoice_payment; v_after timestamptz;
begin
  perform app.need_role('finance');
  if length(coalesce(v_note, '')) < 5 then raise exception 'Say why the money went back.'; end if;
  if v_method not in ('etransfer', 'cash', 'other') then raise exception 'Pick how the money went back.'; end if;
  select * into i from app.invoice where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That invoice was not found.'; end if;
  if v_cents is null or v_cents <= 0 then raise exception 'Type the amount that went back.'; end if;
  if v_cents > app.invoice_paid_cents(i.id) then raise exception 'Only % was received on this invoice.', app.money(app.invoice_paid_cents(i.id)); end if;
  if exists (select from app.invoice_payment where invoice_id = i.id and kind = 'refund' and amount_cents = v_cents and at > now() - interval '1 minute') then raise exception 'The same amount was just recorded as sent back. Wait one minute.'; end if;
  select * into g from app.gift_card where invoice_id = i.id for update;
  if g.status = 'active' then
    if v_cents > g.balance_cents then raise exception 'Only % is left on this gift card. What was used on a stay goes back through the stay.', app.money(g.balance_cents); end if;
    if v_wrong and g.balance_cents < g.amount_cents then raise exception 'This gift card was used already, so its payment stays. Refund what is left instead.'; end if;
    if v_wrong then update app.gift_card set status = 'waiting', balance_cents = 0, activated_at = null where id = g.id; delete from app.money_mail where once = 'gift:' || g.id and sent_at is null;
    else
      update app.gift_card set balance_cents = balance_cents - v_cents where id = g.id returning * into g;
      -- the code is not out yet: its email says what is left, or is not sent at all
      delete from app.money_mail where once = 'gift:' || g.id and sent_at is null returning send_after into v_after;
      if found and g.balance_cents > 0 then perform app.gift_mail(g, 'gift:' || g.id, v_after); end if;
    end if;
    insert into app.gift_move (card_id, what, amount_cents, staff_id) values (g.id, 'refunded', case when v_wrong then g.balance_cents else v_cents end, app.me());
  end if;
  insert into app.invoice_payment (invoice_id, kind, method, amount_cents, note, created_by) values (i.id, 'refund', v_method, v_cents, case when v_wrong then 'Recorded by mistake: ' else '' end || v_note, app.me()) returning * into y;
  if v_wrong then
    update app.invoice set status = 'sent', paid_at = null where id = i.id and status = 'paid';
    update app.todo set ref = ref || ':' || extract(epoch from now())::bigint where ref = 'invlate:' || i.id and done_at is not null;   -- a late invoice may open one again
  else
    perform app.money_mail_add('invback:' || y.id, i.email, 'invoice_refund', i.to_name, 'We sent ' || app.money(v_cents) || ' back to you', 'It is for ' || i.number || '. An e-Transfer arrives the same day in most cases.', '/invoice/' || i.token, jsonb_build_array(jsonb_build_array('Number', i.number), jsonb_build_array('Sent back', app.money(v_cents))));
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'invoice.refund', i.id::text, jsonb_build_object('amount_cents', v_cents, 'number', i.number, 'reason', v_note, 'mistake', v_wrong));
  perform app.activity_add('refunded', 'invoice', i.id::text, app.money(v_cents) || case when v_wrong then ' taken off ' else ' sent back on ' end || i.number || ': ' || v_note, '/staff/invoices?on=' || i.id, app.me());
  perform app.live_bump(array['money']);
  return jsonb_build_object('ok', true);
end $$;
create function app.d_invoice_void(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice;
begin
  perform app.need_role('finance');
  select * into i from app.invoice where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That invoice was not found.'; end if;
  if i.status not in ('draft', 'sent') then raise exception 'Only an invoice that is not paid can be voided.'; end if;
  if app.invoice_paid_cents(i.id) > 0 then raise exception '% was received on it. Send that back first.', app.money(app.invoice_paid_cents(i.id)); end if;
  update app.invoice set status = 'void' where id = i.id;
  update app.gift_card set status = 'void' where invoice_id = i.id and status = 'waiting';
  update app.todo set done_at = now(), closed_note = 'The invoice was voided' where done_at is null and (ref = 'invlate:' || i.id or ref like 'invsaid:' || i.id || ':%');
  update app.money_mail set sent_at = now() where sent_at is null and once like 'invoice:' || i.id || ':%';
  perform app.activity_add('voided', 'invoice', i.id::text, 'Invoice ' || i.number || ' voided', '/staff/invoices?on=' || i.id, app.me());
  perform app.live_bump(array['money', 'todos']);
  return jsonb_build_object('ok', true);
end $$;
/** The email with the code again, to the address it was for. Staff never see the whole code. */
create function app.d_gift_resend(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.gift_card;
begin
  perform app.need_role('finance');
  select * into g from app.gift_card where invoice_id = (p ->> 'id')::uuid;
  if not found or g.status <> 'active' then raise exception 'This gift card does not work yet, so there is no code to send.'; end if;
  if g.balance_cents = 0 then raise exception 'Nothing is left on this gift card, so there is no code to send.'; end if;
  if not app.rate_check('giftmail:' || g.id, 3, '1 day') then raise exception 'It went out three times today.'; end if;
  perform app.gift_mail(g, 'gift:' || g.id || ':' || extract(epoch from clock_timestamp())::bigint);
  perform app.activity_add('sent', 'invoice', g.invoice_id::text, 'Gift card ending ' || right(g.code, 4) || ' sent again', '/staff/invoices?on=' || g.invoice_id, app.me());
  return jsonb_build_object('ok', true);
end $$;

-- what the person who pays does, with the private link
create function app.invoice_view(p_token text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('number', i.number, 'kind', i.kind, 'to_name', i.to_name, 'company', i.company, 'lines', i.lines, 'tax_bps', i.tax_bps, 'tax_cents', i.tax_cents, 'total_cents', i.total_cents, 'paid_cents', app.invoice_paid_cents(i.id), 'open_cents', app.invoice_open_cents(i),
    'due_on', i.due_on, 'note', i.note, 'status', i.status, 'said_at', i.said_at, 'sent_on', (i.sent_at at time zone 'America/Toronto')::date, 'gift_for', (select g.to_name from app.gift_card g where g.invoice_id = i.id), 'gift_send_on', (select g.send_on from app.gift_card g where g.invoice_id = i.id))
  from app.invoice i where i.token = p_token and length(p_token) >= 32 and i.status <> 'draft' $$;
create function app.invoice_said(p_token text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice;
begin
  select * into i from app.invoice where token = p_token and length(p_token) >= 32 and status <> 'draft' for update;
  if not found then raise exception 'That page was not found.'; end if;
  if app.invoice_open_cents(i) <= 0 or i.said_at is not null then return jsonb_build_object('ok', true); end if;
  update app.invoice set said_at = now() where id = i.id;
  perform app.todo_open('etransfer_said', 'Look for an e-Transfer of ' || app.money(app.invoice_open_cents(i)) || ' for ' || i.number, 'They say they sent it. Record it on the invoice when the money is in.' || case i.kind when 'gift_card' then ' The gift card starts to work then.' else '' end, 'finance', '/staff/invoices?on=' || i.id, 'invsaid:' || i.id || ':' || extract(epoch from now())::bigint, 1, (now() at time zone 'America/Toronto')::date);
  perform app.activity_add('said', 'invoice', i.id::text, i.number || ': they say the e-Transfer is sent', '/staff/invoices?on=' || i.id);
  perform app.live_bump(array['todos', 'money']);
  return jsonb_build_object('ok', true);
end $$;
/** Every quarter of an hour: an invoice past its day is one To do of Finance. The payer gets one email only while the reminders are on. */
create function app.invoice_rounds() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; n integer := 0;
begin
  for i in select * from app.invoice x where x.status = 'sent' and x.kind = 'invoice' and x.due_on < (now() at time zone 'America/Toronto')::date and not exists (select from app.todo t where t.ref = 'invlate:' || x.id) loop
    perform app.todo_open('invoice_late', 'Invoice ' || i.number || ' is not paid: ' || app.money(app.invoice_open_cents(i)), 'It was due ' || to_char(i.due_on, 'FMMonth FMDD') || '. Record the money if it came, or call ' || coalesce(i.company, i.to_name) || '.', 'finance', '/staff/invoices?on=' || i.id, 'invlate:' || i.id, 2, (now() at time zone 'America/Toronto')::date);
  end loop;
  if coalesce((app.setting('invoice_reminders') ->> 'on')::boolean, false) and extract(hour from now() at time zone 'America/Toronto') between 9 and 19 then
    for i in select * from app.invoice_late() loop
      perform app.money_mail_add('invlate:' || i.id, i.email, 'invoice_overdue', i.to_name, 'Invoice ' || i.number || ' was due on ' || to_char(i.due_on, 'FMMonth FMDD'), app.money(app.invoice_open_cents(i)) || ' is still open. If you sent it already, tell us on the page below.', '/invoice/' || i.token,
        jsonb_build_array(jsonb_build_array('Invoice', i.number), jsonb_build_array('To pay', app.money(app.invoice_open_cents(i)))));
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;

-- gift cards on the site
create function app.gift_terms() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', coalesce((c ->> 'on')::boolean, false), 'min_cents', coalesce((c ->> 'min_cents')::integer, 2500), 'max_cents', coalesce((c ->> 'max_cents')::integer, 100000)) from (select coalesce(app.setting('gift_cards'), '{}'::jsonb) as c) x $$;
create function app.gift_code() returns text
language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare a constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; b bytea := uuid_send(gen_random_uuid()); c bytea := uuid_send(gen_random_uuid()); v text := ''; n integer;
begin
  -- 12 letters of 32 each (60 random bits): bytes 6 and 8 of a uuid are not random, so they are left out
  foreach n in array array[0, 1, 2, 3, 4, 5] loop v := v || substr(a, get_byte(b, n) % 32 + 1, 1) || substr(a, get_byte(c, n) % 32 + 1, 1); end loop;
  return 'GIFT-' || substr(v, 1, 4) || '-' || substr(v, 5, 4) || '-' || substr(v, 9, 4);
end $$;
/** Somebody orders a gift card. Nothing works yet: it is an invoice to pay, and the card starts when Finance recorded the money. */
create function app.gift_order(p jsonb, p_key text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare t jsonb := app.gift_terms(); i app.invoice; v_cents integer := app.typed_cents(p ->> 'amount'); v_name text := btrim(coalesce(p ->> 'name', '')); v_email text := lower(btrim(coalesce(p ->> 'email', ''))); v_to text := nullif(btrim(p ->> 'to_name'), ''); v_to_email text := lower(nullif(btrim(p ->> 'to_email'), '')); v_on date; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  if not (t ->> 'on')::boolean then raise exception 'Gift cards are not for sale right now.'; end if;
  if v_cents is null or v_cents < (t ->> 'min_cents')::integer or v_cents > (t ->> 'max_cents')::integer then raise exception 'Pick an amount from % to %.', app.money((t ->> 'min_cents')::integer), app.money((t ->> 'max_cents')::integer); end if;
  if length(v_name) not between 2 and 120 then raise exception 'Type your name.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'Type your email, so we can send the receipt.'; end if;
  if v_to_email is not null and (v_to_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_to_email) > 200) then raise exception 'Check the email of the person it is for.'; end if;
  if length(coalesce(p ->> 'message', '')) > 300 then raise exception 'Keep the message under 300 letters.'; end if;
  if coalesce(p ->> 'message', '') ~* '(https?://|www\.)' then raise exception 'Leave links out of the message.'; end if;
  begin v_on := nullif(p ->> 'send_on', '')::date; exception when others then raise exception 'Pick the day again.'; end;
  if v_on is not null and (v_on < v_today or v_on > v_today + 365) then raise exception 'Pick a day within the next year.'; end if;
  if not app.rate_check('giftorder:' || coalesce(p_key, 'none'), 10, '1 day') or not app.rate_check('giftorder:' || v_email, 5, '1 day') then raise exception 'That is a lot of gift cards in one day. Please write to us and we help you.'; end if;
  insert into app.invoice (kind, to_name, email, lines, subtotal_cents, total_cents, due_on, status, sent_at)
  values ('gift_card', v_name, v_email, jsonb_build_array(jsonb_build_object('label', 'BOOOK gift card' || coalesce(' for ' || left(v_to, 100), ''), 'amount_cents', v_cents)), v_cents, v_cents, v_today + 14, 'sent', now()) returning * into i;
  insert into app.gift_card (invoice_id, code, amount_cents, from_name, to_name, to_email, message, send_on) values (i.id, app.gift_code(), v_cents, v_name, left(v_to, 120), v_to_email, nullif(btrim(p ->> 'message'), ''), v_on);
  perform app.invoice_mail(i, 'invoice:' || i.id || ':first');
  perform app.activity_add('ordered', 'invoice', i.id::text, 'Gift card of ' || app.money(v_cents) || ' ordered: ' || i.number, '/staff/invoices?on=' || i.id);
  perform app.live_bump(array['money']);
  return jsonb_build_object('token', i.token);
end $$;
/** A guest pays what is open on a signed stay with a gift card. The stay is locked first, then the card, so two requests at once can never use the same money.
 *  A wrong code is an answer, not an error: an error would take the count of tries back with it. */
create function app.gift_use(p_token text, p_code text, p_key text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; g app.gift_card; v text := regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g'); v_cents integer; y app.payment;
begin
  if not app.rate_check('giftuse:' || coalesce(p_key, 'none'), 10, '1 hour') then return jsonb_build_object('error', 'That is a lot of tries. Wait an hour, or reply to our email.'); end if;
  select b.* into k from app.offer o join app.booking b on b.id = o.booking_id where o.token = p_token and length(p_token) >= 32 and o.status = 'accepted' for update of b;
  if not found then return jsonb_build_object('error', 'Sign the agreement first, then pay.'); end if;
  if app.stay_shut(k) is not null then return jsonb_build_object('error', app.stay_shut(k) || ' Nothing was taken from your card.'); end if;
  if app.booking_balance_cents(k.id) <= 0 then return jsonb_build_object('error', 'Nothing is open on this stay.'); end if;
  if length(v) = 16 and v like 'GIFT%' then v := substr(v, 5); end if;
  select * into g from app.gift_card where code = 'GIFT-' || substr(v, 1, 4) || '-' || substr(v, 5, 4) || '-' || substr(v, 9) for update;
  if not found or g.status <> 'active' then return jsonb_build_object('error', 'That code does not work. Check it again, or reply to our email.'); end if;
  if g.balance_cents = 0 then return jsonb_build_object('error', 'This gift card is used up.'); end if;
  v_cents := least(g.balance_cents, app.booking_balance_cents(k.id));
  update app.gift_card set balance_cents = balance_cents - v_cents where id = g.id returning * into g;
  -- its own reference for each use: a refund goes back against the use it is for
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, payment_intent, note, settled_at) values (k.id, 'stay', 'gift', v_cents, 'succeeded', 'gift', 'gift:' || g.id || ':' || gen_random_uuid(), 'Gift card ending ' || right(g.code, 4), now()) returning * into y;
  insert into app.gift_move (card_id, what, amount_cents, payment_id) values (g.id, 'used', v_cents, y.id);
  perform app.activity_add('paid', 'booking', k.id::text, app.money(v_cents) || ' paid with a gift card on ' || k.number, '/staff/requests/' || k.id);
  return app.booking_settle(k.id) || jsonb_build_object('payment_id', y.id, 'amount', app.money(v_cents), 'method', 'gift', 'left', app.money(g.balance_cents),
    'replaced', (select coalesce(jsonb_agg(z.provider_ref), '[]'::jsonb) from app.payment z where z.booking_id = k.id and z.kind = 'stay' and z.status = 'pending' and z.provider = 'airwallex' and z.provider_ref is not null and z.amount_cents <> app.pay_now_cents(k.id)));
end $$;
/** A refund that Finance makes on a stay paid with a gift card goes back on that card. */
create function app.gift_back() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := split_part(new.payment_intent, ':', 2)::uuid;
begin
  update app.gift_card set balance_cents = balance_cents + new.amount_cents where id = v;
  if not found then raise exception 'The gift card of this payment was not found.'; end if;
  insert into app.gift_move (card_id, what, amount_cents, payment_id, staff_id) values (v, 'back', new.amount_cents, new.id, app.me());
  return null;
end $$;
create trigger payment_gift_back after insert on app.payment for each row when (new.kind = 'refund' and new.provider = 'gift') execute function app.gift_back();

/** Money that came in or went back, for every report: the stays without what a gift card paid (that came in when the card was sold), and the invoices. */
create view app.cash_moved with (security_invoker = true) as
  select case when y.kind = 'refund' then 'refund' else y.kind end as kind, y.method, y.amount_cents, y.status, coalesce(y.settled_at, y.created_at) as settled_at from app.payment y where y.method <> 'gift'
  union all select case z.kind when 'refund' then 'refund' else 'stay' end, z.method, z.amount_cents, 'succeeded', z.at from app.invoice_payment z;
revoke all on app.cash_moved from public, anon, authenticated;
grant select on app.cash_moved to service_role;

do $$ declare f text; begin
  foreach f in array array['money_mail_add(text,text,text,text,text,text,text,jsonb,text,timestamptz)', 'money_mails()', 'money_mail_sent(text)', 'invoice_paid_cents(uuid)', 'invoice_open_cents(app.invoice)', 'gift_start(app.invoice,uuid)', 'gift_mail(app.gift_card,text,timestamptz)', 'invoice_pay(uuid,text,integer,text,text,uuid)', 's_invoices(jsonb)', 'invoice_late()',
    'd_invoice_save(jsonb)', 'invoice_mail(app.invoice,text)', 'd_invoice_send(jsonb)', 'd_invoice_pay(jsonb)', 'd_invoice_refund(jsonb)', 'd_invoice_void(jsonb)', 'd_gift_resend(jsonb)', 'invoice_view(text)', 'invoice_said(text)', 'invoice_rounds()', 'gift_terms()', 'gift_code()', 'gift_order(jsonb,text)', 'gift_use(text,text,text)', 'gift_back()'] loop
    execute 'revoke all on function app.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function app.' || f || ' to service_role';
  end loop;
end $$;

-- the offer page offers the field for a code once there is a card that can pay
select pg_temp.patch_fn('app.offer_view(text)'::regprocedure, $o$'plan', app.pay_plan_json(k.id),$o$, $n$'plan', app.pay_plan_json(k.id), 'gift_cards', exists (select from app.gift_card g where g.status = 'active' and g.balance_cents > 0),$n$);
-- ---------------------------------------------------------------- the reports, the books and the bank emails
select pg_temp.patch_fn('app.s_money(jsonb)'::regprocedure, $o$from app.payment where status = 'succeeded' and settled_at >=$o$, $n$from app.cash_moved where status = 'succeeded' and settled_at >=$n$);
select pg_temp.patch_fn('app.api_money_days(date,date)'::regprocedure, $o$from app.payment y where y.status$o$, $n$from app.cash_moved y where y.status$n$);
select pg_temp.patch_fn('app.api_money_summary(date,date)'::regprocedure, $o$from app.payment y where y.status$o$, $n$from app.cash_moved y where y.status$n$);
select pg_temp.patch_fn('app.company_month(date)'::regprocedure, $o$from app.payment where status = 'succeeded' and kind in ('stay', 'extra') and coalesce(settled_at, created_at) >= m and coalesce(settled_at, created_at) < e$o$, $n$from app.cash_moved where status = 'succeeded' and kind in ('stay', 'extra') and settled_at >= m and settled_at < e$n$);
select pg_temp.patch_fn('app.company_month(date)'::regprocedure, $o$from app.payment where status = 'succeeded' and kind = 'refund' and coalesce(settled_at, created_at) >= m and coalesce(settled_at, created_at) < e$o$, $n$from app.cash_moved where status = 'succeeded' and kind = 'refund' and settled_at >= m and settled_at < e$n$);
-- what invoices brought in, without their tax; a gift card counts when a stay uses it
select pg_temp.patch_fn('app.company_month(date)'::regprocedure, $o$'damage_cents', v_damage),$o$, $n$'damage_cents', v_damage,
      'invoices_cents', coalesce((select sum(round(case z.kind when 'refund' then -z.amount_cents else z.amount_cents end * i.subtotal_cents::numeric / i.total_cents)) from app.invoice_payment z join app.invoice i on i.id = z.invoice_id where i.kind = 'invoice' and z.at >= m and z.at < e), 0)),$n$);
select pg_temp.patch_fn('app.company_month(date)'::regprocedure, $o$'earned_cents', v_fee + v_own + case$o$, $n$'earned_cents', v_fee + v_own + (v #>> '{booked,invoices_cents}')::bigint + case$n$);
select pg_temp.patch_fn('app.ledger_money_in(text,text,app.payment,jsonb,text)'::regprocedure, $o$v_cash text := case when x.method = 'card' then '1000' else '1010' end$o$, $n$v_cash text := case x.method when 'card' then '1000' when 'gift' then '2300' else '1010' end$n$);
select pg_temp.patch_fn('app.ledger_extra_post(text,integer,text)'::regprocedure, $o$v_cash text; v_day date;$o$, $n$v_cash text; v_day date; z app.invoice_payment; n app.invoice; v_sign integer; v_was bigint; v_tax bigint;$n$);
select pg_temp.patch_fn('app.ledger_extra_post(text,integer,text)'::regprocedure, $o$coalesce(case when x.method = 'card' then '1000' end, v_cash, '1000')$o$, $n$coalesce(case x.method when 'card' then '1000' when 'gift' then '2300' end, v_cash, '1000')$n$);
select pg_temp.patch_fn('app.ledger_extra_post(text,integer,text)'::regprocedure, $o$case x.method when 'card' then 'Card payment for stay '$o$, $n$case x.method when 'card' then 'Card payment for stay ' when 'gift' then 'Gift card used for stay '$n$);
select pg_temp.patch_fn('app.ledger_extra_post(text,integer,text)'::regprocedure, $o$    else raise exception 'No posting rule for %.', p_key;$o$, $n$    when 50 then select * into z from app.invoice_payment where id = p_i::uuid; select * into n from app.invoice where id = z.invoice_id;
      -- a gift card is money we hold until a stay uses it. An invoice is what it is for and its tax: the tax is counted on all that came in so far, so parts add up to the cent
      v_sign := case z.kind when 'refund' then -1 else 1 end;
      select coalesce(sum(case q.kind when 'refund' then -q.amount_cents else q.amount_cents end), 0) into v_was from app.invoice_payment q where q.invoice_id = n.id and (q.at, q.id) < (z.at, z.id);
      v_tax := case when n.kind = 'gift_card' then 0 else round((v_was + v_sign * z.amount_cents) * n.tax_cents::numeric / n.total_cents) - round(v_was * n.tax_cents::numeric / n.total_cents) end;
      perform app.ledger_post(p_key, 'invoice_' || z.kind, app.ledger_day(z.at), n.number, case z.kind when 'refund' then 'Sent back on ' else 'Payment of ' end || n.number,
        jsonb_build_array(jsonb_build_object('a', '1010', 'cents', v_sign * z.amount_cents), jsonb_build_object('a', '2100', 'cents', -v_tax), jsonb_build_object('a', case n.kind when 'gift_card' then '2300' else '4300' end, 'cents', v_tax - v_sign * z.amount_cents)));
    else raise exception 'No posting rule for %.', p_key;$n$);
select pg_temp.patch_fn('app.ledger_extra_due(integer)'::regprocedure, $o$    union all select 'payout:' || y.id, 60,$o$, $n$    union all select 'invpay:' || z.id, 50, z.id::text from app.invoice_payment z where not exists (select from app.journal j where j.source_key = 'invpay:' || z.id)
    union all select 'payout:' || y.id, 60,$n$);
-- the bank's email names an invoice by its number (BKI-1001); a person in Finance records it
select pg_temp.patch_fn('app._mail_numbers(text)'::regprocedure, $o$(BK[ -]?[0-9]+)$o$, $n$(BKI?[ -]?[0-9]+)$n$);
select pg_temp.patch_fn('app._bank_owed()'::regprocedure, $o$where m.status in ('sent', 'disputed')$o$, $n$where m.status in ('sent', 'disputed')
  union all
  select 'invoice:' || i.id, i.number, array_remove(array[i.to_name, i.company], null), app.invoice_open_cents(i)::bigint, null, '/staff/invoices?on=' || i.id from app.invoice i where i.status = 'sent' and app.invoice_open_cents(i) > 0$n$);
select pg_temp.patch_fn('app._bank_paid(date)'::regprocedure, $o$and coalesce(y.settled_at, y.created_at) >= p_since::timestamp at time zone 'America/Toronto'$o$, $n$and coalesce(y.settled_at, y.created_at) >= p_since::timestamp at time zone 'America/Toronto'
  union all
  select 'invoice:' || i.id, i.number, array_remove(array[i.to_name, i.company], null), z.amount_cents::bigint, (z.at at time zone 'America/Toronto')::date, z.bank_ref, z.id::text from app.invoice_payment z join app.invoice i on i.id = z.invoice_id
   where z.kind = 'payment' and z.method in ('etransfer', 'other') and z.at >= p_since::timestamp at time zone 'America/Toronto'$n$);
select pg_temp.patch_fn('app._bank_record(text,bigint,date,text,uuid)'::regprocedure, $o$  if p_item like 'claim:%' then$o$, $n$  if p_item like 'invoice:%' then
    if p_staff is null then raise exception 'A person in Finance records money for an invoice or a gift card.' using errcode = 'P0001'; end if;
    return app.invoice_pay(v_id, 'etransfer', p_amount_cents::integer, p_bank_reference, 'e-Transfer sent ' || p_day, p_staff)::text;
  end if;
  if p_item like 'claim:%' then$n$);
select pg_temp.patch_fn('app._bank_judge(app.bank_receipt)'::regprocedure, $o$  return v_fit || jsonb_build_object('do', 'record');$o$, $n$  if o.item like 'invoice:%' then return v_fit || jsonb_build_object('do', 'ask', 'why', 'A person in Finance records money for an invoice or a gift card.'); end if;
  return v_fit || jsonb_build_object('do', 'record');$n$);
select pg_temp.patch_fn('app._bank_pick(uuid,text,text)'::regprocedure, $o$  if k.item is null then$o$, $n$  if k.item like 'invoice:%' then raise exception 'A person in Finance records money for an invoice or a gift card.' using errcode = 'P0001'; end if;
  if k.item is null then$n$);
select pg_temp.patch_fn('app.bank_receipt_mails()'::regprocedure, $o$'confirmed', k.status$o$, $n$'paid_cents', app.booking_paid_cents(k.id), 'confirmed', k.status$n$);
select pg_temp.patch_fn('app.bank_receipt_mails()'::regprocedure, $o$and mailed_at is null order$o$, $n$and mailed_at is null and item not like 'invoice:%' order$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_read:money' then$o$, $n$when 'staff_read:invoices' then return app.s_invoices(p);
    when 'staff_do:invoice_save' then return app.d_invoice_save(p);
    when 'staff_do:invoice_send' then return app.d_invoice_send(p);
    when 'staff_do:invoice_pay' then return app.d_invoice_pay(p);
    when 'staff_do:invoice_refund' then return app.d_invoice_refund(p);
    when 'staff_do:invoice_void' then return app.d_invoice_void(p);
    when 'staff_do:gift_resend' then return app.d_gift_resend(p);
    when 'staff_read:money' then$n$);

update app.schema_marker set version = 280, applied_at = now();
