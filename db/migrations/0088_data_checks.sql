-- 0088: Data checks (REQ-029, kit 0.42.0 sql/data-checks.sql.tmpl filled with app.staff). A record with something wrong
-- shows a pop-up naming it and the fix: on the owner's page, the stay request page and in the owner's own account; staff
-- list every open issue on /staff/data-checks and email the person a reminder (owner_fix_details, guest_fix_details).
-- Owner checks: phone, full name, no signed management agreement (blocking), no payout account with a live property
-- (blocking), payout account name that is not the owner's or the company's, a property address outside Ontario.
-- Guest checks (a stay coming or in progress): phone, full name, signed name that differs from the account name.
-- A warning takes Remind me later (setting data_check_later_hours) or It is correct with the reason, until the value changes.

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

-- Data checks (kit data-checks; REQ-029, reference platform release 48, 3197): a registry of checks on a person's or a
-- company's record (an address outside the region, a phone that is not valid, a name that does not match the payout
-- account, a profile or agreement field missing). Each check is one row in app.data_check plus one function
-- app.dc_<key>(uuid) the business writes: it returns null when the record is fine, or app.dc_issue(message, fix, value)
-- naming what is wrong and how to fix it. app.data_issues_of(subject, id) runs every active check of one subject and
-- returns the open issues, which the business shows in the kit pop-up (@almash/kit/data-checks/popup) on the record's page
-- and in the person's own portal, and lists for Admin with a reminder button.
-- A blocking issue cannot be put off. A warning takes "Remind me later" (p_later_hours) or "It is correct" with a reason;
-- the answer holds until the value changes (the fingerprint) or its time runs out. app.data_check_reminder_ok keeps the
-- reminder to the person to once in 20 hours. After platform.sql.tmpl.
-- Placeholders (as learn.sql.tmpl):
--   app.staff   the staff table, with id uuid

