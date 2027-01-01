-- The second round of shared changes (0124, REQ-112, REQ-103): an email to a lead goes out once and is kept on the lead, one
-- person's alerts share a mark, the lookup carries an owner's company, payouts fit the wallet and never go twice, a card
-- payment that cannot open is told, and a new academy section locks nobody who had finished.
select test.suite('lead email and alert person');
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-0000001e0001', 'le-rep@example.test', 'Lea Rep', 'sales');
insert into app.lead (id, name, email, visitor, owner_id) values ('00000000-0000-4000-8000-0000001e0011', 'Ann', 'le-ann@example.test', 'br-le-0001', null), ('00000000-0000-4000-8000-0000001e0012', 'Ann', 'le-ann@example.test', null, null);
create function pg_temp.send(p_body text) returns text language plpgsql as $$
begin return app.door('00000000-0000-4000-8000-0000001e0001', 'aal2', 'staff_do', 'lead_email', jsonb_build_object('id', '00000000-0000-4000-8000-0000001e0011', 'subject', 'Your question', 'body', p_body, 'html', '<p>Hello</p>', 'text', p_body)) ->> 'ok'; exception when others then return sqlerrm; end $$;
select test.eq('the email goes out', pg_temp.send(E'Hello,\n\nYes.'), 'true');
select test.eq('Send tapped twice is one email', pg_temp.send(E'Hello,\n\nYes.') || (select count(*) from app.notification_outbox where to_address = 'le-ann@example.test'), 'true1');
select test.eq('it waits in the outbox as a transactional reply', (select status || '|' || category || '|' || subject from app.notification_outbox where to_address = 'le-ann@example.test'), 'queued|transactional|Your question');
select test.eq('the lead keeps it and is contacted', (select l.status || '|' || (select string_agg(n.body, '') from app.lead_note n where n.lead_id = l.id and n.body like 'Emailed%') from app.lead l where l.id = '00000000-0000-4000-8000-0000001e0011'), E'contacted|Emailed: Your question\n\nHello,\n\nYes.');
-- somebody who called leaves a phone number only: staff add the address they said, once
insert into app.lead (id, name, phone) values ('00000000-0000-4000-8000-0000001e0013', 'Bo', '+14165550113');
create function pg_temp.addr(p_email text, p_id text default '00000000-0000-4000-8000-0000001e0013') returns text language plpgsql as $$
begin return coalesce(app.door('00000000-0000-4000-8000-0000001e0001', 'aal2', 'staff_do', 'lead_email_add', jsonb_build_object('id', p_id, 'email', p_email)) ->> 'again', 'saved'); exception when others then return sqlerrm; end $$;
select test.eq('an address with a mistake is refused', pg_temp.addr('bo@example'), 'That email address does not look right. Check it and type it again.');
select test.eq('the address they said is saved', pg_temp.addr(' Bo@Example.test '), 'saved');
select test.eq('Save tapped twice is one change', pg_temp.addr('bo@example.test'), 'true');
select test.eq('the lead has it, with one note of who added it', (select l.email || '|' || (select count(*) from app.lead_note n where n.lead_id = l.id and n.body like 'Added the email address%') from app.lead l where l.id = '00000000-0000-4000-8000-0000001e0013'), 'bo@example.test|1');
select test.eq('an address that is there never changes', pg_temp.addr('other@example.test'), 'This lead has an email address already. Load the page again.');
select test.eq('an empty message is refused', pg_temp.send(' '), 'Write a message of 2 to 20,000 characters.');
select test.eq('two records of one person share a mark', app.alert_who('/staff/leads/00000000-0000-4000-8000-0000001e0011') && app.alert_who('/staff/leads/00000000-0000-4000-8000-0000001e0012'), true);
select test.eq('a list page is about nobody', app.alert_who('/staff/leads') is null, true);
insert into app.alert (staff_id, code, tier, title, body, url, grp) values ('00000000-0000-4000-8000-0000001e0001', 'lead_new', 'normal', 'Test', null, '/staff/leads/00000000-0000-4000-8000-0000001e0011', 'leads');
select test.eq('the alerts read carries the marks', (select jsonb_array_length(x -> 'who') from (select app.door('00000000-0000-4000-8000-0000001e0001', 'aal2', 'staff_read', 'alerts', '{}') as v) q, jsonb_array_elements(v) x), 2);
delete from app.alert where staff_id = '00000000-0000-4000-8000-0000001e0001';
delete from app.notification_outbox where to_address = 'le-ann@example.test';
delete from app.lead where id in ('00000000-0000-4000-8000-0000001e0011', '00000000-0000-4000-8000-0000001e0012', '00000000-0000-4000-8000-0000001e0013');
update app.staff set active = false where id = '00000000-0000-4000-8000-0000001e0001';

