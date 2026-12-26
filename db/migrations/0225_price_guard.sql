-- 0225 The other ways to give a stay away by a typing mistake (REQ-135, after 0223).
--   1. a lower amount typed on a nights line of an offer counts like a discount, together with those already given
--   2. an offer that is accepted and not paid is checked too: a price of zero confirmed the stay at once
--   3. the discount on extra nights is checked: it was cut to the price, so 5000 for 50 gave the nights for free
--   4. a typed amount such as "1,200" is read, and one that is not an amount is refused in plain words
-- Test: db/tests/99_price_guard.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- '1,200.50' and '$50' are amounts; '12,50' is not, because it could be 12.50 or 1250
create function app.typed_cents(p_text text) returns integer language plpgsql immutable set search_path = app, pg_temp as $$
declare v text := regexp_replace(coalesce(p_text, ''), '[$\s]', '', 'g');
begin
  if v = '' then return null; end if;
  if v !~ '^-?(\d{1,7}|\d{1,3}(,\d{3}){1,2})(\.\d*)?$' then raise exception 'Type the amount in dollars, for example 1200.50.'; end if;
  return round(replace(v, ',', '')::numeric * 100)::integer;
end $$;
revoke execute on function app.typed_cents(text) from public, anon, authenticated;
grant execute on function app.typed_cents(text) to service_role;

select pg_temp.patch_fn('app.d_offer_send(jsonb)'::regprocedure, $o$v_discount := round((p ->> 'discount')::numeric * 100)::integer;$o$, $n$v_discount := coalesce(app.typed_cents(p ->> 'discount'), 0);$n$);
select pg_temp.patch_fn('app.d_price_change(jsonb)'::regprocedure, $o$begin v_cents := round(nullif(p ->> 'amount', '')::numeric * 100)::integer; exception when others then raise exception 'Type the amount in dollars.'; end;$o$,
  $n$v_cents := app.typed_cents(p ->> 'amount');$n$);
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$coalesce(round(nullif(p ->> 'amount', '')::numeric * 100)::integer, 0)$o$, $n$coalesce(app.typed_cents(p ->> 'amount'), 0)$n$);
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$if a.kind = 'extend' then q := app.extension_quote(k, a.want_date, v_cents);$o$,
  $n$if a.kind = 'extend' then
      perform app.discount_check(v_cents, (app.extension_quote(k, a.want_date) ->> 'nights_cents')::integer);
      q := app.extension_quote(k, a.want_date, v_cents);$n$);

-- the nights against their usual price. Only a change that makes the nights cheaper is checked, so an added charge, a line
-- taken off and a corrected higher price never need anybody. On a paid stay the credit waits for Finance already.
select pg_temp.patch_fn('app.d_price_change(jsonb)'::regprocedure, $o$  if o.status = 'sent' and v_op in ('add', 'amount') and l ->> 'code' = 'discount' then   -- on an accepted stay the credit waits for Finance already
    perform app.discount_check(d.typed - coalesce((q ->> 'company_funded_cents')::integer, 0), (q ->> 'nights_cents')::integer + d.typed)
      from (select -sum((e ->> 'amount_cents')::integer)::integer as typed from jsonb_array_elements(q -> 'lines') e where e ->> 'code' = 'discount') d
      where d.typed > (select coalesce(-sum((e ->> 'amount_cents')::integer), 0) from jsonb_array_elements(o.quote -> 'lines') e where e ->> 'code' = 'discount');
  end if;$o$,
  $n$  if k.status in ('offered', 'accepted') and v_op <> 'dates' and (q ->> 'nights_cents')::integer < (o.quote ->> 'nights_cents')::integer then
    perform app.discount_check(n.usual - (q ->> 'nights_cents')::integer - coalesce((q ->> 'company_funded_cents')::integer, 0), n.usual)
      from (select (app.price_quote(k.listing_id, k.check_in, k.check_out, k.guests) ->> 'nights_cents')::integer as usual) n;
  end if;$n$);

update app.schema_marker set version = 225, applied_at = now();