create table app.data_check (
  key      text primary key check (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  subject  text not null check (subject ~ '^[a-z][a-z_]{1,30}$'),
  severity text not null check (severity in ('blocking', 'warning')),
  label    text not null check (char_length(label) between 3 and 120),
  sort     integer not null default 0,
  active   boolean not null default true
);
create table app.data_check_answer (
  key         text not null references app.data_check (key) on delete cascade,
  subject_id  uuid not null,
  answer      text not null check (answer in ('later', 'correct')),
  reason      text check (char_length(reason) <= 300),
  fingerprint text not null,
  until       timestamptz,
  by_staff    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (key, subject_id)
);
create index data_check_answer_by on app.data_check_answer (by_staff);
create table app.data_check_reminder (
  subject     text not null,
  subject_id  uuid not null,
  sent_at     timestamptz not null default now(),
  by_staff    uuid references app.staff (id) on delete set null,
  primary key (subject, subject_id)
);
create index data_check_reminder_by on app.data_check_reminder (by_staff);
alter table app.data_check enable row level security;
alter table app.data_check_answer enable row level security;
alter table app.data_check_reminder enable row level security;
revoke all on app.data_check, app.data_check_answer, app.data_check_reminder from public, anon, authenticated;
grant select on app.data_check, app.data_check_answer, app.data_check_reminder to service_role;

-- Helpers for the business's checks.
-- The issue a check returns: the message, the fix, and a fingerprint of the value (an answer holds until it changes).
create function app.dc_issue(p_message text, p_fix text, p_value text) returns jsonb language sql immutable set search_path = app, pg_temp as $$
  select jsonb_build_object('message', p_message, 'fix', p_fix, 'fingerprint', md5(coalesce(p_value, '')))
$$;
-- The province or territory of a Canadian postal code (its first letter), or null when it is not one.
create function app.dc_postal_province(p_postal text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when upper(regexp_replace(coalesce(p_postal, ''), '\s', '', 'g')) ~ '^[ABCEGHJ-NPRSTVXY][0-9][A-Z][0-9][A-Z][0-9]$' then
    case left(upper(btrim(p_postal)), 1)
      when 'A' then 'NL' when 'B' then 'NS' when 'C' then 'PE' when 'E' then 'NB' when 'G' then 'QC' when 'H' then 'QC' when 'J' then 'QC'
      when 'K' then 'ON' when 'L' then 'ON' when 'M' then 'ON' when 'N' then 'ON' when 'P' then 'ON' when 'R' then 'MB' when 'S' then 'SK'
      when 'T' then 'AB' when 'V' then 'BC' when 'X' then 'NT' when 'Y' then 'YT' end end
$$;
-- A North American phone number with its area code (10 digits, or 11 with the leading 1; E.164 +1 is fine).
create function app.dc_phone_ok(p_phone text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select coalesce(regexp_replace(regexp_replace(p_phone, '[^0-9]', '', 'g'), '^1(?=[0-9]{10}$)', '') ~ '^[2-9][0-9]{2}[2-9][0-9]{6}$', false)
$$;
-- Two names belong to the same person when they share a word of two letters or more (case, accents and marks ignored
-- by keeping letters only). Lenient on purpose: "Sam K. Lee" and "LEE SAM" match; "Sam Lee" and "Ana Diaz" do not.
create function app.dc_same_name(p_a text, p_b text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select exists (
    select 1 from regexp_split_to_table(lower(regexp_replace(coalesce(p_a, ''), '[^[:alpha:] ]', ' ', 'g')), '\s+') a
     where char_length(a) >= 2
       and a in (select b from regexp_split_to_table(lower(regexp_replace(coalesce(p_b, ''), '[^[:alpha:] ]', ' ', 'g')), '\s+') b))
$$;

-- Every open issue on one record. An answered warning stays closed until its time runs out or the value changes.
create function app.data_issues_of(p_subject text, p_id uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare k app.data_check; v jsonb; out jsonb := '[]'::jsonb; a app.data_check_answer;
begin
  if p_id is null then return out; end if;
  for k in select * from app.data_check where subject = p_subject and active order by sort, key loop
    continue when to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null;   -- a row with no function: app.data_check_unwired()
    execute format('select app.%I($1)', 'dc_' || k.key) into v using p_id;
    continue when v is null;
    a := null;
    select * into a from app.data_check_answer where key = k.key and subject_id = p_id;
    continue when a.key is not null and k.severity = 'warning' and a.fingerprint = v ->> 'fingerprint' and (a.answer = 'correct' or a.until > now());
    out := out || jsonb_build_object('key', k.key, 'severity', k.severity, 'label', k.label, 'message', v ->> 'message', 'fix', v ->> 'fix', 'fingerprint', v ->> 'fingerprint');
  end loop;
  return out;
end $$;

-- Registry rows with no app.dc_<key>(uuid) function: skipped by the pop-up, so a business's DB test asserts none.
create function app.data_check_unwired() returns setof text language sql stable security definer set search_path = app, pg_temp as $$
  select k.key from app.data_check k where to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null order by k.key
$$;

-- Answer a warning: later (for p_later_hours) or correct (with the reason, until the value changes). p_staff is null when
-- the person answers in their own portal (only "later" is theirs).
create function app.data_check_answer_do(p_key text, p_subject uuid, p_answer text, p_reason text, p_staff uuid, p_later_hours integer default 24)
returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.data_check; v jsonb;
begin
  select * into k from app.data_check where key = p_key and active;
  if k.key is null then raise exception 'That check was not found.' using errcode = 'P0001'; end if;
  if k.severity = 'blocking' then raise exception 'This one cannot be put off: it has to be fixed.' using errcode = 'P0001'; end if;
  if p_answer is null or p_answer not in ('later', 'correct') then raise exception 'Choose Remind me later or It is correct.' using errcode = 'P0001'; end if;
  if p_answer = 'correct' and p_staff is null then raise exception 'Only staff can confirm a detail is correct.' using errcode = 'P0001'; end if;
  if p_answer = 'correct' and char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'Say why it is correct, in a few words.' using errcode = 'P0001'; end if;
  if to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null then return; end if;
  execute format('select app.%I($1)', 'dc_' || k.key) into v using p_subject;
  if v is null then return; end if;
  insert into app.data_check_answer (key, subject_id, answer, reason, fingerprint, until, by_staff)
  values (k.key, p_subject, p_answer, nullif(left(btrim(coalesce(p_reason, '')), 300), ''), v ->> 'fingerprint',
          case when p_answer = 'later' then now() + make_interval(hours => greatest(coalesce(p_later_hours, 24), 1)) end, p_staff)
  on conflict (key, subject_id) do update set answer = excluded.answer, reason = excluded.reason, fingerprint = excluded.fingerprint,
    until = excluded.until, by_staff = excluded.by_staff, created_at = now();
end $$;

-- Before staff email a person what to fix: refuses a second reminder inside 20 hours, reopens every "later" answer on
-- the record (the reminder is the moment to look again) and returns the open issues (the business sends its email).
create function app.data_check_reminder_ok(p_subject text, p_id uuid, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; last timestamptz;
begin
  select sent_at into last from app.data_check_reminder where subject = p_subject and subject_id = p_id;
  if last > now() - interval '20 hours' then raise exception 'A reminder went out in the last day. Try again tomorrow.' using errcode = 'P0001'; end if;
  delete from app.data_check_answer a using app.data_check k where a.key = k.key and k.subject = p_subject and a.subject_id = p_id and a.answer = 'later';
  v := app.data_issues_of(p_subject, p_id);
  if jsonb_array_length(v) = 0 then raise exception 'Nothing is open on this record.' using errcode = 'P0001'; end if;
  insert into app.data_check_reminder (subject, subject_id, sent_at, by_staff) values (p_subject, p_id, now(), p_staff)
  on conflict (subject, subject_id) do update set sent_at = excluded.sent_at, by_staff = excluded.by_staff;
  return v;
end $$;

do $$ declare f text; begin
  foreach f in array array['app.dc_issue(text, text, text)', 'app.dc_postal_province(text)', 'app.dc_phone_ok(text)', 'app.dc_same_name(text, text)',
                           'app.data_issues_of(text, uuid)', 'app.data_check_unwired()', 'app.data_check_answer_do(text, uuid, text, text, uuid, integer)', 'app.data_check_reminder_ok(text, uuid, uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- the kit tables have row-level security on and no policy, as every table here: only the owner role and the door read them
insert into app.setting (key, value, label, is_public) values ('data_check_later_hours', '24', 'How long Remind me later closes a data check pop-up (hours)', false) on conflict (key) do nothing;

-- ------------------------------------------------------------------ Boook's checks
-- the postal code written in a free text address, or null
create function app.dc_postal_in(p_text text) returns text language sql immutable set search_path = app, pg_temp as $$
  select upper(replace((regexp_match(coalesce(p_text, ''), '([A-Za-z][0-9][A-Za-z]) ?([0-9][A-Za-z][0-9])'))[1] || (regexp_match(coalesce(p_text, ''), '([A-Za-z][0-9][A-Za-z]) ?([0-9][A-Za-z][0-9])'))[2], ' ', '')) $$;

create function app.dc_owner_phone(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when not app.dc_phone_ok(c.phone) then app.dc_issue(
      case when c.phone is null then 'No phone number on file for this owner.' else 'The owner''s phone (' || c.phone || ') is not a Canadian or US number.' end,
      'Ask the owner for a mobile number with the area code and save it on their account. Operations call it about stays and repairs.', c.phone) end
    from app.owner o join app.customer c on c.id = o.customer_id where o.id = p and o.status <> 'ended' $$;
create function app.dc_owner_name(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when coalesce(array_length(regexp_split_to_array(btrim(coalesce(c.name, '')), '\s+'), 1), 0) < 2 or btrim(coalesce(c.name, '')) = '' then app.dc_issue(
      'The owner''s full name is missing' || coalesce(' (only "' || nullif(btrim(c.name), '') || '")', '') || '.',
      'Add the first and last name as they appear on the management agreement and the bank account.', c.name) end
    from app.owner o join app.customer c on c.id = o.customer_id where o.id = p and o.status <> 'ended' $$;
create function app.dc_owner_agreement(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('There is no signed management agreement, so no property of this owner can go live or be paid out.',
      'Send the management agreement from the owner''s page, or remind the owner to sign the one already sent.', 'agreement:none')
    from app.owner o where o.id = p and o.status = 'active'
     and exists (select from app.listing l where l.owner_id = o.id)
     and not exists (select from app.party_agreement a where a.owner_id = o.id and a.status = 'signed') $$;
create function app.dc_owner_payout(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('A property is live but no payout account is ready, so this owner cannot be paid.',
      'The owner adds their bank account under Payouts in their account; Finance verifies it.', 'payout:none')
    from app.owner o where o.id = p and o.status = 'active'
     and exists (select from app.listing l where l.owner_id = o.id and l.status = 'live')
     and not exists (select from app.connect_account x where x.party_id = o.id and x.payouts_enabled)
     and app.payout_bank_of(o.id) is null and not exists (select from app.payout_bank b where b.party_id = o.id and b.is_current) $$;
create function app.dc_owner_payout_name(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('The payout bank account is in the name "' || b.account_holder || '", which is not the owner' || case when o.company is not null then ' or their company' else '' end || '.',
      'Check the account belongs to the owner. If it is correct (a spouse or a holding company), say why.', b.account_holder)
    from app.owner o join app.customer c on c.id = o.customer_id join app.payout_bank b on b.party_id = o.id and b.is_current
   where o.id = p and o.status <> 'ended' and not app.dc_same_name(b.account_holder, c.name) and not app.dc_same_name(b.account_holder, o.company) $$;
create function app.dc_owner_property_region(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue(l.title || ' has the address ' || app.dc_postal_in(l.exact_address) || ', which is in ' || app.dc_postal_province(app.dc_postal_in(l.exact_address)) || ', not Ontario.',
      'Correct the property address, or confirm the property really is there.', l.id::text || app.dc_postal_in(l.exact_address))
    from app.listing l where l.owner_id = p and l.market in ('Toronto', 'GTA')
     and app.dc_postal_province(app.dc_postal_in(l.exact_address)) is distinct from 'ON' and app.dc_postal_province(app.dc_postal_in(l.exact_address)) is not null
   order by l.created_at limit 1 $$;

-- a guest with a stay coming or in progress (the only guests a check is about)
create function app.dc_guest_stay(p uuid) returns app.booking language sql stable security definer set search_path = app, pg_temp as $$
  select k.* from app.booking k where k.customer_id = p and k.status in ('offered', 'accepted', 'confirmed', 'checked_in') and k.check_out >= current_date and not k.is_placeholder
   order by k.check_in limit 1 $$;
create function app.dc_guest_phone(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when not app.dc_phone_ok(c.phone) then app.dc_issue(
      case when c.phone is null then 'No phone number for the guest of stay ' || k.number || '.' else 'The guest''s phone (' || c.phone || ') is not a Canadian or US number.' end,
      'Ask the guest for a mobile number with the area code. Operations text the check-in details and call on the day.', c.phone) end
    from app.customer c cross join lateral app.dc_guest_stay(c.id) k where c.id = p and k.id is not null $$;
create function app.dc_guest_name(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when coalesce(array_length(regexp_split_to_array(btrim(coalesce(c.name, '')), '\s+'), 1), 0) < 2 or btrim(coalesce(c.name, '')) = '' then app.dc_issue(
      'The guest''s full name is missing for stay ' || k.number || '.', 'Ask for the first and last name: the agreement and the ID check need both.', c.name) end
    from app.customer c cross join lateral app.dc_guest_stay(c.id) k where c.id = p and k.id is not null $$;
create function app.dc_guest_signer(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('Stay ' || k.number || ' was signed by "' || s.signer_name || '", not by the account holder ' || coalesce(c.name, '') || '.',
      'Check who is staying. If someone else signed for the guest (a parent or an assistant), say so.', s.signer_name || '|' || coalesce(c.name, ''))
    from app.customer c cross join lateral app.dc_guest_stay(c.id) k join lateral (select * from app.signature x where x.booking_id = k.id order by x.signed_at desc limit 1) s on true
   where c.id = p and k.id is not null and c.name is not null and not app.dc_same_name(s.signer_name, c.name) $$;

insert into app.data_check (key, subject, severity, label, sort) values
  ('owner_agreement', 'owner', 'blocking', 'No signed management agreement', 1),
  ('owner_payout', 'owner', 'blocking', 'No payout account with a live property', 2),
  ('owner_payout_name', 'owner', 'warning', 'Payout account name does not match', 3),
  ('owner_phone', 'owner', 'warning', 'Owner phone missing or not valid', 4),
  ('owner_name', 'owner', 'warning', 'Owner full name missing', 5),
  ('owner_property_region', 'owner', 'warning', 'Property address outside Ontario', 6),
  ('guest_phone', 'guest', 'warning', 'Guest phone missing or not valid', 10),
  ('guest_name', 'guest', 'warning', 'Guest full name missing', 11),
  ('guest_signer', 'guest', 'warning', 'Signed name differs from the guest', 12);

-- ------------------------------------------------------------------ the list, the answers, the reminder
create function app.s_data_checks(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'owners', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', coalesce(c.name, c.email), 'status', o.status, 'issues', x.i) order by o.created_at desc), '[]'::jsonb)
      from app.owner o join app.customer c on c.id = o.customer_id cross join lateral (select app.data_issues_of('owner', o.id) i) x
      where o.status <> 'ended' and jsonb_array_length(x.i) > 0),
    'guests', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', coalesce(c.name, c.email, 'Guest'), 'booking_id', k.id, 'number', k.number, 'check_in', k.check_in, 'issues', x.i) order by k.check_in), '[]'::jsonb)
      from app.customer c cross join lateral app.dc_guest_stay(c.id) k cross join lateral (select app.data_issues_of('guest', c.id) i) x
      where k.id is not null and c.deleted_at is null and jsonb_array_length(x.i) > 0)) $$;

create function app.d_data_check_answer(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.data_check_answer_do(p ->> 'key', (p ->> 'subject_id')::uuid, p ->> 'answer', p ->> 'reason', app.me(), coalesce(app.setting_int('data_check_later_hours'), 24));
  return jsonb_build_object('ok', true);
end $$;

-- staff email the owner or the guest what to fix (an account notice, emailed by the minute tick; once a day at most)
create function app.d_data_check_remind(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_subject text := p ->> 'subject'; v_id uuid := (p ->> 'subject_id')::uuid; v jsonb; v_customer uuid; v_url text; v_n int;
begin
  if v_subject = 'owner' then
    select customer_id into v_customer from app.owner where id = v_id;
    v_url := '/owner/profile';
  elsif v_subject = 'guest' then
    select id into v_customer from app.customer where id = v_id and deleted_at is null;
    v_url := '/account';
  end if;
  if v_customer is null then raise exception 'That person was not found.' using errcode = 'P0001'; end if;
  v := app.data_check_reminder_ok(v_subject, v_id, app.me());
  v_n := jsonb_array_length(v);
  perform app.notice_add(v_customer, null, v_subject || '_fix_details',
    'Please check ' || v_n || case when v_n = 1 then ' detail' else ' details' end || ' on your BOOOK account',
    (select string_agg(x ->> 'message', ' ') from jsonb_array_elements(v) x), v_url, false,
    jsonb_build_object('facts', (select jsonb_agg(jsonb_build_array(x ->> 'label', x ->> 'fix')) from jsonb_array_elements(v) x)),
    v_subject || '_fix_details:' || v_id || ':' || current_date);
  return jsonb_build_object('ok', true, 'n', v_n);
end $$;

-- the owner's own pop-up: Remind me later from their account (only a warning; a blocking issue stays)
create function app.owner_data_check_later(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.owner := app.owner_need(p_session);
begin
  perform app.data_check_answer_do(p ->> 'key', o.id, 'later', null, null, coalesce(app.setting_int('data_check_later_hours'), 24));
  return jsonb_build_object('issues', app.data_issues_of('owner', o.id));
end $$;

do $$ declare f text; begin
  foreach f in array array['app.dc_postal_in(text)', 'app.dc_owner_phone(uuid)', 'app.dc_owner_name(uuid)', 'app.dc_owner_agreement(uuid)', 'app.dc_owner_payout(uuid)', 'app.dc_owner_payout_name(uuid)',
                           'app.dc_owner_property_region(uuid)', 'app.dc_guest_stay(uuid)', 'app.dc_guest_phone(uuid)', 'app.dc_guest_name(uuid)', 'app.dc_guest_signer(uuid)',
                           'app.s_data_checks(jsonb)', 'app.d_data_check_answer(jsonb)', 'app.d_data_check_remind(jsonb)', 'app.owner_data_check_later(text, jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- the pop-up's data on the owner page, the stay request page and the owner's own home
select pg_temp.patch_fn('app.s_owner(jsonb)'::regprocedure, $o$'status', o.status, 'fee_pct', o.fee_pct, 'fee_reason', o.fee_reason,$o$,
  $n$'status', o.status, 'fee_pct', o.fee_pct, 'fee_reason', o.fee_reason, 'data_checks', app.data_issues_of('owner', o.id),$n$);
select pg_temp.patch_fn('app.s_request(jsonb)'::regprocedure, $o$select jsonb_build_object('book_choice', k.book_choice,$o$,
  $n$select jsonb_build_object('data_checks', app.data_issues_of('guest', k.customer_id), 'book_choice', k.book_choice,$n$);
select pg_temp.patch_fn('app.owner_home(text)'::regprocedure, $o$'fee_pct', (select app.owner_fee_pct(o.id, null)),$o$,
  $n$'fee_pct', (select app.owner_fee_pct(o.id, null)), 'data_checks', app.data_issues_of('owner', o.id),$n$);
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$when 'staff_read:owner' then return app.s_owner(p);$o$,
  $n$when 'staff_read:owner' then return app.s_owner(p);
    when 'staff_read:data_checks' then return app.s_data_checks(p);
    when 'staff_do:data_check_answer' then return app.d_data_check_answer(p);
    when 'staff_do:data_check_remind' then return app.d_data_check_remind(p);$n$);

update app.schema_marker set version = 88, applied_at = now();
