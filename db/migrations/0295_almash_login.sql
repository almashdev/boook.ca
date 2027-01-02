-- 0295_almash_login: a guest or an owner signs in with their Almash login (platform REQ-114). The hub proves that a person owns an
-- email address (kit customer-login: signature, state, nonce, single use); this opens the account of that address.
-- A copy of app.account_link_use (0020) that finds the account by its address instead of by the emailed link. Accounts have no
-- password here and no session before the address is proven, so an account somebody else started with it holds nothing to clear.
-- An owner whose payout details are on file (a bank account, or Stripe payouts) is refused and keeps the emailed link: this login opens
-- many sites at once, and that account says where money goes. No account: nothing is made (an account starts with a request).
-- See docs/changes. Test: db/tests/99_zz_almash_login.sql.
create function app.account_almash(p_email text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_c uuid; v_session text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  select id into v_c from app.customer where email = app.email_norm(p_email) and deleted_at is null for update;
  if v_c is null then return jsonb_build_object('ok', false, 'reason', 'no_account'); end if;
  if exists (select from app.owner o where o.customer_id = v_c and (exists (select from app.payout_bank b where b.party_id = o.id and b.is_current)
                                                                 or exists (select from app.connect_account a where a.party_id = o.id))) then
    return jsonb_build_object('ok', false, 'reason', 'own_way_in');
  end if;
  update app.customer set email_verified = true where id = v_c;
  insert into app.customer_session (token_hash, customer_id, expires_at, via) values (app.token_hash(v_session), v_c, now() + interval '30 days', 'web');
  return jsonb_build_object('ok', true, 'session', v_session, 'customer_id', v_c);
end $$;
revoke all on function app.account_almash(text) from public, anon, authenticated;
grant execute on function app.account_almash(text) to service_role;

update app.schema_marker set version = 295, applied_at = now();