select test.suite('the caller''s company');
insert into app.customer (id, email, name, kind) values ('00000000-0000-4000-8000-0000001e0021', 'co-owner@example.test', 'Olga Owner', 'owner'), ('00000000-0000-4000-8000-0000001e0022', 'co-guest@example.test', 'Gus Guest', 'guest');
insert into app.owner (customer_id, company) values ('00000000-0000-4000-8000-0000001e0021', ' Example Stays Ltd. ');
select test.eq('the lookup names an owner''s company', app.api_customer_lookup('{"email": "co-owner@example.test"}') ->> 'company', 'Example Stays Ltd.');
select test.eq('a guest has none', app.api_customer_lookup('{"email": "co-guest@example.test"}') ->> 'company', null::text);
delete from app.owner where customer_id = '00000000-0000-4000-8000-0000001e0021';
delete from app.customer where id in ('00000000-0000-4000-8000-0000001e0021', '00000000-0000-4000-8000-0000001e0022');

select test.suite('payouts proven');
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-00000000e101', 'pp-admin@example.test', 'Pay Admin', 'admin');
insert into app.customer (id, email, name) values ('00000000-0000-4000-8000-0000000003c2', 'pp-guest@example.test', 'Pay Guest');
insert into app.booking (id, number, listing_id, customer_id, status, check_in, check_out) values ('00000000-0000-4000-8000-0000000003c1', 'J-7', (select id from app.listing order by created_at limit 1), '00000000-0000-4000-8000-0000000003c2', 'accepted', '2027-03-02', '2027-03-04');
update app.payout_switch set on_ = true where one;
select app.payout_bank_submit('00000000-0000-4000-8000-0000000003a9', '{"account_holder":"Lee Park","institution_no":"002","transit_no":"11111","account_no":"enc:1111111","account_last4":"1111"}');
select app.payout_bank_verify('00000000-0000-4000-8000-00000000e101', (select id from app.payout_bank where party_id = '00000000-0000-4000-8000-0000000003a9' and is_current));
insert into app.payout (id, party_id, reference, amount_cents, eligible_at) values
  ('00000000-0000-4000-8000-0000000003a1', '00000000-0000-4000-8000-0000000003a9', 'FIT-1', 1300000, now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000003a2', '00000000-0000-4000-8000-0000000003a9', 'FIT-2', 36600, now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000003a3', '00000000-0000-4000-8000-0000000003a9', 'FIT-3', 20000, now() - interval '1 hour');
update app.payout set approved_by = '00000000-0000-4000-8000-00000000e101', approved_at = now(), bank_id = app.payout_bank_of(party_id) where party_id = '00000000-0000-4000-8000-0000000003a9' and reference like 'FIT-%';
create temp table fit (k text, v jsonb); grant all on fit to service_role;
set role service_role;
insert into fit values ('short', app.payout_awx_fit('{"available_cents":40000,"ids":["00000000-0000-4000-8000-0000000003a1","00000000-0000-4000-8000-0000000003a2","00000000-0000-4000-8000-0000000003a3"]}'));
insert into fit values ('again', app.payout_awx_fit('{"available_cents":3400,"ids":["00000000-0000-4000-8000-0000000003a1","00000000-0000-4000-8000-0000000003a3"]}'));
reset role;
select test.eq('only what fits goes, in order', (select v -> 'send' from fit where k = 'short'), '["00000000-0000-4000-8000-0000000003a2"]'::jsonb);
select test.eq('the rest waits', (select v ->> 'waiting_cents' from fit where k = 'short'), '1320000');
select test.eq('one To do, with the amount still missing', (select string_agg(title, '|') from app.todo where source = 'payout_wallet' and done_at is null),
  'Add $13,166.00 CAD to the Airwallex wallet: 2 approved payouts wait. Then they go by themselves.');
