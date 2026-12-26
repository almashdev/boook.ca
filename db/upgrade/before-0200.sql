-- Rows as production has them before 0200 (what a guest owes): signed and never paid with the days gone, paid twice with one
-- payment given back, and more nights at another price, paid. Made by the functions of that day. The table up holds the first rows.
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests)
  select 'owed-' || n, 'property', 'Owed ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2 from generate_series(1, 4) n;
create function pg_temp.signed(n integer, p_paid integer) returns uuid language plpgsql as $$
declare v uuid; v_total integer;
begin
  insert into app.customer (name, email) values ('Owed Guest', 'owed' || n || '@example.test') returning id into v;
  insert into app.booking (listing_id, customer_id, check_in, check_out, guests, estimate_cents) select id, v, current_date + 200, current_date + 203, 1, 10000 from app.listing where slug = 'owed-' || n returning id into v;
  perform app.offer_make(v, null);
  update app.offer set status = 'accepted', accepted_at = now() - interval '3 hours' where booking_id = v returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now() - interval '3 hours' where id = v;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select v, 'stay', 'etransfer', v_total, 'succeeded', 'manual', now() from generate_series(1, p_paid);
  if p_paid > 0 then perform app.booking_settle(v); end if;
  return v;
end $$;
create table public.up_owed as select pg_temp.signed(1, 0) as dead, pg_temp.signed(2, 2) as twice, pg_temp.signed(3, 1) as longer, pg_temp.signed(4, 2) as closed;
update app.booking set check_in = current_date - 6, check_out = current_date - 3, signed_at = now() - interval '9 days' where id = (select dead from public.up_owed);
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'refund', 'etransfer', total_cents, 'succeeded', 'manual', now() from app.booking where id in (select unnest(array[twice, closed]) from public.up_owed);
-- paid twice, one given back, then cancelled
update app.booking set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Guest asked' where id = (select closed from public.up_owed);
update app.listing set price_cents = 25000 where slug = 'owed-3';
insert into app.stay_ask (booking_id, kind, want_date, quote, amount_cents, status) select k.id, 'extend', k.check_out + 2, q, (q ->> 'total_cents')::integer, 'approved' from app.booking k, app.extension_quote(k, k.check_out + 2) q where k.id = (select longer from public.up_owed);
select app.stay_ask_apply(id) from app.stay_ask where booking_id = (select longer from public.up_owed);
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'stay', 'etransfer', app.booking_balance_cents(id), 'succeeded', 'manual', now() from app.booking where id = (select longer from public.up_owed);
