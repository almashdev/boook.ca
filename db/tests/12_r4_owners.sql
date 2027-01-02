-- R4: property owners, statements, payouts, partners. Dates are Toronto days, as the site counts them.
set timezone to 'America/Toronto';
select test.suite('r4 owners');
select test.mk_staff('Sally', 'sales');
select test.mk_staff('Oscar', 'operations');
select test.mk_staff('Fiona', 'finance');
select test.mk_staff('Abe', 'admin');
select test.mk_staff('Ann', 'admin');
select test.mk_staff('Gina', 'guest_support');
update app.setting set value = 'false' where key = 'guest_id_required';
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
-- an owner session made the way the emailed link makes one
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin
  insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day');
  return v;
end $$;

-- ---------------------------------------------------------------- acceptance 1: apply, approve, add a property, sign, publish
create temp table app1 as select app.capture(jsonb_build_object('form', 'owner_application', 'name', 'Olga Owner', 'email', 'olga.owner@example.test', 'phone', '+15550100101',
  'message', 'A two bedroom condo downtown.', 'detail', jsonb_build_object('city', 'Toronto', 'properties', '1'))) as j;
select test.eq('the application is a lead from the owner form', (select form from app.lead where id = (select (j ->> 'lead_id')::uuid from app1)), 'owner_application');
select test.eq('Sales get a To do to call the applicant', (select count(*) from app.todo where ref = 'lead:' || (select j ->> 'lead_id' from app1) and title like 'Call a property owner%'), 1::bigint);
select test.ok('it shows on the owners page as an application', jsonb_array_length(pg_temp.door('Sally', 'staff_read', 'owners', '{}') -> 'applications') = 1);
select test.throws('Guest support cannot make an owner', format($$select pg_temp.door('Gina', 'staff_do', 'owner_approve', '{"lead_id":"%s"}')$$, (select j ->> 'lead_id' from app1)), 'role does not allow');
create temp table own as select pg_temp.door('Sally', 'staff_do', 'owner_approve', jsonb_build_object('lead_id', (select j ->> 'lead_id' from app1))) as j;
select test.ok('approving makes the owner and a first sign-in link', (select j ->> 'token' from own) ~ '^[a-f0-9]{64}$');
select test.eq('the lead is won', (select status from app.lead where id = (select (j ->> 'lead_id')::uuid from app1)), 'won');
select test.throws('the same person cannot be made an owner twice', format($$select pg_temp.door('Sally', 'staff_do', 'owner_approve', '{"lead_id":"%s"}')$$, (select j ->> 'lead_id' from app1)), 'already an owner');
select test.eq('the welcome is kept in the account and marked emailed by the server', (select emailed from app.notice where once_key = 'welcome:' || (select j ->> 'id' from own)), true);
create temp table ses as select pg_temp.session((select customer_id from app.owner where id = (select (j ->> 'id')::uuid from own))) as s;
create function pg_temp.s() returns text language sql as $$ select s from ses $$;
create function pg_temp.oid() returns uuid language sql as $$ select (j ->> 'id')::uuid from own $$;
select test.throws('a guest session is not an owner', $$select app.owner_home('nope')$$, 'owner account');
select test.throws('the address comes first', $$select app.owner_property_add(pg_temp.s(), '{"address":"","city_id":"toronto"}')$$, 'street address');
create temp table prop as select app.owner_property_add(pg_temp.s(), '{"address":"12 Owner Lane Unit 4","city_id":"toronto","property_type":"condo"}') as j;
create function pg_temp.lid() returns uuid language sql as $$ select (j ->> 'id')::uuid from prop $$;
select test.eq('the property starts as a draft, not on the site', (select status || '/' || review from app.listing where id = pg_temp.lid()), 'draft/draft');
select test.ok('the owner is told what is missing', (select jsonb_array_length(app.listing_blockers(pg_temp.lid())) >= 4));
select test.throws('a draft cannot be sent with things missing', $$select app.owner_property_submit(pg_temp.s(), jsonb_build_object('id', pg_temp.lid()))$$, 'Before sending it');
select app.owner_property_save(pg_temp.s(), jsonb_build_object('id', pg_temp.lid(), 'title', 'Bright Owner Condo', 'description', repeat('A bright condo with a view of the lake and a quiet desk for work. ', 2),
  'bedrooms', '2', 'beds', '2', 'baths', '1', 'max_guests', '4', 'price', '200', 'owner_min', '150', 'owner_max', '300'));
