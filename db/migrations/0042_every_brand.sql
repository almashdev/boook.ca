-- The every-business port list (owner 2026-11-20), the parts that live in the database, for BOOOK:
--   notification preferences for guests, owners and partners (type by channel: email, phone alert, text; quiet hours;
--   at once, daily or weekly), with security, legal, money and booking notices locked on; comms fallbacks (a text that
--   failed tells the person on their account and the email always goes; a text older than a day is never sent late;
--   phone alerts that stopped tell the person to turn them on again); the one-click "We've updated our terms" notice,
--   logged, for guests, owners, partners and staff; data checks (blocking or warning, each with its fix); a $25
--   birthday credit; the monthly social content plan with an approval queue (nothing is marked posted unapproved);
--   where each lead came from and merging duplicate leads.
-- Ported from the Almash Ajar build (0074, the reference platform's release 48) and re-written for BOOOK's notices.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(v_def, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('notify_digest_hour', '8', 'Notices: hour (Toronto time) the daily and weekly summaries go out', false),
  ('birthday_credit', '{"on": true, "cents": 2500, "days": 60}', 'Rewards: a stay credit on the guest''s birthday (amount in cents, days the code is valid)', false),
  ('social', '{"on": true, "channels": ["instagram", "tiktok", "facebook"], "per_channel": 12}', 'Social: write next month''s content plan for approval (channels, posts per channel)', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ notification preferences
create table app.notify_type (
  code     text primary key check (code ~ '^[a-z]{3,20}$'),
  label    text not null check (length(label) between 3 and 60),
  help     text not null check (length(help) between 10 and 200),
  audience text[] not null check (audience <@ array['guest', 'owner', 'partner']),
  locked   boolean not null default false,
  sort     integer not null
);
alter table app.notify_type enable row level security;
revoke all on app.notify_type from public, anon, authenticated;
insert into app.notify_type (code, label, help, audience, locked, sort) values
  ('security', 'Security', 'Sign-in links and changes to your account.', array['guest', 'owner', 'partner'], true, 10),
  ('legal', 'Agreements and terms', 'Stay and management agreements, signed copies, ID checks and terms updates.', array['guest', 'owner', 'partner'], true, 20),
  ('money', 'Charges, fees and receipts', 'Receipts, deposit holds, refunds, charges after a stay, statements and payouts.', array['guest', 'owner', 'partner'], true, 30),
  ('booking', 'Booking confirmations', 'A stay is requested, confirmed, changed, moved or cancelled.', array['guest', 'owner'], true, 40),
  ('reminders', 'Check-in and check-out reminders', 'The days before you arrive and the morning you leave. Late check-out notices always go.', array['guest'], false, 50),
  ('messages', 'Messages and problems', 'Replies from our team and updates on a problem you reported.', array['guest', 'owner'], false, 60),
  ('reviews', 'Reviews and tips', 'Review requests, replies to reviews and the chance to thank your cleaner.', array['guest', 'owner'], false, 70),
  ('property', 'Your property', 'Listing reviews, repairs and maintenance, and the weekly summary.', array['owner'], false, 80),
  ('news', 'Rewards and news', 'Points, tiers, codes and your birthday credit.', array['guest', 'owner', 'partner'], false, 90);

-- which type a notice or email code belongs to. A code no rule knows is a booking notice: locked on, so nothing is
-- ever dropped by accident.
create function app.notify_type_of(p_code text) returns text language sql immutable as $$
  select case
    when p_code ~ '^account_sign_in|security|push_stopped|text_failed' then 'security'
    when p_code ~ 'agreement|guest_id|terms' then 'legal'
    when p_code ~ 'receipt|refund|payment|payout|deposit|charge|claim|statement|expense|commission|tip_receipt|late_check_out_fee' then 'money'
    when p_code ~ 'late_check_out' then 'booking'
    when p_code ~ '^check_in_soon|^check_out_due' then 'reminders'
    when p_code ~ 'chat|issue' then 'messages'
    when p_code ~ 'review|tip_invite' then 'reviews'
    when p_code ~ '^owner_(property|offline|maintenance|weekly)' then 'property'
    when p_code ~ 'reward|birthday|digest' then 'news'
    else 'booking' end $$;

-- who: 'c:<customer id>' (a guest or an owner) or 'p:<partner id>'
create table app.notify_pref (
  who    text not null check (who ~ '^[cp]:[0-9a-f-]{36}$'),
  type   text not null references app.notify_type (code) on delete cascade,
  email  boolean not null default true,
  push   boolean not null default true,
  text   boolean not null default true,
  primary key (who, type)
);
create index notify_pref_type on app.notify_pref (type);
create table app.notify_setting (
  who            text primary key check (who ~ '^[cp]:[0-9a-f-]{36}$'),
  frequency      text not null default 'instant' check (frequency in ('instant', 'daily', 'weekly')),
  quiet_on       boolean not null default false,
  quiet_from     time not null default '22:00',
  quiet_until    time not null default '07:00',
  digest_sent_at timestamptz,
  updated_at     timestamptz not null default now()
);
create table app.notify_digest_item (
  id         bigint generated always as identity primary key,
  who        text not null check (who ~ '^[cp]:[0-9a-f-]{36}$'),
  title      text not null,
  url        text check (url ~ '^/'),
  created_at timestamptz not null default now()
);
create index notify_digest_item_who on app.notify_digest_item (who, created_at);
alter table app.notify_pref enable row level security;
alter table app.notify_setting enable row level security;
alter table app.notify_digest_item enable row level security;
revoke all on app.notify_pref, app.notify_setting, app.notify_digest_item from public, anon, authenticated;

-- the end of the quiet hours, if the person is in them now (Toronto time); null when not quiet
create function app.notify_quiet_until(s app.notify_setting) returns timestamptz language sql stable as $$
  select case when s.quiet_on is not true or s.quiet_from = s.quiet_until then null
    when s.quiet_from < s.quiet_until then case when t.now_t >= s.quiet_from and t.now_t < s.quiet_until then (t.today + s.quiet_until) at time zone 'America/Toronto' end
    when t.now_t >= s.quiet_from then (t.today + 1 + s.quiet_until) at time zone 'America/Toronto'
    when t.now_t < s.quiet_until then (t.today + s.quiet_until) at time zone 'America/Toronto' end
  from (select (now() at time zone 'America/Toronto')::time as now_t, (now() at time zone 'America/Toronto')::date as today) t $$;

-- what happens to one notice for one person: the channels, held until when, or kept for the summary. Locked types
-- always go at once on every channel.
create function app.notify_plan(p_who text, p_code text) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare v_type text := app.notify_type_of(p_code); t app.notify_type; f app.notify_pref; s app.notify_setting;
begin
  select * into t from app.notify_type where code = v_type;
  if t.locked or p_who is null then return jsonb_build_object('type', v_type, 'locked', true, 'email', true, 'push', true, 'text', true, 'digest', false, 'hold_until', null); end if;
  select * into f from app.notify_pref where who = p_who and type = v_type;
  select * into s from app.notify_setting where who = p_who;
  return jsonb_build_object('type', v_type, 'locked', false, 'email', coalesce(f.email, true), 'push', coalesce(f.push, true), 'text', coalesce(f.text, true),
    'digest', coalesce(s.frequency, 'instant') <> 'instant', 'hold_until', app.notify_quiet_until(s));
end $$;
create function app.notify_who(p_customer uuid, p_partner uuid) returns text language sql immutable as $$
  select case when p_customer is not null then 'c:' || p_customer when p_partner is not null then 'p:' || p_partner end $$;

-- each notice keeps its plan; the email waits for the quiet hours or goes to the summary, the text and the phone alert follow it
alter table app.notice add column plan jsonb not null default '{}'::jsonb, add column send_after timestamptz;
select pg_temp.patch_fn('app.notice_add(uuid,uuid,text,text,text,text,boolean,jsonb,text,boolean)'::regprocedure,
  $o$declare v bigint; v_phone text; v_cfg jsonb := coalesce(app.setting('notice_texts'), '{}'::jsonb);$o$,
  $n$declare v bigint; v_phone text; v_cfg jsonb := coalesce(app.setting('notice_texts'), '{}'::jsonb); v_plan jsonb := app.notify_plan(app.notify_who(p_customer, p_partner), p_code);$n$);
select pg_temp.patch_fn('app.notice_add(uuid,uuid,text,text,text,text,boolean,jsonb,text,boolean)'::regprocedure,
  $o$  insert into app.notice (customer_id, partner_id, code, title, body, url, urgent, data, once_key, emailed)
  values (p_customer, p_partner, p_code, left(p_title, 160), left(coalesce(p_body, ''), 1000), p_url, coalesce(p_urgent, false), coalesce(p_data, '{}'::jsonb), p_once, coalesce(p_emailed, false))$o$,
  $n$  insert into app.notice (customer_id, partner_id, code, title, body, url, urgent, data, once_key, emailed, plan, send_after)
  values (p_customer, p_partner, p_code, left(p_title, 160), left(coalesce(p_body, ''), 1000), p_url, coalesce(p_urgent, false), coalesce(p_data, '{}'::jsonb), p_once, coalesce(p_emailed, false), v_plan, (v_plan ->> 'hold_until')::timestamptz)$n$);
-- a text is for now: switched off, or in quiet hours, it is not sent (the email and the account carry it)
select pg_temp.patch_fn('app.notice_add(uuid,uuid,text,text,text,text,boolean,jsonb,text,boolean)'::regprocedure,
  $o$  if p_urgent and coalesce((v_cfg ->> 'enabled')::boolean, true) then$o$,
  $n$  if p_urgent and coalesce((v_cfg ->> 'enabled')::boolean, true) and (v_plan ->> 'text')::boolean and v_plan ->> 'hold_until' is null then$n$);

create or replace function app.notices_to_email(p_limit integer default 50) returns jsonb language plpgsql security definer set search_path = app as $$
declare v jsonb;
begin
  -- summaries and switched-off emails are marked done here; the account keeps every notice
  with d as (update app.notice n set emailed = true where not n.emailed and ((n.plan ->> 'email') = 'false' or (n.plan ->> 'digest') = 'true') returning n.*)
  insert into app.notify_digest_item (who, title, url) select app.notify_who(d.customer_id, d.partner_id), d.title, d.url from d where (d.plan ->> 'email') is distinct from 'false';
  with due as (
    select n.id from app.notice n where not n.emailed and (n.send_after is null or n.send_after <= now()) order by n.created_at limit greatest(1, least(coalesce(p_limit, 50), 200)) for update skip locked
  ), marked as (update app.notice n set emailed = true from due where n.id = due.id returning n.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'title', m.title, 'body', m.body, 'url', m.url, 'data', m.data, 'push', coalesce((m.plan ->> 'push')::boolean, true),
      'to', coalesce(c.email, (select email from app.partner where id = m.partner_id)), 'name', coalesce(c.name, (select name from app.partner where id = m.partner_id)), 'customer_id', m.customer_id)), '[]'::jsonb)
  into v from marked m left join app.customer c on c.id = m.customer_id and c.deleted_at is null;
  return v;
end $$;

-- the summary: daily after the set hour, weekly on Mondays; one email with everything that waited
create function app.notify_digest_due() returns jsonb language plpgsql security definer set search_path = app as $$
declare v_now timestamp := now() at time zone 'America/Toronto'; r record; v_items jsonb; v_out jsonb := '[]';
begin
  if extract(hour from v_now) < coalesce((app.setting('notify_digest_hour'))::integer, 8) then return v_out; end if;
  for r in select i.who, coalesce(s.frequency, 'instant') as frequency from (select distinct who from app.notify_digest_item) i left join app.notify_setting s on s.who = i.who
           where coalesce(s.frequency, 'instant') = 'instant' or s.digest_sent_at is null
              or (s.frequency = 'daily' and (s.digest_sent_at at time zone 'America/Toronto')::date < v_now::date)
              or (s.frequency = 'weekly' and extract(isodow from v_now) = 1 and s.digest_sent_at < now() - interval '6 days') limit 200 loop
    with d as (delete from app.notify_digest_item where who = r.who returning title, url, created_at)
      select jsonb_agg(jsonb_build_array(title, coalesce(url, '')) order by created_at) into v_items from d;
    insert into app.notify_setting (who, digest_sent_at) values (r.who, now()) on conflict (who) do update set digest_sent_at = now();
    v_out := v_out || jsonb_build_array(jsonb_build_object('who', r.who, 'weekly', r.frequency = 'weekly', 'items', v_items,
      'to', case when r.who like 'c:%' then (select email from app.customer where id = substr(r.who, 3)::uuid and deleted_at is null) else (select email from app.partner where id = substr(r.who, 3)::uuid) end,
      'name', case when r.who like 'c:%' then (select name from app.customer where id = substr(r.who, 3)::uuid) else (select name from app.partner where id = substr(r.who, 3)::uuid) end));
  end loop;
  return v_out;
end $$;

-- the preferences page (account): the types for the person's portals, each with its channels
create function app.notify_prefs(p_who text, p_kinds text[]) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('frequency', coalesce(s.frequency, 'instant'), 'quiet_on', coalesce(s.quiet_on, false), 'quiet_from', to_char(coalesce(s.quiet_from, '22:00'), 'HH24:MI'), 'quiet_until', to_char(coalesce(s.quiet_until, '07:00'), 'HH24:MI'),
    'has_phone', case when p_who like 'c:%' then exists (select from app.customer c where c.id = substr(p_who, 3)::uuid and c.phone is not null) else false end,
    'has_app', case when p_who like 'c:%' then exists (select from app.push_device d where d.customer_id = substr(p_who, 3)::uuid) else false end,
    'types', (select jsonb_agg(jsonb_build_object('code', t.code, 'label', t.label, 'help', t.help, 'locked', t.locked, 'email', t.locked or coalesce(f.email, true), 'push', t.locked or coalesce(f.push, true), 'text', t.locked or coalesce(f.text, true)) order by t.sort)
      from app.notify_type t left join app.notify_pref f on f.type = t.code and f.who = p_who where t.audience && p_kinds))
  from (select 1) one left join app.notify_setting s on s.who = p_who $$;
create function app.notify_prefs_save(p_who text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.notify_type; v_freq text := coalesce(nullif(p ->> 'frequency', ''), 'instant'); v_from time; v_until time;
begin
  if p_who is null or p_who !~ '^[cp]:[0-9a-f-]{36}$' then raise exception 'Sign in to continue.'; end if;
  if v_freq not in ('instant', 'daily', 'weekly') then raise exception 'Choose how often: at once, daily or weekly.'; end if;
  begin v_from := coalesce(nullif(p ->> 'quiet_from', ''), '22:00')::time; v_until := coalesce(nullif(p ->> 'quiet_until', ''), '07:00')::time;
  exception when others then raise exception 'Write quiet hours as times, like 22:00 and 07:00.'; end;
  insert into app.notify_setting (who, frequency, quiet_on, quiet_from, quiet_until) values (p_who, v_freq, coalesce((p ->> 'quiet_on')::boolean, false), v_from, v_until)
    on conflict (who) do update set frequency = excluded.frequency, quiet_on = excluded.quiet_on, quiet_from = excluded.quiet_from, quiet_until = excluded.quiet_until, updated_at = now();
  -- a locked type cannot be switched off, whatever the form sends
  for t in select * from app.notify_type where not locked loop
    insert into app.notify_pref (who, type, email, push, text)
      values (p_who, t.code, coalesce((p -> 'types' -> t.code ->> 'email')::boolean, false), coalesce((p -> 'types' -> t.code ->> 'push')::boolean, false), coalesce((p -> 'types' -> t.code ->> 'text')::boolean, false))
      on conflict (who, type) do update set email = excluded.email, push = excluded.push, text = excluded.text;
  end loop;
  insert into app.audit_log (actor, action, subject, detail) values (p_who, 'notify.prefs', p_who, jsonb_build_object('frequency', v_freq, 'quiet_on', coalesce((p ->> 'quiet_on')::boolean, false)));
  return jsonb_build_object('ok', true);
end $$;
create function app.account_notify_prefs(p_session text) returns jsonb language sql stable security definer set search_path = app as $$
  select app.notify_prefs('c:' || c.id, case when exists (select from app.owner o where o.customer_id = c.id) then array['guest', 'owner'] else array['guest'] end)
  from app.customer c where c.id = app.account_who(p_session) $$;
create function app.account_notify_save(p_session text, p jsonb) returns jsonb language sql security definer set search_path = app as $$
  select app.notify_prefs_save('c:' || app.account_who(p_session), p) $$;
-- an email the server sends straight away (stay emails): may it go now? (locked ones always do)
create function app.notify_email_ok(p_customer uuid, p_code text) returns boolean language sql stable security definer set search_path = app as $$
  select (app.notify_plan(app.notify_who(p_customer, null), p_code) ->> 'email')::boolean and (app.notify_plan(app.notify_who(p_customer, null), p_code) ->> 'digest')::boolean is not true $$;

-- ------------------------------------------------------------------ comms fallbacks
-- A text that failed for good: the email already went; the person sees why on their account (once a week at most).
create or replace function app.text_result(p_id uuid, p_state text, p_hub_id text, p_error text) returns void language sql security definer set search_path = app as $$
  update app.text_outbox set status = case p_state when 'retry' then case when attempts >= 5 then 'failed' else 'queued' end else p_state end,
    hub_id = p_hub_id, error = left(p_error, 300), sent_at = case when p_state = 'sent' then now() end where id = p_id;
  insert into app.notice (customer_id, code, title, body, url, emailed, plan, once_key)
    select n.customer_id, 'text_failed', 'We could not text you', 'A text to your phone did not go through, so we emailed you instead. Check the number on your account.', '/account/notifications', true, '{}'::jsonb,
      'text-failed:' || n.customer_id || ':' || to_char(now(), 'IYYY-IW')
    from app.text_outbox t join app.notice n on n.id = t.notice_id where t.id = p_id and t.status = 'failed' and n.customer_id is not null
  on conflict (once_key) do nothing $$;
-- a text older than a day is dropped, never sent late
select pg_temp.patch_fn('app.texts_take(integer)'::regprocedure, $o$      select id from app.text_outbox where status = 'queued' or (status = 'sending' and created_at < now() - interval '15 minutes' and attempts < 5)$o$,
  $n$      select id from app.text_outbox where (status = 'queued' or (status = 'sending' and created_at < now() - interval '15 minutes' and attempts < 5)) and created_at > now() - interval '1 day'$n$);
create function app.texts_drop_stale() returns integer language sql security definer set search_path = app as $$
  with d as (update app.text_outbox set status = 'failed', error = 'Too old to send: dropped' where status in ('queued', 'sending') and created_at <= now() - interval '1 day' returning 1) select count(*)::integer from d $$;
-- phone alerts that stopped (refused three times): the person is told to turn them on again; staff by an alert
select pg_temp.patch_fn('app.push_result(jsonb)'::regprocedure, $o$      delete from app.push_device where id = v_device and refused >= 3;$o$,
  $n$      insert into app.notice (customer_id, code, title, body, url, emailed, plan, once_key)
        select d.customer_id, 'push_stopped', 'Alerts stopped on your phone', 'Your phone stopped taking alerts from BOOOK. Open the app and turn alerts on again. Until then we email you.', '/account/notifications', false, '{}'::jsonb, 'push-stopped:' || d.id
        from app.push_device d where d.id = v_device and d.refused >= 3 and d.customer_id is not null on conflict (once_key) do nothing;
      insert into app.alert (staff_id, code, tier, title, body, url, grp) select d.staff_id, 'push_stopped', 'normal', 'Alerts stopped on your phone', 'Open the app and turn alerts on again. Until then alerts show here and by email.', '/staff/alerts', 'general'
        from app.push_device d where d.id = v_device and d.refused >= 3 and d.staff_id is not null;
      delete from app.push_device where id = v_device and refused >= 3;$n$);

-- ------------------------------------------------------------------ "We've updated our terms": one click, logged
create table app.terms_notice (
  id           integer generated always as identity primary key,
  audience     text not null check (audience in ('guest', 'owner', 'partner', 'staff', 'all')),
  title        text not null check (length(title) between 5 and 120),
  summary      text not null check (length(summary) between 20 and 1000),
  url          text not null check (url ~ '^/[a-z0-9/_-]*$'),
  published_at timestamptz not null default now(),
  published_by uuid references app.staff (id) on delete set null
);
create index terms_notice_staff on app.terms_notice (published_by);
create table app.terms_ack (
  notice_id integer not null references app.terms_notice (id) on delete cascade,
  who       text not null check (who ~ '^[cps]:[0-9a-f-]{36}$'),
  at        timestamptz not null default now(),
  primary key (notice_id, who)
);
alter table app.terms_notice enable row level security;
alter table app.terms_ack enable row level security;
revoke all on app.terms_notice, app.terms_ack from public, anon, authenticated;
create function app.terms_pending(p_who text, p_kinds text[], p_since timestamptz) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', n.id, 'title', n.title, 'summary', n.summary, 'url', n.url, 'published_at', n.published_at) from app.terms_notice n
  where (n.audience = any (p_kinds) or n.audience = 'all') and n.published_at > p_since and not exists (select from app.terms_ack k where k.notice_id = n.id and k.who = p_who)
  order by n.published_at limit 1 $$;
create function app.terms_ack_put(p_who text, p_kinds text[], p_id integer) returns void language plpgsql security definer set search_path = app as $$
begin
  if not exists (select from app.terms_notice n where n.id = p_id and (n.audience = any (p_kinds) or n.audience = 'all')) then raise exception 'That notice was not found.'; end if;
  insert into app.terms_ack (notice_id, who) values (p_id, p_who) on conflict do nothing;
  if found then insert into app.audit_log (actor, action, subject, detail) values (p_who, 'terms.acknowledged', p_id::text, jsonb_build_object('who', left(p_who, 1))); end if;
end $$;
create function app.account_kinds(p_customer uuid) returns text[] language sql stable security definer set search_path = app as $$
  select case when exists (select from app.owner o where o.customer_id = p_customer) then array['guest', 'owner'] else array['guest'] end $$;
create function app.account_terms_pending(p_session text) returns jsonb language sql stable security definer set search_path = app as $$
  select app.terms_pending('c:' || c.id, app.account_kinds(c.id), c.created_at) from app.customer c where c.id = app.account_who(p_session) $$;
create function app.account_terms_ack(p_session text, p_id integer) returns void language plpgsql security definer set search_path = app as $$
declare v uuid := app.account_who(p_session);
begin
  if v is null then raise exception 'Sign in to continue.'; end if;
  perform app.terms_ack_put('c:' || v, app.account_kinds(v), p_id);
end $$;
create function app.partner_terms_pending(p_partner uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select app.terms_pending('p:' || x.id, array['partner'], x.created_at) from app.partner x where x.id = p_partner $$;
create function app.partner_terms_ack(p_partner uuid, p_id integer) returns void language sql security definer set search_path = app as $$
  select app.terms_ack_put('p:' || p_partner, array['partner'], p_id) $$;
create function app.s_terms_pending(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select app.terms_pending('s:' || app.me(), array['staff'], (select created_at from app.staff where id = app.me())) $$;
create function app.d_terms_ack(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin perform app.terms_ack_put('s:' || app.me(), array['staff'], (p ->> 'id')::integer); return jsonb_build_object('ok', true); end $$;
create function app.s_terms_notices(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'audience', n.audience, 'title', n.title, 'summary', n.summary, 'url', n.url, 'published_at', n.published_at,
    'by', (select name from app.staff where id = n.published_by), 'acks', (select count(*) from app.terms_ack k where k.notice_id = n.id)) order by n.published_at desc), '[]'::jsonb) from app.terms_notice n $$;
create function app.d_terms_publish(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v integer;
begin
  if length(btrim(coalesce(p ->> 'title', ''))) < 5 then raise exception 'Write a title (at least 5 characters).'; end if;
  if length(btrim(coalesce(p ->> 'summary', ''))) < 20 then raise exception 'Say what changed in a sentence or two (at least 20 characters).'; end if;
  if coalesce(p ->> 'audience', 'all') not in ('guest', 'owner', 'partner', 'staff', 'all') then raise exception 'Choose who it is for.'; end if;
  if coalesce(nullif(p ->> 'url', ''), '/terms') !~ '^/[a-z0-9/_-]*$' then raise exception 'Give a page on this site, like /terms.'; end if;
  insert into app.terms_notice (audience, title, summary, url, published_by) values (coalesce(nullif(p ->> 'audience', ''), 'all'), left(btrim(p ->> 'title'), 120), left(btrim(p ->> 'summary'), 1000), coalesce(nullif(p ->> 'url', ''), '/terms'), app.me()) returning id into v;
  return jsonb_build_object('ok', true, 'id', v);
end $$;

-- ------------------------------------------------------------------ data checks: what is missing or wrong, blocking or warning
create function app.account_data_checks(p_session text) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare c app.customer; v jsonb := '[]'::jsonb; k record; o app.owner; l record;
begin
  select * into c from app.customer where id = app.account_who(p_session);
  if c.id is null then return v; end if;
  if coalesce(btrim(c.name), '') !~ '\S+\s+\S+' then
    v := v || jsonb_build_object('code', 'name', 'level', 'warn', 'title', 'Add your full name', 'body', 'Your account has one name only. Stay agreements and ID checks need your first and last name, as on your ID.', 'fix', 'name');
  end if;
  if c.phone is null then
    v := v || jsonb_build_object('code', 'phone', 'level', 'warn', 'title', 'Add a phone number', 'body', 'Without one we cannot text you about check-in, access or a problem with a payment.', 'fix', 'phone');
  end if;
  -- an upcoming stay that still needs the ID (blocking: the check-in details wait for it)
  select k2.number into k from app.booking k2 left join app.guest_id g on g.booking_id = k2.id
  where k2.customer_id = c.id and k2.status in ('accepted', 'confirmed') and coalesce((app.setting('guest_id_required'))::boolean, true) and (g.status is null or g.status = 'rejected') order by k2.check_in limit 1;
  if k.number is not null then
    v := v || jsonb_build_object('code', 'id_missing', 'level', 'block', 'title', 'Your photo ID is needed for ' || k.number, 'body', 'The address and the way in are shown once your ID is checked.', 'url', '/account/stays/' || k.number);
  end if;
  -- the name the agreement was signed with does not match the account
  select k2.number, sg.signer_name as name_on_id into k from app.booking k2 join app.signature sg on sg.booking_id = k2.id
  where k2.customer_id = c.id and k2.status in ('accepted', 'confirmed', 'checked_in') and lower(regexp_replace(sg.signer_name, '[^A-Za-z]', '', 'g')) <> lower(regexp_replace(coalesce(c.name, ''), '[^A-Za-z]', '', 'g'))
  order by sg.signed_at desc limit 1;
  if k.number is not null then
    v := v || jsonb_build_object('code', 'name_mismatch', 'level', 'warn', 'title', 'The name on your agreement is different', 'body', 'Stay ' || k.number || ' was signed as "' || left(k.name_on_id, 60) || '". Use the name on your ID on your account, so the agreement and the ID match at check-in.', 'fix', 'name');
  end if;
  select * into o from app.owner where customer_id = c.id;
  if o.id is not null then
    -- a property outside the cities BOOOK serves (wrong-region address): blocking, it cannot be published
    select x.id, x.title into l from app.listing x where x.owner_id = o.id and x.status <> 'archived' and (x.city_id is null or not exists (select from app.city ct where ct.id = x.city_id)) limit 1;
    if l.id is not null then
      v := v || jsonb_build_object('code', 'address_region', 'level', 'block', 'title', 'Check the address of ' || left(l.title, 60), 'body', 'The address is not in a city BOOOK serves yet, so the property cannot be published. Fix the address or write to us.', 'url', '/owner/properties/' || l.id);
    end if;
    if not exists (select from app.party_agreement a where a.owner_id = o.id and a.status = 'signed') then
      v := v || jsonb_build_object('code', 'agreement', 'level', 'block', 'title', 'Sign the management agreement', 'body', 'Your property is listed once the agreement is signed.', 'url', '/owner');
    end if;
    if not exists (select from app.connect_account x where x.party_id = o.id and x.payouts_enabled) then
      v := v || jsonb_build_object('code', 'payout_account', 'level', 'warn', 'title', 'Set up your payouts', 'body', 'We pay you after each statement. Add the account the money goes to.', 'url', '/owner/payouts');
    end if;
  end if;
  return v;
end $$;
-- inline fixes for the two plain ones
create function app.account_fix(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid := app.account_who(p_session); v_val text := btrim(coalesce(p ->> 'value', ''));
begin
  if v is null then raise exception 'Sign in to continue.'; end if;
  if p ->> 'fix' = 'name' then
    if v_val !~ '^\S+(\s+\S+)+$' or length(v_val) > 120 then raise exception 'Write your first and last name.'; end if;
    update app.customer set name = v_val where id = v;
  elsif p ->> 'fix' = 'phone' then
    v_val := regexp_replace(v_val, '[^0-9+]', '', 'g');
    if v_val ~ '^[0-9]{10}$' then v_val := '+1' || v_val; elsif v_val ~ '^1[0-9]{10}$' then v_val := '+' || v_val; end if;
    if v_val !~ '^\+[0-9]{8,15}$' then raise exception 'Write the phone number with its area code, like 416 555 0100.'; end if;
    update app.customer set phone = v_val where id = v;
  else raise exception 'That cannot be fixed here.'; end if;
  insert into app.audit_log (actor, action, subject, detail) values ('c:' || v, 'account.fix', v::text, jsonb_build_object('fix', p ->> 'fix'));
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ the birthday credit
-- once a year, on the day: a stay credit code, for guests whose birthday was on file a month ahead
alter table app.customer add column birthday_set_at timestamptz, add column birthday_credit_year integer;
update app.customer set birthday_set_at = updated_at where birthday is not null;
select pg_temp.patch_fn('app.account_birthday(text,date)'::regprocedure, $o$  update app.customer set birthday = p_day where id = v;$o$, $n$  update app.customer set birthday = p_day, birthday_set_at = now() where id = v;$n$);
create function app.birthday_credits() returns integer language plpgsql security definer set search_path = app as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; r record; v_cfg jsonb := coalesce(app.setting('birthday_credit'), '{}'::jsonb); v_cents integer := coalesce((v_cfg ->> 'cents')::integer, 0); v_code text; n integer := 0;
begin
  if not coalesce((v_cfg ->> 'on')::boolean, false) or v_cents <= 0 then return 0; end if;
  for r in update app.customer c set birthday_credit_year = extract(year from v_today)::integer
     where c.birthday is not null and to_char(c.birthday, 'MM-DD') = to_char(v_today, 'MM-DD') and c.birthday_credit_year is distinct from extract(year from v_today)::integer
       and c.deleted_at is null and c.email_verified and c.birthday_set_at < now() - interval '30 days' returning c.id loop
    v_code := app.rewards_new_code();
    insert into app.reward_code (code, customer_id, value_cents, points, kind, expires_at) values (v_code, r.id, v_cents, 0, 'credit', now() + make_interval(days => coalesce((v_cfg ->> 'days')::integer, 60)));
    perform app.notice_add(r.id, null, 'birthday_credit', 'Happy birthday: ' || app.money(v_cents) || ' off your next stay', 'Your code ' || v_code || ' takes ' || app.money(v_cents) || ' off a stay booked in the next ' || coalesce((v_cfg ->> 'days')::integer, 60) || ' days.',
      '/account/rewards', false, jsonb_build_object('code', v_code), 'bday-credit:' || r.id || ':' || extract(year from v_today));
    n := n + 1;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ the social content plan
create table app.social_post (
  id         uuid primary key default gen_random_uuid(),
  month      date not null check (extract(day from month) = 1),
  channel    text not null check (channel in ('instagram', 'tiktok', 'facebook', 'x', 'linkedin')),
  day        date not null,
  theme      text not null check (length(theme) between 3 and 80),
  caption    text not null check (length(caption) between 10 and 2200),
  path       text check (path ~ '^/'),
  status     text not null default 'draft' check (status in ('draft', 'approved', 'rejected', 'posted')),
  decided_by uuid references app.staff (id) on delete set null,
  decided_at timestamptz,
  posted_at  timestamptz,
  posted_url text check (posted_url ~ '^https://' and length(posted_url) <= 300),
  created_at timestamptz not null default now(),
  unique (month, channel, day)
);
create index social_post_status on app.social_post (status, day);
create index social_post_staff on app.social_post (decided_by);
alter table app.social_post enable row level security;
revoke all on app.social_post from public, anon, authenticated;
-- nothing is marked posted that was not approved first
create function app.social_post_guard() returns trigger language plpgsql set search_path = app as $$
begin
  if new.status = 'posted' and old.status is distinct from 'approved' then raise exception 'Approve this post before it is marked as posted.'; end if;
  return new;
end $$;
create trigger social_post_guard before update on app.social_post for each row execute function app.social_post_guard();

-- one month's drafts for every channel that has none: themes rotate over live places, cities, the owner offer and
-- the guest how-tos, spread over the month. From the 20th, for the next month; staff can also make one for a month.
create function app.social_generate(p_month date default null) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; v_cfg jsonb := coalesce(app.setting('social'), '{}'::jsonb); v_month date; v_n integer; c text; i integer; v_made integer := 0;
  v_days integer; v_places jsonb; v_cities jsonb; x jsonb; v_theme text; v_cap text; v_path text; v_tag text;
begin
  v_month := date_trunc('month', coalesce(p_month, case when extract(day from v_today) >= 20 then v_today + interval '1 month' end))::date;
  if v_month is null or not coalesce((v_cfg ->> 'on')::boolean, true) then return jsonb_build_object('created', 0); end if;
  v_n := least(greatest(coalesce((v_cfg ->> 'per_channel')::integer, 12), 1), 31);
  v_days := extract(day from (v_month + interval '1 month - 1 day'))::integer;
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', title, 'area', location_label) order by created_at desc), '[]') into v_places from (select * from app.listing where status = 'live' and category = 'property' and not coalesce(is_sample, false) order by created_at desc limit 12) z;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]') into v_cities from app.city;
  for c in select jsonb_array_elements_text(coalesce(v_cfg -> 'channels', '[]'::jsonb)) loop
    continue when exists (select from app.social_post where month = v_month and channel = c);
    v_tag := case c when 'instagram' then E'\n\n#boook #shorttermrental #staycation' when 'tiktok' then ' #boook #staycation' else '' end;
    for i in 0 .. v_n - 1 loop
      case i % 4
        when 0 then x := v_places -> ((i / 4 + extract(month from v_month)::integer) % greatest(jsonb_array_length(v_places), 1));
          v_theme := 'Place: ' || left(coalesce(x ->> 'title', 'Places to stay'), 70); v_path := case when x is null then '/book' else '/book/' || (x ->> 'slug') end;
          v_cap := coalesce(x ->> 'title', 'Our places') || coalesce(' in ' || (x ->> 'area'), '') || '. Look around, check the dates you want and send a request. We reply with an offer you sign and pay online.';
        when 1 then x := v_cities -> ((i / 4 + extract(month from v_month)::integer) % greatest(jsonb_array_length(v_cities), 1));
          v_theme := 'City: ' || coalesce(x ->> 'name', 'Near you'); v_path := '/book';
          v_cap := 'Staying in ' || coalesce(x ->> 'name', 'the city') || '? Furnished places for a weekend, a work trip or a month, cleaned and checked before every stay.';
        when 2 then v_theme := 'Owners: let us manage your place'; v_path := '/list-your-property';
          v_cap := 'Own a condo, a house or a cottage you do not use all year? BOOOK lists it, looks after guests and cleaning, and pays you after each month''s statement.';
        else v_theme := case (i / 4) % 3 when 0 then 'How booking works' when 1 then 'Check-in made easy' else 'Looked after between stays' end;
          v_path := case (i / 4) % 3 when 0 then '/guide' when 1 then '/faq' else '/about' end;
          v_cap := case (i / 4) % 3 when 0 then 'How a BOOOK stay works: ask for your dates, get an offer, sign and pay online. Your check-in details arrive before you do.'
            when 1 then 'Arriving late? The way in is on your stay page and in your email before check-in, so you never wait outside.'
            else 'Between every stay our team cleans and checks the place against a checklist, with photos, so it is ready when you arrive.' end;
      end case;
      insert into app.social_post (month, channel, day, theme, caption, path) values (v_month, c, v_month + least(((i * v_days) / v_n), v_days - 1), v_theme, v_cap || v_tag, v_path) on conflict do nothing;
      if found then v_made := v_made + 1; end if;
    end loop;
  end loop;
  if v_made > 0 then
    perform app.todo_open('social', 'The social plan for ' || to_char(v_month, 'FMMonth YYYY') || ' is ready: approve or edit ' || v_made || ' posts', 'Nothing is posted until it is approved.', 'sales', '/staff/social?month=' || v_month, 'social:' || v_month, 2, v_today);
  end if;
  return jsonb_build_object('created', v_made, 'month', v_month);
end $$;
create function app.s_social(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare v_month date;
begin
  perform app.need_role('sales');
  begin v_month := date_trunc('month', coalesce(nullif(p ->> 'month', '')::date, (now() at time zone 'America/Toronto')::date))::date;
  exception when others then raise exception 'Choose a month.'; end;
  return jsonb_build_object('month', v_month, 'months', (select coalesce(jsonb_agg(m order by m desc), '[]'::jsonb) from (select distinct month m from app.social_post) z),
    'counts', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from app.social_post where month = v_month group by 1) z),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'channel', s.channel, 'day', s.day, 'theme', s.theme, 'caption', s.caption, 'path', s.path, 'status', s.status, 'by', (select name from app.staff where id = s.decided_by), 'posted_url', s.posted_url)
      order by s.day, s.channel), '[]'::jsonb) from app.social_post s where s.month = v_month));
