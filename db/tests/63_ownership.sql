-- Security pass, December 2026: guest A against guest B's stay, charge, evidence, claim and visit; owner A against owner B's
-- property, photos, statement and stay. Every call that takes an id or a number is tried: it must refuse or give nothing, and change nothing.
set timezone to 'America/Toronto';
select test.suite('ownership');
insert into app.customer (id, name, email) select test.id('cust:' || n), n, lower(n) || '.own@example.test' from unnest(array['GuestA', 'GuestB', 'OwnerA', 'OwnerB']) n;
create temp table ses as select n, substr(md5(n) || md5(n || 'x'), 1, 64) as tok from unnest(array['GuestA', 'GuestB', 'OwnerA', 'OwnerB']) n;
insert into app.customer_session (token_hash, customer_id, expires_at) select app.token_hash(tok), test.id('cust:' || n), now() + interval '1 day' from ses;
create function pg_temp.s(p text) returns text language sql as $$ select tok from ses where n = p $$;
select test.eq('session of ' || n, app.account_who(tok), test.id('cust:' || n)) from ses;
insert into app.owner (id, customer_id, status) values (test.id('owner:A'), test.id('cust:OwnerA'), 'active'), (test.id('owner:B'), test.id('cust:OwnerB'), 'active');
insert into app.listing (id, slug, category, title, location_label, price_cents, price_unit, property_type, max_guests, owner_id, status) values
  (test.id('listing:oa'), 'own-a', 'property', 'Own A', 'Main', 20000, 'night', 'loft', 4, test.id('owner:A'), 'live'), (test.id('listing:ob'), 'own-b', 'property', 'Own B', 'Main', 20000, 'night', 'loft', 4, test.id('owner:B'), 'draft');
insert into app.booking (id, number, customer_id, listing_id, status, check_in, check_out, guests, estimate_cents, total_cents) values
  (test.id('bk:gb'), 'BK-980002', test.id('cust:GuestB'), test.id('listing:ob'), 'checked_in', current_date - 1, current_date + 3, 2, 80000, 80000),
  (test.id('bk:ob'), 'BK-980003', test.id('cust:OwnerB'), test.id('listing:ob'), 'confirmed', current_date + 30, current_date + 33, 2, 0, 0);
update app.booking set source = 'owner' where id = test.id('bk:ob');
insert into app.listing_photo (id, listing_id, storage_key, content_type, bytes) values (test.id('photo:b'), test.id('listing:ob'), 'listings/ob/photo-1.jpg', 'image/jpeg', 1000);
insert into app.stay_charge (id, booking_id, number, kind, amount_cents, reason, status) select test.id('charge:b'), test.id('bk:gb'), 'BKC-980002', code, 5000, 'A broken lamp in the hall', 'proposed' from app.charge_type where active limit 1;
insert into app.charge_evidence (id, charge_id, kind, source, label, storage_key, content_type) values (test.id('ev:b'), test.id('charge:b'), 'checkout_photo', 'staff', 'Lamp', 'charges/b/lamp.jpg', 'image/jpeg');
insert into app.checkin_visit (id, booking_id, seq, due_on, status) values (test.id('visit:b'), test.id('bk:gb'), 1, current_date + 1, 'due');
insert into app.stay_claim (id, booking_id, amount_cents, reason, status) values (test.id('claim:b'), test.id('bk:gb'), 9000, 'A broken door in the hall', 'sent');
insert into app.owner_statement (id, owner_id, period, status) values (test.id('st:b'), test.id('owner:B'), date_trunc('month', current_date - 40)::date, 'sent');
insert into app.owner_statement (id, owner_id, period, status) values (test.id('st:bd'), test.id('owner:B'), date_trunc('month', current_date - 80)::date, 'draft');

