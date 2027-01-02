-- 0291_merge_and_wording: an Admin joins two records of one guest, a guest changes the sign-in email with proof from both addresses,
-- and an Admin publishes a new wording of the guest agreement (almash REQ-150, account-merge and agreement-templates).
-- See docs/changes/0291-merge-and-wording.md.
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

-- =============================================================== one person, one record
alter table app.customer add column merged_into uuid references app.customer (id) on delete set null;
create index customer_merged_into on app.customer (merged_into) where merged_into is not null;

-- an address that was proven on a record that was joined: it still signs in, to the record that was kept
create table app.customer_alias (email text primary key check (email = app.email_norm(email) and email <> ''), customer_id uuid not null references app.customer (id) on delete cascade, created_at timestamptz not null default now());
create index customer_alias_customer on app.customer_alias (customer_id);
alter table app.customer_alias enable row level security;
revoke all on app.customer_alias from public, anon, authenticated;

-- a phone number of a record that was joined, when the kept one has another: a call from it still finds the person
create table app.customer_number (phone text not null check (phone <> ''), customer_id uuid not null references app.customer (id) on delete cascade, created_at timestamptz not null default now(), primary key (phone, customer_id));
create index customer_number_customer on app.customer_number (customer_id);
alter table app.customer_number enable row level security;
revoke all on app.customer_number from public, anon, authenticated;

/* The record behind an address: its own first, else the one it was joined into. */
create function app.customer_at(p_email text) returns uuid language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select id from app.customer where email = app.email_norm(p_email) and deleted_at is null),
    (select a.customer_id from app.customer_alias a join app.customer c on c.id = a.customer_id and c.deleted_at is null where a.email = app.email_norm(p_email))) $$;
/* An address belongs to one record: the record that takes it as its own has it. */
create function app.customer_alias_over() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin delete from app.customer_alias where email = new.email; return null; end $$;
create trigger customer_alias_over after insert or update of email on app.customer for each row when (new.email is not null and new.deleted_at is null) execute function app.customer_alias_over();