end $$;
create function app.d_social(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare s app.social_post; v_do text := coalesce(p ->> 'do', '');
begin
  perform app.need_role('sales');
  if v_do = 'generate' then
    begin return app.social_generate(date_trunc('month', (p ->> 'month')::date)::date); exception when invalid_datetime_format or datetime_field_overflow then raise exception 'Choose a month.'; end;
  end if;
  select * into s from app.social_post where id = (p ->> 'id')::uuid for update;
  if s.id is null then raise exception 'That post was not found.'; end if;
  if v_do = 'save' then
    if s.status = 'posted' then raise exception 'A posted item cannot be changed.'; end if;
    if length(btrim(coalesce(p ->> 'caption', ''))) < 10 then raise exception 'Write the caption (at least 10 characters).'; end if;
    -- an edited post goes back to draft: the words that go out are the words that were approved
    update app.social_post set caption = left(btrim(p ->> 'caption'), 2200), status = 'draft', decided_by = null, decided_at = null where id = s.id;
  elsif v_do in ('approve', 'reject') then
    if s.status = 'posted' then raise exception 'This post is already out.'; end if;
    update app.social_post set status = case v_do when 'approve' then 'approved' else 'rejected' end, decided_by = app.me(), decided_at = now() where id = s.id;
  elsif v_do = 'posted' then
    if coalesce(p ->> 'url', '') <> '' and p ->> 'url' !~ '^https://' then raise exception 'Paste the link to the post, starting with https://'; end if;
    update app.social_post set status = 'posted', posted_at = now(), posted_url = nullif(left(p ->> 'url', 300), '') where id = s.id;
  elsif v_do = 'approve_all' then
    update app.social_post set status = 'approved', decided_by = app.me(), decided_at = now() where month = s.month and status = 'draft';
  else raise exception 'Choose what to do with the post.';
  end if;
  if not exists (select from app.social_post where month = s.month and status = 'draft') then update app.todo set done_at = now() where ref = 'social:' || s.month and done_at is null; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ leads: where each came from, and merging duplicates
alter table app.lead add column origin jsonb not null default '{}'::jsonb check (jsonb_typeof(origin) = 'object'), add column merged_into uuid references app.lead (id) on delete set null;
create index lead_merged_into on app.lead (merged_into);
create index lead_email on app.lead (lower(email)) where email is not null;
create index lead_phone on app.lead (phone) where phone is not null;
alter table app.lead drop constraint lead_status_check;
alter table app.lead add constraint lead_status_check check (status in ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam', 'merged'));
-- only the known keys, short, so a crafted link cannot fill the table
create function app.lead_origin(p jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, left(v, 120)), '{}'::jsonb) from jsonb_each_text(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e (k, v)
  where k in ('utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'referrer', 'landing', 'gclid', 'fbclid') and length(v) > 0 $$;
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, $o$market, customer_id, detail)$o$, $n$market, customer_id, detail, origin)$n$);
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, $o$coalesce(p -> 'detail', '{}'::jsonb))$o$, $n$coalesce(p -> 'detail', '{}'::jsonb), app.lead_origin(p -> 'origin'))$n$);
create function app.s_lead_duplicates(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('keep', jsonb_build_object('id', a.id, 'name', a.name, 'source', a.source, 'created_at', a.created_at),
      'other', jsonb_build_object('id', b.id, 'name', b.name, 'source', b.source, 'created_at', b.created_at), 'same', case when lower(a.email) = lower(b.email) then 'email' else 'phone' end) order by b.created_at desc), '[]'::jsonb)
  from app.lead a join app.lead b on b.created_at > a.created_at and b.id <> a.id and ((a.email is not null and lower(a.email) = lower(b.email)) or (a.phone is not null and a.phone = b.phone))
  where a.status not in ('merged', 'spam') and b.status not in ('merged', 'spam')
    and not exists (select from app.lead c where c.created_at < a.created_at and c.status not in ('merged', 'spam') and ((c.email is not null and lower(c.email) = lower(a.email)) or (c.phone is not null and c.phone = a.phone))) $$;
