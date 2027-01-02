-- 0305_deposit_on_invoice: an invoice for a stay may use the deposit hold of that stay, and everybody keeps two days between two
-- marketing emails; property owners and partners are greeted on holidays (almash REQ-150, REQ-132). See docs/changes/0305-deposit-on-invoice.md.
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

-- ================================================================ 1. the held deposit on an invoice
-- A draft keeps the wish. Sending it sets the amount: what is held or what the invoice asks, the lower one. Until Finance takes it
-- the hold on the card stays as it is, so voiding the invoice changes nothing at the bank. While an invoice uses it the hold never
-- goes back and no charge takes it. Taking it has two steps: asked (here), then the answer of the card processor. What is left
-- over is held again.
alter table app.invoice
  add column booking_id uuid references app.booking (id) on delete restrict,
  add column use_deposit boolean not null default false,
  add column deposit_cents integer not null default 0,
  add column deposit_hold uuid references app.payment (id) on delete restrict,
  add column deposit_asked_at timestamptz,
  add column deposit_asked_by uuid references app.staff (id) on delete set null,
  add column deposit_taken_at timestamptz,
  add constraint invoice_deposit_amount check (deposit_cents between 0 and total_cents),
  add constraint invoice_deposit_stay check (booking_id is not null or not use_deposit and deposit_cents = 0);
create index invoice_booking on app.invoice (booking_id);
create index invoice_deposit_hold on app.invoice (deposit_hold);
create index invoice_deposit_asked_by on app.invoice (deposit_asked_by);
-- one invoice at a time uses the hold of a stay
create unique index invoice_deposit_one on app.invoice (booking_id) where status = 'sent' and deposit_cents > 0 and deposit_taken_at is null;
alter table app.invoice_payment drop constraint invoice_payment_method_check, add constraint invoice_payment_method_check check (method in ('etransfer', 'cash', 'other', 'deposit'));

/** What an invoice uses of a hold that is not taken yet. */
create function app.invoice_deposit_waits(i app.invoice) returns integer
language sql immutable set search_path = app, pg_temp as $$ select case when i.status = 'sent' and i.deposit_taken_at is null then i.deposit_cents else 0 end $$;
/** The hold of a stay that is on the card now. */
create function app.stay_hold(p_booking uuid) returns app.payment
language sql stable security definer set search_path = app, pg_temp as $$
  select y from app.payment y where y.booking_id = p_booking and y.kind = 'deposit_hold' and y.status = 'held' order by y.created_at desc limit 1 $$;
create or replace function app.invoice_open_cents(i app.invoice) returns integer
language sql stable security definer set search_path = app, pg_temp as $$
  select case when i.status = 'sent' then greatest(i.total_cents - app.invoice_paid_cents(i.id) - app.invoice_deposit_waits(i), 0) else 0 end $$;

/** The stay of a draft and the tick "Use the held deposit". A form without the stay changes nothing. */
create function app.invoice_stay_set(p_invoice uuid, p jsonb) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_stay uuid := nullif(p ->> 'booking_id', '')::uuid; v_use boolean := coalesce(nullif(p ->> 'use_deposit', '')::boolean, false); k app.booking; v_guest text; v_to text;
begin
  if not p ? 'booking_id' then return; end if;
  if v_stay is null and v_use then raise exception 'Pick the stay whose deposit to use.'; end if;
  if v_stay is not null then
    select * into k from app.booking where id = v_stay;
    if not found then raise exception 'That stay was not found.'; end if;
    if v_use then
      select lower(c.email) into v_guest from app.customer c where c.id = k.customer_id;
      select i.email into v_to from app.invoice i where i.id = p_invoice;
      if v_to is distinct from v_guest then raise exception 'The deposit is money of the guest of %. Send this invoice to the email of that guest, or take the tick away.', k.number; end if;
      if (app.stay_hold(k.id)).id is null then raise exception 'No deposit is held for % now, so there is none to use.', k.number; end if;
    end if;
  end if;
  update app.invoice set booking_id = v_stay, use_deposit = v_use where id = p_invoice and status = 'draft';
end $$;

