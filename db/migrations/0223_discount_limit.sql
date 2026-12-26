-- 0223 A typed discount is checked before the guest gets the offer (REQ-135).
-- Fault: Sales typed 5000 for 50 on a stay worth 678.30 and the guest was sent an offer of $0.00 at once.
--   1. a discount above the price of the nights is refused for everyone
--   2. a discount above offer_discount_max_pct of the nights needs an Admin; prize and rewards codes are not counted
-- Test: db/tests/99_discount_limit.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('offer_discount_max_pct', '30', 'Largest discount Sales and Support give alone, in percent of the nights', false);

-- p_cents: every typed discount of the offer together; p_nights: the nights before those discounts
create function app.discount_check(p_cents integer, p_nights integer) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_pct numeric := coalesce((app.setting('offer_discount_max_pct'))::numeric, 30);
begin
  if p_cents <= 0 then return; end if;
  if p_cents > p_nights then raise exception 'The discount of % is more than the nights cost (%). Check the amount.', app.money(p_cents), app.money(p_nights); end if;
  if p_cents > p_nights * v_pct / 100 and not (coalesce(current_setting('app.staff_owner', true), '') = 'true' or coalesce(current_setting('app.staff_role', true), '') = 'admin') then
    raise exception 'A discount above % needs an Admin: that is % on this stay. Check the amount or ask one.', app.pct_text(v_pct) || '%', app.money(floor(p_nights * v_pct / 100)::integer);
  end if;
end $$;
revoke execute on function app.discount_check(integer, integer) from public, anon, authenticated;
grant execute on function app.discount_check(integer, integer) to service_role;

select pg_temp.patch_fn('app.d_offer_send(jsonb)'::regprocedure, $o$if v_discount < 0 then raise exception 'A discount is zero or more.'; end if;$o$,
  $n$if v_discount < 0 then raise exception 'A discount is zero or more.'; end if;
    perform app.discount_check(v_discount, (app.price_quote(k.listing_id, k.check_in, k.check_out, k.guests) ->> 'nights_cents')::integer);$n$);

-- a discount added to an offer, or made larger on it, counts with the ones already there
select pg_temp.patch_fn('app.d_price_change(jsonb)'::regprocedure, $o$  if (q ->> 'total_cents')::integer = v_old and v_op <> 'dates' then$o$,
  $n$  if o.status = 'sent' and v_op in ('add', 'amount') and l ->> 'code' = 'discount' then   -- on an accepted stay the credit waits for Finance already
    perform app.discount_check(d.typed - coalesce((q ->> 'company_funded_cents')::integer, 0), (q ->> 'nights_cents')::integer + d.typed)
      from (select -sum((e ->> 'amount_cents')::integer)::integer as typed from jsonb_array_elements(q -> 'lines') e where e ->> 'code' = 'discount') d
      where d.typed > (select coalesce(-sum((e ->> 'amount_cents')::integer), 0) from jsonb_array_elements(o.quote -> 'lines') e where e ->> 'code' = 'discount');
  end if;
  if (q ->> 'total_cents')::integer = v_old and v_op <> 'dates' then$n$);

update app.schema_marker set version = 223, applied_at = now();
