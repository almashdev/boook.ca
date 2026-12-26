-- REQ-119, REQ-105: more invitations a day, the same steps as Ajar's (owner, Dec 26: "10 a day isn't enough"). Sending is not switched on here.
--   25 on the first sending day, then 50, 100 and 200, and 200 a day from then on. Only days on which invitations went out count.
--   A complaint stops them when complaints pass 1 in 1,000 of all sent. An Admin can switch them on again: what came before the stop does not stop them twice.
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

create or replace function app.supply_invite_cap() returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select least(app.setting_int('supply_invite_daily'), 25 * 2 ^ least(10, count(distinct (invited_at at time zone 'America/Toronto')::date)))::integer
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

-- a complaint after an unsubscribe is new: the stop must see its own day
select pg_temp.patch_fn('app.email_suppress(text,text)'::regprocedure, 'do update set reason = excluded.reason where', 'do update set reason = excluded.reason, created_at = now() where');
-- marketing that waits for the morning must not fill the 50 places of a run
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, 'send_after <= now() order by send_after limit p_limit', 'send_after <= now() order by (category = ''marketing''), send_after limit p_limit');

update app.schema_marker set version = 216, applied_at = now();
