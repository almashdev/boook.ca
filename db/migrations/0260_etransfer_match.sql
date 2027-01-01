-- 0260 e-Transfers are matched by code, then the site's AI, then a person (kit 0.116.0 sql/bank-receipts.sql.tmpl, REQ-136).
-- Bank receipts (REQ-112, reference platform REQ-1354): every Interac e-Transfer notice the business receives, paired with what a
-- customer owes. BK[ -]?[0-9]+ is the business's own order or booking number, as a regular expression in capitals with an
-- optional space or dash, for instance AB[ -]?[0-9]+. Apply after alerts.sql.tmpl and payments.sql.tmpl, then write the hooks.
--
-- MONEY RULE. A payment is recorded by itself only when an owner switched it on AND the email carries Interac's own signature
-- AND the money is deposited AND it has a bank reference AND exactly one open amount fits: its number in the message and no more
-- than is owed, or (no number at all) the sender's full name and exactly the amount owed or one of its parts. A number we do not
-- know never falls back to a name. A payment a person recorded already is not recorded again. Up to $1 above what is owed counts as
-- what is owed, with the number or the full name, when no amount fits exactly: what is owed is recorded, the rest is kept in extra_cents.
-- WHO DECIDES (REQ-136, reference platform REQ-1468): the code first. After 4 minutes the site's AI may NAME an order (src/payments/
-- etransfer-judge.ts); app._bank_pick checks it and records or refuses. Then a To do for Finance: the finance agent takes it like any
-- other, reads the orders it names and leaves a note. An agent never records money. A person decides last.
create table app.bank_receipt (
  id             uuid primary key default gen_random_uuid(),
  ref            text not null unique check (length(ref) between 3 and 300),
  amount_cents   bigint not null check (amount_cents between 1 and 10000000),
  sender_name    text check (length(sender_name) <= 120),
  memo           text check (length(memo) <= 400),
  bank_reference text unique check (bank_reference ~ '^[A-Z0-9]{6,40}$'),
  sent_at        timestamptz not null,
  verified       boolean not null default false,
  sender_check   text check (length(sender_check) <= 200),
  deposited      boolean not null default false,
  received_at    timestamptz not null default now(),
  status         text not null default 'new' check (status in ('new', 'recorded', 'ignored')),
  item           text,
  payment_ref    text unique,
  how            text check (how in ('by itself', 'by the site''s AI', 'by a person', 'recorded before')),
  note           text check (length(note) <= 500),
  asked_at       timestamptz,
  extra_cents    bigint not null default 0 check (extra_cents between 0 and 100),
  payer_of       text, -- the customer it was for, as app._bank_name writes it: who paid for one customer before is known
  ai_at          timestamptz, -- when the site's AI was done with it: it named one, none, or did not answer
  ai_said        text check (length(ai_said) <= 500),
  settled_by     uuid,
  settled_at     timestamptz,
  check ((status = 'recorded') = (payment_ref is not null)),
  check ((status = 'new') = (settled_at is null))
);
create index bank_receipt_new on app.bank_receipt (received_at) where status = 'new';
create index bank_receipt_sender on app.bank_receipt (lower(sender_name)) where status = 'recorded';
create table app.bank_receipt_setting (
  only_one   boolean primary key default true check (only_one),
  by_itself  boolean not null default false,
  changed_by uuid,
  changed_at timestamptz
);
insert into app.bank_receipt_setting default values;
alter table app.bank_receipt enable row level security;
alter table app.bank_receipt_setting enable row level security;
revoke all on app.bank_receipt, app.bank_receipt_setting from public, anon, authenticated;
grant select on app.bank_receipt, app.bank_receipt_setting to service_role;