/** At the send: the amount, and the To do of Finance to take it. */
create function app.invoice_deposit_set(p_invoice uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; h app.payment; v_number text; v_other text;
begin
  select * into i from app.invoice where id = p_invoice for update;
  select number into v_number from app.booking where id = i.booking_id;
  select * into h from app.payment y where y.booking_id = i.booking_id and y.kind = 'deposit_hold' and y.status = 'held' order by y.created_at desc limit 1 for update;
  if h.id is null then raise exception 'The deposit of % is not held any more. Change the invoice and take the tick away.', v_number; end if;
  select x.number into v_other from app.invoice x where x.booking_id = i.booking_id and app.invoice_deposit_waits(x) > 0;
  if v_other is not null then raise exception 'Invoice % uses this deposit. Take it there or void that invoice first.', v_other; end if;
  update app.invoice set deposit_cents = least(h.amount_cents, i.total_cents) where id = i.id returning * into i;
  perform app.todo_open('invoice_deposit', 'Take ' || app.money(i.deposit_cents) || ' from the deposit of ' || v_number || ' for ' || i.number, 'The guest has the invoice. Press Take it from the deposit on the invoice. Until then the hold stays on the card.', 'finance', '/staff/invoices?on=' || i.id, 'invdep:' || i.id, 2, (now() at time zone 'America/Toronto')::date);
end $$;

/** Finance takes it, step 1: this press alone may ask the card processor. An ask with no answer may be repeated after two minutes: the processor takes the same hold once. */
create function app.d_invoice_deposit_take(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; h app.payment; v_cents integer; v_limit integer := (app.setting('damage_capture_limit_cents'))::integer;
begin
  perform app.need_role('finance');
  select * into i from app.invoice where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That invoice was not found.'; end if;
  if i.deposit_taken_at is not null then raise exception 'The deposit was taken for this invoice already.'; end if;
  if app.invoice_deposit_waits(i) = 0 then raise exception 'This invoice uses no held deposit.'; end if;
  if i.deposit_asked_at > now() - interval '2 minutes' then raise exception 'It is being taken right now. Look again in two minutes.'; end if;
  -- an ask with no answer is asked again for the same hold, never for a newer one
  select * into h from app.payment y where y.booking_id = i.booking_id and y.kind = 'deposit_hold' and (case when i.deposit_hold is null then y.status = 'held' else y.id = i.deposit_hold end) order by y.created_at desc limit 1 for update;
  if h.id is null then raise exception 'The deposit of this stay is not held any more.'; end if;
  v_cents := least(i.deposit_cents, h.amount_cents);
  if v_cents > v_limit and not (current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true') then raise exception 'More than % from a deposit is taken by an Admin.', app.money(v_limit); end if;
  update app.invoice set deposit_hold = h.id, deposit_asked_at = now(), deposit_asked_by = app.me() where id = i.id;
  return jsonb_build_object('id', i.id, 'number', i.number, 'stay', (select number from app.booking where id = i.booking_id), 'booking_id', i.booking_id, 'provider', h.provider, 'payment_intent', h.payment_intent, 'customer', h.provider_customer, 'capture_cents', v_cents, 'rest_cents', h.amount_cents - v_cents);
end $$;
/** The bank let the hold go before it was taken: the guest pays the amount another way. */
create function app.invoice_deposit_gone(i app.invoice) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.invoice set deposit_cents = 0, use_deposit = false where id = i.id;
  update app.todo set done_at = now(), closed_note = 'The hold ran out' where done_at is null and ref = 'invdep:' || i.id;
  select app.todo_open('invoice_deposit', 'The deposit for ' || i.number || ' ran out: ' || app.money(i.deposit_cents) || ' is open again', 'The bank let the hold go before it was taken. Send the invoice again, so the guest knows what to pay.', 'finance', '/staff/invoices?on=' || i.id, 'invdepend:' || i.id, 1, (now() at time zone 'America/Toronto')::date) $$;
/** Step 2, the answer: taken (the invoice has its money) or refused (the hold and the invoice are as before). The same answer again changes nothing. */
create function app.invoice_deposit_result(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; h app.payment; v_stay text; v_cents integer; y app.invoice_payment; v_rest text;
begin
  select * into i from app.invoice where id = (p ->> 'id')::uuid for update;
  if i.deposit_taken_at is not null or i.deposit_asked_at is null then return jsonb_build_object('ok', i.deposit_taken_at is not null, 'repeat', true); end if;
  select number into v_stay from app.booking where id = i.booking_id;
  if not coalesce((p ->> 'ok')::boolean, false) then
    perform app.alert_raise('payment_failed', 'The deposit for ' || i.number || ' was not taken', 'The card processor refused to take ' || app.money(i.deposit_cents) || ' from the hold of ' || v_stay || '. Nothing was taken. Try again, or void the invoice.', '/staff/invoices?on=' || i.id, 'invdepfail:' || i.id || ':' || extract(epoch from i.deposit_asked_at)::bigint);
    update app.invoice set deposit_asked_at = null, deposit_hold = null, deposit_asked_by = null where id = i.id;
    if (app.stay_hold(i.booking_id)).id is null then perform app.invoice_deposit_gone(i); end if;
    return jsonb_build_object('ok', false);
  end if;
  select * into h from app.payment where id = i.deposit_hold for update;
  v_cents := least(i.deposit_cents, h.amount_cents);
  update app.payment set status = 'captured', captured_cents = v_cents, settled_at = now(), created_by = coalesce(created_by, i.deposit_asked_by), note = left(coalesce(note || ' ', '') || app.money(v_cents) || ' used on invoice ' || i.number || '.', 500) where id = h.id;
  insert into app.invoice_payment (invoice_id, kind, method, amount_cents, note, created_by) values (i.id, 'payment', 'deposit', v_cents, 'From the deposit of ' || v_stay, i.deposit_asked_by) returning * into y;
  update app.invoice set deposit_cents = v_cents, deposit_taken_at = now() where id = i.id returning * into i;
  if app.invoice_open_cents(i) = 0 then
    update app.invoice set status = 'paid', paid_at = now(), said_at = null where id = i.id;
    update app.todo set done_at = now(), closed_note = 'The invoice is paid' where done_at is null and (ref = 'invlate:' || i.id or ref like 'invsaid:' || i.id || ':%');
  end if;
  update app.todo set done_at = now(), closed_note = 'The deposit is taken' where done_at is null and ref = 'invdep:' || i.id;
  v_rest := case when h.amount_cents > v_cents then ' The other ' || app.money(h.amount_cents - v_cents) || ' of your deposit was not taken.' else '' end;
  perform app.money_mail_add('invpaid:' || y.id, i.email, 'invoice_receipt', i.to_name, 'We used ' || app.money(v_cents) || ' of your deposit for ' || i.number,
    'This amount was taken from the deposit hold on your card. ' || case when app.invoice_open_cents(i) = 0 then 'Nothing is open on the invoice any more.' else app.money(app.invoice_open_cents(i)) || ' is still open on the invoice.' end || v_rest, '/invoice/' || i.token,
    jsonb_build_array(jsonb_build_array('Invoice', i.number), jsonb_build_array('Stay', v_stay), jsonb_build_array('From your deposit', app.money(v_cents))));
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(i.deposit_asked_by::text, 'system'), 'invoice.deposit', i.id::text, jsonb_build_object('amount_cents', v_cents, 'number', i.number, 'stay', v_stay));
  perform app.activity_add('captured', 'booking', i.booking_id::text, app.money(v_cents) || ' of the deposit of ' || v_stay || ' used on invoice ' || i.number, '/staff/requests/' || i.booking_id, i.deposit_asked_by);
  perform app.activity_add('paid', 'invoice', i.id::text, app.money(v_cents) || ' taken from the deposit of ' || v_stay || ' for ' || i.number, '/staff/invoices?on=' || i.id, i.deposit_asked_by);
  perform app.live_bump(array['money', 'todos', 'requests']);
  return jsonb_build_object('ok', true);
end $$;
/** What was left over is held again on the same card. Without it (the card said no) Finance knows that nothing is held any more. */
create function app.invoice_deposit_rest(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice; h app.payment; v_cents integer; v_stay text;
begin
  select * into i from app.invoice where id = (p ->> 'id')::uuid for update;
  select * into h from app.payment where id = i.deposit_hold;
  v_cents := h.amount_cents - h.captured_cents;
  if i.deposit_taken_at is null or h.status <> 'captured' or v_cents <= 0 then return jsonb_build_object('ok', false); end if;
  if exists (select from app.payment x where x.provider_ref = p ->> 'ref') then return jsonb_build_object('ok', true); end if;
  select number into v_stay from app.booking where id = i.booking_id;
  if coalesce((p ->> 'ok')::boolean, false) then
    if (app.stay_hold(i.booking_id)).id is not null then return jsonb_build_object('ok', true, 'extra', true); end if;
    insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, payment_intent, provider_customer, note, settled_at)
    values (i.booking_id, 'deposit_hold', 'card', v_cents, 'held', h.provider, p ->> 'ref', p ->> 'ref', h.provider_customer, 'What invoice ' || i.number || ' left over', now());
  else
    perform app.todo_open('deposit', 'The other ' || app.money(v_cents) || ' of the deposit of ' || v_stay || ' is not held any more', 'Invoice ' || i.number || ' used a part. The card refused a new hold for the rest. If the stay needs it, agree with the guest what happens next.', 'finance', '/staff/requests/' || i.booking_id, 'invrest:' || i.id, 2, (now() at time zone 'America/Toronto')::date);
  end if;
  perform app.live_bump(array['money', 'requests']);
  return jsonb_build_object('ok', true);
end $$;

/** A hold that an invoice uses stays: it is not given back and no charge takes it, whoever asks. A renewed hold takes its place first. When the
 *  card network lets it go by itself, the amount is open on the invoice again. */
create function app.payment_invoice_keeps() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.invoice;
begin
  select * into i from app.invoice x where x.booking_id = new.booking_id and app.invoice_deposit_waits(x) > 0;
  if i.id is null or (new.status = 'captured' and i.deposit_hold = new.id and i.deposit_asked_at is not null)
     or exists (select from app.payment y where y.booking_id = new.booking_id and y.kind = 'deposit_hold' and y.status = 'held' and y.id <> new.id) then return new; end if;
  if new.status <> 'expired' then raise exception 'Invoice % uses % of this deposit. Take it on the invoice, or void the invoice first.', i.number, app.money(i.deposit_cents); end if;
  -- asked and not answered: the processor may have it, so the ask is repeated by a person
  if i.deposit_asked_at is null then perform app.invoice_deposit_gone(i); end if;
  return new;
end $$;
create trigger payment_invoice_keeps before update of status on app.payment for each row when (old.kind = 'deposit_hold' and old.status = 'held' and new.status <> 'held') execute function app.payment_invoice_keeps();

-- where the rest of the site meets it
select pg_temp.patch_fn('app.deposit_blockers(uuid)'::regprocedure, $o$    union all select 6, 'message',$o$,
  $n$    union all select 5, 'invoice', 'Invoice ' || i.number || ' uses ' || app.money(i.deposit_cents) || ' of it', null, i.sent_at, null from k join app.invoice i on i.booking_id = k.id where app.invoice_deposit_waits(i) > 0
    union all select 6, 'message',$n$);
-- a hold that is being taken is not renewed; after a part was taken, what is left is not the whole deposit of the offer
select pg_temp.patch_fn('app.deposits_reauth_due()'::regprocedure, $o$o.deposit_cents <> y.amount_cents
$o$, $n$o.deposit_cents <> y.amount_cents
    and not exists (select from app.invoice i where i.booking_id = k.id and i.deposit_cents > 0 and i.status <> 'void')
$n$);
select pg_temp.patch_fn('app.deposits_reauth_due()'::regprocedure, $o$where y.kind = 'deposit_hold' and y.status = 'held' and$o$,
  $n$where y.kind = 'deposit_hold' and y.status = 'held' and not exists (select from app.invoice i where i.deposit_hold = y.id and i.deposit_asked_at is not null and app.invoice_deposit_waits(i) > 0) and$n$);

select pg_temp.patch_fn('app.d_invoice_save(jsonb)'::regprocedure, $o$  if length(coalesce(v_name, '')) < 2$o$,
  $n$  -- for a stay: to its guest, unless somebody else is typed
  if nullif(p ->> 'booking_id', '') is not null then
    select coalesce(v_name, c.name), coalesce(v_email, lower(c.email)) into v_name, v_email from app.booking k join app.customer c on c.id = k.customer_id where k.id = (p ->> 'booking_id')::uuid;
    if not found then raise exception 'That stay was not found.'; end if;
  end if;
  if length(coalesce(v_name, '')) < 2$n$);
select pg_temp.patch_fn('app.d_invoice_save(jsonb)'::regprocedure, $o$  perform app.activity_add('saved',$o$, $n$  perform app.invoice_stay_set(i.id, p);
  perform app.activity_add('saved',$n$);
select pg_temp.patch_fn('app.d_invoice_send(jsonb)'::regprocedure, $o$  update app.invoice set status = 'sent',$o$, $n$  if i.status = 'draft' and i.use_deposit then perform app.invoice_deposit_set(i.id); end if;
  update app.invoice set status = 'sent',$n$);
select pg_temp.patch_fn('app.d_invoice_void(jsonb)'::regprocedure, $o$  if app.invoice_paid_cents(i.id) > 0 then$o$,
  $n$  if i.deposit_asked_at is not null and i.deposit_taken_at is null then raise exception 'The deposit is being taken for this invoice. Press Take it from the deposit again in two minutes to see how it ended.'; end if;
  if app.invoice_paid_cents(i.id) > 0 then$n$);
select pg_temp.patch_fn('app.d_invoice_void(jsonb)'::regprocedure, $o$(ref = 'invlate:' || i.id or$o$, $n$(ref in ('invlate:' || i.id, 'invdep:' || i.id, 'invdepend:' || i.id) or$n$);
select pg_temp.patch_fn('app.d_invoice_void(jsonb)'::regprocedure, $o$'Invoice ' || i.number || ' voided'$o$, $n$'Invoice ' || i.number || ' voided' || case when app.invoice_deposit_waits(i) > 0 then '. The deposit stays held as before' else '' end$n$);
select pg_temp.patch_fn('app.d_invoice_void(jsonb)'::regprocedure, $o$live_bump(array['money', 'todos'])$o$, $n$live_bump(array['money', 'todos', 'requests'])$n$);
select pg_temp.patch_fn('app.d_invoice_refund(jsonb)'::regprocedure, $o$  if exists (select from app.invoice_payment where$o$,
  $n$  if v_wrong and v_cents > app.invoice_paid_cents(i.id) - coalesce((select sum(d.amount_cents) from app.invoice_payment d where d.invoice_id = i.id and d.method = 'deposit'), 0) then raise exception 'What was taken from the deposit left the card for real, so it is no mistake to wipe out. Send it back to the guest and write that down.'; end if;
  if exists (select from app.invoice_payment where$n$);
-- paid is paid: what still waits on the card is not
select pg_temp.patch_fn('app.invoice_pay(uuid, text, integer, text, text, uuid)'::regprocedure, $o$  if p_cents = v_open then$o$, $n$  if p_cents = v_open and app.invoice_deposit_waits(i) = 0 then$n$);
select pg_temp.patch_fn('app.invoice_pay(uuid, text, integer, text, text, uuid)'::regprocedure, $o$when i.status = 'paid' then 'Nothing is open any more.'$o$, $n$when p_cents = v_open then 'Nothing is open any more.'$n$);
-- an invoice that only waits for its deposit is not late
select pg_temp.patch_fn('app.invoice_rounds()'::regprocedure, $o$x.kind = 'invoice' and x.due_on <$o$, $n$x.kind = 'invoice' and app.invoice_open_cents(x) > 0 and x.due_on <$n$);
select pg_temp.patch_fn('app.invoice_late()'::regprocedure, $o$where i.status = 'sent' and i.kind = 'invoice'$o$, $n$where i.status = 'sent' and i.kind = 'invoice' and app.invoice_open_cents(i) > 0$n$);

-- what Finance, the guest and the email say
select pg_temp.patch_fn('app.s_invoices(jsonb)'::regprocedure, $o$'late', i.status = 'sent' and$o$,
  $n$'booking_id', i.booking_id, 'stay', (select k.number from app.booking k where k.id = i.booking_id), 'use_deposit', i.use_deposit, 'deposit_cents', case when i.status = 'draft' and i.use_deposit then least((app.stay_hold(i.booking_id)).amount_cents, i.total_cents) else i.deposit_cents end,
        'deposit', case when i.status = 'draft' and i.use_deposit then 'wish' when i.deposit_taken_at is not null then 'taken' when app.invoice_deposit_waits(i) = 0 then null when i.deposit_asked_at is not null then 'asked' else 'held' end,
        'late', i.status = 'sent' and app.invoice_open_cents(i) > 0 and$n$);
select pg_temp.patch_fn('app.s_invoices(jsonb)'::regprocedure, $o$    'partners', (select$o$,
  $n$    'holds', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'number', k.number, 'name', c.name, 'cents', y.amount_cents) order by k.check_out desc), '[]'::jsonb) from app.payment y join app.booking k on k.id = y.booking_id join app.customer c on c.id = k.customer_id
      where y.kind = 'deposit_hold' and y.status = 'held' and not exists (select from app.invoice x where x.booking_id = k.id and app.invoice_deposit_waits(x) > 0)),
    'partners', (select$n$);
select pg_temp.patch_fn('app.invoice_view(text)'::regprocedure, $o$'due_on', i.due_on,$o$, $n$'deposit_cents', i.deposit_cents, 'deposit_taken', i.deposit_taken_at is not null, 'stay', (select k.number from app.booking k where k.id = i.booking_id), 'due_on', i.due_on,$n$);
create or replace function app.invoice_mail(i app.invoice, p_once text) returns void
language sql security definer set search_path = app, pg_temp as $$
  select app.money_mail_add(p_once, i.email, 'invoice_sent', i.to_name, case when i.kind = 'gift_card' then 'Pay for your BOOOK gift card: ' || app.money(i.total_cents) when v.open = 0 and v.dep > 0 then 'Invoice ' || i.number || ' from BOOOK: ' || app.money(v.dep) || ' from your deposit' else 'Invoice ' || i.number || ' from BOOOK: ' || app.money(v.open) end,
    case when i.kind = 'gift_card' then 'Your gift card starts to work when your payment is in. The page below shows how to pay.'
         when v.dep > 0 then 'We take ' || app.money(v.dep) || ' from the deposit hold on your card. ' || case when v.open = 0 then 'There is nothing else to pay. The page below shows the invoice. Is something not right? Reply to this email.' else 'The page below shows the invoice and how to pay the other ' || app.money(v.open) || '.' end
         else 'The page below shows the invoice and how to pay it.' end, '/invoice/' || i.token,
    jsonb_build_array(jsonb_build_array(case i.kind when 'gift_card' then 'Number' else 'Invoice' end, i.number)) || case when v.dep > 0 then jsonb_build_array(jsonb_build_array('Stay', (select k.number from app.booking k where k.id = i.booking_id)), jsonb_build_array('From your deposit', app.money(v.dep))) else '[]'::jsonb end
      || jsonb_build_array(jsonb_build_array('To pay', app.money(v.open))) || case when v.open = 0 and v.dep > 0 then '[]'::jsonb else jsonb_build_array(jsonb_build_array('Due', to_char(i.due_on, 'FMMonth FMDD, YYYY'))) end, i.note)
  from (select app.invoice_open_cents(i) as open, app.invoice_deposit_waits(i) as dep) v $$;
-- the stay: the team and the guest see the invoice that uses the deposit, and what was really taken
create function app.stay_deposit_invoices(p_booking uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', i.number, 'token', app.unless_viewing(i.token), 'cents', i.deposit_cents, 'taken', i.deposit_taken_at is not null) order by i.sent_at), '[]'::jsonb) from app.invoice i where i.booking_id = p_booking and i.deposit_cents > 0 and i.status in ('sent', 'paid') $$;
select pg_temp.patch_fn('app.s_stay(jsonb)'::regprocedure, $o$    'me_name',$o$, $n$    'deposit_invoices', (select coalesce(jsonb_agg(x - 'token'), '[]'::jsonb) from jsonb_array_elements(app.stay_deposit_invoices(k.id)) x), 'me_name',$n$);
select pg_temp.patch_fn('app.account_stay(text, text)'::regprocedure, $o$    'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', y.kind, 'method', y.method, 'amount_cents', y.amount_cents,$o$,
  $n$    'deposit_invoices', (select coalesce(jsonb_agg(x - 'id'), '[]'::jsonb) from jsonb_array_elements(app.stay_deposit_invoices(k.id)) x),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', y.kind, 'method', y.method, 'amount_cents', case when y.status = 'captured' then y.captured_cents else y.amount_cents end,$n$);

-- the books: this money comes through the card processor, with its fee, like a charge that a hold paid for
select pg_temp.patch_fn('app.ledger_extra_post(text, integer, text)'::regprocedure, $o$        jsonb_build_array(jsonb_build_object('a', '1010', 'cents', v_sign * z.amount_cents),$o$,
  $n$        case when z.method = 'deposit' then (select jsonb_build_array(jsonb_build_object('a', '5000', 'cents', f), jsonb_build_object('a', '1000', 'cents', -f)) from (select least(round(z.amount_cents * coalesce(app.setting_int('ledger_card_fee_bps'), 0) / 10000.0) + coalesce(app.setting_int('ledger_card_fee_cents'), 0), z.amount_cents)::bigint as f) q) else '[]'::jsonb end
        || jsonb_build_array(jsonb_build_object('a', case when z.method = 'deposit' then '1000' else '1010' end, 'cents', v_sign * z.amount_cents),$n$);
create or replace view app.cash_moved with (security_invoker = true) as
  select case when y.kind = 'refund' then 'refund' else y.kind end as kind, y.method, y.amount_cents, y.status, coalesce(y.settled_at, y.created_at) as settled_at from app.payment y where y.method <> 'gift'
  union all select case z.kind when 'refund' then 'refund' else 'stay' end, case z.method when 'deposit' then 'card' else z.method end, z.amount_cents, 'succeeded', z.at from app.invoice_payment z;

select pg_temp.patch_fn((select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname = 'door'), $o$    when 'staff_do:invoice_void' then$o$, $n$    when 'staff_do:invoice_deposit_take' then return app.d_invoice_deposit_take(p);
    when 'staff_do:invoice_void' then$n$);
revoke all on function app.invoice_deposit_waits(app.invoice), app.stay_hold(uuid), app.invoice_stay_set(uuid, jsonb), app.invoice_deposit_set(uuid), app.d_invoice_deposit_take(jsonb), app.invoice_deposit_gone(app.invoice), app.invoice_deposit_result(jsonb), app.invoice_deposit_rest(jsonb), app.payment_invoice_keeps(), app.stay_deposit_invoices(uuid) from public, anon, authenticated;
grant execute on function app.invoice_deposit_waits(app.invoice), app.stay_hold(uuid), app.invoice_deposit_result(jsonb), app.invoice_deposit_rest(jsonb), app.stay_deposit_invoices(uuid) to service_role;

-- ================================================================ 2. two days between two marketing emails, and a greeting for partners
-- The index of 0285 is on the address as written; the rule below reads it in small letters.
drop index app.notification_outbox_marketing_to;
/** Who we work with: partners, owners of properties, and businesses that took over their page here. Somebody who switched news off on their page of email choices is left out. */
create function app.greeting_partners() returns table (email text, name text)
language sql stable security definer set search_path = app, pg_temp as $$
  select w.email, w.name from (
    select p.email, p.name, 'p:' || p.id as who from app.partner p where p.status = 'active'
    union all
    select c.email, c.name, 'c:' || c.id from app.customer c where c.deleted_at is null and c.email is not null
       and (exists (select from app.owner o where o.customer_id = c.id and o.status <> 'ended') or exists (select from app.supply_business b where b.customer_id = c.id and b.status = 'listed'))) w
   where not exists (select from app.staff s where lower(s.email) = lower(btrim(w.email))) and coalesce((app.notify_plan(w.who, 'reward') ->> 'email')::boolean, true) $$;
-- partners leave the list of guests (0301): they get the words of the day, and no code for a stay
create or replace function app.greeting_people() returns table (email text, name text)
language sql stable security definer set search_path = app, pg_temp as $$
  select c.email, c.name from app.customer c
   where c.deleted_at is null and c.email is not null
     and not exists (select from app.staff s where lower(s.email) = c.email)
     and coalesce((app.notify_plan('c:' || c.id, 'reward') ->> 'email')::boolean, true)
     and not exists (select from app.booking k where k.customer_id = c.id and (app.booking_balance_cents(k.id) > 0
       or exists (select from app.stay_charge x where x.booking_id = k.id and x.status = 'proposed')
       or exists (select from app.stay_claim x where x.booking_id = k.id and x.status in ('sent', 'disputed', 'written_off'))
       or exists (select from app.stay_issue x where x.booking_id = k.id and x.status <> 'resolved'))) $$;

-- ---------------------------------------------------------------- from the kit: greeting-partners.sql.tmpl (0.135.0)
create index if not exists notification_outbox_marketing_to on app.notification_outbox (lower(to_address), created_at desc) where category = 'marketing';
create function app.marketing_rested(p_email text, p_now timestamptz default now()) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select not exists (select 1 from app.notification_outbox o where o.category = 'marketing' and lower(o.to_address) = lower(btrim(p_email))
    and o.status not in ('suppressed', 'failed') and coalesce(o.sent_at, o.created_at) > p_now - interval '2 days') $$;

-- a supplier is greeted because we work together, so no consent to offers is asked; a no of any kind still counts
create function app.greeting_partner_may(p_email text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select p_email is not null and not exists (select 1 from app.email_suppression s where s.address = lower(btrim(p_email)))
     and coalesce((select c.status = 'granted' from app.contact_consent c where lower(btrim(c.email)) = lower(btrim(p_email)) and c.channel = 'email' order by c.at desc, c.id desc limit 1), true) $$;
do $$
begin
  if to_regprocedure('app.email_texted_stop(text)') is not null then
    perform pg_temp.patch_fn('app.greeting_partner_may(text)'::regprocedure, $o$select p_email is not null and$o$, $n$select p_email is not null and not app.email_texted_stop(p_email) and$n$);
  end if;
end $$;

alter table app.greeting_send add column partner boolean not null default false;
select pg_temp.patch_fn('app.greeting_open(timestamptz)'::regprocedure, $o$  return h.code || ': ' || n;$o$, $n$  insert into app.greeting_send (run_id, email, name, partner)
  select distinct on (lower(btrim(p.email))) v_run, lower(btrim(p.email)), left(split_part(btrim(coalesce(p.name, '')), ' ', 1), 60), true
    from app.greeting_partners() p where app.greeting_partner_may(p.email) order by lower(btrim(p.email)), p.name on conflict do nothing;
  return h.code || ': ' || n;$n$);
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$select q.run_id, q.email, q.name, q.points,$o$, $n$select q.run_id, q.email, q.name, q.points, q.partner,$n$);
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$    if not app.greeting_may(w.email) then$o$, $n$    if not w.partner and not app.marketing_rested(w.email, p_now) then
      update app.greeting_send set status = 'skipped', reason = 'another offer went to them in the last two days', at = p_now where run_id = w.run_id and email = w.email;
      continue;
    end if;
    if not (w.partner and app.greeting_partner_may(w.email) or not w.partner and app.greeting_may(w.email)) then$n$);
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$case when w.is_solemn or s.points = 0$o$, $n$case when w.partner or w.is_solemn or s.points = 0$n$);
select pg_temp.patch_fn('app.greeting_next(integer,timestamptz)'::regprocedure, $o$'points', w.points, 'offer', w.offer)$o$, $n$'points', w.points, 'partner', w.partner, 'offer', case when w.partner then '{}'::jsonb else w.offer end)$n$);

revoke all on function app.marketing_rested(text, timestamptz), app.greeting_partner_may(text), app.greeting_partners() from public, anon, authenticated;
grant execute on function app.marketing_rested(text, timestamptz), app.greeting_partner_may(text), app.greeting_partners() to service_role;

-- ---------------------------------------------------------------- what this site had, on the one rule
-- 0301 wrote the same two days into the greeting; the kit's rule stands for everybody now, a partner too
select pg_temp.patch_fn('app.greeting_next(integer, timestamptz)'::regprocedure, $o$    if exists (select from app.notification_outbox o where lower(btrim(o.to_address)) = lower(btrim(w.email)) and o.category = 'marketing' and o.template <> 'holiday_greeting' and o.status in ('queued', 'sent') and o.created_at > p_now - interval '2 days') then
      update app.greeting_send set status = 'skipped', reason = 'another email of ours in the last two days', at = p_now where run_id = w.run_id and email = w.email;
      continue;
    end if;
$o$, '');
select pg_temp.patch_fn('app.greeting_next(integer, timestamptz)'::regprocedure, 'if not w.partner and not app.marketing_rested(', 'if not app.marketing_rested(');
-- campaigns, new places, win-back and "stay again": the days of the setting, and never less than two
create or replace function app.marketing_lately(p_email text, p_now timestamptz default now()) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select not app.marketing_rested(p_email, p_now) or exists (select from app.notification_outbox o where lower(o.to_address) = lower(btrim(p_email)) and o.category = 'marketing' and o.status in ('queued', 'sent') and o.created_at > p_now - make_interval(days => coalesce((app.setting('marketing_sends') ->> 'gap_days')::integer, 7))) $$;
-- "finish your request": waits its turn, two days longer when another email was the reason
select pg_temp.patch_fn('app.lead_follow(timestamptz)'::regprocedure, $o$               and x.typed_at between p_now - interval '2 days' and p_now - make_interval(mins => app.lead_opt('finish_minutes'))$o$,
  $n$               and x.typed_at between p_now - interval '4 days' and p_now - make_interval(mins => app.lead_opt('finish_minutes')) and app.marketing_rested(x.email, p_now)
               and (x.typed_at > p_now - interval '2 days' or exists (select 1 from app.notification_outbox o where o.category = 'marketing' and lower(o.to_address) = lower(x.email) and coalesce(o.sent_at, o.created_at) > x.typed_at - interval '2 days'))$n$);
-- a lead who went quiet is on the list of Sales once the two days are over, and a business gets its invitation then
select pg_temp.patch_fn('app.lead_followups()'::regprocedure, $o$and app.email_may_send(l.email, 'marketing') and$o$, $n$and app.email_may_send(l.email, 'marketing') and app.marketing_rested(l.email) and$n$);
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, $o$and app.supply_mailable(x) and$o$, $n$and app.supply_mailable(x) and app.marketing_rested(x.contact_email) and$n$);

update app.schema_marker set version = 305, applied_at = now();
