-- Rows as production has them before 0140: made by the functions of that day, then set to the state a stay reaches in time.
insert into app.staff (id, name, email, role) values (gen_random_uuid(), 'Up Fin', 'up.fin@example.test', 'finance'), (gen_random_uuid(), 'Up Gus', 'up.gus@example.test', 'guest_support');
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, deposit_cents)
  select 'up-' || n, 'property', 'Upgrade ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 50000 from generate_series(1, 60) n;
-- a signed stay: days to check-in, nights, status, hours since it was signed, paid through (null: not paid)
create function pg_temp.old(n integer, p_in integer, p_nights integer, p_status text, p_hours integer, p_provider text, p_cents integer default null) returns uuid language plpgsql as $$
declare v uuid; o app.offer; t timestamptz := now() - make_interval(hours => p_hours);
begin
  insert into app.customer (name, email) values ('Old Guest', 'up' || n || '@example.test') returning id into v;
  insert into app.booking (listing_id, customer_id, check_in, check_out, guests, estimate_cents) select id, v, current_date + 200, current_date + 200 + p_nights, 1, 10000 from app.listing where slug = 'up-' || n returning id into v;
  perform app.offer_make(v, null);
  update app.offer set status = 'accepted', accepted_at = t, sent_at = t where booking_id = v returning * into o;
  update app.booking set status = 'accepted', signed_at = t where id = v;
  if p_provider is not null then
    insert into app.payment (booking_id, kind, method, amount_cents, status, provider, payment_intent, provider_ref, provider_customer, settled_at, created_at)
    values (v, 'stay', case when p_provider = 'manual' then 'etransfer' else 'card' end, coalesce(p_cents, o.total_cents), 'succeeded', p_provider, case when p_provider <> 'manual' then 'int_up_' || n end, case when p_provider <> 'manual' then 'int_up_' || n end, 'cus_up', t, t);
  end if;
  update app.booking set check_in = current_date + p_in, check_out = current_date + p_in + p_nights where id = v;
  update app.booking set status = p_status, paid_at = case when p_provider is not null then t end where id = v;
  insert into app.booking_moment (booking_id, moment) values (v, 'payment_reminder');
  return v;
end $$;
create table public.up as select
  pg_temp.old(1, -2, 6, 'checked_in', 200, 'airwallex') as in_house, pg_temp.old(2, 1, 3, 'confirmed', 200, 'airwallex') as arriving,
  pg_temp.old(3, 20, 3, 'accepted', 300, null) as unpaid, pg_temp.old(4, -8, 3, 'checked_out', 400, 'manual', 1000) as left_owing, pg_temp.old(5, 30, 3, 'accepted', 30, null) as fresh, pg_temp.old(6, 40, 3, 'confirmed', 300, 'airwallex') as refunded;
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, payment_intent, settled_at) select refunded, 'refund', 'card', 2500, 'succeeded', 'airwallex', 'int_up_6', now() - interval '20 days' from public.up;
-- many finished stays with something that does not add up
select pg_temp.old(n, -30, 3, 'completed', 900, 'manual', 1000) from generate_series(11, 60) n;
-- businesses from the public map: one that came in when the release that was read last was out, one that was there before it
insert into app.supply_business (source, source_id, slug, name, kinds, region, website, release, created_at) values
  ('overture', 'up-same', 'up-same', 'Upgrade Same', '{boat}', 'NU', 'https://up-same.example.test/', '2026-10-21.0', '2026-10-28 12:00Z'),
  ('overture', 'up-late', 'up-late', 'Upgrade Late', '{boat}', 'NU', 'https://up-late.example.test/', '2026-11-18.0', '2026-10-28 12:00Z'),
  ('overture', 'up-none', 'up-none', 'Upgrade None', '{boat}', 'NU', 'https://up-none.example.test/', null, '2026-10-28 12:00Z');

-- an invitation written under the old rules and never sent (0205)
insert into app.supply_business (source, source_id, name, slug, town, region, kinds, website, contact_email, invited_at)
  values ('overture', 'up-old-invite', 'Birch Motel', 'birch-motel-up', 'Huntsville', 'ON', '{stay}', 'https://birch.example.test/', 'info@birch.example.test', now());
insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url, dedupe_key, template, send_after)
  values ('info@birch.example.test', 'Your page', '<p>Your free page is ready</p>', 'Your free page is ready', 'marketing', 'https://boook.example.test/stop', 'supply_invite:up', 'supply_invite', '2099-01-01');