-- ---- the business writes these again with its own tables (same signatures)
-- what can be paid now: one row for each open amount. parts: the amounts it may be paid in, when it has parts.
create function app._bank_owed() returns table (item text, number text, names text[], owed_cents bigint, parts bigint[], url text)
language sql stable set search_path = app, pg_temp as $$ select null::text, null::text, null::text[], null::bigint, null::bigint[], null::text where false $$;
-- e-Transfers and bank payments people recorded by hand since that day
create function app._bank_paid(p_since date) returns table (item text, number text, names text[], amount_cents bigint, paid_on date, bank_ref text, payment_ref text)
language sql stable set search_path = app, pg_temp as $$ select null::text, null::text, null::text[], null::bigint, null::date, null::text, null::text where false $$;
-- Record it the way a person would and answer the payment's own id. It locks the item, checks again what is owed, and raises when
-- it does not fit. The payment keeps the bank reference, and _bank_paid gives it back. p_staff is null when it is recorded by itself.
create function app._bank_record(p_item text, p_amount_cents bigint, p_day date, p_bank_reference text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$ begin raise exception 'This business does not record bank payments here yet.' using errcode = 'P0001'; end $$;
-- What was written with the customer of one item between two moments: mine is true when WE wrote it. Facts to weigh, never proof by itself.
create function app._bank_words(p_item text, p_from timestamptz, p_to timestamptz) returns table (at timestamptz, mine boolean, body text)
language sql stable set search_path = app, pg_temp as $$ select null::timestamptz, null::boolean, null::text where false $$;
create function app._bank_todo(p_ref text, p_title text, p_detail text) returns void
language sql set search_path = app, pg_temp as $$
  insert into app.todo (title, priority, source) select p_title || ' ' || p_detail, 1, 'bank_receipt:' || p_ref
   where not exists (select 1 from app.todo where source = 'bank_receipt:' || p_ref and done_at is null) $$;
create function app._bank_todo_close(p_ref text) returns void
language sql set search_path = app, pg_temp as $$ update app.todo set done_at = now() where source = 'bank_receipt:' || p_ref and done_at is null $$;

-- ---- reading a message and a name
create or replace function app._mail_numbers(p_text text) returns text[]
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(array_agg(distinct regexp_replace(m[1], '[^A-Z0-9]', '', 'g')), '{}')
    from regexp_matches(upper(left(coalesce(p_text, ''), 4000)), '(?:^|[^A-Z0-9])(BK[ -]?[0-9]+)(?![A-Z0-9])', 'g') m $$;
-- the words of a name in one order, without accents or marks; null when it is not a full name
create function app._bank_name(p_name text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when count(*) >= 2 then string_agg(w, ' ' order by w) end
    from regexp_split_to_table(regexp_replace(translate(lower(coalesce(p_name, '')), 'àâäáãéèêëíîïóôöõúùûüçñ''.', 'aaaaaeeeeiiioooouuuucn'), '[^a-z]+', ' ', 'g'), ' ') w where w <> '' $$;

-- payments a person recorded by hand that may be this one: the same amount for the same number or person, not tied to an email
create function app._bank_hand(r app.bank_receipt) returns table (item text, number text, bank_ref text, paid_on date, payment_ref text)
language sql stable set search_path = app, pg_temp as $$
  select p.item, p.number, p.bank_ref, p.paid_on, p.payment_ref from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 3) p
   where p.amount_cents = r.amount_cents
     and upper(regexp_replace(coalesce(p.bank_ref, ''), '[^A-Za-z0-9]', '', 'g')) is distinct from r.bank_reference
     and not exists (select 1 from app.bank_receipt b where b.payment_ref = p.payment_ref)
     and (regexp_replace(upper(p.number), '[^A-Z0-9]', '', 'g') = any (app._mail_numbers(r.memo)) or exists (select 1 from unnest(p.names) n where app._bank_name(n) = app._bank_name(r.sender_name))) $$;
create function app._bank_by_hand(r app.bank_receipt) returns int
language sql stable set search_path = app, pg_temp as $$ select count(*)::int from app._bank_hand(r) $$;

-- Written down by hand around that day or later for this customer, with no bank email of its own: it may be this money with another amount, day or
-- order. Then nothing is recorded without a person. Null when there is none.
create function app._bank_typed(r app.bank_receipt, p_number text, p_names text[]) returns text
language sql stable set search_path = app, pg_temp as $$
  select '$' || to_char(p.amount_cents / 100.0, 'FM999999990.00') || coalesce(' on ' || p.number, '') from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 5) p
   where (p.number = p_number or exists (select 1 from unnest(p.names) a join unnest(p_names) b on app._bank_name(a) = app._bank_name(b)))
     and not exists (select 1 from app.bank_receipt x where x.payment_ref = p.payment_ref or x.bank_reference = nullif(upper(regexp_replace(coalesce(p.bank_ref, ''), '[^A-Za-z0-9]', '', 'g')), ''))
   order by abs(p.amount_cents - r.amount_cents) limit 1 $$;
-- one of these customers, when the sender's earlier e-Transfers were for that one customer and nobody else
create function app._bank_payer(r app.bank_receipt, p_names text[]) returns boolean
language sql stable set search_path = app, pg_temp as $$
  select coalesce(count(distinct x.payer_of) = 1 and bool_and(x.payer_of = any (select app._bank_name(n) from unnest(p_names) n)), false)
    from app.bank_receipt x where x.status = 'recorded' and x.verified and x.payer_of is not null and x.id <> r.id
     and app._bank_name(r.sender_name) is not null and lower(x.sender_name) = lower(r.sender_name) $$;

-- Every open amount this receipt may be for, with the signs that tie it. over: what was sent above what is owed (0: exact, or a part).
-- quoted, said and timing come from the customer's OWN words (quoted: names the amount as money within three days; said: within a day;
-- timing: they wrote at all around then, which proves nothing and is only shown).
create function app._bank_candidates(r app.bank_receipt) returns table (item text, number text, url text, names text[], owed_cents bigint, by_number boolean, name_full boolean, name_part boolean, quoted boolean, said boolean, timing boolean, fits boolean, over bigint, signs int, why text)
language sql stable set search_path = app, pg_temp as $$
  with o as (
    select x.*, coalesce(regexp_replace(upper(x.number), '[^A-Z0-9]', '', 'g') = any (app._mail_numbers(r.memo)), false) as num, exists (select 1 from unnest(x.names) n where app._bank_name(n) = app._bank_name(r.sender_name)) or r.amount_cents = x.owed_cents and app._bank_payer(r, x.names) as nf,
      exists (select 1 from unnest(x.names) n, regexp_split_to_table(regexp_replace(lower(n), '[^a-z]+', ' ', 'g'), ' ') w where length(w) >= 3 and w not in ('inc', 'ltd', 'corp', 'limited', 'company', 'group', 'services', 'the', 'and') and w = any (regexp_split_to_array(regexp_replace(lower(coalesce(r.sender_name, '')), '[^a-z]+', ' ', 'g'), ' '))) as np,
      r.amount_cents = x.owed_cents or coalesce(r.amount_cents = any (x.parts) and r.amount_cents <= x.owed_cents, false) as ex
      from app._bank_owed() x where x.owed_cents > 0),
  k as (
    select o.*, (r.amount_cents - o.owed_cents) as ov, w.quoted as q, w.said as sd, w.timing as t from o
      cross join lateral (select coalesce(bool_or(hit), false) as quoted, coalesce(bool_or(hit and z.at between r.sent_at - interval '24 hours' and r.sent_at + interval '2 hours'), false) as said, coalesce(bool_or(z.at between r.sent_at - interval '24 hours' and r.sent_at + interval '2 hours'), false) as timing
        from (select a.at, a.body ~* replace('(\$ ?AMT|(sent|send|sending|pay|paid|payment|transfer|transferred|transfered) [^0-9.]{0,30}AMT|(^|[^0-9.,])AMT ?(\$|dollars|bucks|cad))($|[^0-9.,]|[.,]($|[^0-9]))', 'AMT', regexp_replace((r.amount_cents / 100)::text, '(\d)(\d{3})$', '\1,?\2') || case when r.amount_cents % 100 = 0 then '(\.00)?' else '\.' || lpad((r.amount_cents % 100)::text, 2, '0') end) as hit
                from app._bank_words(o.item, r.sent_at - interval '72 hours', r.sent_at + interval '2 hours') a where not a.mine) z) w
     where o.num or o.nf or o.np or o.ex or w.quoted)
  select k.item, k.number, k.url, k.names, k.owed_cents, k.num, k.nf, k.np, k.q, k.sd, k.t, k.ex or k.ov between 1 and 100, greatest(k.ov, 0), k.np::int + k.q::int + k.ex::int,
    concat_ws(', ', case when k.num then 'its number is in the message' end, case when k.nf then 'the sender is known as this customer' when k.np then 'the sender shares a name with this customer' end,
      case when k.ex then 'the amount is what is owed' when k.ov between 1 and 100 then 'the amount is $' || to_char(k.ov / 100.0, 'FM0.00') || ' over what is owed' when k.ov > 0 then 'the amount is more than is owed' else 'the amount is less than is owed' end,
      case when k.q then 'the customer wrote this amount to us' when k.t then 'the customer wrote to us around that time' end) from k $$;

