-- Invitations to claim a page (REQ-119): the owner said yes on Dec 25 to at most 200 a day. The number builds up by itself from
-- 25 a day and doubles every 5 days, because all brands share one email account. They leave from their own address, a setting.
-- Nothing is sent while our mailing address is empty; bounces or one spam complaint still switch them off (0120).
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

insert into app.setting (key, value, label, is_public) values
  ('supply_mail_from', '"BOOOK <hello@listings.boook.ca>"', 'Local businesses: the address these emails leave from (its own subdomain, so a problem here never hurts booking emails)', false);
update app.setting set value = '200', label = 'Local businesses: most invitations a day (starts at 25 and doubles every 5 days up to this)' where key = 'supply_invite_daily';
update app.setting set value = 'true' where key = 'supply_invites_on';
select pg_temp.patch_fn('app.supply_mail_on()'::regprocedure, 'app.setting_bool(''supply_invites_on'') and', 'app.setting_bool(''supply_invites_on'') and coalesce(app.setting_text(''supply_mail_from''), '''') like ''%@%'' and');
-- today's most: 25, 50, 100, 200 and so on, every 5 days from the first invitation, never above the setting
create function app.supply_invite_cap() returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select least(app.setting_int('supply_invite_daily'), 25 * 2 ^ least(10, coalesce((now()::date - min(invited_at)::date) / 5, 0)))::integer from app.supply_business where invited_at is not null $$;
revoke all on function app.supply_invite_cap() from public, anon, authenticated;
grant execute on function app.supply_invite_cap() to service_role;
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'app.setting_int(''supply_invite_daily'')', 'app.supply_invite_cap()');
update app.schema_marker set version = 125, applied_at = now();