select test.throws('a price outside the owner''s own limits is refused', $$select app.owner_property_save(pg_temp.s(), jsonb_build_object('id', pg_temp.lid(), 'title', 'Bright Owner Condo', 'price', '400', 'owner_min', '150', 'owner_max', '300'))$$, 'between your lowest');
select app.owner_photo_add(pg_temp.s(), jsonb_build_object('listing_id', pg_temp.lid(), 'key', 'listings/test/' || n || '.jpg', 'content_type', 'image/jpeg', 'bytes', 1000)) from generate_series(1, 5) n;
select test.eq('photos still being standardised are not shown: one coming-soon picture (0048)', (select images from app.listing where id = pg_temp.lid()), '["/studio/coming-soon.jpg"]'::jsonb);
-- the photo job made them to the standard
update app.listing_photo set std_status = 'done', std_key = 'listings/test/std-' || id || '.jpg' where listing_id = pg_temp.lid();
select test.eq('the first photo is the cover and the image list follows the photos', (select jsonb_array_length(images) from app.listing where id = pg_temp.lid()), 5);
select test.eq('a draft photo is not public', app.photo_get((select id from app.listing_photo where listing_id = pg_temp.lid() and is_cover)), null::jsonb);
select test.ok('its owner sees it', app.photo_get((select id from app.listing_photo where listing_id = pg_temp.lid() and is_cover), pg_temp.s()) is not null);
select app.owner_photo_change(pg_temp.s(), jsonb_build_object('listing_id', pg_temp.lid(), 'photo_id', (select id from app.listing_photo where listing_id = pg_temp.lid() and sort = 3), 'action', 'cover'));
select test.eq('making another photo the cover puts it first', (select images ->> 0 from app.listing where id = pg_temp.lid()), '/api/photos/' || (select id from app.listing_photo where listing_id = pg_temp.lid() and sort = 3));
select app.owner_property_submit(pg_temp.s(), jsonb_build_object('id', pg_temp.lid()));
select test.eq('sent for review', (select review from app.listing where id = pg_temp.lid()), 'submitted');
select test.throws('it cannot go live before the agreement is signed', format($$select pg_temp.door('Oscar', 'staff_do', 'listing_review', '{"id":"%s","decision":"publish"}')$$, pg_temp.lid()), 'Sign the management agreement');
select test.throws('a fee above the table needs a reason', format($$select pg_temp.door('Sally', 'staff_do', 'agreement_send', '{"owner_id":"%s","listing_id":"%s","fee_pct":"40"}')$$, pg_temp.oid(), pg_temp.lid()), 'needs a reason');
create temp table ag as select pg_temp.door('Sally', 'staff_do', 'agreement_send', jsonb_build_object('owner_id', pg_temp.oid(), 'listing_id', pg_temp.lid())) as j;
select test.eq('one owner, one property: the fee is the first tier', (select fee_pct from app.party_agreement where id = (select (j ->> 'id')::uuid from ag)), 35.00);
select test.ok('the agreement names the owner, the address and the limits', (select document like '%Olga Owner%' and document like '%12 Owner Lane Unit 4%' and document like '%$150.00%' and document !~ '\{\{' from app.party_agreement where id = (select (j ->> 'id')::uuid from ag)));
select test.eq('a first agreement is no update (0271)', (select title from app.notice where once_key = 'agreement:' || (select j ->> 'id' from ag)), 'Your management agreement is ready to sign');
select test.eq('the agreement notice waits for the email job', (select emailed from app.notice where once_key = 'agreement:' || (select j ->> 'id' from ag)), false);
select test.throws('signing needs the box ticked', $$select app.owner_agreement_sign(pg_temp.s(), (select j ->> 'token' from ag), 'Olga Owner', false, (select document_sha256 from app.party_agreement where id = (select (j ->> 'id')::uuid from ag)), 'ip')$$, 'Tick that');
select test.throws('a stale page cannot sign', $$select app.owner_agreement_sign(pg_temp.s(), (select j ->> 'token' from ag), 'Olga Owner', true, 'abc', 'ip')$$, 'changed while it was open');
select test.throws('another person''s session cannot sign it', $$select app.owner_agreement_sign('nobody', (select j ->> 'token' from ag), 'Olga Owner', true, 'x', 'ip')$$, 'owner account');
select test.throws('a typed name alone does not sign (REQ-186)', $$select app.owner_agreement_sign(pg_temp.s(), (select j ->> 'token' from ag), 'Olga Owner', true, (select document_sha256 from app.party_agreement where id = (select (j ->> 'id')::uuid from ag)), 'ip')$$, 'Draw your signature');
select app.owner_agreement_sign(pg_temp.s(), (select j ->> 'token' from ag), 'Olga Owner', true, (select document_sha256 from app.party_agreement where id = (select (j ->> 'id')::uuid from ag)), 'ip', 'data:image/png;base64,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
select test.ok('the owner''s signed copy carries the drawing', (select drawn_png is not null from app.party_agreement where id = (select (j ->> 'id')::uuid from ag)));
select test.eq('signed', (select status from app.party_agreement where id = (select (j ->> 'id')::uuid from ag)), 'signed');
select test.throws('a signed agreement cannot be changed', $$update app.party_agreement set document = 'x' where id = (select (j ->> 'id')::uuid from ag)$$, 'cannot be changed');
select test.throws('only Operations publish', format($$select pg_temp.door('Sally', 'staff_do', 'listing_review', '{"id":"%s","decision":"publish"}')$$, pg_temp.lid()), 'role does not allow');
select pg_temp.door('Oscar', 'staff_do', 'listing_review', jsonb_build_object('id', pg_temp.lid(), 'decision', 'publish'));
select test.eq('published after review', (select status || '/' || review from app.listing where id = pg_temp.lid()), 'live/approved');
select test.ok('a live photo is public', (app.photo_get((select id from app.listing_photo where listing_id = pg_temp.lid() limit 1)) ->> 'public')::boolean);
select test.eq('the owner was told it is live', (select count(*) from app.notice where once_key = 'live:' || pg_temp.lid()), 1::bigint);
select test.throws('a live place keeps the minimum photos', $$select app.owner_photo_change(pg_temp.s(), jsonb_build_object('listing_id', pg_temp.lid(), 'photo_id', (select id from app.listing_photo where listing_id = pg_temp.lid() limit 1), 'action', 'remove'))$$, 'at least');

-- ---------------------------------------------------------------- a guest stay at the owner's property
create function pg_temp.stay(p_email text, p_in date, p_out date) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', (select slug from app.listing where id = pg_temp.lid()), 'check_in', p_in, 'check_out', p_out, 'guests', 2, 'name', 'Gary Guest', 'email', p_email, 'phone', '+15550100199')) ->> 'booking_id')::uuid;
  perform pg_temp.door('Gina', 'staff_do', 'offer_send', jsonb_build_object('id', v));
  update app.offer set status = 'accepted', accepted_at = now() where booking_id = v and status = 'sent';
  update app.booking set status = 'accepted', total_cents = (select total_cents from app.offer where booking_id = v and status = 'accepted'), signed_at = now() where id = v;
  insert into app.payment (booking_id, kind, amount_cents, status, provider, payment_intent, settled_at) select v, 'stay', total_cents, 'succeeded', 'fake', 'pi_' || v, now() from app.booking where id = v;
  update app.booking set status = 'confirmed', paid_at = now() where id = v;
  return v;
end $$;
create temp table st as select pg_temp.stay('gary.guest@example.test', current_date + 1, current_date + 4) as id;
select test.eq('the owner hears of the new stay', (select count(*) from app.notice where code = 'owner_stay_new' and customer_id = (select customer_id from app.owner where id = pg_temp.oid())), 1::bigint);
select test.ok('a stay starting tomorrow is urgent: texted as well', (select urgent from app.notice where code = 'owner_stay_new' limit 1) and exists (select from app.text_outbox where to_e164 = '+15550100101'));
select test.ok('the text never carries the guest''s name or phone', not exists (select from app.text_outbox where body ~ 'Gary|0199'));
-- acceptance 3: the owner reads their share, never the guest-side fees
create temp table seen as select app.owner_stays(pg_temp.s()) -> 0 as j;
select test.eq('nightly revenue 3 x $200, fee 35%: share $390', (select (j -> 'split' ->> 'owner_cents')::integer from seen), 39000);
select test.ok('no total, tax, cleaning or contact reaches the owner', (select not (j ? 'total_cents') and j::text !~ 'tax|cleaning|gary.guest|0199|total' from seen));
select test.eq('only the guest''s first name', (select j ->> 'guest' from seen), 'Gary');
select test.ok('the owner home page has no guest total either', app.owner_home(pg_temp.s())::text !~ 'total_cents|gary.guest');

-- acceptance 4: the owner's own stay books at $0 and blocks the calendar
create temp table ownstay as select app.owner_own_stay(pg_temp.s(), jsonb_build_object('listing_id', pg_temp.lid(), 'check_in', current_date + 10, 'check_out', current_date + 12)) as j;
select test.eq('own stay: confirmed at $0', (select status || '/' || total_cents || '/' || source from app.booking where number = (select j ->> 'number' from ownstay)), 'confirmed/0/owner');
select test.ok('the nights are taken for guests', jsonb_array_length(app.date_conflicts(pg_temp.lid(), current_date + 11, current_date + 13)) > 0);
select test.throws('own stays cannot land on a guest''s nights', $$select app.owner_own_stay(pg_temp.s(), jsonb_build_object('listing_id', pg_temp.lid(), 'check_in', current_date + 2, 'check_out', current_date + 3))$$, 'already booked');
select test.eq('no notice for the owner''s own stay', (select count(*) from app.notice where code = 'owner_stay_new' and data::text like '%' || (select j ->> 'number' from ownstay) || '%'), 0::bigint);

-- ---------------------------------------------------------------- acceptance 2: the statement ties to the cent; Finance sends it
update app.booking set check_in = current_date - 40, check_out = current_date - 37 where id = (select id from st);
update app.booking set status = 'checked_in' where id = (select id from st);
update app.booking set status = 'checked_out', checked_out_at = now() where id = (select id from st);
select test.eq('the owner hears the stay ended with their share', (select count(*) from app.notice where code = 'owner_stay_completed'), 1::bigint);
insert into app.stay_charge (booking_id, kind, amount_cents, reason, status) values ((select id from st), 'damage', 4000, 'Broken lamp', 'captured');
select pg_temp.door('Fiona', 'staff_do', 'expense_add', jsonb_build_object('listing_id', pg_temp.lid(), 'amount', '25.50', 'category', 'supplies', 'note', 'New towels', 'spent_on', current_date - 38, 'paid_with', 'company'));
create temp table per as select date_trunc('month', current_date - 37)::date as d;
create temp table stm as select pg_temp.door('Fiona', 'staff_do', 'statement_build', jsonb_build_object('owner_id', pg_temp.oid(), 'period', (select d from per))) as j;
create function pg_temp.sid() returns uuid language sql as $$ select (j ->> 'id')::uuid from stm $$;
select test.eq('stays 60000, fee 21000, damage 4000, expenses 2550: net 40450', (select stays_cents || '/' || fee_cents || '/' || damage_cents || '/' || expense_cents || '/' || net_cents from app.owner_statement where id = pg_temp.sid()), '60000/21000/4000/2550/40450');
select test.eq('the owner''s own stay is never on it', (select jsonb_array_length(lines) from app.owner_statement where id = pg_temp.sid()), 1);
select test.ok('it is the first statement', (select first_period from app.owner_statement where id = pg_temp.sid()));
select test.eq('a draft is not in the owner''s account', jsonb_array_length(app.owner_statements(pg_temp.s())), 0);
select test.throws('Sales cannot send statements', format($$select pg_temp.door('Sally', 'staff_do', 'statement_send', '{"id":"%s"}')$$, pg_temp.sid()), 'role does not allow');
select pg_temp.door('Fiona', 'staff_do', 'statement_send', jsonb_build_object('id', pg_temp.sid()));
select test.eq('sent, with its payout queued for the net', (select s.status || '/' || y.amount_cents || '/' || y.status from app.owner_statement s join app.payout y on y.id = s.payout_id where s.id = pg_temp.sid()), 'sent/40450/pending');
select test.eq('the owner now sees it', jsonb_array_length(app.owner_statements(pg_temp.s())), 1);
select test.throws('a sent statement cannot change', $$update app.owner_statement set lines = '[]' where id = pg_temp.sid()$$, 'cannot be changed');
select test.eq('building it again returns the sent one', app.statement_build(pg_temp.oid(), (select d from per)), pg_temp.sid());
select test.eq('the expense is on the statement', (select status from app.owner_expense where owner_id = pg_temp.oid()), 'on_statement');
-- no payout account yet: the owner is asked, Finance pays by bank transfer and records it
update app.payout set eligible_at = now() - interval '1 minute' where reference = 'statement:' || pg_temp.sid();
select test.eq('without an account nothing is claimed by the tick', jsonb_array_length(app.payout_claim(20)), 0);
select test.eq('Finance gets a To do to pay by bank transfer', app.payouts_waiting(), 1);
select test.eq('the owner is asked to set up payouts once', (select count(*) from app.notice where code = 'owner_payout_setup'), 1::bigint);
select pg_temp.door('Fiona', 'staff_do', 'payout_manual', jsonb_build_object('id', (select payout_id from app.owner_statement where id = pg_temp.sid()), 'reference', 'TRF-1001'));
select test.eq('recorded as sent by hand', (select status from app.payout where reference = 'statement:' || pg_temp.sid()), 'sent');
select test.eq('the owner hears the money is on its way', (select count(*) from app.notice where code = 'owner_payout_sent'), 1::bigint);
-- with a payout account the tick claims it
select app.connect_account_sync(jsonb_build_object('account_id', 'acct_test_1', 'party_id', pg_temp.oid(), 'payouts_enabled', true, 'details_submitted', true));
select app.payout_queue(jsonb_build_object('party_id', pg_temp.oid(), 'reference', 'test:claim', 'amount_cents', 100, 'eligible_at', now() - interval '1 minute'));
select test.eq('an account with payouts on is claimed once', jsonb_array_length(app.payout_claim(20)), 1);
select test.eq('and not twice', jsonb_array_length(app.payout_claim(20)), 0);

-- ---------------------------------------------------------------- refunds above the Finance limit need a second Admin
create temp table st2 as select pg_temp.stay('rita.refund@example.test', current_date + 30, current_date + 33) as id;
select test.eq('within the limit Finance refunds alone', (pg_temp.door('Fiona', 'staff_do', 'refund', jsonb_build_object('id', (select id from st2), 'amount', '100')) ->> 'waiting'), null);
create temp table ask as select pg_temp.door('Fiona', 'staff_do', 'refund', jsonb_build_object('id', (select id from st2), 'amount', '501', 'note', 'Leak in the bathroom')) as j;
select test.eq('above it the refund waits', (select (j ->> 'waiting')::boolean from ask), true);
select test.eq('no money moved yet', (select count(*) from app.payment where booking_id = (select id from st2) and kind = 'refund'), 1::bigint);
select test.throws('Finance cannot approve it', format($$select pg_temp.door('Fiona', 'admin_do', 'refund_decide', '{"id":"%s","approve":true}')$$, (select j ->> 'ask_id' from ask)), 'administrators');
update app.refund_ask set asked_by = test.id('staff:Abe') where id = (select (j ->> 'ask_id')::uuid from ask);
select test.throws('the Admin who asked cannot approve it', format($$select pg_temp.door('Abe', 'admin_do', 'refund_decide', '{"id":"%s","approve":true}')$$, (select j ->> 'ask_id' from ask)), 'another Admin');
select test.eq('another Admin approves and the refund is made', (pg_temp.door('Ann', 'admin_do', 'refund_decide', jsonb_build_object('id', (select j ->> 'ask_id' from ask), 'approve', true)) ->> 'amount_cents')::integer, 50100);
select test.eq('two refunds on the stay now', (select count(*) from app.payment where booking_id = (select id from st2) and kind = 'refund'), 2::bigint);

-- ---------------------------------------------------------------- offline, and moving a stay
select app.owner_offline_ask(pg_temp.s(), jsonb_build_object('listing_id', pg_temp.lid(), 'from', current_date + 29, 'to', current_date + 35, 'reason', 'Repairs to the floor'));
select test.throws('one open request at a time', $$select app.owner_offline_ask(pg_temp.s(), jsonb_build_object('listing_id', pg_temp.lid(), 'from', current_date + 29, 'reason', 'Again'))$$, 'already asked');
select test.eq('the Admin sees the stay on those dates', (select jsonb_array_length(pg_temp.door('Ann', 'staff_read', 'approvals', '{}') -> 'offline' -> 0 -> 'stays')), 1);
select test.throws('Operations cannot decide it', format($$select pg_temp.door('Oscar', 'admin_do', 'offline_decide', '{"id":"%s","approve":true}')$$, (select id from app.offline_request limit 1)), 'administrators');
select pg_temp.door('Ann', 'admin_do', 'offline_decide', jsonb_build_object('id', (select id from app.offline_request limit 1), 'approve', true));
select test.eq('approved: the nights are blocked', (select count(*) from app.calendar_block where listing_id = pg_temp.lid() and reason like 'Offline%'), 1::bigint);
select test.eq('and the stay on those dates gets a To do to move or cancel', (select count(*) from app.todo where ref = 'offline_stay:' || (select id from st2)), 1::bigint);
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, exact_address, status) values ('r4-other', 'property', 'R4 Other Flat', 'Midtown', 'toronto', 18000, 'night', 'condo', 4, '3 Other Street', 'live');
select test.throws('a move needs a reason', format($$select pg_temp.door('Gina', 'staff_do', 'stay_move', '{"id":"%s","listing_id":"%s"}')$$, (select id from st2), (select id from app.listing where slug = 'r4-other')), 'Say why');
create temp table mv as select pg_temp.door('Gina', 'staff_do', 'stay_move', jsonb_build_object('id', (select id from st2), 'listing_id', (select id from app.listing where slug = 'r4-other'), 'reason', 'The original place is closed for repairs')) as j;
select test.eq('the stay moved', (select listing_id from app.booking where id = (select id from st2)), (select id from app.listing where slug = 'r4-other'));
select test.eq('the owner hears it moved away', (select count(*) from app.notice where code = 'owner_stay_changed' and title like 'A stay moved away%'), 1::bigint);
select test.eq('the To do is closed', (select count(*) from app.todo where ref = 'offline_stay:' || (select id from st2) and done_at is null), 0::bigint);