-- the sender is somebody else we know: the customer of another open amount that this fits
create function app._bank_someone_else(r app.bank_receipt, p_item text, p_names text[]) returns text
language sql stable set search_path = app, pg_temp as $$
  select coalesce(k.number, 'another order') from app._bank_candidates(r) k where k.item <> p_item and k.name_full and k.fits and not coalesce(k.names && p_names, false) order by k.over limit 1 $$;

-- What fits this receipt: {do: record | already | ask, item, number, url, payment_ref, why}. Changes nothing.
create function app._bank_judge(r app.bank_receipt) returns jsonb
language plpgsql stable set search_path = app, pg_temp as $$
declare v_nums text[] := app._mail_numbers(r.memo); v_day date := (r.sent_at at time zone 'America/Toronto')::date; v_n int; v record; o record; v_fit jsonb; v_who text;
begin
  -- a person recorded it before the email was read
  if r.bank_reference is not null then
    select p.* into v from app._bank_paid(v_day - 60) p where upper(regexp_replace(p.bank_ref, '[^A-Za-z0-9]', '', 'g')) = r.bank_reference limit 1;
    if found then
      if v.amount_cents = r.amount_cents and not exists (select 1 from app.bank_receipt b where b.payment_ref = v.payment_ref) then
        return jsonb_build_object('do', 'already', 'item', v.item, 'number', v.number, 'payment_ref', v.payment_ref);
      end if;
      return jsonb_build_object('do', 'ask', 'why', 'A payment with this bank reference is recorded already, and it does not match this one.');
    end if;
  end if;
  if cardinality(v_nums) > 1 then return jsonb_build_object('do', 'ask', 'why', 'The message names more than one number.'); end if;
  if cardinality(v_nums) = 1 then
    select count(*) over () as n, x.* into o from app._bank_owed() x where regexp_replace(upper(x.number), '[^A-Z0-9]', '', 'g') = v_nums[1] and x.owed_cents > 0 limit 1;
  else
    -- an exact amount wins over one that is up to $1 below what was sent
    select count(*) over () as n, k.* into o from app._bank_candidates(r) k where k.name_full and k.fits
       and (k.over = 0 or not exists (select 1 from app._bank_candidates(r) e where e.name_full and e.fits and e.over = 0)) limit 1;
  end if;
  if o.item is not null and o.n = 1 then v_fit := jsonb_build_object('item', o.item, 'number', o.number, 'url', o.url); end if;
  -- Recorded by hand, not tied to an email yet. It is this payment for certain only when it has no reference of its own, was
  -- recorded on the day it arrived or later, and nothing else is owed there. Every other likeness is a question for a person.
  v_n := app._bank_by_hand(r);
  if v_n = 1 and o.item is null then
    select p.* into v from app._bank_hand(r) p where nullif(btrim(p.bank_ref), '') is null and p.paid_on >= v_day;
    if v.payment_ref is not null then return jsonb_build_object('do', 'already', 'item', v.item, 'number', v.number, 'payment_ref', v.payment_ref); end if;
  end if;
  if v_n > 0 then
    return jsonb_build_object('do', 'ask', 'why', 'A person recorded the same amount by hand. It may be this payment.') || coalesce(v_fit, '{}');
  end if;
  if o.item is null then
    return jsonb_build_object('do', 'ask', 'why', case when cardinality(v_nums) = 1 then 'The number in the message is not waiting for a payment.' else 'No open amount fits the sender and the amount.' end);
  elsif o.n > 1 then
    return jsonb_build_object('do', 'ask', 'why', 'It fits more than one open amount.');
  elsif cardinality(v_nums) = 1 and r.amount_cents > o.owed_cents + 100 then
    return v_fit || jsonb_build_object('do', 'ask', 'why', 'It is more than what is owed.');
  elsif cardinality(v_nums) = 0 and r.memo ~ '[0-9]{3,}' then
    return v_fit || jsonb_build_object('do', 'ask', 'why', 'The message has a number we do not know.');
  end if;
  v_who := app._bank_typed(r, o.number, o.names);
  if v_who is not null then return v_fit || jsonb_build_object('do', 'ask', 'why', v_who || ' was written down by hand around that day, with no bank email of its own. It may be this payment.'); end if;
  if cardinality(v_nums) = 1 and not coalesce((select k.name_full from app._bank_candidates(r) k where k.item = o.item), false) then
    v_who := app._bank_someone_else(r, o.item, o.names);
    if v_who is not null then return v_fit || jsonb_build_object('do', 'ask', 'why', 'The sender is the customer of ' || v_who || ', which this amount fits too.'); end if;
  end if;
  return v_fit || jsonb_build_object('do', 'record');
