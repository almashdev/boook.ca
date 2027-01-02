-- 0271: more nights approve themselves, an outside calendar that cannot be read, the late fee in true words, a new sign-in told,
-- and the offer seen before it is sent.
set timezone to 'America/Toronto';
select test.suite('gaps jan1');
create temp table keep as select key, value from app.setting;
update app.setting set value = 'false' where key = 'guest_id_required';
select test.mk_staff('GjFina', 'finance');
select test.mk_staff('GjGuest', 'guest_support');
select test.mk_staff('GjCrew', 'cleaner');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, cleaning_fee_cents, instant_book)
  select 'gj-' || n, 'property', 'Gap Jan ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 8000, n = 9 from generate_series(1, 9) n;
create function pg_temp.ask_stay(n integer, p_in date, p_nights integer, p_how text default 'request') returns jsonb language sql as $$
  select app.capture(jsonb_build_object('form', 'stay_request', 'how', p_how, 'listing', 'gj-' || n, 'check_in', p_in, 'check_out', p_in + p_nights, 'guests', 1, 'name', 'Gap Guest', 'email', 'gj' || n || '-' || (p_in - current_date) || '@example.test'), 'visitor-gj-00' || n || (p_in - current_date), 'rk-gj-' || n || '-' || (p_in - current_date)) $$;
create function pg_temp.stay(n integer, p_in date, p_nights integer) returns uuid language plpgsql as $$
declare v uuid; o uuid; v_total integer;
begin
  v := (pg_temp.ask_stay(n, p_in, p_nights) ->> 'booking_id')::uuid;
  o := (app.offer_make(v, test.id('staff:GjFina')) ->> 'offer_id')::uuid;
  update app.offer set status = 'accepted', accepted_at = now() where id = o returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now(), total_cents = v_total where id = v;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) values (v, 'stay', 'etransfer', v_total, 'succeeded', 'manual', now());
  perform app.booking_settle(v);
  return v;
end $$;
create temp table S (n integer primary key, id uuid, number text, s text, check_out date, customer_id uuid);
insert into S select n, pg_temp.stay(n, current_date + 4, 3) from generate_series(1, 7) n;
update S set number = k.number, check_out = k.check_out, customer_id = k.customer_id, s = pg_temp.session(k.customer_id) from app.booking k where k.id = S.id;
create function pg_temp.more(p_n integer, p_nights integer, p_note text default null) returns jsonb language sql as $$
  select app.account_ask(s, number, jsonb_strip_nulls(jsonb_build_object('kind', 'extend', 'check_out', check_out + p_nights, 'note', p_note))) from S where n = p_n $$;
create function pg_temp.todos(p_ask text) returns bigint language sql as $$ select count(*) from app.todo where ref in ('stayask:' || p_ask, 'stayasknote:' || p_ask) $$;

-- ---------------------------------------------------------------- more nights
create temp table R1 as select pg_temp.more(1, 2) as j;
-- by hand: 2 nights x $100.00 = $200.00, 6% lodging tax $12.00 and 13% HST $26.00 on them, no second cleaning fee: $238.00
select test.eq('free nights are approved at once, at the price of the quote', (select (j ->> 'approved') || ':' || (j ->> 'amount_cents') from R1),
  'true:' || (select app.account_extend_quote(s, number, check_out + 2) ->> 'total_cents' from S where n = 1));
select test.eq('by no person', (select status || ':' || (decided_by is null) || ':' || amount_cents from app.stay_ask where id = (select (j ->> 'id')::uuid from R1)), 'approved:true:23800');
select test.eq('the guest gets one notice with the amount, on the page where it is accepted', (select count(*) || ':' || min(url) || ':' || bool_and(title like '%$238.00' and body like '%They are then on your stay, and you pay them on the next page within 24 hours%' and body not like '%pay there to add%') from app.notice where once_key = 'stay_ask_answer:' || (select j ->> 'id' from R1) || ':approve'),
  (select '1:/account/stays/' || number || '#change:true' from S where n = 1));
select test.eq('staff get one alert and nothing to do', (select (count(*) > 0 and count(*) = count(distinct staff_id)) || ':' || min(url) || ':' || pg_temp.todos((select j ->> 'id' from R1)) from app.alert where ref = 'stayask:' || (select j ->> 'id' from R1)), (select 'true:/staff/requests/' || id || '#asks:0' from S where n = 1));
select test.eq('nothing is owed and the stay is as it was until the guest accepts', (select app.booking_balance_cents(k.id) || ':' || (k.check_out = S.check_out) from app.booking k join S on S.id = k.id where n = 1), '0:true');
select test.throws('a second press is told it was asked', $$select pg_temp.more(1, 2)$$, 'already');
create temp table Y1 as select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R1)) as j from S where n = 1;
select test.eq('accepted: two nights longer, with that amount to pay and no payment made', (select (k.check_out - S.check_out) || ':' || app.booking_balance_cents(k.id) || ':' || (select count(*) from app.payment y where y.booking_id = k.id) from app.booking k join S on S.id = k.id where n = 1), '2:23800:1');
select test.eq('with a balance open the next ask waits for a person', (select (j ->> 'approved') || ':' || pg_temp.todos(j ->> 'id') from (select app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out + 3)) j from S where n = 1) x), 'false:1');
create temp table R2 as select pg_temp.more(2, 1, 'We need a cot too') as j;
select test.eq('a note is not lost: approved, with one To do', (select (j ->> 'approved') || ':' || (select count(*) from app.todo where ref = 'stayasknote:' || (j ->> 'id') and detail = 'We need a cot too') from R2), 'true:1');

