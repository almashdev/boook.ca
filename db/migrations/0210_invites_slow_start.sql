-- REQ-119, REQ-105: a careful start for the invitations, the same as Ajar's. Sending is not switched on here.
--   10 a day; an Admin raises the limit after a look at the bounces, and then the number grows by 10 a week up to it (it doubled every 5 days).
--   Nothing is sent before Amazon's bounce and complaint reports reach this site: without them the stop at the first complaint is blind.
--   A business on Boook's and Ajar's lists never hears from both within 30 days. Neither site learns who is on the other's list.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

update app.setting set value = '10', label = 'Local businesses: most invitations a day (starts at 10 and grows by 10 a week up to this)' where key = 'supply_invite_daily';
insert into app.setting (key, value, label, is_public) values
  ('mail_events_at', '""', 'Email: when Amazon''s bounce and complaint reports last reached this site (written by the site; invitations wait for the first)', false);

-- today's most: 10, then 10 more each week from the first invitation, never above the setting
create or replace function app.supply_invite_cap() returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select least(app.setting_int('supply_invite_daily'), 10 + 10 * coalesce((now()::date - min(invited_at)::date) / 7, 0))::integer from app.supply_business where invited_at is not null $$;

-- kit invite-who: whose turn it is to write first to an address, for two brands with overlapping lists. Each domain has its own 120 days:
-- days 0 to 29 belong to the first brand (Ajar), 60 to 89 to the second (Boook), so 30 days or more lie between them. No list is shared.
create function app.invite_turn(p_email text, p_second boolean, p_day date) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select coalesce((d.n / 60 = 1) = p_second and d.n % 60 < 30, false)
    from (select ((p_day - date '2026-01-01') % 120 + 120 + ('x' || substr(md5(split_part(lower(btrim(p_email)), '@', 2)), 1, 7))::bit(28)::integer % 120) % 120 as n) d $$;

-- a report from our own Amazon topic reached the site
create function app.mail_events_seen() returns void language sql security definer set search_path = app, pg_temp as $$
  update app.setting set value = to_jsonb(now()), updated_at = now() where key = 'mail_events_at' $$;

select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'if not app.supply_mail_on() then return v_out; end if;', 'if not app.supply_mail_on() or coalesce(app.setting_text(''mail_events_at''), '''') = '''' then return v_out; end if;');
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'and app.supply_mailable(x)', 'and app.supply_mailable(x) and app.invite_turn(x.contact_email, true, (now() at time zone ''America/Toronto'')::date)');
-- the complaint counts for the address we wrote to, also when the website shows another one by now
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'exists (select 1 from app.supply_business x join app.email_suppression s on s.address = x.contact_email and s.reason = ''complaint'' where x.invited_at > now() - interval ''30 days'')',
  'exists (select 1 from app.supply_mail_proof w join app.email_suppression s on s.address = lower(w.address) and s.reason = ''complaint'' where w.written_at > now() - interval ''30 days'')');
-- the counts say it too: a server job prints them
select pg_temp.patch_fn('app.supply_invite_counts()'::regprocedure, '''allowed'', (', '''cap_today'', app.supply_invite_cap(), ''reports_connected'', coalesce(app.setting_text(''mail_events_at''), '''') <> '''',
    ''turn_today'', (select count(distinct mail) from b where why is null and invited_at is null and source in (''overture'', ''registry'') and app.setting(''supply_invite_regions'') ? region and app.invite_turn(mail, true, (now() at time zone ''America/Toronto'')::date)),
    ''allowed'', (');

revoke all on function app.invite_turn(text, boolean, date), app.mail_events_seen() from public, anon, authenticated;
grant execute on function app.invite_turn(text, boolean, date), app.mail_events_seen() to service_role;
update app.schema_marker set version = 210, applied_at = now();