-- what the other person's rows are now, so a call that changes one is caught
create function pg_temp.state() returns text language sql as $$ select md5(concat(
  (select string_agg(k::text, '|' order by id) from app.booking k where customer_id in (test.id('cust:GuestB'), test.id('cust:OwnerB'))), (select l::text from app.listing l where id = test.id('listing:ob')),
  (select string_agg(p::text, '|' order by id) from app.listing_photo p where listing_id = test.id('listing:ob')), (select string_agg(c::text, '|' order by id) from app.stay_charge c where booking_id = test.id('bk:gb')),
  (select count(*) from app.charge_evidence where charge_id = test.id('charge:b')), (select v::text from app.checkin_visit v where id = test.id('visit:b')), (select c::text from app.stay_claim c where id = test.id('claim:b')),
  (select count(*) from app.stay_file where booking_id = test.id('bk:gb')), (select count(*) from app.stay_issue where booking_id = test.id('bk:gb')), (select count(*) from app.review where booking_id = test.id('bk:gb')),
  (select count(*) from app.chat_thread where booking_id = test.id('bk:gb')), (select count(*) from app.payment where booking_id = test.id('bk:gb')), (select count(*) from app.offline_request where listing_id = test.id('listing:ob')), (select count(*) from app.guest_id where booking_id = test.id('bk:gb')))) $$;
create temp table st0 as select pg_temp.state() as v;
-- true when the call refuses, or answers with nothing
create function pg_temp.shut(q text) returns text language plpgsql as $$
declare r text;
begin
  execute q into r;
  return case when r is null or r in ('', '[]', '{}', 'f') then 'shut' else 'OPEN: ' || left(r, 120) end;
exception when others then return case when sqlstate in ('42883', '42601', '42703', '42P01') then 'BROKEN TEST: ' || sqlerrm else 'shut' end;
end $$;
create function pg_temp.g(call text) returns text language sql as $$ select pg_temp.shut(replace(call, ':s', quote_literal(pg_temp.s('GuestA')))) $$;
create function pg_temp.o(call text) returns text language sql as $$ select pg_temp.shut(replace(call, ':s', quote_literal(pg_temp.s('OwnerA')))) $$;

select test.eq('guest: ' || split_part(split_part(c, 'app.', 2), '(', 1), pg_temp.g(c), 'shut') from unnest(array[
  $$select app.account_stay(:s, 'BK-980002')$$, $$select app.account_stay_ops(:s, 'BK-980002')$$, $$select app.account_stay_more(:s, 'BK-980002')$$, $$select app.account_checkin(:s, 'BK-980002')$$,
  format('select app.account_checkin_pick(:s, %L, %L, %L)', 'BK-980002', test.id('visit:b'), now() + interval '1 day'), format('select app.account_claim_answer(:s, %L, true, %L)', test.id('claim:b'), 'fine'),
  $$select app.account_cancel_ask(:s, 'BK-980002', 'I would like to cancel this stay')$$, $$select app.account_chat_send(:s, 'BK-980002', 'hello')$$,
  $$select app.account_contact_set(:s, 'BK-980002', '{"name":"X Y","phone":"+15555550199"}')$$, $$select app.account_review_submit(:s, 'BK-980002', '{"rating":"1","body":"a review of a stay that is not mine"}')$$,
  $$select app.account_self_check(:s, 'BK-980002', 'out', '')$$, $$select app.account_issue_add(:s, 'BK-980002', '{"category":"noise","body":"a problem that is not mine"}')$$,
  $$select app.account_id_submit(:s, 'BK-980002', '[{"key":"guest-id/BK-980002/a.jpg","content_type":"image/jpeg","bytes":10}]')$$, $$select app.account_checkin_photo(:s, '{"number":"BK-980002","key":"checkin/BK-980002/a.jpg","content_type":"image/jpeg","bytes":10}')$$,
  $$select app.account_charge_kit(:s, 'BKC-980002')$$, $$select app.account_charge_upload_ok(:s, 'BKC-980002')$$, $$select app.account_charge_answer(:s, '{"charge":"BKC-980002","agree":true}')$$,
  $$select app.account_charge_answer(:s, '{"charge":"BKC-980002","key":"charges/b/x.jpg","content_type":"image/jpeg","bytes":10,"label":"x"}')$$,
  format('select app.account_evidence_file(:s, %L)', test.id('ev:b')), $$select app.account_tip_start(:s, '{"number":"BK-980002","pct":10}')$$,
  format('select app.photo_get(%L, :s, null)', test.id('photo:b'))]) c;