update app.payout set request_id = 'tried_before' where id = '00000000-0000-4000-8000-0000000003a3';
select test.eq('one that may already be at Airwallex always goes on', app.payout_awx_fit('{"available_cents":0,"ids":["00000000-0000-4000-8000-0000000003a3"]}') ->> 'waiting', '0');
select test.ok('nothing waits: the wallet To do is over', not exists (select 1 from app.todo where source = 'payout_wallet' and done_at is null));
select app.payout_awx_fit('{"available_cents":0,"ids":["00000000-0000-4000-8000-0000000003a1"]}');
select test.eq('at most one new wallet To do a day', (select count(*)::int from app.todo where source = 'payout_wallet'), 1);
select app.payout_awx_fit('{"ids":[]}');
select test.throws('no wallet amount sends nothing', $$select app.payout_awx_fit('{"ids":["00000000-0000-4000-8000-0000000003a1"]}')$$, 'No wallet amount');

insert into app.payout (id, party_id, reference, amount_cents, eligible_at) values ('00000000-0000-4000-8000-0000000003a5', '00000000-0000-4000-8000-0000000003a9', 'FIT-5', 500, now() - interval '1 hour');
-- held before anyone approved it, then released: asked again
select app.payouts_manual_todos();
select app.payout_hold('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a5', true, 'check');
select test.ok('held: no To do asks for an approval', not exists (select 1 from app.todo where source = 'payout_approve:00000000-0000-4000-8000-0000000003a5' and done_at is null));
select app.payout_hold('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a5', false);
select app.payouts_manual_todos();
select test.eq('released: it asks for an approval again', (select count(*)::int from app.todo where source = 'payout_approve:00000000-0000-4000-8000-0000000003a5' and done_at is null), 1);
select app.payout_approve('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a5');

-- a payout whose payment did not go through
insert into app.payment (id, booking_id, kind, amount_cents, status) values ('00000000-0000-4000-8000-0000000003b1', '00000000-0000-4000-8000-0000000003c1', 'stay', 500, 'failed');
insert into app.payout (id, party_id, reference, amount_cents, eligible_at, source_payment) values ('00000000-0000-4000-8000-0000000003a4', '00000000-0000-4000-8000-0000000003a9', 'FIT-4', 500, now() - interval '1 hour', '00000000-0000-4000-8000-0000000003b1');
select app.payout_approve('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a4');
select app.payout_awx_claim('00000000-0000-4000-8000-0000000003a4');
select test.ok('a payment that did not go through stops the send', app.payout_awx_claim('00000000-0000-4000-8000-0000000003a4') ->> 'reason' like 'The payment behind it%');
select test.eq('and tells the Admins once', (select count(*)::int from app.todo where source = 'payout_failed:00000000-0000-4000-8000-0000000003a4:payment' and done_at is null), 1);
select test.eq('a payout the claim refuses reserves no money: the next one still goes', app.payout_awx_fit('{"available_cents":500,"ids":["00000000-0000-4000-8000-0000000003a4","00000000-0000-4000-8000-0000000003a5"]}') ->> 'waiting', '0');
update app.payout set status = 'canceled' where id = '00000000-0000-4000-8000-0000000003a4';
select test.ok('canceled: its To do closes', not exists (select 1 from app.todo where source like 'payout_failed:00000000-0000-4000-8000-0000000003a4:%' and done_at is null));