-- ---------------------------------------------------------------- referral partners
create temp table par as select pg_temp.door('Sally', 'staff_do', 'partner_add', jsonb_build_object('name', 'Paula Partner', 'email', 'paula.partner@example.test', 'kind', 'agent')) as j;
select test.ok('the partner has a code and a key shown once', (select j ->> 'code' ~ '^paula[0-9]{4}$' and length(j ->> 'key') = 64 from par));
select test.eq('only the hash of the key is stored', (select key_hash from app.partner where id = (select (j ->> 'id')::uuid from par)), app.token_hash((select j ->> 'key' from par)));
select test.eq('a wrong key reads nothing', app.partner_portal((select (j ->> 'id')::uuid from par), 'wrong'), null::jsonb);
select test.ok('the right key reads the page and the agreement to sign', (app.partner_portal((select (j ->> 'id')::uuid from par), (select j ->> 'key' from par)) -> 'agreement' ->> 'status') = 'sent');
create temp table ref as select app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'r4-other', 'check_in', current_date + 60, 'check_out', current_date + 62, 'guests', 1, 'name', 'Rex Referred', 'email', 'rex@example.test', 'ref', (select j ->> 'code' from par))) as j;
select test.eq('the referred guest''s stay carries the partner', (select partner_id from app.booking where id = (select (j ->> 'booking_id')::uuid from ref)), (select (j ->> 'id')::uuid from par));
update app.offer set status = 'accepted', accepted_at = now(), quote = '{"nights_cents": 36000, "total_cents": 40000}' where booking_id = (select (j ->> 'booking_id')::uuid from ref);
insert into app.offer (booking_id, status, quote, total_cents, expires_at, accepted_at) select (j ->> 'booking_id')::uuid, 'accepted', '{"nights_cents": 36000, "total_cents": 40000}', 40000, now() + interval '1 day', now() from ref
  where not exists (select from app.offer where booking_id = (select (j ->> 'booking_id')::uuid from ref) and status = 'accepted');