end $$;

-- What stops it from being recorded without a person: null when nothing does. Once a person was asked, or five days after it was sent, only
-- a person records it: by then they may have written it down elsewhere, and a new order may fit old money.
create function app._bank_missing(r app.bank_receipt) returns text
language sql stable set search_path = app, pg_temp as $$
  select case when not r.verified then case when r.sender_check like 'The email is more than%' then r.sender_check else 'It is not proven that this email is from Interac.' end
    when not r.deposited then 'The e-Transfer still has to be accepted.'
    when r.bank_reference is null then case when r.sender_check like 'Its bank reference%' then r.sender_check || ' Look there first.' else 'The email has no bank reference.' end
    when not (select by_itself from app.bank_receipt_setting) then 'Recording by itself is off.'
    when r.asked_at is not null or r.sent_at < now() - interval '5 days' then 'A person decides this one.' end $$;

create function app._bank_unproven_close() returns void
language plpgsql set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.bank_receipt where status = 'new' and not verified) then perform app._bank_todo_close('unproven'); end if;
end $$;

-- Records one receipt on one item: never more than is owed, up to $1 above it is kept beside the payment.
create function app._bank_write(r app.bank_receipt, p_item text, p_how text, p_note text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare o record; v_pay text; v_extra bigint;
begin
  select x.* into o from app._bank_owed() x where x.item = p_item limit 1;
  if o.item is null then raise exception 'It is not owed any more.' using errcode = 'P0001'; end if;
  v_extra := greatest(r.amount_cents - o.owed_cents, 0);
  if v_extra > 100 then raise exception 'It is more than what is owed.' using errcode = 'P0001'; end if;
  v_pay := app._bank_record(p_item, r.amount_cents - v_extra, (r.sent_at at time zone 'America/Toronto')::date, r.bank_reference, p_staff);
  if v_pay is null then raise exception 'The payment was not recorded.' using errcode = 'P0001'; end if;
  update app.bank_receipt set status = 'recorded', item = p_item, payment_ref = v_pay, how = p_how, note = left(p_note, 500), extra_cents = v_extra, payer_of = app._bank_name(o.names[1]), settled_by = p_staff, settled_at = now() where id = r.id;
  return v_pay;
end $$;

-- Pair one receipt. One at a time in the whole business, so two emails can never both pay the same amount.
create function app._bank_pair(p_id uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare r app.bank_receipt; j jsonb; v_pay text;
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = p_id for update;
  if r.id is null or r.status <> 'new' then return r.status; end if;
  j := app._bank_judge(r);
  if j ->> 'do' = 'already' and r.verified then
    update app.bank_receipt set status = 'recorded', item = j ->> 'item', payment_ref = j ->> 'payment_ref', how = 'recorded before', note = null, settled_at = now() where id = r.id;
  elsif j ->> 'do' = 'record' and app._bank_missing(r) is null then
    begin
      v_pay := app._bank_write(r, j ->> 'item', 'by itself', null, null);
      -- a person may have recorded it between the look and the lock on the order
      if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount just now.' using errcode = 'P0001'; end if;
    exception when others then
      update app.bank_receipt set note = left('It could not be recorded: ' || sqlerrm, 500) where id = r.id;
      return 'new';
    end;
    insert into app.audit_log (actor, action, subject, detail) values ('system', 'bank_receipt.by_itself', r.id::text, jsonb_build_object('item', j ->> 'item', 'payment', v_pay, 'amount_cents', r.amount_cents));
  else
    update app.bank_receipt set note = concat_ws(' ', j ->> 'why', app._bank_missing(r)) where id = r.id;
    return 'new';
  end if;
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return 'recorded';
end $$;

-- The site's AI named an order. It decides nothing: recorded with these checks, or refused with the reason. A shared first name, an amount
-- alone, or words WE wrote are no proof.
create function app._bank_pick(p_id uuid, p_item text, p_why text) returns text
language plpgsql set search_path = app, pg_temp as $$
declare r app.bank_receipt; k record; v text; v_pay text; v_why text := left(btrim(regexp_replace(coalesce(p_why, ''), '\s+', ' ', 'g')), 160);
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = p_id for update;
  if r.id is null or r.status <> 'new' then raise exception 'It is settled already.' using errcode = 'P0001'; end if;
  v := app._bank_missing(r);
  if v is not null then raise exception '%', v using errcode = 'P0001'; end if;
  if length(v_why) < 10 then raise exception 'It gave no reason.' using errcode = 'P0001'; end if;
  select x.* into k from app._bank_candidates(r) x where x.item = p_item;
  if k.item is null then raise exception 'Nothing ties it to that order.' using errcode = 'P0001'; end if;
  if cardinality(app._mail_numbers(r.memo)) > 1 or not k.by_number and (cardinality(app._mail_numbers(r.memo)) = 1 or r.memo ~ '[0-9]{3,}') then raise exception 'The message names another number.' using errcode = 'P0001'; end if;
  if r.bank_reference is not null and exists (select 1 from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 60) p where upper(regexp_replace(p.bank_ref, '[^A-Za-z0-9]', '', 'g')) = r.bank_reference) then raise exception 'Its bank reference is on a payment already.' using errcode = 'P0001'; end if;
  if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount by hand.' using errcode = 'P0001'; end if;
  v := app._bank_typed(r, k.number, k.names);
  if v is not null then raise exception '% was written down by hand around that day, with no bank email of its own.', v using errcode = 'P0001'; end if;
  if k.over > 100 then raise exception 'It is more than what is owed.' using errcode = 'P0001'; end if;
  if not (k.by_number or k.name_full) then
    if k.over > 0 or not k.fits then raise exception 'Without the name or the number the amount must be exact.' using errcode = 'P0001'; end if;
    if not (k.name_part and k.quoted) then raise exception 'It needs a shared name and the customer''s own words about this amount (found: %).', k.why using errcode = 'P0001'; end if;
    select coalesce(x.number, 'Another order') into v from app._bank_candidates(r) x where x.item <> k.item and x.fits and x.over = 0 and not k.said limit 1;
    if v is not null then raise exception '% fits as well.', v using errcode = 'P0001'; end if;
  elsif not k.fits and not k.by_number and not k.said then raise exception 'It is not the amount owed, and the customer did not write that they send this much.' using errcode = 'P0001';
  end if;
  if not k.name_full then
    v := app._bank_someone_else(r, k.item, k.names);
    if v is not null then raise exception 'The sender is the customer of %.', v using errcode = 'P0001'; end if;
  end if;
  select coalesce(x.number, 'Another order') into v from app._bank_candidates(r) x where x.item <> k.item and x.over <= 100 and (x.by_number, x.name_full, x.signs) >= (k.by_number, k.name_full, k.signs) limit 1;
  if v is not null then raise exception '% fits as well.', v using errcode = 'P0001'; end if;
  v_pay := app._bank_write(r, k.item, 'by the site''s AI', v_why || ' (' || k.why || ')', null);
  if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount just now.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values ('system', 'bank_receipt.by_ai', r.id::text, jsonb_build_object('item', k.item, 'payment', v_pay, 'amount_cents', r.amount_cents, 'why', v_why));
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return v_pay;
end $$;

-- What waits for the site's AI, with everything it may choose from. Proven ones only, between minute 4 and 20.
create function app.bank_receipt_ai_due() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'sender', r.sender_name, 'amount_cents', r.amount_cents, 'message', r.memo, 'sent', to_char(r.sent_at at time zone 'America/Toronto', 'Mon FMDD HH24:MI'), 'code', r.note, 'orders', c.list)), '[]')
    from (select * from app.bank_receipt b where b.status = 'new' and b.ai_at is null and b.asked_at is null and app._bank_missing(b) is null and b.received_at between now() - interval '20 minutes' and now() - interval '4 minutes' order by b.received_at limit 5) r
    cross join lateral (select jsonb_agg(jsonb_build_object('order', k.number, 'customer', k.names[1], 'owed_cents', k.owed_cents, 'found', k.why,
        'words', (select jsonb_agg(to_char(w.at at time zone 'America/Toronto', 'Mon FMDD HH24:MI') || case when w.mine then ' us: ' else ' customer: ' end || left(w.body, 240) order by w.at)
                    from (select * from app._bank_words(k.item, r.sent_at - interval '72 hours', r.sent_at + interval '2 hours') order by at desc limit 10) w)) order by k.by_number desc, k.name_full desc, k.signs desc) as list
      from (select * from app._bank_candidates(r::app.bank_receipt) x where x.over <= 100 order by x.by_number desc, x.name_full desc, x.signs desc limit 10) k) c
   where c.list is not null $$;