-- refused, fixed, sent: the To do stays until Airwallex says PAID
select app.payout_approve('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a2');
select app.payout_awx_claim('00000000-0000-4000-8000-0000000003a2');
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a2', '{"error":"This field is required (field: beneficiary.address.country_code)","final":true}');
select test.ok('a refusal is told with the field Airwallex names', exists (select 1 from app.todo where source like 'payout_failed:00000000-0000-4000-8000-0000000003a2:%' and title like '%country_code%' and done_at is null));
update app.payout set status = 'sent', transfer_id = 'tr_proven_2', sent_at = now() where id = '00000000-0000-4000-8000-0000000003a2';
select test.ok('sent is not paid: the To do stays', exists (select 1 from app.todo where source like 'payout_failed:00000000-0000-4000-8000-0000000003a2:%' and done_at is null));
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a2', '{"status":"PAID"}');
select test.ok('paid: the To do closes', not exists (select 1 from app.todo where source like 'payout_failed:00000000-0000-4000-8000-0000000003a2:%' and done_at is null));
-- tried, the answer lost, held, released: Airwallex is asked first
select test.eq('a first try looks nothing up', app.payout_awx_claim('00000000-0000-4000-8000-0000000003a5') ->> 'recover', 'false');
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a5', '{"error":"fetch failed","final":false}');
select app.payout_hold('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a5', true, 'check');
select app.payout_hold('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a5', false);
select app.payout_approve('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a5');
update app.payout set eligible_at = now() - interval '1 minute' where id = '00000000-0000-4000-8000-0000000003a5';
select test.eq('after a release the tried payout is looked up', app.payout_awx_claim('00000000-0000-4000-8000-0000000003a5') ->> 'recover', 'true');
-- the transfer failed at Airwallex: the next one has its own request id
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a5', '{"transfer_id":"tr_proven_5","status":"PROCESSING"}');
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a5', '{"status":"FAILED"}');
select app.payout_hold('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a5', false);
select app.payout_approve('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a5');
create temp table again as select app.payout_awx_claim('00000000-0000-4000-8000-0000000003a5') v;
select test.ok('a failed transfer is sent again under a new request id', (select v ->> 'request_id' = 'payout_000000000000400080000000000003a5_1' and v ->> 'recover' = 'false' from again));
-- the answer is lost and the switch goes off: never asked for by hand, told once
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a5', '{"error":"fetch failed","final":false}');
update app.payout set eligible_at = now() - interval '1 minute' where id = '00000000-0000-4000-8000-0000000003a5';
update app.todo set done_at = now() - interval '2 days' where source like 'payout_failed:%';
create function pg_temp.open_todos() returns text language sql as $$ select coalesce(string_agg(split_part(source, ':', 1) || ':' || split_part(source, ':', 3), ',' order by source), '') from app.todo where source like '%:00000000-0000-4000-8000-0000000003a5%' and done_at is null $$;
select app.payout_switch_set('00000000-0000-4000-8000-00000000e101', false);
select app.payouts_manual_todos(); select app.payouts_manual_todos();
select test.eq('a tried payout with the switch off: one To do, never pay by hand', pg_temp.open_todos(), 'payout_failed:unsure');
select app.payout_switch_set('00000000-0000-4000-8000-00000000e101', true);
-- a run that died on the last try
update app.todo set done_at = now() - interval '2 days' where source like 'payout_failed:%';
update app.payout set status = 'sending', attempts = 5, claimed_at = now() - interval '2 hours' where id = '00000000-0000-4000-8000-0000000003a5';
select app.payouts_manual_todos(); select app.payouts_manual_todos();
select test.eq('a run that died on its last try fails and is told once, with no approval To do', (select status from app.payout where id = '00000000-0000-4000-8000-0000000003a5') || ' ' || pg_temp.open_todos(), 'failed payout_failed:unsure');
-- sent, and never paid
update app.todo set done_at = now() - interval '2 days' where source like 'payout_failed:%';
update app.payout set status = 'sent', transfer_id = 'tr_proven_6', sent_at = now() - interval '1 day', awx_status = 'APPROVAL_REJECTED' where id = '00000000-0000-4000-8000-0000000003a5';
select app.payouts_manual_todos();
select test.eq('a transfer Airwallex did not approve is told', pg_temp.open_todos(), 'payout_failed:unpaid');
update app.payout set awx_status = 'PROCESSING', checked_at = null, sent_at = now() - interval '11 days' where id = '00000000-0000-4000-8000-0000000003a5';
select test.ok('an unpaid one is still looked up after ten days', app.payout_awx_due() -> 'check' @> '[{"transfer_id":"tr_proven_6"}]');
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a5', '{"status":"PAID"}');
select test.eq('paid: nothing is open', pg_temp.open_todos(), '');

