-- 0067 Airwallex as a card processor (REQ-064, owner: cards run on Airwallex, one joint Almash account), after kit 0.4.9.
-- A stay or a tip paid in Airwallex's Drop-in keeps its Airwallex payment id as provider_ref and payment_intent; the event
-- maps onto app.payment_event (paid or failed, once per event id) as the Helcim one does. The card page finds the payment
-- of an app.payment by its provider_ref (payment_ref_get). Damage deposit holds are an Airwallex pre-authorisation on the
-- card kept from the stay. ported from carmacars 5730 (provider value only: Airwallex keeps its own payment rows).

alter table app.payment drop constraint payment_provider_check;
alter table app.payment add constraint payment_provider_check check (provider in ('stripe', 'helcim', 'airwallex', 'fake', 'manual'));

create function app.payment_ref_get(p_payment uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select provider_ref from app.payment where id = p_payment and provider = 'airwallex' $$;
revoke all on function app.payment_ref_get(uuid) from public, anon, authenticated;
grant execute on function app.payment_ref_get(uuid) to service_role;

update app.schema_marker set version = 67, applied_at = now();