-- each thing that keeps it with a person
select pg_temp.ask_stay(3, (select check_out from S where n = 3), 2);
create temp table R3 as select pg_temp.more(3, 1) as j;
select test.eq('another guest asked for one of the nights: a person decides', (select (j ->> 'approved') || ':' || pg_temp.todos(j ->> 'id') || ':' || (select status from app.stay_ask where id = (j ->> 'id')::uuid) from R3), 'false:1:asked');
insert into app.calendar_block (listing_id, start_date, end_date, reason) select k.listing_id, S.check_out + 1, S.check_out + 3, 'Repairs' from app.booking k join S on S.id = k.id where n = 4;
select test.throws('blocked nights are refused', $$select pg_temp.more(4, 2)$$, 'taken');
create temp table R4 as select pg_temp.more(4, 1) as j;
select test.eq('the free night before the block is approved', (select j ->> 'approved' from R4), 'true');
update app.setting set value = value || '{"auto": false}' where key = 'stay_asks';
create temp table R5 as select pg_temp.more(5, 2) as j;
update app.setting set value = value || '{"auto": true}' where key = 'stay_asks';
select test.eq('switched off: a person decides', (select j ->> 'approved' from R5), 'false');
select pg_temp.door('GjGuest', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select j ->> 'id' from R5), 'action', 'decline', 'note', 'The owner comes in'));
select test.eq('a no of ours stays a no: the next ask waits for a person', (select j ->> 'approved' from (select pg_temp.more(5, 1) j) x), 'false');

-- two accept the same night: one wins, the other reads why
create temp table R6 as select pg_temp.more(6, 2) as j;
select pg_temp.stay(6, (select check_out + 1 from S where n = 6), 2);
select test.throws('taken between the yes and the accept', $$select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R6)) from S where n = 6$$, 'taken');
select test.eq('and the stay is as it was', (select (k.check_out = S.check_out) || ':' || app.booking_balance_cents(k.id) from app.booking k join S on S.id = k.id where n = 6), 'true:0');