-- one payout, one way out: tried or approved for Airwallex, it is never recorded as paid by hand
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-00000000e102', 'pp-fin@example.test', 'Pay Finance', 'finance');
create function pg_temp.pd(p_who text, p_call text, p_name text, p jsonb) returns text language plpgsql as $$
begin return coalesce(app.door(('00000000-0000-4000-8000-00000000' || p_who)::uuid, 'aal2', p_call, p_name, p) ->> 'id', 'ok'); exception when others then return sqlerrm; end $$;
create function pg_temp.row6() returns jsonb language sql as $$ select x from jsonb_array_elements(app.door('00000000-0000-4000-8000-00000000e102', 'aal2', 'staff_read', 'payouts', '{}')) x where x ->> 'reference' = 'FIT-6' $$;
create function pg_temp.st6() returns text language sql as $$ select concat_ws(' ', status, coalesce(transfer_id, '-'), coalesce(request_id, '-'), coalesce(approved_at::text, '-')) from app.payout where reference = 'FIT-6' $$;
\set p6 '{"id": "00000000-0000-4000-8000-0000000003a6", "reference": "TRF-6"}'
\set p6c '{"id": "00000000-0000-4000-8000-0000000003a6", "checked": "true"}'
insert into app.payout (id, party_id, reference, amount_cents, eligible_at) values ('00000000-0000-4000-8000-0000000003a6', '00000000-0000-4000-8000-0000000003a9', 'FIT-6', 700, now() - interval '1 hour');
select app.todo_open('payout', 'Pay Lee', 'By hand', 'finance', '/staff/payouts', 'payout_manual:00000000-0000-4000-8000-0000000003a6', 2, current_date);
select app.payout_approve('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a6');
select test.ok('approved for Airwallex: no To do asks Finance to pay it by hand', not exists (select 1 from app.todo where ref = 'payout_manual:00000000-0000-4000-8000-0000000003a6' and done_at is null));
select test.eq('approved, with sending on: not recorded as paid', pg_temp.pd('e102', 'staff_do', 'payout_manual', :'p6'), 'This payout is approved and goes out through Airwallex. To pay it by hand, hold it first.');
select test.eq('not tried: nothing to take off Airwallex', pg_temp.pd('e101', 'admin_do', 'payout_awx_release', :'p6c'), 'This payout cannot be taken off Airwallex.');
select app.payout_awx_claim('00000000-0000-4000-8000-0000000003a6');
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a6', '{"error":"timeout","final":false}');
select app.payout_hold('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a6', true, 'check');
select test.eq('tried and the answer lost: not recorded as paid', left(pg_temp.pd('e102', 'staff_do', 'payout_manual', :'p6'), 79), 'Airwallex may already hold this payout, so it is not paid by hand. Send it agai');
select test.eq('the page knows it was tried, and the request id to look for', pg_temp.row6() @> '{"tried": true, "stopped": false, "awx_ref": "payout_000000000000400080000000000003a6"}', true);
select app.payout_hold('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a6', false);
update app.payout set eligible_at = now() - interval '1 minute' where reference = 'FIT-6';
insert into app.customer (id, email, name, kind) values ('00000000-0000-4000-8000-0000000003c3', 'pp-owner@example.test', 'Pay Owner', 'owner');
insert into app.owner (id, customer_id) values ('00000000-0000-4000-8000-0000000003a9', '00000000-0000-4000-8000-0000000003c3');
update app.payout_switch set on_ = false where one;
select app.payouts_waiting();
select test.ok('the daily job does not ask Finance to pay a tried one by hand', not exists (select 1 from app.todo where ref = 'payout_manual:00000000-0000-4000-8000-0000000003a6' and done_at is null));
update app.payout_switch set on_ = true where one;
select app.connect_account_sync('{"account_id": "acct_pp_6", "party_id": "00000000-0000-4000-8000-0000000003a9", "payouts_enabled": true, "details_submitted": true}');
select test.eq('nor does the other payout account send it', (select count(*) from jsonb_array_elements(app.payout_claim(200)) x where x ->> 'reference' = 'FIT-6'), 0::bigint);
delete from app.connect_account where account_id = 'acct_pp_6';
insert into app.owner_statement (id, owner_id, period, status, payout_id) values ('00000000-0000-4000-8000-0000000003c5', '00000000-0000-4000-8000-0000000003a9', '2020-01-01', 'sent', '00000000-0000-4000-8000-0000000003a6');
select test.eq('its statement is not voided under it', left(pg_temp.pd('e102', 'staff_do', 'statement_void', '{"id": "00000000-0000-4000-8000-0000000003c5", "reason": "Wrong stay"}'), 38), 'Airwallex may already hold its payout.');
select test.eq('Finance does not take it off Airwallex', pg_temp.pd('e102', 'admin_do', 'payout_awx_release', :'p6c') <> 'ok' and pg_temp.st6() like 'pending - payout_%', true);
select test.eq('an Admin is asked to look first', pg_temp.pd('e101', 'admin_do', 'payout_awx_release', :'p6'), 'Check in Airwallex that no transfer has the request id payout_000000000000400080000000000003a6 first, then tick the box.');
select test.eq('then takes it off', pg_temp.pd('e101', 'admin_do', 'payout_awx_release', :'p6c'), '00000000-0000-4000-8000-0000000003a6');
select test.eq('it waits as a new one does', pg_temp.st6(), 'pending - - -');
select test.eq('it is in the audit log', (select count(*) from app.audit_log where action = 'payout.airwallex_release' and subject = '00000000-0000-4000-8000-0000000003a6' and detail ->> 'request_id' = 'payout_000000000000400080000000000003a6'), 1::bigint);
select app.payout_approve('00000000-0000-4000-8000-00000000e101', '00000000-0000-4000-8000-0000000003a6');
select test.eq('sent again: a new request id', app.payout_awx_claim('00000000-0000-4000-8000-0000000003a6') ->> 'request_id', 'payout_000000000000400080000000000003a6_1');
-- the transfer was not approved in Airwallex
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a6', '{"transfer_id":"tr_proven_7","status":"PROCESSING"}');
select test.eq('a transfer on its way stays', pg_temp.pd('e101', 'admin_do', 'payout_awx_release', :'p6c'), 'This payout cannot be taken off Airwallex.');
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a6', '{"status":"APPROVAL_BLOCKED"}');
select app.payout_awx_watch();
select test.ok('the To do names the button the page has', (select title like '%was not approved in Airwallex%presses Take it off Airwallex on Payouts.' from app.todo where source = 'payout_failed:00000000-0000-4000-8000-0000000003a6:unpaid' and done_at is null));
select test.eq('and the page offers it with the transfer', pg_temp.row6() @> '{"tried": false, "stopped": true, "awx_ref": "tr_proven_7"}', true);
select test.eq('it is cancelled in Airwallex first', pg_temp.pd('e101', 'admin_do', 'payout_awx_release', :'p6'), 'Cancel the transfer tr_proven_7 in Airwallex first, then tick the box.');
select test.eq('then taken off', pg_temp.pd('e101', 'admin_do', 'payout_awx_release', :'p6c'), '00000000-0000-4000-8000-0000000003a6');
select test.ok('and its To do closes', not exists (select 1 from app.todo where source like 'payout_failed:00000000-0000-4000-8000-0000000003a6:%' and done_at is null));
select test.eq('now it can be paid by hand', pg_temp.pd('e102', 'staff_do', 'payout_manual', :'p6') || ' ' || split_part(pg_temp.st6(), ':', 1), '00000000-0000-4000-8000-0000000003a6 sent manual');
select test.ok('no To do names a button the pages do not have', not exists (select 1 from app.todo where source like 'payout_failed:%' and (title ilike '%release%' or title ilike '%or cancel it on%')));
begin;
set local session_replication_role = replica;   -- a statement is never deleted outside a test
delete from app.owner_statement where id = '00000000-0000-4000-8000-0000000003c5';
commit;
delete from app.owner where id = '00000000-0000-4000-8000-0000000003a9';
delete from app.todo where ref like 'payout_manual:00000000-0000-4000-8000-0000000003a%' or ref like 'payout_failed:00000000-0000-4000-8000-0000000003a%';
delete from app.notice where customer_id = '00000000-0000-4000-8000-0000000003c3';
delete from app.customer where id = '00000000-0000-4000-8000-0000000003c3';
update app.staff set active = false where email = 'pp-fin@example.test';
delete from app.payout where party_id = '00000000-0000-4000-8000-0000000003a9';
delete from app.todo where source = 'payout_wallet' or source like 'payout_failed:%';
delete from app.payout_bank where party_id = '00000000-0000-4000-8000-0000000003a9';

