select test.suite('payment reminder');
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('rem-flat', 'property', 'Reminder Flat', 'Downtown', 'toronto', 10000, 'night', 'condo', 2);
create temp table pr1 as select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'rem-flat', 'check_in', current_date + 700, 'check_out', current_date + 702, 'guests', 1, 'name', 'Rem Inder', 'email', 'rem.inder@example.test')) ->> 'booking_id')::uuid as id;
update app.booking set status = 'accepted', signed_at = now() - interval '2 hours' where id = (select id from pr1);
select test.ok('a signed stay inside the reminder hours gets no reminder', not (app.tick_stays() -> 'mails' @> '[{"mail":"payment_reminder"}]'::jsonb));
update app.booking set signed_at = now() - interval '30 hours' where id = (select id from pr1);
select test.ok('a signed, unpaid stay past the hours gets one reminder', app.tick_stays() -> 'mails' @> '[{"mail":"payment_reminder"}]'::jsonb);
select test.eq('Guest support gets a To do to follow up', (select count(*) from app.todo where ref = 'payrem:' || (select id from pr1) and role = 'guest_support'), 1::bigint);
select test.ok('the reminder goes once', not (app.tick_stays() -> 'mails' @> '[{"mail":"payment_reminder"}]'::jsonb));