-- ---------------------------------------------------------------- a yes that is not paid, paid late, moved
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, cleaning_fee_cents) select 'gj-' || n, 'property', 'Gap Jan ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 8000 from generate_series(10, 18) n;
insert into app.customer (kind, name, email) values ('guest', 'Gap Owner', 'gj-owner@example.test');
insert into app.owner (customer_id, company) select id, 'Gap Places' from app.customer where email = 'gj-owner@example.test';
update app.listing set owner_id = (select o.id from app.owner o join app.customer c on c.id = o.customer_id where c.email = 'gj-owner@example.test') where slug in ('gj-10', 'gj-11', 'gj-12', 'gj-13');
insert into S select n, pg_temp.stay(n, current_date + 4, 3) from generate_series(10, 17) n;
update S set number = k.number, check_out = k.check_out, customer_id = k.customer_id, s = pg_temp.session(k.customer_id) from app.booking k where k.id = S.id and S.n >= 10;
create function pg_temp.yes(p_n integer, p_nights integer) returns uuid language plpgsql as $$ declare j jsonb := pg_temp.more(p_n, p_nights); a uuid := (j ->> 'id')::uuid;
begin if not (j ->> 'approved')::boolean then raise exception 'not approved'; end if; perform app.account_ask_accept(s, number, a) from S where n = p_n; return a; end $$;
create function pg_temp.base(p_n integer) returns integer language sql as $$ select (app.stay_split(id) ->> 'base_cents')::integer from S where n = p_n $$;
create function pg_temp.at(p_n integer) returns text language sql as $$ select (k.check_out - S.check_out) || ':' || app.booking_balance_cents(k.id) || ':' || k.total_cents from app.booking k join S on S.id = k.id where n = p_n $$;
create function pg_temp.pay(p_n integer, p_cents integer) returns void language plpgsql as $$ begin insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'stay', 'card', p_cents, 'succeeded', 'fake', now() from S where n = p_n; perform app.booking_settle(id) from S where n = p_n; end $$;
create function pg_temp.late(p uuid) returns integer language plpgsql as $$ begin update app.stay_ask set pay_by = now() - interval '1 minute' where id = p; return app.stay_asks_close(); end $$;
create function pg_temp.owner_told(p_n integer, p_what text) returns bigint language sql as $$ select count(*) from app.notice where once_key like 'owner_stay_changed:' || p_what || ':' || (select id from S where n = p_n) || ':%' $$;
-- by hand: 3 nights x $100.00 = $300.00 nights, + $80.00 cleaning + 6% of 380 = 22.80 + 13% of 380 = 49.40: $452.20; the owner's base is the nights, $300.00
create temp table N as select n, pg_temp.at(n) as was, pg_temp.base(n) as base from S where n >= 10;
select test.eq('before: three nights count for the owner', (select base from N where n = 10), 30000);
create temp table U1 as select pg_temp.yes(10, 2) as id;
select test.ok('the time to pay is a day at most', (select pay_by between now() + interval '23 hours' and now() + interval '24 hours' from app.stay_ask where id = (select id from U1)));
select test.eq('accepted, not paid: the owner is paid for the three nights only, and is not told of more', pg_temp.base(10) || ':' || pg_temp.owner_told(10, 'extended'), '30000:0');
select app.stay_asks_close();
select test.eq('in time, nothing comes off', split_part(pg_temp.at(10), ':', 1), '2');
select pg_temp.late((select id from U1));
select test.eq('never paid: the nights, the price and the balance are as they were', pg_temp.at(10), (select was from N where n = 10));
select test.ok('the nights are free again', (select app.nights_free(k.listing_id, k.check_out, k.check_out + 2, null) from app.booking k where id = (select id from S where n = 10)));
select test.eq('the guest is told once, the owner hears nothing', (select count(*) || ':' || bool_and(body like '%you owe nothing for the extra nights%') from app.notice where once_key = 'stay_ask_answer:' || (select id from U1) || ':unpaid') || ':' || pg_temp.owner_told(10, 'shorter'), '1:true:0');
select test.eq('again: nothing more happens', pg_temp.late((select id from U1)), 0);
select test.eq('came off once, asked again: a person decides', (select j ->> 'approved' from (select pg_temp.more(10, 2) j) x), 'false');
-- paid in time
create temp table U2 as select pg_temp.yes(11, 2) as id;
select pg_temp.pay(11, 23800);
select test.eq('paid: five nights count for the owner, who is told once', pg_temp.base(11) || ':' || pg_temp.owner_told(11, 'extended'), '50000:1');
select pg_temp.late((select id from U2));
select test.eq('and paid nights never come off', split_part(pg_temp.at(11), ':', 1) || ':' || split_part(pg_temp.at(11), ':', 2), '2:0');
-- paid after they came off: free, so they go back on
create temp table U3 as select pg_temp.yes(12, 2) as id;
select pg_temp.late((select id from U3)); select pg_temp.pay(12, 23800);
select test.eq('late money, free nights: back on the stay, nothing owed, the owner counts them', split_part(pg_temp.at(12), ':', 1) || ':' || split_part(pg_temp.at(12), ':', 2) || ':' || pg_temp.base(12), '2:0:50000');
-- paid after they came off: gone
create temp table U4 as select pg_temp.yes(13, 2) as id;
select pg_temp.late((select id from U4)); select pg_temp.stay(13, (select check_out from S where n = 13), 2); select pg_temp.pay(13, 23800);
select test.eq('late money, nights gone: the stay is as it was', split_part(pg_temp.at(13), ':', 1) || ':' || split_part(pg_temp.at(13), ':', 3) || ':' || pg_temp.base(13), '0:' || (select split_part(was, ':', 3) from N where n = 13) || ':30000');
select test.eq('Finance has one To do, and the guest knows', (select count(*) || ':' || min(role) from app.todo where ref = 'staylate:' || (select id from U4) and done_at is null) || ':' || (select count(*) from app.notice where once_key = 'stay_ask_answer:' || (select id from U4) || ':late' and body like '%$238.00%'), '1:finance:1');
select app.booking_settle(id) from S where n = 13;
select test.eq('and it is not done twice', (select count(*) from app.todo where ref like 'staylate:%' and url like '%' || (select id from S where n = 13)), 1::bigint);
-- part is paid
create temp table U5 as select pg_temp.yes(14, 2) as id;
select pg_temp.pay(14, 5000); select pg_temp.late((select id from U5)), pg_temp.late((select id from U5));
select test.eq('part is paid: the nights stay and Finance decides, once', split_part(pg_temp.at(14), ':', 1) || ':' || (select count(*) from app.todo where ref = 'staypay:' || (select id from U5)), '2:1');
-- accepting looks again
create temp table R15 as select pg_temp.more(15, 2) as j;
insert into app.calendar_feed (listing_id, name, url, fails_in_row) select listing_id, 'Other site', 'https://calendar.example.test/gj-15.ics', 3 from app.booking where id = (select id from S where n = 15);
select test.throws('a calendar that broke after the yes stops the accept', $$select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R15)) from S where n = 15$$, 'cannot check another calendar');
delete from app.calendar_feed where url like '%gj-15.ics';
select pg_temp.ask_stay(15, (select check_out from S where n = 15), 2);
select test.throws('so does another guest who asked', $$select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R15)) from S where n = 15$$, 'Someone else asked');
-- staff move the stay
create temp table R16 as select pg_temp.more(16, 2) as j;
select pg_temp.door('GjGuest', 'staff_do', 'stay_move', jsonb_build_object('id', (select id from S where n = 16), 'listing_id', (select id from app.listing where slug = 'gj-18'), 'reason', 'A leak in the kitchen'));
select test.eq('moved: the yes about the other place is closed, with a word why', (select status || ':' || staff_note from app.stay_ask where id = (select (j ->> 'id')::uuid from R16)), 'declined:Your stay moved to another place since. Ask again at any time.');
select test.throws('and cannot be accepted', $$select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R16)) from S where n = 16$$, 'not waiting');
select test.eq('it was no "no": the new place says yes by itself', (select j ->> 'approved' from (select pg_temp.more(16, 2) j) x), 'true');
-- an open charge
select app.charge_open((select id from S where n = 17), 'late_check_out', 1, 5000, 'Left late the first time', null);
select test.eq('a charge that waits keeps more nights with a person', (select j ->> 'approved' from (select pg_temp.more(17, 1) j) x), 'false');