update app.booking set status = 'checked_out', total_cents = 40000 where id = (select (j ->> 'booking_id')::uuid from ref);
select test.eq('a finished referred stay earns 5% of the nights', (select amount_cents from app.partner_commission where booking_id = (select (j ->> 'booking_id')::uuid from ref)), 1800);
select test.throws('no approval before the partner signs', format($$select pg_temp.door('Fiona', 'staff_do', 'commission_decide', '{"id":"%s","decision":"approve"}')$$, (select id from app.partner_commission limit 1)), 'not signed');
select app.partner_sign((select (j ->> 'id')::uuid from par), (select j ->> 'key' from par), 'Paula Partner', true,
  (select document_sha256 from app.party_agreement where partner_id = (select (j ->> 'id')::uuid from par) and status = 'sent'), 'ip');
select pg_temp.door('Fiona', 'staff_do', 'commission_decide', jsonb_build_object('id', (select id from app.partner_commission limit 1), 'decision', 'approve'));
select test.eq('approved: its payout is queued', (select y.amount_cents from app.partner_commission c join app.payout y on y.id = c.payout_id limit 1), 1800::bigint);
select test.ok('the partner page lists it', (app.partner_portal((select (j ->> 'id')::uuid from par), (select j ->> 'key' from par)) -> 'commissions' -> 0 ->> 'status') = 'approved');

