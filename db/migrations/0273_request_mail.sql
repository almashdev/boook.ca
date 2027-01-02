-- A visitor's request reaches the business (almash REQ-157; owner, Jan 2 2027: "Email now, hire a caller later"). Until now a
-- business with no account was emailed only while the bulk invitations were on, so a real request stayed as a call To do that
-- nobody could make. The request email now has its own switch. Who may be written to is unchanged (app.supply_mail_block),
-- the visitor's contact details are never in it, and it is capped for each business and for the whole site each day.
insert into app.setting (key, value, label, is_public) values
  ('supply_request_mail_on',    'true', 'Local businesses: email a business with no account when a visitor asks it for dates', false),
  ('supply_request_mail_daily', '50',   'Local businesses: most of those request emails a day, for all businesses together', false);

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

create function app.supply_request_mail_on() returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select app.setting_bool('supply_request_mail_on') and length(coalesce(app.setting_text('supply_mail_address'), '')) >= 10
    and coalesce(app.setting_text('supply_mail_from'), '') like '%@%' $$;
revoke all on function app.supply_request_mail_on() from public, anon, authenticated;
grant execute on function app.supply_request_mail_on() to service_role;

select pg_temp.patch_fn('app.supply_ask_mail(uuid,boolean)'::regprocedure, $o$app.supply_mail_on() and app.supply_mailable(b) and app.rate_limit('supply-ask-to:' || b.id, 5, interval '1 day')$o$,
  $n$app.supply_request_mail_on() and app.supply_mailable(b) and app.rate_limit('supply-ask-to:' || b.id, 5, interval '1 day')
        and app.rate_limit('supply-ask-all', greatest(app.setting_int('supply_request_mail_daily'), 1), interval '1 day')$n$);
-- a page says a request reaches the business when it does
select pg_temp.patch_fn('app.supply_direct(app.supply_business)'::regprocedure, 'app.supply_mail_on()', 'app.supply_request_mail_on()');
-- the ask passed on to a similar business nearby (app.supply_chase) is left as it was: only the business the visitor chose is
-- written to under this switch

update app.schema_marker set version = 273, applied_at = now();