-- ---------------------------------------------------------------- money on its way, the last day, a cancelled stay, a payment taken back
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, cleaning_fee_cents, owner_id)
  select 'gj-' || n, 'property', 'Gap Jan ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 8000, (select owner_id from app.listing where slug = 'gj-10') from generate_series(20, 27) n;
insert into S select n, pg_temp.stay(n, current_date + 4, 3) from generate_series(20, 27) n;
update S set number = k.number, check_out = k.check_out, customer_id = k.customer_id, s = pg_temp.session(k.customer_id) from app.booking k where k.id = S.id and S.n >= 20;
insert into N select n, pg_temp.at(n), pg_temp.base(n) from S where n >= 20;
create function pg_temp.pay_todo(p_ask uuid) returns text language sql as $$ select count(*) || ':' || coalesce(min(role), '-') || ':' || coalesce(bool_and(url like '/staff/requests/%#asks')::text, '-') from app.todo where ref = 'staypay:' || p_ask and done_at is null $$;
/* The guest is in the place and today is the last day. */
create function pg_temp.last_day(p_n integer, p_out text) returns void language plpgsql as $$ declare d date := (now() at time zone 'America/Toronto')::date;
begin update app.booking set check_in = d - 3, check_out = d, out_time_agreed = p_out, status = 'checked_in' where id = (select id from S where n = p_n); update S set check_out = d where n = p_n; end $$;
create function pg_temp.out_by(p_n integer, p_out text) returns void language sql as $$ update app.booking set out_time_agreed = p_out where id = (select id from S where n = p_n) $$;

-- the guest pressed "I sent it"
create temp table V0 as select pg_temp.yes(20, 2) as id;
select app.etransfer_said_put((select token from app.offer where booking_id = (select id from S where n = 20) and status = 'accepted'));
select pg_temp.late((select id from V0)), pg_temp.late((select id from V0));
select test.eq('an e-Transfer is said to be sent: the nights stay, it still waits, Finance decides', split_part(pg_temp.at(20), ':', 1) || ':' || (select string_agg(status, ',') from app.etransfer_said where booking_id = (select id from S where n = 20)) || ':' || pg_temp.pay_todo((select id from V0)), '2:waiting:1:finance:true');
select pg_temp.pay(20, 23800);
select test.eq('it arrives: the owner counts the nights and the To do is done', pg_temp.base(20) || ':' || pg_temp.pay_todo((select id from V0)), '50000:0:-:-');
-- a bank email that names the stay
create temp table V1 as select pg_temp.yes(21, 2) as id;
insert into app.bank_receipt (ref, amount_cents, sender_name, memo, sent_at) select 'gj-receipt', 23800, 'Somebody Else', number, now() from S where n = 21;
select pg_temp.late((select id from V1));
select test.eq('a bank email that fits waits: the nights stay and Finance decides', split_part(pg_temp.at(21), ':', 1) || ':' || pg_temp.pay_todo((select id from V1)), '2:1:finance:true');
delete from app.bank_receipt where ref = 'gj-receipt';

-- past the check-out time
select pg_temp.last_day(22, '23:59');
create temp table V2 as select pg_temp.more(22, 2) as j;
select test.eq('before the check-out time the site says yes', (select j ->> 'approved' from V2), 'true');
select pg_temp.out_by(22, '00:00');
select test.throws('after it that yes has ended', $$select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from V2)) from S where n = 22$$, 'has ended');
select app.stay_asks_close();
select test.eq('and the next ask waits for a person', (select (j ->> 'approved') || ':' || pg_temp.todos(j ->> 'id') from (select pg_temp.more(22, 2) j) x), 'false:1');
select pg_temp.last_day(23, '23:59');
create temp table V3 as select pg_temp.yes(23, 2) as id;
select pg_temp.out_by(23, '00:00');
select pg_temp.late((select id from V3)); select app.tick_operations();
select test.eq('the guest is inside past the check-out time: the nights stay, Finance decides, and no late fee starts', split_part(pg_temp.at(23), ':', 1) || ':' || pg_temp.pay_todo((select id from V3)) || ':' || (select count(*) from app.stay_charge where booking_id = (select id from S where n = 23)), '2:1:finance:true:0');

-- cancelled with nights nobody paid, by hand: $452.20 came in and all of it is kept. Without the two nights the stay was $452.20 with $300.00 of nights, so the owner's base is $300.00.
-- With them it was 452.20 x 500.00 / 690.20 = $327.59.
select pg_temp.yes(24, 2);
select pg_temp.door('GjGuest', 'staff_do', 'stay_cancel', jsonb_build_object('id', (select id from S where n = 24), 'reason', 'The guest cannot come'));
select test.eq('cancelled: the owner is not paid for nights nobody paid', (select status from app.booking where id = (select id from S where n = 24)) || ':' || pg_temp.base(24), 'cancelled:30000');
select test.eq('and the guest is not asked to pay for them', (select p -> 'asks' -> 0 ->> 'pay_by' from (select app.account_stay_plan(s, number) p from S where n = 24) x), null::text);

