-- REQ-119, REQ-105: more invitations a day, the same steps as Ajar's (owner, Dec 26: "10 a day isn't enough"). Sending is not switched on here.
--   25 on the first sending day, then 50, 100 and 200, and 200 a day from then on. Only days on which invitations went out count.
--   A complaint stops them when complaints pass 1 in 1,000 of all sent. An Admin can switch them on again: what came before the stop does not stop them twice.
--   Only a business that both sites list waits for its turn. A server job compares hashes each morning (kit invite-who 0.97.0).
--   They leave between 9 and 5 in Toronto. An invitation that waits for the morning never stands in front of a booking email.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

update app.setting set value = '200', label = 'Local businesses: most invitations a day (25 on the first day, then 50, 100 and 200, up to this)' where key = 'supply_invite_daily' and value = '10';
-- the day's cap of the whole site: 200 invitations must leave room for the emails about stays
update app.setting set value = '500' where key = 'ses_daily_cap' and app.setting_int('ses_daily_cap') < 500;
insert into app.setting (key, value, label, is_public) values
  ('supply_invites_stopped_at', '""', 'Local businesses: when the invitations last stopped themselves (written by the site; older bounces and complaints no longer count)', false);

-- ------------------------------------------------------------------ two brands with overlapping lists (kit 0.97.0)
-- A server job (almash job ajar invites-compare, every morning) reads app.invite_domains() of both brands and gives each the hashes of the
-- other. THE BRAND WRITES that function: app.invite_domains() returns jsonb, {app.invite_domain_key(address or host): the last day it wrote
-- first to that domain, or null} for every business it lists, also one it may not write to today, and every one it wrote to in the last 40 days.
-- No name and no address leaves a brand. Copy this part unchanged: both brands must answer alike.
create table app.invite_compared (
  domain_key  text primary key check (domain_key ~ '^[0-9a-f]{64}$'),
  only_here   boolean not null,
  other_at    date,
  compared_at timestamptz not null default now()
);
create index invite_compared_at on app.invite_compared (compared_at);
alter table app.invite_compared enable row level security;
revoke all on app.invite_compared from public, anon, authenticated, service_role;
grant select on app.invite_compared to service_role;