select test.suite('card refused');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000c0001', 'cr-owner@example.test', 'Owner', 'admin', true, true), ('00000000-0000-4000-8000-0000000c0002', 'cr-fin@example.test', 'Fin', 'finance', false, true),
  ('00000000-0000-4000-8000-0000000c0003', 'cr-sales@example.test', 'Sales', 'sales', false, true), ('00000000-0000-4000-8000-0000000c0004', 'cr-gone@example.test', 'Gone', 'admin', false, false);
create temp table t0 as select '2026-03-02T10:00:00Z'::timestamptz as at;
grant select on t0 to service_role;
set role service_role;
create temp table cr as select app.card_payment_refused('{"key": "J-7", "reference": "J-7", "what": "Job J-7", "reason": "400 resource_not_found: no such customer", "url": "/staff/jobs/7"}', (select at from t0)) as v;
select test.eq('the first refusal alerts', (select v ->> 'alerted' from cr), 'true');
select test.eq('the email words carry the reference', (select v ->> 'title' from cr), 'J-7: the customer cannot pay by card');
select test.ok('the email goes to active Admins only', (select v -> 'to' ? 'cr-owner@example.test' and not v -> 'to' ? 'cr-fin@example.test' and not v -> 'to' ? 'cr-gone@example.test' from cr));
select test.eq('a second try inside 30 minutes is quiet', app.card_payment_refused('{"key": "J-7", "reference": "J-7", "reason": "again"}', (select at + interval '29 minutes' from t0)) ->> 'alerted', 'false');
select test.eq('another reference is not held back', app.card_payment_refused('{"key": "J-8", "reference": "J-8", "reason": "x", "url": "https://evil.example.test"}', (select at from t0)) ->> 'url', '/staff');
reset role;
select test.eq('an urgent alert to the owner and Finance, none to Sales or a person who left',
  (select string_agg(s.name, ',' order by s.name) from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'card_payment_refused' and a.title like 'J-7:%' and a.tier = 'urgent' and s.email like 'cr-%'), 'Fin,Owner');