-- Finance takes the payment back
create temp table V5 as select pg_temp.yes(25, 2) as id;
select pg_temp.pay(25, 23800);
update app.payment set provider = 'manual', method = 'etransfer' where booking_id = (select id from S where n = 25) and amount_cents = 23800;
select test.eq('paid first', pg_temp.base(25) || ':' || pg_temp.owner_told(25, 'extended'), '50000:1');
select pg_temp.door('GjFina', 'staff_do', 'payment_fix', jsonb_build_object('id', (select id from S where n = 25), 'payment_id', (select id from app.payment where booking_id = (select id from S where n = 25) and amount_cents = 23800), 'reason', 'Written on the wrong stay'));
select test.eq('the payment is taken back: unpaid again, a new day to pay by, not counted for the owner', (select (paid_at is null) || ':' || (pay_by between now() + interval '23 hours' and now() + interval '24 hours') from app.stay_ask where id = (select id from V5)) || ':' || pg_temp.base(25), 'true:true:30000');
select test.ok('the guest reads until when', (select body like '%$238.00 left to pay. Pay it by %' from app.notice where code = 'payment_corrected' and url like '%' || (select number from S where n = 25)));
select pg_temp.late((select id from V5));
select test.eq('not paid: they come off, and the owner, who was told of them, is told', (pg_temp.at(25) = (select was from N where n = 25)) || ':' || pg_temp.owner_told(25, 'shorter'), 'true:1');

-- they come off on the last day itself
select pg_temp.last_day(26, '23:59');
insert into app.booking_moment (booking_id, moment) select id, 'check_out_due' from S where n = 26;
create temp table V6 as select pg_temp.yes(26, 2) as id;
select pg_temp.late((select id from V6));
create temp table V6T as select app.tick_stays() -> 'mails' as j;
select test.eq('came off on the last day: no second check-out reminder', split_part(pg_temp.at(26), ':', 1) || ':' || (select count(*) from jsonb_array_elements((select j from V6T)) m where m ->> 'mail' = 'check_out_due' and m ->> 'booking_id' = (select id::text from S where n = 26)), '0:0');
select pg_temp.out_by(26, '00:00');
create function pg_temp.late_told() returns bigint language sql as $$ select count(*) from app.booking_moment where booking_id = (select id from S where n = 26) and moment in ('late_check_out', 'late_check_out_fee') $$;
select app.tick_operations();
select test.eq('the guest is not late for the hours the nights were on the stay', pg_temp.late_told(), 0::bigint);
update app.stay_ask set decided_at = now() - interval '30 hours' where id = (select id from V6);
update app.booking set check_out = check_out - 1, check_in = check_in - 1 where id = (select id from S where n = 26);
select app.tick_operations();
select test.eq('and is late when the time has passed since', pg_temp.late_told(), 2::bigint);

-- ---------------------------------------------------------------- an outside calendar that cannot be read
insert into app.calendar_feed (listing_id, name, url) select id, 'Other site', 'https://calendar.example.test/' || slug || '.ics' from app.listing where slug in ('gj-7', 'gj-9');
create function pg_temp.feed(n integer, p_ok boolean) returns jsonb language sql as $$
  select app.feed_result(jsonb_build_object('id', f.id, 'ok', p_ok, 'error', 'HTTP 500', 'events', '[]'::jsonb)) from app.calendar_feed f join app.listing l on l.id = f.listing_id where l.slug = 'gj-' || n $$;
create function pg_temp.instant() returns text language sql as $$ select (app.listing_public(l) ->> 'instant_book') || ':' || (app.quote_public('gj-9', current_date + 30, current_date + 32, 1) ->> 'instant_book') from app.listing l where slug = 'gj-9' $$;
create temp table I1 as select pg_temp.ask_stay(9, current_date + 20, 2, 'instant') as j;
select test.ok('while it reads, a booking is instant', (select j ->> 'offer_token' is not null from I1));
select pg_temp.feed(9, false), pg_temp.feed(9, false);
select test.eq('two failed tries change nothing', pg_temp.instant(), 'true:true');
select pg_temp.feed(9, false), pg_temp.feed(9, false);
select test.eq('from the third, the place is by request', pg_temp.instant(), 'false:false');
select test.ok('told once', (select count(*) > 0 and count(*) = count(distinct staff_id) from app.alert a join app.calendar_feed f on a.ref like 'feed:' || f.id || ':%' join app.listing l on l.id = f.listing_id where l.slug = 'gj-9'));
create temp table I2 as select pg_temp.ask_stay(9, current_date + 30, 2, 'instant') as j;
select test.eq('an instant booking becomes a request with the reason for staff', (select (j ->> 'offer_token' is null) || ':' || k.status || ':' || (k.book_choice_note like '%outside calendar of this place cannot be read%') from I2 join app.booking k on k.id = (j ->> 'booking_id')::uuid), 'true:requested:true');
select test.eq('the booking made before keeps its offer', (select status from app.offer where booking_id = (select (j ->> 'booking_id')::uuid from I1)), 'sent');
select pg_temp.feed(7, false), pg_temp.feed(7, false), pg_temp.feed(7, false);
select test.eq('more nights wait for a person too', (select j ->> 'approved' from (select pg_temp.more(7, 1) j) x), 'false');
select pg_temp.feed(9, true);
select test.ok('it reads again: the To do is done', (select bool_and(t.done_at is not null) from app.todo t join app.calendar_feed f on t.ref like 'feed:' || f.id || '%' join app.listing l on l.id = f.listing_id where l.slug = 'gj-9'));
update app.calendar_feed f set last_ok_at = now() - interval '1 hour', fails_in_row = 5 from app.listing l where l.id = f.listing_id and l.slug = 'gj-9';
select pg_temp.feed(9, false);
select test.eq('it breaks again, past the set number already: told again', (select count(*) from app.todo t join app.calendar_feed f on t.ref like 'feed:' || f.id || '%' join app.listing l on l.id = f.listing_id where l.slug = 'gj-9' and t.done_at is null), 1::bigint);
select pg_temp.feed(9, true);
select test.eq('it reads again: instant again', pg_temp.instant(), 'true:true');
select test.eq('the quote names the times', (select (j ->> 'check_in_time') || (j ->> 'check_out_time') ~ '^\d\d:\d\d\d\d:\d\d$' from (select app.quote_public('gj-9', current_date + 40, current_date + 42, 1) j) x), true);