create function app.d_lead_merge(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.lead; o app.lead;
begin
  perform app.need_role('sales', 'guest_support');
  select * into k from app.lead where id = (p ->> 'keep')::uuid and status not in ('merged', 'spam') for update;
  select * into o from app.lead where id = (p ->> 'other')::uuid and status <> 'merged' for update;
  if k.id is null or o.id is null or k.id = o.id then raise exception 'Choose two different leads.'; end if;
  if not ((k.email is not null and lower(k.email) = lower(o.email)) or (k.phone is not null and k.phone = o.phone)) then raise exception 'These leads do not share an email or a phone number.'; end if;
  update app.lead_note set lead_id = k.id where lead_id = o.id;
  insert into app.lead_note (lead_id, body, author) values (k.id, left('Merged with a later lead from ' || o.source || coalesce(' (' || nullif(o.origin ->> 'utm_campaign', '') || ')', '') || coalesce(': ' || o.message, ''), 2000), app.me());
  update app.lead set name = coalesce(name, o.name), email = coalesce(email, o.email), phone = coalesce(phone, o.phone), origin = o.origin || origin where id = k.id;
  update app.lead set status = 'merged', merged_into = k.id where id = o.id;
  perform app.activity_add('merged', 'lead', k.id::text, 'Two leads merged', '/staff/leads/' || k.id, app.me());
  return jsonb_build_object('ok', true, 'id', k.id);
end $$;

-- ------------------------------------------------------------------ the native app (/api/m/v1)
-- stop alerts on one phone (sign-out in the app, or "Turn alerts off")
create function app.push_forget(p_token text, p_session text) returns void language sql security definer set search_path = app as $$
  delete from app.push_device where token = p_token and customer_id = app.account_who(p_session) $$;

-- ------------------------------------------------------------------ the door
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:whoami'' then', 'when ''staff_read:terms_pending'' then return app.s_terms_pending(p);
    when ''staff_do:terms_ack'' then return app.d_terms_ack(p);
    when ''admin_read:terms_notices'' then return app.s_terms_notices(p);
    when ''admin_do:terms_publish'' then return app.d_terms_publish(p);
    when ''staff_read:social'' then return app.s_social(p);
    when ''staff_do:social'' then return app.d_social(p);
    when ''staff_read:lead_duplicates'' then return app.s_lead_duplicates(p);
    when ''staff_do:lead_merge'' then return app.d_lead_merge(p);
    when ''staff_read:whoami'' then');
-- the crew reaches the terms pop-up too
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'file', 'alerts', 'alerts_read', 'bug_report')$o$, $o2$'file', 'alerts', 'alerts_read', 'bug_report', 'terms_pending', 'terms_ack', 'tips')$o2$);

update app.schema_marker set version = 42, applied_at = now();
