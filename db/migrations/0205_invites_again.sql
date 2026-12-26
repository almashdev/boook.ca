-- REQ-119, REQ-105: invitations written before 0202 and never sent do not leave. They were chosen under the old rules and still say
-- that a page "is ready". Each business goes back to the list, and is written to again only if the rules of 0202 allow it.
with old as (
  update app.notification_outbox set status = 'suppressed', last_error = 'written before the rules of 0202', dedupe_key = null
  where template = 'supply_invite' and status = 'queued' returning to_address)
update app.supply_business b set invited_at = null from old where b.customer_id is null and lower(b.contact_email) = lower(old.to_address);

-- how many businesses the invitations may reach and why the others are held: counts only, a server job prints them in a public log
create function app.supply_invite_counts() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with b as materialized (
    select x.id, x.region, x.status, x.invited_at, x.source, lower(x.contact_email) as mail, app.supply_mail_block(x) as why from app.supply_business x where x.customer_id is null and x.status = 'listed')
  select jsonb_build_object(
    'ready', (select count(distinct mail) from b where why is null and invited_at is null and source in ('overture', 'registry') and app.setting('supply_invite_regions') ? region
      and exists (select 1 from app.supply_item i where i.business_id = b.id and i.status = 'live')
      and not exists (select 1 from app.supply_business o where o.contact_email = b.mail and o.invited_at is not null)),
    'allowed', (select count(*) from b where why is null), 'listed', (select count(*) from b),
    'allowed_by_region', (select coalesce(jsonb_object_agg(region, n), '{}') from (select region, count(*) n from b where why is null group by 1) x),
    'held', (select coalesce(jsonb_object_agg(why, n), '{}') from (select why, count(*) n from b where why is not null group by 1) x),
    'switched_on', app.setting_bool('supply_invites_on'), 'address_set', coalesce(app.setting_text('supply_mail_address'), '') <> '') $$;
revoke all on function app.supply_invite_counts() from public, anon, authenticated;
grant execute on function app.supply_invite_counts() to service_role;

update app.schema_marker set version = 205, applied_at = now();