select test.ok('the alert says why', (select bool_and(body like '%resource_not_found%') from app.alert where code = 'card_payment_refused' and title like 'J-7:%'));
select test.eq('one urgent To do', (select count(*)::int || ':' || min(priority) from app.todo where source = 'card_refused:J-7' and done_at is null), '1:1');
set role service_role;
select test.eq('after 30 minutes it alerts again', app.card_payment_refused('{"key": "J-7", "reference": "J-7", "reason": "still"}', (select at + interval '31 minutes' from t0)) ->> 'alerted', 'true');
reset role;
select test.eq('the open To do is not doubled', (select count(*)::int from app.todo where source = 'card_refused:J-7' and done_at is null), 1);
insert into app.payment (id, booking_id, kind, amount_cents) values ('00000000-0000-4000-8000-0000000003b2', '00000000-0000-4000-8000-0000000003c1', 'stay', 5000);
create function pg_temp.open_card(p text) returns integer language sql as $$ select count(*)::int from app.todo where source = 'card_refused:' || p and done_at is null $$;
select test.eq('a payment that is only asked closes nothing', pg_temp.open_card('J-7'), 1);
insert into app.payment (booking_id, kind, amount_cents, status) values ('00000000-0000-4000-8000-0000000003c1', 'refund', 100, 'succeeded');
select test.eq('a refund closes nothing', pg_temp.open_card('J-7'), 1);
select app.card_payment_refused('{"key": "00000000-0000-4000-8000-0000000003c2", "what": "A customer", "reason": "x"}');
update app.payment set status = 'succeeded' where id = '00000000-0000-4000-8000-0000000003b2';
select test.eq('the paid stay closes its To do and the guest''s', pg_temp.open_card('J-7') + pg_temp.open_card('00000000-0000-4000-8000-0000000003c2'), 0);
select app.card_payment_refused('{"key": "J-7", "reference": "J-7", "reason": "the balance"}');
update app.payment set status = 'succeeded' where id = '00000000-0000-4000-8000-0000000003b2';
select test.eq('an earlier payment recorded again does not close a later refusal', pg_temp.open_card('J-7'), 1);
update app.booking set status = 'cancelled' where id = '00000000-0000-4000-8000-0000000003c1';
select test.eq('the stay ended: the To do closes', pg_temp.open_card('J-7'), 0);
select test.eq('another reference stays open', (select count(*)::int from app.todo where source = 'card_refused:J-8' and done_at is null), 1);
set role anon;
select test.throws('a visitor cannot raise the alert', $$select app.card_payment_refused('{"key": "x"}')$$, 'permission denied');
reset role;
delete from app.payment where booking_id = '00000000-0000-4000-8000-0000000003c1';
delete from app.alert where code = 'card_payment_refused';
delete from app.todo where source like 'card_refused:%';
delete from app.staff where email like 'cr-%';
delete from app.booking where id = '00000000-0000-4000-8000-0000000003c1';
delete from app.customer where id = '00000000-0000-4000-8000-0000000003c2';
update app.staff set active = false where email = 'pp-admin@example.test';