-- ---------------------------------------------------------------- the late check-out fee
create temp table LT as select n, pg_temp.ask_stay(8, current_date + 60 + n * 10, 1) ->> 'booking_id' as id from generate_series(1, 2) n;
update app.booking k set check_in = current_date - 3 - n * 3, check_out = current_date - 1 - n * 3, signed_at = now(), paid_at = now(), total_cents = 50000 from LT where k.id = LT.id::uuid;
update app.booking k set status = 'checked_in' from LT where k.id = LT.id::uuid and n = 1;
insert into app.payment (booking_id, kind, amount_cents, status, provider, payment_intent, settled_at) select id::uuid, 'deposit_hold', 40000, 'held', 'fake', 'pi_gj_hold', now() from LT where n = 1;
create temp table T1 as select app.tick_operations() -> 'mails' as j;
update app.booking k set status = 'checked_out' from LT where k.id = LT.id::uuid and n = 1;
update app.booking k set status = 'checked_in' from LT where k.id = LT.id::uuid and n = 2;
create temp table T2 as select app.tick_operations() -> 'mails' as j;
create function pg_temp.fee(p jsonb, p_id text) returns text language sql as $$ select count(*) || ':' || min(m ->> 'held') || ':' || min(m ->> 'amount') || ':' || bool_and(m ->> 'answer_by' is not null) from jsonb_array_elements(p) m where m ->> 'mail' = 'late_check_out_fee' and m ->> 'booking_id' = p_id $$;
select test.eq('a held deposit: the email may name it', (select pg_temp.fee(j, (select id from LT where n = 1)) from T1), '1:true:$50.00:true');
select test.eq('no hold: it may not', (select pg_temp.fee(j, (select id from LT where n = 2)) from T2), '1:false:$50.00:true');
select test.eq('one To do for the fee', (select count(*) from app.todo t join app.stay_charge c on t.ref in ('charge:' || c.id, 'late_fee:' || c.booking_id, 'damage:' || c.booking_id) where c.booking_id = (select id::uuid from LT where n = 1)), 1::bigint);
select test.eq('the notice in the account sends no second email', (select bool_and(emailed) from app.notice x join app.stay_charge c on x.once_key = 'charge-proposed:' || c.id where c.booking_id in (select id::uuid from LT)), true);

-- the stay grew longer and ends late again while the first fee still waits: no second fee, and the job goes on
delete from app.booking_moment where booking_id = (select id::uuid from LT where n = 2);
create temp table T3 as select app.tick_operations() -> 'mails' as j;
select test.eq('one fee, and no email of a second', (select count(*) from app.stay_charge where booking_id = (select id::uuid from LT where n = 2)) || ':' || (select count(*) from jsonb_array_elements((select j from T3)) m where m ->> 'mail' = 'late_check_out_fee' and m ->> 'booking_id' = (select id from LT where n = 2)), '1:0');
-- decided, and late once more: that is a new fee
update app.stay_charge set status = 'waived', decided_at = now() where booking_id = (select id::uuid from LT where n = 2);
delete from app.booking_moment where booking_id = (select id::uuid from LT where n = 2);
select app.tick_operations();
select test.eq('after the first is decided, a second late check-out has its own', (select string_agg(status, ',' order by status) from app.stay_charge where booking_id = (select id::uuid from LT where n = 2)), 'proposed,waived');
-- one stay that cannot be handled: told, and the others go on
delete from app.booking_moment where booking_id in (select id::uuid from LT); update app.stay_charge set status = 'waived', decided_at = now() where booking_id in (select id::uuid from LT); update app.booking set status = 'checked_in' where id in (select id::uuid from LT where n = 2);
create function pg_temp.broken() returns trigger language plpgsql as $$ begin if new.booking_id = (select id::uuid from LT where n = 2) then raise exception 'broken for the test'; end if; return new; end $$;
create trigger gj_broken before insert on app.stay_charge for each row execute function pg_temp.broken();
create temp table T4 as select app.tick_operations() -> 'mails' as j;
drop trigger gj_broken on app.stay_charge;
select test.eq('its notice is not sent for a change that did not stand, and staff are told', (select count(*) from jsonb_array_elements((select j from T4)) m where m ->> 'booking_id' = (select id from LT where n = 2)) || ':' || (select count(*) > 0 from app.alert where ref like 'latefault:' || (select id from LT where n = 2) || ':%'), '0:true');