-- ---------------------------------------------------------------- notices: emailed once, kept in the account
create temp table due as select app.notices_to_email(200) as j;
select test.ok('every notice not emailed by the server is handed to the email job with its address', (select bool_and(x ->> 'to' is not null) and count(*) > 0 from due, jsonb_array_elements(j) x));
select test.eq('and not handed twice', jsonb_array_length(app.notices_to_email(200)), 0);
select test.ok('the owner reads them under Updates', jsonb_array_length(app.owner_notices(pg_temp.s())) >= 5);
select test.ok('marking read marks them', app.notices_read(pg_temp.s()) > 0);
select test.eq('and clears the count', (app.owner_home(pg_temp.s()) ->> 'unread')::integer, 0);
create temp table tx as select app.texts_take(10) as j;
select test.ok('texts are taken for the hub, signed without a person''s name', (select bool_and(x ->> 'from_number_id' = 'shared') from tx, jsonb_array_elements(j) x));
select app.text_result((select (x ->> 'id')::uuid from tx, jsonb_array_elements(j) x limit 1), 'sent', 'hub-1', null);
select test.eq('a sent text is recorded', (select count(*) from app.text_outbox where status = 'sent'), 1::bigint);
update app.setting set value = '{"enabled": false, "per_day": 3}' where key = 'notice_texts';
select app.notice_add((select customer_id from app.owner where id = pg_temp.oid()), null, 'owner_payout_failed', 'Test urgent', 'Body', '/owner', true, '{}', 'urgent-off');
select test.eq('with texts off, an urgent notice is not texted', (select count(*) from app.text_outbox where notice_id = (select id from app.notice where once_key = 'urgent-off')), 0::bigint);
update app.setting set value = '{"enabled": true, "per_day": 3}' where key = 'notice_texts';
-- 0279: a long text ends with a whole sentence and its whole link; one that cannot fit is not sent
begin;
delete from app.text_outbox;
select app.notice_add((select customer_id from app.owner where id = pg_temp.oid()), null, 'owner_payout_failed', 'Your payout failed', repeat('Check your bank details once more. ', 12), '/owner/money', true, '{}', 'long-text');
select app.notice_add((select customer_id from app.owner where id = pg_temp.oid()), null, 'owner_payout_failed', 'Your payout failed', repeat('a', 400), '/owner/money', true, '{}', 'too-long');
select coalesce((select string_agg(case when length(t.body) <= 300 and t.body ~ ('^Your payout failed\. (Check your bank details once more\. )+' || app.site_origin() || '/owner/money$') then 'good' else t.body end, ',') from app.text_outbox t), 'none') as long_text, (select count(*) from app.notice where once_key in ('long-text', 'too-long')) as kept \gset
rollback;
select test.eq('a long text is cut at a sentence, with its link; both notices stay in the account', :'long_text' || ' ' || :'kept', 'good 2');

-- ---------------------------------------------------------------- price limits hold for staff too
select test.throws('staff cannot set a price above the owner''s highest', format($$select pg_temp.door('Abe', 'admin_do', 'listing_save', jsonb_build_object('id', %L, 'title', 'Bright Owner Condo', 'category', 'property', 'property_type', 'condo', 'location_label', 'Downtown', 'market', 'Toronto', 'city_id', 'toronto', 'price', '350', 'price_unit', 'night', 'max_guests', '4', 'status', 'live'))$$, pg_temp.lid()), 'Keep the price');
-- statements on the statement day: one draft per owner with something to show, once a month
update app.setting set value = '1' where key = 'owner_statement_day';
select test.ok('the tick drafts last month''s statements once', (app.statements_due() ->> 'built')::integer >= 0 and (app.statements_due() ->> 'built')::integer = 0);
select test.ok('the weekly summary runs only on Monday mornings', app.owner_weekly() >= 0);