select pg_temp.patch_fn('app.account_link_start(text, text)'::regprocedure, 'select * into c from app.customer where email = app.email_norm(p_email) and deleted_at is null;', 'select * into c from app.customer where id = app.customer_at(p_email);');
-- the link goes to the address that was typed, never to another one of the same person
select pg_temp.patch_fn('app.account_link_start(text, text)'::regprocedure, $o$'email', c.email,$o$, $n$'email', app.email_norm(p_email),$n$);
-- a sign-in link proves the address it was sent to, and no other one of the same person
alter table app.customer_login add column email text;
select pg_temp.patch_fn('app.account_link_start(text, text)'::regprocedure, $o$(token_hash, customer_id, expires_at) values (app.token_hash(v_token), c.id, now() + interval '30 minutes')$o$, $n$(token_hash, customer_id, expires_at, email) values (app.token_hash(v_token), c.id, now() + interval '30 minutes', app.email_norm(p_email))$n$);
select pg_temp.patch_fn('app.account_link_use(text, text)'::regprocedure, 'set email_verified = true where id = g.customer_id;', 'set email_verified = true where id = g.customer_id and (g.email is null or email = g.email);');
select pg_temp.patch_fn('app.capture(jsonb, text, text)'::regprocedure, 'select id into v_customer from app.customer where email = v_email and deleted_at is null;', 'v_customer := app.customer_at(v_email);');
select pg_temp.patch_fn('app.d_owner_approve(jsonb)'::regprocedure, 'select * into c from app.customer where email = v_email and deleted_at is null;', 'select * into c from app.customer where id = app.customer_at(v_email);');
select pg_temp.patch_fn((select oid::regprocedure from pg_proc where pronamespace = 'app'::regnamespace and proname = 'supply_request_new'), 'select id into v_c from app.customer where email = v_email and deleted_at is null;', 'v_c := app.customer_at(v_email);');
select pg_temp.patch_fn('app._mail_lead(text, text, text, text)'::regprocedure, '(select id from app.customer where email = p_from and deleted_at is null)', 'app.customer_at(p_from)');
select pg_temp.patch_fn('app._mail_people(text)'::regprocedure, 'where k.email = p_address and k.deleted_at is null', 'where k.id = app.customer_at(p_address)');
select pg_temp.patch_fn('app.api_customer_lookup(jsonb)'::regprocedure, $o$c.email = lower(p ->> 'email')$o$, $n$c.id = app.customer_at(p ->> 'email')$n$);
-- a person by any of their numbers: the one who has it as their own comes first, and the answer about texts is for the number that was asked
select pg_temp.patch_fn('app.api_customer_lookup(jsonb)'::regprocedure, $o$c.phone = p ->> 'phone')$o$, $n$(c.phone = p ->> 'phone' or exists (select from app.customer_number f where f.customer_id = c.id and f.phone = p ->> 'phone')))$n$);
select pg_temp.patch_fn('app.api_customer_lookup(jsonb)'::regprocedure, 'order by coalesce((select max(k.placed_at)', $n$order by p ->> 'phone' is not null and c.phone is distinct from p ->> 'phone', coalesce((select max(k.placed_at)$n$);
select pg_temp.patch_fn('app.api_customer_lookup(jsonb)'::regprocedure, 'where phone = c.phone and', $n$where phone = coalesce(p ->> 'phone', c.phone) and$n$);
select pg_temp.patch_fn('app._inbox_people()'::regprocedure, 'from app.customer c where c.deleted_at is null', $n$from app.customer c where c.deleted_at is null
  union all select 'customer:' || a.customer_id, a.email, null from app.customer_alias a union all select 'customer:' || f.customer_id, null, f.phone from app.customer_number f$n$);
select pg_temp.patch_fn('app._inbox_find(text)'::regprocedure, $o$c.phone like '%' || q.n || '%' or$o$, $n$(c.phone like '%' || q.n || '%' or exists (select from app.customer_number f where f.customer_id = c.id and f.phone like '%' || q.n || '%')) or exists (select from app.customer_alias a where a.customer_id = c.id and a.email like q.t) or$n$);
-- a STOP by email reaches every number of the person
select pg_temp.patch_fn('app.text_stop_phones(text)'::regprocedure, 'select c.phone from app.customer c, a where lower(btrim(c.email)) = a.e', $n$select c.phone from app.customer c, a where lower(btrim(c.email)) = a.e or c.id = app.customer_at(a.e)
    union select f.phone from app.customer_number f, a where f.customer_id = app.customer_at(a.e)$n$);
select pg_temp.patch_fn('app.s_accounts(jsonb)'::regprocedure, $o$x.phone like '%' || v_digits || '%' or$o$, $n$(x.phone like '%' || v_digits || '%' or exists (select from app.customer_number f where f.customer_id = x.id and f.phone like '%' || v_digits || '%')) or exists (select from app.customer_alias a where a.customer_id = x.id and a.email like v_like) or$n$);
select pg_temp.patch_fn('app.account_row(app.customer)'::regprocedure, $o$'proven', c.email_verified,$o$, $n$'proven', c.email_verified, 'also', (select coalesce(jsonb_agg(z.v order by z.v), '[]'::jsonb) from (select a.email as v from app.customer_alias a where a.customer_id = c.id union all select f.phone from app.customer_number f where f.customer_id = c.id) z),$n$);
-- the evidence of a charge never changes, except whose record sent it when two records of one person are joined
create or replace function app.charge_evidence_frozen() returns trigger language plpgsql set search_path = app as $$
begin
  if new.by_customer is not null and old.by_customer is not null and to_jsonb(new) - 'by_customer' = to_jsonb(old) - 'by_customer' then return new; end if;
  raise exception 'Evidence cannot be changed. Add a new item instead.';
end $$;
-- the words on the account are the person's: a joined record is not a deleted person, so nothing is wiped for it
drop trigger biz_customer_gone on app.customer;
create trigger biz_customer_gone after update of deleted_at on app.customer for each row when (old.deleted_at is null and new.deleted_at is not null and new.merged_into is null) execute function app.biz_customer_gone();
drop trigger customer_supply_gone on app.customer;
create trigger customer_supply_gone after update of deleted_at on app.customer for each row when (new.merged_into is null) execute function app.supply_owner_gone();
-- a deleted account takes its other addresses with it
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, '  update app.booking set status = ''cancelled'', cancelled_at = now(), cancel_reason = ''Account deleted''',
$n$  perform app.inbox_forget(a.email, 'customer:' || v, '{}') from app.customer_alias a where a.customer_id = v;
  delete from app.contact_consent where email in (select a.email from app.customer_alias a where a.customer_id = v);
  delete from app.lead_capture where email in (select a.email from app.customer_alias a where a.customer_id = v);
  delete from app.date_watch where email in (select a.email from app.customer_alias a where a.customer_id = v);
  update app.lead set name = null, email = null, phone = null, message = null, detail = '{}'::jsonb where source in ('unfinished_form', 'phone_box', 'partner')
    and (lower(email) in (select a.email from app.customer_alias a where a.customer_id = v) or email is null and phone in (select f.phone from app.customer_number f where f.customer_id = v));
  delete from app.customer_number where customer_id = v;
  delete from app.customer_alias where customer_id = v;
  delete from app.email_change where customer_id = v;
  update app.booking set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Account deleted'$n$);

/* Why two records cannot be joined, or null. */
create function app.merge_stop(k app.customer, d app.customer) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when k.id is null or d.id is null then 'One of the two records was not found. It may be joined or deleted already.'
    when k.id = d.id then 'Pick two different records.'
    when exists (select from app.owner where customer_id = k.id) and exists (select from app.owner where customer_id = d.id) then 'Both are property owners, each with their own statements and payouts. Owner accounts stay apart.' end $$;
/* What signs in and what is called after the two are joined. An address that was never proven never takes the place of one that was: it may be somebody else's. */
create function app.merge_contact(k app.customer, d app.customer) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('signin', x.signin, 'proven', case when x.signin = k.email then k.email_verified else coalesce(d.email_verified, false) end,
    'also', (select coalesce(jsonb_agg(z.e order by z.e), '[]'::jsonb) from (select a.email as e from app.customer_alias a where a.customer_id in (k.id, d.id) union select d.email where d.email_verified and d.email <> x.signin) z),
    'lost', case when k.email <> x.signin then k.email when d.email <> x.signin and not d.email_verified then d.email end,
    'phone', coalesce(k.phone, d.phone), 'also_phones', (select coalesce(jsonb_agg(z.f order by z.f), '[]'::jsonb) from (select p.phone as f from app.customer_number p where p.customer_id in (k.id, d.id) union select d.phone where d.phone <> k.phone) z where z.f <> coalesce(k.phone, d.phone)))
  from (select case when k.email is null or d.email is not null and d.email_verified and not k.email_verified then d.email else k.email end as signin) x $$;
create function app.merge_row(c app.customer) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.account_row(c) || jsonb_build_object('moves', jsonb_build_array(
    jsonb_build_array('Stays', (select count(*) from app.booking where customer_id = c.id)), jsonb_build_array('Leads', (select count(*) from app.lead where customer_id = c.id)),
    jsonb_build_array('Chats', (select count(*) from app.chat_thread where customer_id = c.id)), jsonb_build_array('Reviews', (select count(*) from app.review where customer_id = c.id)),
    jsonb_build_array('Updates', (select count(*) from app.notice where customer_id = c.id)), jsonb_build_array('Reward points', (select coalesce(sum(points), 0) from app.reward_ledger where customer_id = c.id)),
    jsonb_build_array('Saved places', (select count(*) from app.saved_place where customer_id = c.id)), jsonb_build_array('Posted businesses', (select count(*) from app.supply_business where customer_id = c.id and status <> 'removed')),
    jsonb_build_array('Owner account', (select count(*) from app.owner where customer_id = c.id)))) $$;
create function app.a_customer_merge(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare k app.customer; d app.customer;
begin
  select * into k from app.customer where id = nullif(p ->> 'keep', '')::uuid and deleted_at is null; select * into d from app.customer where id = nullif(p ->> 'drop', '')::uuid and deleted_at is null;
  return jsonb_build_object('stop', app.merge_stop(k, d), 'keep', case when k.id is not null then app.merge_row(k) end, 'drop', case when d.id is not null then app.merge_row(d) end, 'contact', case when app.merge_stop(k, d) is null then app.merge_contact(k, d) end);
end $$;

create function app.d_customer_merge(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.customer; d app.customer; r record; v_stop text; v_k text; v_d text; v_to jsonb; v_also text;
begin
  if app.is_agent(app.me()) then raise exception 'Only a person may join two records.' using errcode = '42501'; end if;
  -- always in the same order, so two Admins never wait for each other
  perform from app.customer where id::text in (p ->> 'keep', p ->> 'drop') order by id for update;
  select * into k from app.customer where id = nullif(p ->> 'keep', '')::uuid and deleted_at is null; select * into d from app.customer where id = nullif(p ->> 'drop', '')::uuid and deleted_at is null;
  v_stop := app.merge_stop(k, d);
  if v_stop is not null then raise exception '%', v_stop; end if;
  v_to := app.merge_contact(k, d); v_also := case when d.email_verified and d.email <> v_to ->> 'signin' then d.email end;
  v_k := 'customer:' || k.id; v_d := 'customer:' || d.id;
  perform app.inbox_moved(v_d, v_k);   -- before the records move
  delete from app.inbox_state where conv = v_d and exists (select from app.inbox_state where conv = v_k);
  update app.inbox_state set conv = v_k where conv = v_d;
  delete from app.agent_person_only where conv = v_d and exists (select from app.agent_person_only where conv = v_k);
  update app.agent_person_only set conv = v_k where conv = v_d;
  delete from app.inbox_wait where key = v_d; delete from app.inbox_row where key = v_d or conv = v_d; delete from app.inbox_sig where conv = v_d;
  -- their open sign-ins end; the kept record's stay
  update app.customer_session set ended_at = now() where customer_id = d.id and ended_at is null;
  delete from app.customer_login where customer_id = d.id; delete from app.push_device where customer_id = d.id; delete from app.email_change where customer_id in (k.id, d.id);
  delete from app.customer_device where customer_id = d.id; delete from app.glance_phone where who in ('guest:' || d.id, 'over:' || d.id);
  -- what both have once: the kept record's own stays
  delete from app.saved_place x where x.customer_id = d.id and exists (select from app.saved_place y where y.customer_id = k.id and y.listing_id = x.listing_id);
  delete from app.holiday_code_use x where x.customer_id = d.id and exists (select from app.holiday_code_use y where y.customer_id = k.id and y.code = x.code);
  delete from app.customer_number x where x.customer_id = d.id and exists (select from app.customer_number y where y.customer_id = k.id and y.phone = x.phone);
  -- every table that points at a guest, so one that is added later moves too
  for r in select c.conrelid::regclass as t, a.attname as col from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.confrelid = 'app.customer'::regclass and c.contype = 'f' and c.conrelid <> 'app.customer_session'::regclass order by 1, 2 loop
    execute format('update %s set %I = $1 where %I = $2', r.t, r.col, r.col) using k.id, d.id;
  end loop;
  -- and the ones that keep the person in words
  update app.sign_doc_signer set party_id = k.id where party_id = d.id; update app.phone_thread set person_id = k.id where person_id = d.id;
  update app.lead_capture set account_id = k.id where account_id = d.id; update app.biz_claim set account_id = k.id where account_id = d.id;
  update app.guide_me_run set person_id = k.id where person_id = d.id; delete from app.guide_me_pref where person_id = d.id;
  update app.data_check_answer x set subject_id = k.id where x.subject_id = d.id and not exists (select from app.data_check_answer y where y.subject_id = k.id and y.key = x.key);
  update app.data_check_reminder x set subject_id = k.id where x.subject_id = d.id and not exists (select from app.data_check_reminder y where y.subject_id = k.id and y.subject = x.subject);
  delete from app.data_check_reminder where subject_id = d.id;
  update app.terms_ack x set who = 'c:' || k.id where x.who = 'c:' || d.id and not exists (select from app.terms_ack y where y.who = 'c:' || k.id and y.notice_id = x.notice_id);
  update app.notify_pref x set who = 'c:' || k.id where x.who = 'c:' || d.id and not exists (select from app.notify_pref y where y.who = 'c:' || k.id and y.type = x.type);
  update app.notify_setting x set who = 'c:' || k.id where x.who = 'c:' || d.id and not exists (select from app.notify_setting y where y.who = 'c:' || k.id);
  delete from app.terms_ack where who = 'c:' || d.id; delete from app.notify_pref where who = 'c:' || d.id; delete from app.notify_setting where who = 'c:' || d.id;
  update app.notify_digest_item set who = 'c:' || k.id where who = 'c:' || d.id;
  update app.activity set object_id = k.id::text where object_kind = 'customer' and object_id = d.id::text;
  update app.customer set merged_into = k.id, name = 'Joined record', email = case when email is not null then 'merged+' || id || '@deleted.invalid' end, phone = null, birthday = null, flags = '{}', deleted_at = now() where id = d.id;
  -- when the proven address takes the place of the other one, 0276 ends the sign-ins; its message would go to an address nobody proved, so it stays silent
  perform set_config('app.silent', 'on', true);
  update app.customer set name = coalesce(nullif(btrim(k.name), ''), d.name), email = v_to ->> 'signin', email_verified = (v_to ->> 'proven')::boolean,
    phone = coalesce(k.phone, d.phone), phone_verified = case when k.phone is null or k.phone = d.phone then k.phone_verified or d.phone_verified else k.phone_verified end,
    flags = (select coalesce(array_agg(distinct f order by f), '{}') from unnest(k.flags || d.flags) f), kind = case when k.kind = 'guest' then d.kind else k.kind end, partner_id = coalesce(k.partner_id, d.partner_id), created_at = least(k.created_at, d.created_at),
    birthday = coalesce(k.birthday, d.birthday), birthday_set_at = coalesce(k.birthday_set_at, d.birthday_set_at), birthday_credit_year = greatest(k.birthday_credit_year, d.birthday_credit_year) where id = k.id;
  perform set_config('app.silent', '', true);
  delete from app.customer_number where customer_id = k.id and phone = coalesce(k.phone, d.phone);
  if d.phone <> k.phone then insert into app.customer_number (phone, customer_id) values (d.phone, k.id) on conflict do nothing; end if;
  if v_also is not null then insert into app.customer_alias (email, customer_id) values (v_also, k.id) on conflict (email) do update set customer_id = excluded.customer_id; end if;
  update app.todo set done_at = now() where done_at is null and ref in ('merge:' || k.id || ':' || d.id, 'merge:' || d.id || ':' || k.id);
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'customer_merged', k.id::text, jsonb_build_object('joined', d.id));
  perform app.activity_add('merged', 'customer', k.id::text, 'Two records of ' || coalesce(nullif(btrim(k.name), ''), nullif(btrim(d.name), ''), 'one guest') || ' are now one', '/staff/accounts?id=' || k.id, app.me());
  if v_to ->> 'signin' is not null then
    perform app.notice_add(k.id, null, 'account_merged', 'Your two BOOOK records are now one', 'We found two records with your details and joined them. Your stays, messages, points and updates are together in one account.'
      || case when v_also is not null then ' Both email addresses sign in to it.' else '' end || ' If this is not right, reply to this email and a person looks at it.',
      '/account', false, jsonb_build_object('also', v_also), 'account_merged:' || d.id);
  end if;
  perform app.live_bump(array['requests', 'leads', 'todos', 'notices']);
  return jsonb_build_object('ok', true, 'id', k.id);
end $$;
select pg_temp.patch_fn('app.notices_to_email(integer)'::regprocedure, $o$when m.code = 'security_email_changed' then$o$, $n$when m.code in ('security_email_changed', 'account_merged') then$n$);
-- an old link to the joined record opens the kept one
select pg_temp.patch_fn('app.s_accounts(jsonb)'::regprocedure, $o$begin
  v_like$o$, $n$begin
  v_id := coalesce((select merged_into from app.customer where id = v_id), v_id);
  v_like$n$);

-- =============================================================== a guest changes the sign-in email
-- one open change a person: a link to the address now and one to the new address; both are pressed before anything changes
create table app.email_change (
  customer_id uuid primary key references app.customer (id) on delete cascade, email text not null check (email = app.email_norm(email) and email <> ''), old_hash text not null unique, new_hash text not null unique,
  old_at timestamptz, new_at timestamptz, created_at timestamptz not null default now(), expires_at timestamptz not null);
alter table app.email_change enable row level security;
revoke all on app.email_change from public, anon, authenticated;

create function app.account_email_ask(p_session text, p_email text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.account_who(p_session); c app.customer; v_new text := app.email_norm(p_email); v_a text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); v_b text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if v is null then raise exception 'Sign in again to change your email.'; end if;
  select * into c from app.customer where id = v;
  if v_new = '' or v_new !~ '^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$' or v_new like '%@deleted.invalid' then raise exception 'That email address does not look right. Please check it.'; end if;
  if c.email is null then raise exception 'Your account has no email yet. Write to us and we add it.'; end if;
  if v_new = c.email then raise exception 'That is the email you sign in with now.'; end if;
  if not app.rate_limit('email-change:' || v, 5, interval '1 day') then raise exception 'That is a lot of tries. Wait a day, then ask again.' using errcode = 'P0429'; end if;
  insert into app.email_change (customer_id, email, old_hash, new_hash, expires_at) values (v, v_new, app.token_hash(v_a), app.token_hash(v_b), now() + interval '1 day')
    on conflict (customer_id) do update set email = excluded.email, old_hash = excluded.old_hash, new_hash = excluded.new_hash, old_at = null, new_at = null, created_at = now(), expires_at = excluded.expires_at;
  return jsonb_build_object('name', c.name, 'old', c.email, 'old_token', v_a, 'new', v_new, 'new_token', v_b);
end $$;
/* What is still open, for the profile page. */
create function app.account_email_state(p_session text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('email', x.email, 'old_done', x.old_at is not null, 'new_done', x.new_at is not null, 'until', x.expires_at) from app.email_change x where x.customer_id = app.account_who(p_session) and x.expires_at > now() $$;
/* What the page of a link says before its button is pressed. */
create function app.email_change_look(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('side', case when x.old_hash = app.token_hash(p_token) then 'old' else 'new' end, 'email', case when x.new_hash = app.token_hash(p_token) then x.email else app.biz_claim_mask(x.email) end,
    'done', case when x.old_hash = app.token_hash(p_token) then x.old_at else x.new_at end is not null)
  from app.email_change x where app.token_hash(p_token) in (x.old_hash, x.new_hash) and length(p_token) = 64 and x.expires_at > now() $$;
create function app.email_change_confirm(p_token text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare x app.email_change; v_other uuid; c app.customer;
begin
  update app.email_change set old_at = case when old_hash = app.token_hash(p_token) then coalesce(old_at, now()) else old_at end, new_at = case when new_hash = app.token_hash(p_token) then coalesce(new_at, now()) else new_at end
    where app.token_hash(p_token) in (old_hash, new_hash) and length(p_token) = 64 and expires_at > now() returning * into x;
  if not found then raise exception 'This link has ended or was already used. Ask for a new one on your profile.'; end if;
  if x.old_at is null or x.new_at is null then return jsonb_build_object('state', 'wait', 'left', case when x.old_at is null then 'old' else 'new' end); end if;
  select * into c from app.customer where id = x.customer_id and deleted_at is null for update;
  delete from app.email_change where customer_id = x.customer_id;
  if c.id is null then raise exception 'This link has ended or was already used. Ask for a new one on your profile.'; end if;
  select id into v_other from app.customer where email = x.email and deleted_at is null and id <> c.id;
  if v_other is not null then
    -- both addresses are this person's: an Admin joins the two records, never the guest alone
    update app.customer set email_verified = true where id = v_other and not email_verified;
    insert into app.todo (kind, title, detail, role, url, ref, priority, due, source) values ('account_merge', 'Join two records of ' || coalesce(nullif(btrim(c.name), ''), 'one guest'), 'The guest asked to sign in with an address that already has a record, and proved both addresses. Compare the two and join them.',
      'admin', '/staff/accounts?id=' || c.id || '&with=' || v_other, 'merge:' || c.id || ':' || v_other, 2, current_date, 'system') on conflict (ref) do update set done_at = null, due = excluded.due;
    perform app.live_bump(array['todos']);
    return jsonb_build_object('state', 'merge');
  end if;
  update app.customer set email = x.email, email_verified = true where id = c.id;   -- the trigger of 0276 signs every device out and tells both addresses
  delete from app.customer_alias where customer_id = c.id;   -- only the new address signs in from now on
  insert into app.audit_log (actor, action, subject) values ('customer', 'email_changed', c.id::text);
  perform app.activity_add('changed', 'customer', c.id::text, coalesce(nullif(btrim(c.name), ''), 'A guest') || ' changed their sign-in email, proven from both addresses', '/staff/accounts?id=' || c.id);
  return jsonb_build_object('state', 'done');
end $$;
insert into app.todo_rule (src, role, admin_only, url) values ('account_merge', 'admin', 'Only an Admin joins two records.', '/staff/accounts') on conflict (src) do nothing;

-- =============================================================== the wording of the guest agreement
-- a version never changes once it is there: a new wording is a new version
create function app.agreement_template_no_change() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'A published wording never changes. Publish a new version.'; end $$;
create trigger agreement_template_no_change before update or delete on app.agreement_template for each row execute function app.agreement_template_no_change();
alter table app.agreement_template add column created_by uuid references app.staff (id) on delete set null, add column note text;
create index agreement_template_by on app.agreement_template (created_by);

-- an offer keeps the wording it was sent with, so the guest signs the words they read
alter table app.offer add column agreement_version text references app.agreement_template (version) default app.setting_text('agreement_version');
create index offer_agreement_version on app.offer (agreement_version);
drop function app.agreement_text(app.booking, integer, integer);
create function app.agreement_text(k app.booking, p_total integer, p_deposit integer, p_version text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'app', 'pg_temp'
AS $function$
  select replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(t.body,
    '{{guest_name}}', coalesce(c.name, 'the guest')), '{{listing_title}}', l.title), '{{check_in}}', to_char(k.check_in, 'FMDay, FMMonth FMDD, YYYY')), '{{check_out}}', to_char(k.check_out, 'FMDay, FMMonth FMDD, YYYY')),
    '{{check_in_time}}', app.clock_words(app.stay_time(k, true))), '{{check_out_time}}', app.clock_words(app.stay_time(k, false))), '.m..', '.m.'),
    '{{guests}}', k.guests::text), '{{total}}', app.money(p_total)), '{{deposit}}', app.money(p_deposit)), '{{cancellation_terms}}', app.cancellation_words()),
    '{{house_rules}}', coalesce(nullif(trim(l.house_rules), ''), 'No extra rules for this place.')), ' 1 guests', ' 1 guest'), 'It is paid in full to confirm the stay.', case when app.pay_plan_words(k.id) = '' then 'It is paid in full to confirm the stay.' else 'It is paid in the parts listed at the end.' end) || app.pay_plan_words(k.id)
  from app.agreement_template t, app.customer c, app.listing l
  where t.version = coalesce(p_version, app.setting_text('agreement_version')) and c.id = k.customer_id and l.id = k.listing_id $function$;