-- ---------------------------------------------------------------- a sign-in on a new device
create temp table W as select customer_id as id, (select email from app.customer c where c.id = customer_id) as email from S where n = 2;
create function pg_temp.sign_in(p_dev text) returns text language plpgsql as $$ declare v text;
begin delete from app.rate_limit_hits where key like 'signin-to:%'; v := app.account_link_start((select email from W)) ->> 'token'; v := app.account_link_use(v) ->> 'session'; perform app.account_device(v, p_dev, 'Chrome on Windows'); return v; end $$;
create function pg_temp.told(p_code text) returns bigint language sql as $$ select count(*) from app.notice where code = p_code and customer_id = (select id from W) $$;
select pg_temp.sign_in(null);
select pg_temp.sign_in(repeat('a', 32));
select test.eq('no notice for the first device we know, or for sign-ins from before', pg_temp.told('security_new_sign_in'), 0::bigint);
select pg_temp.sign_in(repeat('a', 32));
select test.eq('none for the same device again', pg_temp.told('security_new_sign_in'), 0::bigint);
create temp table D2 as select pg_temp.sign_in(repeat('b', 32)) as s;
select test.eq('one for a second device, with its name and the way out', (select count(*) || ':' || bool_and(body like 'Chrome on Windows signed in on %' and url = '/account/profile#devices') from app.notice where code = 'security_new_sign_in' and customer_id = (select id from W)), '1:true');
select pg_temp.sign_in(repeat('b', 32));
select test.eq('and none when it comes back', pg_temp.told('security_new_sign_in'), 1::bigint);
select app.account_end_others(s, repeat('b', 32)) from D2;
select test.eq('the others are signed out, this one stays', (select count(*) || ':' || (app.account_who((select s from D2)) is not null) from app.customer_session where customer_id = (select id from W) and ended_at is null and expires_at > now()), '1:true');
select pg_temp.sign_in(repeat('a', 32));
select test.eq('a device that was put out is told again when it signs in', pg_temp.told('security_new_sign_in'), 2::bigint);
select test.eq('the devices table opens nothing to a browser role', has_table_privilege('anon', 'app.customer_device', 'select') or has_table_privilege('authenticated', 'app.customer_device', 'select'), false);
select test.throws('not without a session', $$select app.account_end_others('nope')$$, 'Sign in again');
create temp table LK as select app.account_link_start((select email from W)) ->> 'token' as t;
update app.customer set email = 'gj-new@example.test' where id = (select id from W);
update app.notice set emailed = true where customer_id is distinct from (select id from W);
select test.eq('a changed sign-in email is told once, to both addresses', (select count(*) || ':' || min(m ->> 'also') from jsonb_array_elements(app.notices_to_email(500)) m where m ->> 'code' = 'security_email_changed' and (m ->> 'customer_id')::uuid = (select id from W)), (select '1:' || email from W));
select test.ok('the new address is masked', (select bool_and(body like '%g***@example.test%' and body not like '%gj-new%') from app.notice where code = 'security_email_changed' and customer_id = (select id from W)));
select test.eq('every session ended', (select count(*) from app.customer_session where customer_id = (select id from W) and ended_at is null), 0::bigint);
select test.throws('a link sent before does not sign in any more', $$select app.account_link_use(t) from LK$$, 'already used');
update app.customer set email = 'GJ-new@example.test' where id = (select id from W);
select test.eq('not for the same address in other letters', pg_temp.told('security_email_changed'), 1::bigint);

-- ---------------------------------------------------------------- a chat belongs to the person who wrote it
create function pg_temp.ck(k text) returns text language sql as $$ select md5('gj1' || k) || md5('gj2' || k) $$;
create function pg_temp.says(p_key text, p_who uuid, p_body text) returns jsonb language sql as $$ select app.visitor_chat_send(pg_temp.ck(p_key), 'gj-chat', jsonb_build_object('body', p_body, 'customer', p_who, 'name', (select name from app.customer where id = p_who), 'email', (select email from app.customer where id = p_who))) $$;
create function pg_temp.reads(p_key text, p_who uuid) returns text language sql as $$ select jsonb_array_length(j -> 'messages') || ':' || coalesce(j ->> 'name', '-') from (select app.visitor_chat_read(pg_temp.ck(p_key), p_who) j offset 0) x $$;
create temp table CH as select (select customer_id from S where n = 3) as a, (select customer_id from S where n = 4) as b;
select pg_temp.says('a', a, 'My door code does not work') from CH;
select test.eq('the guest who wrote it reads it', (select pg_temp.reads('a', a) from CH), '1:Gap Guest');
select test.eq('with no session, or for another guest, the same device shows an empty chat and no name', (select pg_temp.reads('a', null) || ' ' || pg_temp.reads('a', b) from CH), '0:- 0:-');
select pg_temp.says('a', b, 'Another person') from CH; select pg_temp.says('a', null, 'A visitor') from CH;
select test.eq('what each writes is a chat of its own', (select count(*) || ':' || count(distinct coalesce(customer_id::text, 'visitor')) from app.chat_thread where visitor_key = pg_temp.ck('a')), '3:3');
select pg_temp.says('b', null, 'A question before I sign in');
select test.eq('a chat with no name goes on after the sign-in', (select pg_temp.reads('b', a) from CH), '1:-');
select pg_temp.says('b', a, 'Now signed in') from CH;
select test.eq('and is theirs from then', (select pg_temp.reads('b', a) || ' ' || pg_temp.reads('b', null) from CH), '2:Gap Guest 0:-');
select app.visitor_chat_send(pg_temp.ck('c'), 'gj-chat', '{"body":"Call me","name":"Somebody Else","email":"somebody@example.test"}');
select test.eq('a chat that names somebody else is not handed to the one who signs in', (select pg_temp.reads('c', a) from CH), '0:-');
-- chats from before the release, with a name on them
insert into app.chat_thread (visitor_key, name, email, status, sign_in_only) select pg_temp.ck('d'), c.name, lower(c.email), 'waiting', true from CH join app.customer c on c.id = a;
insert into app.chat_message (thread_id, author, body) select id, 'guest', 'From before' from app.chat_thread where visitor_key = pg_temp.ck('d');
select test.eq('an older chat with a name is read by its own account only', (select pg_temp.reads('d', null) || ' ' || pg_temp.reads('d', b) || ' ' || pg_temp.reads('d', a) from CH), '0:- 0:- 1:Gap Guest');
update app.booking set status = 'completed' where id = (select id from S where n = 3);
select app.account_delete(s) from S where n = 3;
select test.eq('a deleted account leaves no chat to read and no name', (select (select count(*) from app.chat_thread where customer_id = a and visitor_key = pg_temp.ck('a')) || ':' || (select count(*) from app.chat_thread where customer_id = a and (name is not null or email is not null)) from CH), '0:0');
select test.eq('nor a chat that only carried their address', (select count(*) from app.chat_thread where visitor_key = pg_temp.ck('d')) || ':' || (select count(*) from app.chat_thread t join app.chat_message m on m.thread_id = t.id where m.body = 'From before' and t.name is null and t.email is null and t.status = 'closed'), '0:1');