select test.suite('learn new section');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000034a1', 'done@example.test', 'Done Person', 'ns_sales', false, true),
  ('00000000-0000-4000-8000-0000000034a2', 'half@example.test', 'Half Person', 'ns_sales', false, true),
  ('00000000-0000-4000-8000-0000000034a3', 'none@example.test', 'No Path', 'ns_crew', false, true);
create function pg_temp.seed(p_sales jsonb, p_crew jsonb) returns jsonb language sql as $$
  select app.learn_seed(jsonb_build_object('academy', jsonb_build_object(
    'paths', jsonb_build_array(jsonb_build_object('code', 'ns_sales', 'title', 'Sales', 'roles', '["ns_sales"]'::jsonb, 'sections', p_sales))
      || case when p_crew is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('code', 'ns_crew', 'title', 'Crew', 'roles', '["ns_crew"]'::jsonb, 'sections', p_crew)) end,
    'sections', (select jsonb_agg(jsonb_build_object('slug', s, 'title', s, 'lessons', '[]'::jsonb, 'questions',
      (select jsonb_agg(jsonb_build_object('prompt', 'Question ' || i, 'options', '["Right", "Wrong"]'::jsonb, 'answer', 0)) from generate_series(1, 5) i))) from unnest(array['ns-one', 'ns-two', 'ns-new', 'ns-late']) s)))) $$;
create function pg_temp.blocked(p text) returns text language sql as $$ select app.learn_gate(('00000000-0000-4000-8000-0000000034' || p)::uuid) ->> 'blocked' $$;
create function pg_temp.pass(p text, p_slug text) returns text language sql as $$ select app.learn_attempt(('00000000-0000-4000-8000-0000000034' || p)::uuid, p_slug, '{"answers": [0, 0, 0, 0, 0]}') ->> 'passed' $$;
select pg_temp.seed('["ns-one", "ns-two"]', null);
update app.learn_setting set gate = true;
select pg_temp.pass('a1', 'ns-one'), pg_temp.pass('a1', 'ns-two'), pg_temp.pass('a2', 'ns-one');
select test.eq('before: finished is open, half is held', pg_temp.blocked('a1') || ' ' || pg_temp.blocked('a2'), 'false true');
select pg_temp.seed('["ns-one", "ns-new", "ns-two"]', '["ns-one"]');
select test.eq('a new section keeps the finished person open', pg_temp.blocked('a1'), 'false');
select test.eq('the person who had not finished must pass it', pg_temp.pass('a2', 'ns-new') || ' ' || pg_temp.blocked('a2'), 'true true');
select test.eq('a role whose first path is new must take it', pg_temp.blocked('a3'), 'true');
select test.eq('the new section is there to take', (select s ->> 'status' from jsonb_array_elements(app.learn_home('00000000-0000-4000-8000-0000000034a1') #> '{paths,0,sections}') s where s ->> 'slug' = 'ns-new'), 'open');
select pg_temp.seed('["ns-one", "ns-new", "ns-two", "ns-late"]', '["ns-one"]');
select test.eq('and a second one later keeps them open too', pg_temp.blocked('a1'), 'false');
select test.eq('only what was new is excused', (select count(*) from app.academy_excused), 2::bigint);
update app.staff set role = 'ns_crew' where id = '00000000-0000-4000-8000-0000000034a1';
delete from app.academy_attempt where staff_id = '00000000-0000-4000-8000-0000000034a1' and section_id = (select id from app.academy_section where slug = 'ns-one');
select test.eq('another role is asked for its own sections', pg_temp.blocked('a1'), 'true');
update app.learn_setting set gate = false;
select test.eq('the server role reads it, nobody writes it', concat_ws(' ', has_table_privilege('service_role', 'app.academy_excused', 'select'), has_table_privilege('service_role', 'app.academy_excused', 'insert'), has_table_privilege('anon', 'app.academy_excused', 'select')), 't f f');
update app.staff set active = false where id::text like '00000000-0000-4000-8000-0000000034a%';