select pg_temp.patch_fn('app.offer_view(text)'::regprocedure, 'app.agreement_text(k, o.total_cents, o.deposit_cents)', 'app.agreement_text(k, o.total_cents, o.deposit_cents, o.agreement_version)');
select pg_temp.patch_fn('app.offer_view(text)'::regprocedure, $o$where version = app.setting_text('agreement_version'))$o$, $n$where version = coalesce((select s.template_version from app.signature s where s.booking_id = k.id), o.agreement_version, app.setting_text('agreement_version')))$n$);
select pg_temp.patch_fn('app.offer_sign(text, text, boolean, text, text)'::regprocedure, 'app.agreement_text(k, o.total_cents, o.deposit_cents)', 'app.agreement_text(k, o.total_cents, o.deposit_cents, o.agreement_version)');
select pg_temp.patch_fn('app.offer_sign(text, text, boolean, text, text)'::regprocedure, $o$app.setting_text('agreement_version'), v_doc$o$, $n$coalesce(o.agreement_version, app.setting_text('agreement_version')), v_doc$n$);
select pg_temp.patch_fn('app.d_sign_paper(jsonb)'::regprocedure, 'app.agreement_text(k, o.total_cents, o.deposit_cents)', 'app.agreement_text(k, o.total_cents, o.deposit_cents, o.agreement_version)');
select pg_temp.patch_fn('app.d_sign_paper(jsonb)'::regprocedure, $o$app.setting_text('agreement_version'), v_doc$o$, $n$coalesce(o.agreement_version, app.setting_text('agreement_version')), v_doc$n$);