-- ---------------------------------------------------------------- a failed job stays visible
select app.heal_tick_report('[{"name":"gj_weekly","ok":false,"error":"broken"}]', now() - interval '3 days');
select test.eq('a job that failed three days ago is still a problem', (select count(*) from app.heal_signals() where key = 'gj_weekly'), 1::bigint);
select app.heal_tick_report('[{"name":"gj_other","ok":true}]');
select test.eq('a report with no plan (one job run by hand) forgets nothing', (select count(*) from app.heal_signals() where key = 'gj_weekly'), 1::bigint);
select app.heal_tick_report('[{"plan":["gj_other"]},{"name":"gj_other","ok":true}]');
select test.eq('taken out of the plan: forgotten', (select count(*) from app.heal_signals() where key = 'gj_weekly'), 0::bigint);
delete from app.heal_tick_run where job = 'gj_other';

insert into app.owner (customer_id, company) select id, 'Gap Stays' from W;
update D2 set s = pg_temp.session((select id from W));
select app.owner_bank_save(s, '{"account_holder":"Gap Guest","institution_no":"002","transit_no":"11111","account_no":"enc:1234567","account_last4":"4567"}') from D2;
select test.eq('a saved payout account is told with its last four digits only', (select count(*) || ':' || bool_and(body like '%ending in 4567.%' and body not like '%enc:%' and url = '/owner/payouts') from app.notice where code = 'security_payout_changed' and customer_id = (select id from W)), '1:true');

-- ---------------------------------------------------------------- the offer, seen before it is sent
create temp table P as select (pg_temp.ask_stay(5, current_date + 120, 3) ->> 'booking_id')::uuid as id;
create function pg_temp.trace() returns text language sql as $$ select k.status || ':' || (select count(*) from app.offer where booking_id = k.id) || ':' || (select count(*) from app.activity where object_id = k.id::text) || ':' || (select count(*) from app.todo where done_at is null) from app.booking k where id = (select id from P) $$;
create temp table before as select pg_temp.trace() as t;
create temp table PV as select pg_temp.door('GjGuest', 'staff_do', 'offer_preview', jsonb_build_object('id', id, 'discount', '20', 'discount_label', 'Welcome', 'message', 'Hello')) as j from P;
select test.eq('a preview changes nothing', pg_temp.trace(), (select t from before));
create temp table SD as select pg_temp.door('GjGuest', 'staff_do', 'offer_send', jsonb_build_object('id', id, 'discount', '20', 'discount_label', 'Welcome', 'message', 'Hello')) as j from P;
select test.eq('and its numbers are those of the send', (select j - 'preview' - 'expires_at' from PV), (select j - 'offer_id' - 'offer_token' - 'expires_at' from SD));
select test.ok('the total is there, and no link', (select j ->> 'total' ~ '^\$\d+\.\d\d$' and j -> 'lines' @> '[{"amount_cents": -2000}]' and not j ? 'offer_token' from PV));
select test.throws('a cleaner sees no offer', $$select pg_temp.door('GjCrew', 'staff_do', 'offer_preview', jsonb_build_object('id', (select id from P)))$$, 'role does not allow');
select test.eq('no browser role may call these', (select count(*) from pg_proc p where p.proname in ('account_end_others', 'account_device', 'd_offer_preview', 'stay_asks_paid', 'stay_ask_pay_hours', 'unpaid_nights_cents', 'visitor_thread', 'visitor_chat_read', 'visitor_chat_send', 'stay_ask_auto', 'calendar_unread', 'feed_tries', 'customer_email_told') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);

delete from app.calendar_feed where url like 'https://calendar.example.test/gj-%';
update app.setting s set value = keep.value from keep where keep.key = s.key and s.value is distinct from keep.value;