-- p: id, order (the number it named, or null), why.
create function app.bank_receipt_ai_said(p jsonb) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; v_items text[]; v_said text; v_ok boolean := false;
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = (p ->> 'id')::uuid for update;
  if r.id is null or r.status <> 'new' or r.ai_at is not null then return false; end if;
  select array_agg(x.item) into v_items from app._bank_owed() x where x.number = p ->> 'order';
  if cardinality(v_items) = 1 then
    begin perform app._bank_pick(r.id, v_items[1], p ->> 'why'); v_ok := true; v_said := p ->> 'order';
    exception when others then v_said := (p ->> 'order') || ' looked right to the site''s AI, and was not recorded: ' || sqlerrm; end;
  elsif v_items is not null then v_said := (p ->> 'order') || ' has more than one open amount.';
  else v_said := coalesce('The site''s AI: ' || nullif(btrim(p ->> 'why'), ''), 'The site''s AI found no clear order.');
  end if;
  update app.bank_receipt set ai_at = now(), ai_said = left(v_said, 500) where id = r.id;
  return v_ok;
end $$;

-- An email arrived. p: ref (its message id), amount_cents, sender_name, memo, bank_reference, sent_at, verified, sender_check, deposited.
create function app.bank_receipt_take(p jsonb) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; v app.bank_receipt; v_sent timestamptz := least(coalesce((p ->> 'sent_at')::timestamptz, now()), now());
begin
  v.ref := left(p ->> 'ref', 300); v.amount_cents := (p ->> 'amount_cents')::bigint; v.sender_name := nullif(left(btrim(p ->> 'sender_name'), 120), ''); v.memo := nullif(left(btrim(p ->> 'memo'), 400), '');
  v.bank_reference := nullif(left(regexp_replace(upper(coalesce(p ->> 'bank_reference', '')), '[^A-Z0-9]', '', 'g'), 40), ''); v.verified := coalesce((p ->> 'verified')::boolean, false); v.deposited := coalesce((p ->> 'deposited')::boolean, false);
  if length(v.bank_reference) < 6 then v.bank_reference := null; end if;
  v.sender_check := left(p ->> 'sender_check', 200);
  -- never by itself: a person looks at the date first
  if v_sent < now() - interval '30 days' then v.verified := false; v.sender_check := 'The email is more than 30 days old.'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where ref = v.ref;
  if r.id is not null then return 'repeat'; end if;
  -- Interac writes twice about one transfer (sent, then deposited). Only a proven email changes a receipt we have.
  select * into r from app.bank_receipt where bank_reference = v.bank_reference for update;
  if r.id is not null then
    -- closed by a person as not real: the real one opens it again
    if not v.verified or r.status = 'recorded' or (r.status = 'ignored' and r.verified and (r.deposited or not v.deposited)) then return 'repeat'; end if;
    if not r.verified then
      update app.bank_receipt set status = 'new', how = null, note = null, settled_by = null, settled_at = null, asked_at = null, received_at = now(), ref = v.ref, amount_cents = v.amount_cents, sender_name = v.sender_name, memo = v.memo, sent_at = v_sent, verified = true, sender_check = v.sender_check, deposited = v.deposited where id = r.id;
    elsif r.amount_cents = v.amount_cents then
      -- accepted now: looked at again from the start
      update app.bank_receipt set status = 'new', how = null, settled_by = null, settled_at = null, asked_at = case when v.deposited and not r.deposited then null else asked_at end, received_at = case when v.deposited and not r.deposited then now() else received_at end, deposited = r.deposited or v.deposited, memo = coalesce(r.memo, v.memo), sender_name = coalesce(r.sender_name, v.sender_name) where id = r.id;
    else -- the same reference with another amount: kept without it, for a person
      insert into app.bank_receipt (ref, amount_cents, sender_name, memo, sent_at, verified, sender_check, deposited) values (v.ref, v.amount_cents, v.sender_name, v.memo, v_sent, true, 'Its bank reference is on another receipt.', v.deposited) returning * into r;
    end if;
  else
    insert into app.bank_receipt (ref, amount_cents, sender_name, memo, bank_reference, sent_at, verified, sender_check, deposited)
    values (v.ref, v.amount_cents, v.sender_name, v.memo, v.bank_reference, v_sent, v.verified, v.sender_check, v.deposited) returning * into r;
  end if;
  return app._bank_pair(r.id);
