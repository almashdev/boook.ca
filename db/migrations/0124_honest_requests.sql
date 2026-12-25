-- Honest requests (REQ-119): a page says whether a request reaches the business by itself. It does when the business has an
-- account, or when we may email it. If not, the page shows its own website first (or its public phone when it has no website),
-- the visitor is told that a person on our team contacts them, and Sales gets the To do as before.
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

create function app.supply_direct(b app.supply_business) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select b.customer_id is not null or (app.supply_mail_on() and app.supply_mailable(b)) $$;
-- the public phone of a business we cannot reach and that has no website: the only way to reach it
create function app.supply_public_phone(b app.supply_business) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when b.website is null and b.customer_id is null and b.source = 'overture' then b.contact_phone end $$;
revoke all on function app.supply_direct(app.supply_business), app.supply_public_phone(app.supply_business) from public, anon, authenticated;
grant execute on function app.supply_direct(app.supply_business), app.supply_public_phone(app.supply_business) to service_role;
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, '''claimed'', b.customer_id is not null, ''rich''', '''claimed'', b.customer_id is not null, ''direct'', app.supply_direct(b), ''phone'', app.supply_public_phone(b), ''rich''');
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, '''ask_id'', v_ask)', '''ask_id'', v_ask, ''website'', b.website, ''phone'', app.supply_public_phone(b))');
update app.schema_marker set version = 124, applied_at = now();