create function app.invite_domain_key(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select encode(sha256(convert_to(d, 'UTF8')), 'hex') from (select regexp_replace(regexp_replace(lower(btrim(p)), '^.*@', ''), '^www[.]', '') as d) x where d <> '' $$;

-- p_own and p_other: what app.invite_domains() of the two brands answered. The job calls 'tighten' on both brands first and 'replace' on both
-- after it: a job that fails half way leaves each brand with rules that are too strict, never with both free to write to one business.
create function app.invite_compare(p_step text, p_own jsonb, p_other jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if jsonb_typeof(p_own) is distinct from 'object' or jsonb_typeof(p_other) is distinct from 'object' or p_own = '{}'::jsonb or p_other = '{}'::jsonb then
    raise exception 'A list of domains is missing or empty.' using errcode = '22023'; end if;
  if p_step = 'tighten' then
    -- the first time: from here on a domain this brand adds waits, also when 'replace' never comes
    if not exists (select from app.invite_compared) then insert into app.invite_compared (domain_key, only_here) select k, false from jsonb_object_keys(p_own) k; end if;
    update app.invite_compared c set only_here = false, other_at = greatest(c.other_at, (p_other ->> c.domain_key)::date) where p_other ? c.domain_key;
  elsif p_step = 'replace' then
    delete from app.invite_compared where true;
    insert into app.invite_compared (domain_key, only_here, other_at) select k, not (p_other ? k), (p_other ->> k)::date from jsonb_object_keys(p_own) k;
  else raise exception 'The step is tighten or replace.' using errcode = '22023'; end if;
  return (select jsonb_build_object('domains', count(*), 'both', count(*) filter (where not only_here), 'other_wrote_30_days', count(*) filter (where other_at > (now() at time zone 'America/Toronto')::date - 30)) from app.invite_compared);
end $$;

-- may this brand write first to an address today? Never within 30 days of the other brand's email. A business that only this brand lists
-- needs no turn. One that both list waits for its turn. One added after the last comparison waits for the next.
-- No comparison yet: everybody takes turns. The last one more than 7 days ago: everybody it knows takes turns.
create function app.invite_may_write(p_email text, p_second boolean, p_day date) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(case when s.at is null then app.invite_turn(p_email, p_second, p_day) when c.domain_key is null or c.other_at > p_day - 30 then false
      when c.only_here and s.at > now() - interval '7 days' then true else app.invite_turn(p_email, p_second, p_day) end, false)
    from (select max(compared_at) as at from app.invite_compared) s left join app.invite_compared c on c.domain_key = app.invite_domain_key(p_email) $$;

-- how many first emails may leave today: p_start on the first day, doubled after each day on which some really went out, never above p_cap
create function app.invite_step(p_start integer, p_days_before integer, p_cap integer) returns integer language sql immutable set search_path = pg_catalog, pg_temp as $$
  select greatest(least(coalesce(p_start, 0)::numeric * power(2::numeric, least(greatest(coalesce(p_days_before, 0), 0), 12)), coalesce(p_cap, 0)), 0)::integer $$;
revoke all on function app.invite_domain_key(text), app.invite_compare(text, jsonb, jsonb), app.invite_may_write(text, boolean, date), app.invite_step(integer, integer, integer) from public, anon, authenticated;
grant execute on function app.invite_domain_key(text), app.invite_compare(text, jsonb, jsonb), app.invite_may_write(text, boolean, date), app.invite_step(integer, integer, integer) to service_role;

-- what the job compares: every domain we list or wrote to, as a hash, with the last day we wrote first to it
create function app.invite_domains() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_object_agg(k, at), '{}') from (
    select app.invite_domain_key(d) as k, max(at) as at from (
      select x.d, (b.invited_at at time zone 'America/Toronto')::date as at from app.supply_business b, unnest(array[b.contact_email, app.biz_claim_host(b.website)]) x(d) where b.status = 'listed' or b.invited_at > now() - interval '40 days'
      union all select w.address, (w.written_at at time zone 'America/Toronto')::date from app.supply_mail_proof w where w.written_at > now() - interval '40 days') o
    where d <> '' group by 1) z where k is not null $$;
revoke all on function app.invite_domains() from public, anon, authenticated;
grant execute on function app.invite_domains() to service_role;

create or replace function app.supply_invite_cap() returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select app.invite_step(25, count(distinct (invited_at at time zone 'America/Toronto')::date)::integer, app.setting_int('supply_invite_daily'))
    from app.supply_business where invited_at < date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto' $$;

-- the hours in which an invitation may leave
create function app.supply_invite_hours() returns boolean language sql stable set search_path = app, pg_temp as $$
  select extract(hour from now() at time zone 'America/Toronto') between 9 and 16 $$;
revoke all on function app.supply_invite_hours() from public, anon, authenticated;
grant execute on function app.supply_invite_hours() to service_role;

select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'then return v_out; end if;
  perform pg_advisory', 'or not app.supply_invite_hours() then return v_out; end if;
  perform pg_advisory');
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'v_sent integer; v_bad integer;', 'v_sent integer; v_bad integer; v_all integer; v_cross integer; v_since timestamptz := coalesce(nullif(app.setting_text(''supply_invites_stopped_at''), '''')::timestamptz, ''-infinity'');');
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, '  -- more than 3 in 100 of the last 30 days'' invitations bounced, or anyone complained: stop, tell the Admins
', '  -- more than 3 in 100 of the last 30 days'' invitations bounced, or complaints passed 1 in 1,000 of all we wrote to: stop, tell the Admins
  select count(distinct lower(w.address)) into v_all from app.supply_mail_proof w;
  select count(distinct s.address) into v_cross from app.supply_mail_proof w join app.email_suppression s on s.address = lower(w.address) and s.reason = ''complaint'' and s.created_at > v_since where w.written_at > now() - interval ''30 days'';
');
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'filter (where s.reason = ''bounce'')', 'filter (where s.reason = ''bounce'' and s.created_at > v_since)');
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'exists (select 1 from app.supply_mail_proof w join app.email_suppression s on s.address = lower(w.address) and s.reason = ''complaint'' where w.written_at > now() - interval ''30 days'')', 'v_cross * 1000 > v_all');
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'update app.setting set value = ''false'' where key = ''supply_invites_on'';', 'update app.setting set value = ''false'' where key = ''supply_invites_on'';
    update app.setting set value = to_jsonb(now()), updated_at = now() where key = ''supply_invites_stopped_at'';');
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'v_bad || '' of '' || v_sent || '' invitations bounced, or someone marked one as spam. Check', 'v_bad || '' of '' || v_sent || '' invitations bounced, and '' || v_cross || '' of all '' || v_all || '' were marked as spam. Check');

select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'app.invite_turn(', 'app.invite_may_write(');
select pg_temp.patch_fn('app.supply_invite_counts()'::regprocedure, 'app.invite_turn(', 'app.invite_may_write(');

-- An invitation leaves on its own day or not at all: one that waited (email down, invitations stopped) would go out after its turn, or
-- several days' worth at once. The sender passes it over, and the next release takes it back: the business may be invited again later.
create function app.supply_invites_back() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.notification_outbox; v_id uuid; n integer := 0;
begin
  for o in select * from app.notification_outbox where template = 'supply_invite' and status = 'queued' and created_at < date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto' for update skip locked loop
    v_id := nullif(split_part(o.dedupe_key, ':', 2), '')::uuid;
    update app.notification_outbox set status = 'suppressed', dedupe_key = null, last_error = 'Taken back: it did not leave on its day.' where id = o.id;
    delete from app.supply_mail_proof where business_id = v_id and lower(address) = lower(o.to_address) and written_at between o.created_at - interval '10 minutes' and o.created_at;
    perform app.supply_invite_undo(v_id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function app.supply_invites_back() from public, anon, authenticated;
grant execute on function app.supply_invites_back() to service_role;
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'begin
  if not app.supply_mail_on()', 'begin
  perform app.supply_invites_back();
  if not app.supply_mail_on()');
-- an invitation that never left must not block the one that may leave later (its key is used once)
update app.notification_outbox set dedupe_key = null where template = 'supply_invite' and status = 'suppressed';

-- a complaint after an unsubscribe is new: the stop must see its own day
select pg_temp.patch_fn('app.email_suppress(text,text)'::regprocedure, 'do update set reason = excluded.reason where', 'do update set reason = excluded.reason, created_at = now() where');
-- marketing that waits for the morning must not fill the 50 places of a run, and an invitation leaves only on its day and while they are on
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, 'send_after <= now() order by send_after limit p_limit', 'send_after <= now()
               and (template is distinct from ''supply_invite'' or (app.setting_bool(''supply_invites_on'') and created_at >= date_trunc(''day'', now() at time zone ''America/Toronto'') at time zone ''America/Toronto''))
             order by (category = ''marketing''), send_after limit p_limit');

update app.schema_marker set version = 219, applied_at = now();