end $$;

-- Every few minutes: pair again what waits, then ask a person about each one that waited ten minutes. Emails that are not proven
-- share one To do, so nobody can fill the list with false ones.
create function app.bank_receipt_tick() returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; j jsonb; v_done int := 0; v_asked int := 0; v_new int;
begin
  for r in select * from app.bank_receipt where status = 'new' order by asked_at is null desc, verified desc, received_at limit 200 loop
    if app._bank_pair(r.id) = 'recorded' then v_done := v_done + 1; continue; end if;
    -- asked again once a day: a To do that somebody closed without settling it comes back (app._bank_todo does nothing while one is open)
    if r.asked_at > now() - interval '1 day' or r.received_at > now() - interval '10 minutes' then continue; end if;
    select * into r from app.bank_receipt where id = r.id;
    -- the site's AI looks first, when there is an order to choose from
    if r.ai_at is null and app._bank_missing(r) is null and r.received_at > now() - interval '20 minutes' and exists (select 1 from app._bank_candidates(r) k where k.over <= 100) then continue; end if;
    if r.verified then
      j := app._bank_judge(r);
      perform app._bank_todo(r.id::text, case when r.deposited then 'Record' else 'Accept' end || ' the e-Transfer of $' || to_char(r.amount_cents / 100.0, 'FM999999990.00') || coalesce(' for ' || (j ->> 'number'), '') || '.',
        concat_ws(' ', r.note, r.ai_said, 'It may be: ' || (select string_agg(k.number || ' (' || k.why || ')', '; ' order by k.by_number desc, k.name_full desc, k.signs desc) from (select * from app._bank_candidates(r) x order by x.by_number desc, x.name_full desc, x.signs desc limit 3) k) || '.'));
    else
      perform app._bank_todo('unproven', 'Look at the e-Transfer emails that are not proven to be from Interac.', 'Check the bank account first. Record only money that is there.');
    end if;
    update app.bank_receipt set asked_at = now() where id = r.id;
    v_asked := v_asked + 1;
  end loop;
  select count(*) into v_new from app.bank_receipt where status = 'new';
  return jsonb_build_object('recorded', v_done, 'asked', v_asked, 'waiting', v_new);
end $$;

-- An owner, or a role that may record payments by hand.
create function app._bank_may(p_staff uuid) returns boolean
language sql stable set search_path = app, pg_temp as $$ select exists (select 1 from app.staff s where s.id = p_staff and s.active and (s.owner or s.role in ('admin', 'finance'))) $$;