select test.eq('owner: ' || split_part(split_part(c, 'app.', 2), '(', 1), pg_temp.o(c), 'shut') from unnest(array[
  format('select (app.owner_listing(:s, %L)).id', test.id('listing:ob')), format('select app.owner_statement(:s, %L)', test.id('st:b')), format('select app.owner_property(:s, %L)', jsonb_build_object('id', test.id('listing:ob'))),
  format('select app.owner_property_save(:s, %L)', jsonb_build_object('id', test.id('listing:ob'), 'title', 'Taken over')), format('select app.owner_property_submit(:s, %L)', jsonb_build_object('id', test.id('listing:ob'))),
  format('select app.owner_photo_add(:s, %L)', jsonb_build_object('listing_id', test.id('listing:ob'), 'key', 'listings/x/photo-2.jpg', 'content_type', 'image/jpeg', 'bytes', 10)),
  format('select app.owner_photo_change(:s, %L)', jsonb_build_object('listing_id', test.id('listing:ob'), 'photo_id', test.id('photo:b'), 'action', 'remove')),
  format('select app.owner_photo_change(:s, %L)', jsonb_build_object('listing_id', test.id('listing:oa'), 'photo_id', test.id('photo:b'), 'action', 'remove')),
  format('select app.owner_photo_edit_source(:s, %L)', jsonb_build_object('listing_id', test.id('listing:ob'), 'photo_id', test.id('photo:b'))),
  format('select app.owner_photo_edit_source(:s, %L)', jsonb_build_object('listing_id', test.id('listing:oa'), 'photo_id', test.id('photo:b'))),
  format('select app.owner_photo_edit(:s, %L)', jsonb_build_object('listing_id', test.id('listing:oa'), 'photo_id', test.id('photo:b'), 'from', 'listings/ob/photo-1.jpg', 'key', 'listings/oa/e.jpg')),
  format('select app.owner_offline_ask(:s, %L)', jsonb_build_object('listing_id', test.id('listing:ob'), 'from', current_date + 60, 'to', current_date + 62, 'reason', 'not mine at all')),
  format('select app.owner_own_stay(:s, %L)', jsonb_build_object('listing_id', test.id('listing:ob'), 'check_in', current_date + 60, 'check_out', current_date + 62)),
  format('select app.owner_own_stay_cancel(:s, %L)', jsonb_build_object('id', test.id('bk:ob'))), format('select app.owner_referrals(:s, %L)', test.id('listing:ob')), format('select app.owner_stages(:s, %L)', test.id('listing:ob')),
  format('select app.photo_get(%L, :s, null)', test.id('photo:b'))]) c;
select test.eq('and not one row of theirs changed', pg_temp.state(), (select v from st0));

-- the same calls work for the person they belong to, so "shut" above is the ownership check and not a broken call
select test.ok('guest B reads the stay', app.account_stay(pg_temp.s('GuestB'), 'BK-980002') is not null);
select test.ok('and the evidence', app.account_evidence_file(pg_temp.s('GuestB'), test.id('ev:b')) ->> 'key' = 'charges/b/lamp.jpg');
select test.ok('owner B reads the property', (app.owner_listing(pg_temp.s('OwnerB'), test.id('listing:ob'))).id = test.id('listing:ob'));
select test.ok('its draft photo', app.photo_get(test.id('photo:b'), pg_temp.s('OwnerB'), null) is not null);
select test.ok('and the statement that was sent', app.owner_statement(pg_temp.s('OwnerB'), test.id('st:b')) is not null);
select test.ok('but not one still being checked', app.owner_statement(pg_temp.s('OwnerB'), test.id('st:bd')) is null);
update app.customer_session set ended_at = now() where customer_id = test.id('cust:GuestB');
select test.eq('signed out: nothing', pg_temp.shut(format($$select app.account_stay(%L, 'BK-980002')$$, pg_temp.s('GuestB'))), 'shut');