/* The facts the wording is filled in with. A new wording keeps every one, so no agreement goes out without its price or its dates. */
create function app.agreement_places() returns text[] language sql immutable as $$
  select array['guest_name', 'listing_title', 'check_in', 'check_in_time', 'check_out', 'check_out_time', 'guests', 'total', 'deposit', 'cancellation_terms', 'house_rules'] $$;
create function app.a_agreements(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('now', app.setting_text('agreement_version'), 'places', to_jsonb(app.agreement_places()),
    'versions', (select coalesce(jsonb_agg(jsonb_build_object('version', t.version, 'body', t.body, 'reviewed', t.reviewed, 'note', t.note, 'at', t.created_at, 'by', (select name from app.staff where id = t.created_by),
      'signed', (select count(*) from app.signature g where g.template_version = t.version), 'open', (select count(*) from app.offer o where o.agreement_version = t.version and o.status = 'sent' and o.expires_at > now())) order by t.created_at desc, t.version desc), '[]'::jsonb) from app.agreement_template t where t.kind = 'stay')) $$;
create function app.d_agreement_publish(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_body text := btrim(replace(coalesce(p ->> 'body', ''), E'\r', '')); v_now app.agreement_template; v text; v_day text := to_char(now() at time zone 'America/Toronto', 'YYYY-MM-DD'); n integer := 1; v_bad text;
begin
  if app.is_agent(app.me()) then raise exception 'Only a person may publish the agreement.' using errcode = '42501'; end if;
  perform from app.setting where key = 'agreement_version' for update;
  select * into v_now from app.agreement_template where version = app.setting_text('agreement_version');
  -- somebody else published while this page was open: their words are not lost
  if coalesce(p ->> 'from', '') <> v_now.version then raise exception 'A newer version was published while you were writing. Copy your text, open the page again and start from the newest one.'; end if;
  if length(v_body) < 300 or length(v_body) > 30000 then raise exception 'The agreement is between 300 and 30,000 letters.'; end if;
  select string_agg('{{' || x || '}}', ', ') into v_bad from unnest(app.agreement_places()) x where position('{{' || x || '}}' in v_body) = 0;
  if v_bad is not null then raise exception 'These are missing: %. Each one is filled in for the guest, so keep them all.', v_bad; end if;
  select string_agg(distinct m[1], ', ') into v_bad from regexp_matches(v_body, '(\{\{[^}]*\}\}?|\{\{[^}]*$)', 'g') m where not (m[1] = any (select '{{' || x || '}}' from unnest(app.agreement_places()) x));
  if v_bad is not null then raise exception 'These are not known: %. Use only the ones in the list.', v_bad; end if;
  if v_body = v_now.body then raise exception 'The words are the same as now.'; end if;
  v := v_day;
  while exists (select from app.agreement_template where version = v) loop n := n + 1; v := v_day || '-' || n; end loop;
  insert into app.agreement_template (version, title, body, reviewed, kind, created_by, note) values (v, v_now.title, v_body, coalesce((p ->> 'reviewed')::boolean, false), 'stay', app.me(), nullif(left(btrim(p ->> 'note'), 300), ''));
  update app.setting set value = to_jsonb(v), updated_at = now(), updated_by = app.me() where key = 'agreement_version';
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'agreement_published', v, jsonb_build_object('before', v_now.version));
  perform app.activity_add('published', 'agreement', v, 'A new wording of the guest agreement: version ' || v, '/staff/agreements', app.me());
  perform app.live_bump(array['settings']);
  return jsonb_build_object('ok', true, 'version', v);
end $$;
select pg_temp.patch_fn('app.d_setting_set(jsonb)'::regprocedure, $o$  update app.setting set$o$, $n$  if p ->> 'key' = 'agreement_version' then raise exception 'A new version is published on the page Agreement wording.'; end if;
  update app.setting set$n$);

do $$ declare f text; begin
  foreach f in array array['app.customer_at(text)', 'app.customer_alias_over()', 'app.merge_stop(app.customer, app.customer)', 'app.merge_row(app.customer)', 'app.merge_contact(app.customer, app.customer)', 'app.a_customer_merge(jsonb)', 'app.d_customer_merge(jsonb)', 'app.account_email_ask(text, text)', 'app.account_email_state(text)',
    'app.email_change_look(text)', 'app.email_change_confirm(text)', 'app.agreement_template_no_change()', 'app.agreement_text(app.booking, integer, integer, text)', 'app.agreement_places()', 'app.a_agreements(jsonb)', 'app.d_agreement_publish(jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f); execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'admin_do:view_start' then$o$, $n$    when 'admin_read:customer_merge' then return app.a_customer_merge(p);
    when 'admin_do:customer_merge' then return app.d_customer_merge(p);
    when 'admin_read:agreements' then return app.a_agreements(p);
    when 'admin_do:agreement_publish' then return app.d_agreement_publish(p);
    when 'admin_do:view_start' then$n$);

update app.schema_marker set version = 291, applied_at = now();