-- A person settles one. p: id, do = record (item) or ignore (note).
create function app.bank_receipt_settle(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; o record; v_pay text; v_note text := nullif(left(btrim(p ->> 'note'), 500), '');
begin
  if not app._bank_may(p_staff) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'There is no such e-Transfer.' using errcode = 'P0002'; end if;
  if r.status <> 'new' then raise exception 'This e-Transfer is settled already.' using errcode = '22023'; end if;
  if p ->> 'do' = 'record' then
    select x.* into o from app._bank_owed() x where x.item = p ->> 'item' limit 1;
    if o.item is null then raise exception 'Choose an amount that is still owed.' using errcode = '22023'; end if;
    if r.amount_cents > o.owed_cents + 100 then raise exception 'It is more than what is owed. Record it on its own page, then close this one with a note.' using errcode = '22023'; end if;
    v_pay := app._bank_write(r, o.item, 'by a person', v_note, p_staff);
  elsif p ->> 'do' = 'ignore' then
    if coalesce(length(v_note), 0) < 3 then raise exception 'Write why it is closed.' using errcode = '22023'; end if;
    update app.bank_receipt set status = 'ignored', how = 'by a person', note = v_note, settled_by = p_staff, settled_at = now() where id = r.id;
  else raise exception 'Choose what to do.' using errcode = '22023';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'bank_receipt.' || (p ->> 'do'), r.id::text, jsonb_build_object('item', p ->> 'item', 'payment', v_pay, 'amount_cents', r.amount_cents));
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return jsonb_build_object('ok', true);
end $$;

create function app.bank_receipt_switch(p_on boolean, p_staff uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and owner) then raise exception 'Only an owner changes this.' using errcode = '42501'; end if;
  update app.bank_receipt_setting set by_itself = coalesce(p_on, false), changed_by = p_staff, changed_at = now();
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'bank_receipt.switch', 'by_itself', jsonb_build_object('on', coalesce(p_on, false)));
end $$;

create function app.bank_receipt_list(p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not app._bank_may(p_staff) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  return jsonb_build_object('by_itself', (select by_itself from app.bank_receipt_setting), 'owner', (select owner from app.staff where id = p_staff),
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'amount_cents', r.amount_cents, 'sender', r.sender_name, 'memo', r.memo, 'bank_reference', r.bank_reference, 'at', r.sent_at,
        'verified', r.verified, 'deposited', r.deposited, 'why', coalesce(nullif(concat_ws(' ', j ->> 'why', app._bank_missing(r), r.ai_said), ''), r.note), 'item', j ->> 'item', 'number', j ->> 'number', 'url', j ->> 'url') order by r.verified desc, r.received_at desc), '[]')
      from (select * from app.bank_receipt where status = 'new' order by verified desc, received_at desc limit 100) r cross join lateral app._bank_judge(r::app.bank_receipt) j),
    'open', (select coalesce(jsonb_agg(jsonb_build_object('item', x.item, 'number', x.number, 'name', x.names[1], 'owed_cents', x.owed_cents) order by x.number), '[]') from (select * from app._bank_owed() limit 500) x),
    'settled', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'amount_cents', r.amount_cents, 'sender', r.sender_name, 'item', r.item, 'status', r.status, 'how', r.how, 'note', r.note, 'extra_cents', r.extra_cents, 'at', r.settled_at) order by r.settled_at desc), '[]')
      from (select * from app.bank_receipt where status <> 'new' order by settled_at desc limit 50) r));
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_bank\_%' or p.proname like 'bank\_receipt\_%' or p.proname = '_mail_numbers') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ---- this site's own tables
-- The receipt email of a payment recorded here is sent by the minute job (src/server/etransfers.ts), once.
alter table app.bank_receipt add column mailed_at timestamptz;

create or replace function app._bank_owed() returns table (item text, number text, names text[], owed_cents bigint, parts bigint[], url text)
language sql stable set search_path = app, pg_temp as $$
  select 'stay:' || k.id, k.number, array_remove(array[c.name, (select s.signer_name from app.signature s where s.booking_id = k.id order by s.signed_at desc limit 1)], null), app.owed_cents(k)::bigint, null::bigint[], '/staff/requests/' || k.id
    from app.booking k join app.customer c on c.id = k.customer_id
   where k.status in ('accepted', 'confirmed', 'checked_in', 'checked_out') and k.signed_at is not null and not k.is_placeholder and app.owed_cents(k) > 0
  union all
  select 'claim:' || m.id, k.number, array_remove(array[c.name], null), m.amount_cents::bigint, null, '/staff/requests/' || k.id
    from app.stay_claim m join app.booking k on k.id = m.booking_id join app.customer c on c.id = k.customer_id where m.status in ('sent', 'disputed') $$;

create or replace function app._bank_paid(p_since date) returns table (item text, number text, names text[], amount_cents bigint, paid_on date, bank_ref text, payment_ref text)
language sql stable set search_path = app, pg_temp as $$
  select coalesce('claim:' || y.claim_id, 'stay:' || k.id), k.number, array_remove(array[c.name], null), y.amount_cents::bigint, (coalesce(y.settled_at, y.created_at) at time zone 'America/Toronto')::date,
         coalesce(substring(y.provider_ref from '^etransfer:(.+)$'), (select w from regexp_split_to_table(upper(coalesce(y.note, '')), '[^A-Z0-9]+') w where length(w) between 8 and 40 and w ~ '[0-9]' and w ~ '[A-Z]' limit 1)), y.id::text
    from app.payment y join app.booking k on k.id = y.booking_id join app.customer c on c.id = k.customer_id
   where y.provider = 'manual' and y.kind in ('stay', 'extra') and y.method in ('etransfer', 'other') and y.status = 'succeeded' and coalesce(y.settled_at, y.created_at) >= p_since::timestamp at time zone 'America/Toronto' $$;

-- The way app.d_payment_manual writes it: the payment, then app.booking_settle. A damage claim is paid whole or not at all.
create or replace function app._bank_record(p_item text, p_amount_cents bigint, p_day date, p_bank_reference text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare v_id uuid := split_part(p_item, ':', 2)::uuid; k app.booking; m app.stay_claim; y app.payment;
begin
  if p_item like 'claim:%' then
    select * into m from app.stay_claim where id = v_id for update;
    if m.id is null or m.status not in ('sent', 'disputed') then raise exception 'This claim is not open any more.' using errcode = 'P0001'; end if;
    if p_amount_cents <> m.amount_cents then raise exception 'A damage claim is paid in one amount.' using errcode = 'P0001'; end if;
    select * into k from app.booking where id = m.booking_id for update;
  else
    select * into k from app.booking where id = v_id for update;
    if k.id is null or p_amount_cents > app.owed_cents(k) then raise exception 'It is more than what is owed.' using errcode = 'P0001'; end if;
  end if;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, claim_id, note, created_by, settled_at)
  values (k.id, case when m.id is null then 'stay' else 'extra' end, 'etransfer', p_amount_cents, 'succeeded', 'manual', 'etransfer:' || p_bank_reference, m.id, left('e-Transfer ' || coalesce(p_bank_reference, 'with no reference') || ', sent ' || p_day, 500), p_staff, now()) returning * into y;
  perform app.activity_add('paid', 'booking', k.id::text, 'e-Transfer recorded on ' || k.number || ': ' || app.money(y.amount_cents), '/staff/requests/' || k.id, p_staff);
  if m.id is not null then perform app.claim_paid(y.id); else perform app.booking_settle(k.id); end if;
  return y.id::text;
end $$;

create or replace function app._bank_words(p_item text, p_from timestamptz, p_to timestamptz) returns table (at timestamptz, mine boolean, body text)
language sql stable set search_path = app, pg_temp as $$
  with k as (select b.id, b.customer_id, c.email, app.biz_phone_key(c.phone) as phone from app.booking b join app.customer c on c.id = b.customer_id
              where b.id = case when p_item like 'claim:%' then (select m.booking_id from app.stay_claim m where m.id = split_part(p_item, ':', 2)::uuid) else split_part(p_item, ':', 2)::uuid end)
  select m.created_at, m.author <> 'guest', m.body from k join app.chat_thread t on t.booking_id = k.id or t.customer_id = k.customer_id join app.chat_message m on m.thread_id = t.id where m.created_at between p_from and p_to
  union all
  select m.at, m.direction = 'out', m.body from k join app.phone_thread t on app.biz_phone_key(t.phone) = k.phone join app.phone_message m on m.thread_id = t.id where k.phone is not null and m.at between p_from and p_to
  union all
  select i.received_at, false, concat_ws(': ', nullif(i.subject, ''), left(i.body, 1000)) from k join app.inbound_mail i on i.from_address = lower(k.email) and i.proven where i.received_at between p_from and p_to $$;

create or replace function app._bank_todo(p_ref text, p_title text, p_detail text) returns void
language sql set search_path = app, pg_temp as $$
  insert into app.todo (kind, title, detail, role, url, ref, priority, due, source) values ('task', p_title, p_detail, 'finance', '/staff/money', 'bank_receipt:' || p_ref, 1, (now() at time zone 'America/Toronto')::date, 'system')
  on conflict (ref) do update set title = excluded.title, detail = excluded.detail, due = excluded.due, done_at = null, closed_note = null, snoozed_until = null, created_at = now() where todo.done_at is not null $$;
create or replace function app._bank_todo_close(p_ref text) returns void
language sql set search_path = app, pg_temp as $$ update app.todo set done_at = now(), closed_note = 'The e-Transfer is settled.' where ref = 'bank_receipt:' || p_ref and done_at is null $$;

-- Receipts to email: the payments the guest was not told about yet.
create function app.bank_receipt_mails() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(app.booking_mail(k) || jsonb_build_object('receipt', r.id, 'payment_id', y.id, 'amount', app.money(y.amount_cents), 'confirmed', k.status = 'confirmed')), '[]')
    from (select * from app.bank_receipt where status = 'recorded' and how <> 'recorded before' and mailed_at is null order by settled_at limit 20) r
    join app.payment y on y.id = r.payment_ref::uuid and y.claim_id is null join app.booking k on k.id = y.booking_id $$;
create function app.bank_receipt_mailed(p_id uuid) returns void
language sql security definer set search_path = app, pg_temp as $$ update app.bank_receipt set mailed_at = now() where id = p_id $$;
revoke all on function app.bank_receipt_mails(), app.bank_receipt_mailed(uuid), app._bank_may(uuid) from public, anon, authenticated;
grant execute on function app.bank_receipt_mails(), app.bank_receipt_mailed(uuid), app._bank_may(uuid) to service_role;

create or replace function pg_temp.patch_fn(p_fn regprocedure, p_old text, p_new text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_old in d) = 0 then raise exception 'patch_fn: the old text is not in %', p_fn; end if;
  execute replace(d, p_old, p_new);
end $f$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:money' then$o$, $n$    when 'staff_read:bank_receipts' then return app.bank_receipt_list(p_staff);
    when 'staff_do:bank_receipt_settle' then return app.bank_receipt_settle(p, p_staff);
    when 'staff_do:bank_receipt_switch' then perform app.bank_receipt_switch((p ->> 'on')::boolean, p_staff); return jsonb_build_object('ok', true);
    when 'staff_read:money' then$n$);

update app.schema_marker set version = 260, applied_at = now();
