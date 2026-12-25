-- REQ-088 (0071): owner payouts through Airwallex. An Admin verifies the owner's bank account and approves each payout; the
-- job claims it once under a lock with its own request id; a payee with no verified account keeps the manual To do.
select test.suite('payouts airwallex');
select test.mk_staff('pwadmin', 'admin'); select test.mk_staff('pwsales', 'sales');
insert into app.payout (id, party_id, reference, amount_cents, eligible_at) values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000f9', 'PW-1', 25000, now() - interval '1 hour');
select app.payout_bank_submit('00000000-0000-4000-8000-0000000000f9', '{"account_holder":"Pat Lee","institution_no":"004","transit_no":"12345","account_no":"v1.aaa.bbb","account_last4":"4567"}');
set role service_role;
select app.payouts_manual_todos(500);
reset role;
select test.eq('no verified bank: the payout is a hand payment To do', (select count(*) from app.todo where source = 'payout:00000000-0000-4000-8000-0000000000f1'), 1::bigint);
select test.eq('the Admin sees the bank to verify', (app.door(test.id('staff:pwadmin'), 'aal2', 'admin_read', 'payout_approvals') -> 'banks' -> 0 ->> 'last4'), '4567');
select test.throws('sales cannot read the approvals', format($$select app.door(%L, 'aal2', 'admin_read', 'payout_approvals')$$, test.id('staff:pwsales')));
select test.throws('sales cannot verify a bank', format($$select app.door(%L, 'aal2', 'admin_do', 'payout_bank_verify', jsonb_build_object('id', %L))$$, test.id('staff:pwsales'), (select id from app.payout_bank)));
select app.door(test.id('staff:pwadmin'), 'aal2', 'admin_do', 'payout_bank_verify', jsonb_build_object('id', (select id from app.payout_bank)));
select test.eq('the verified bank is no longer waiting', jsonb_array_length(app.door(test.id('staff:pwadmin'), 'aal2', 'admin_read', 'payout_approvals') -> 'banks'), 0);
select test.eq('the payout waits for the Admin, bank verified', (select w ->> 'bank_verified' from jsonb_array_elements(app.door(test.id('staff:pwadmin'), 'aal2', 'admin_read', 'payout_approvals') -> 'waiting') w where w ->> 'reference' = 'PW-1'), 'true');
select test.eq('unapproved it is never claimed', app.payout_awx_claim('00000000-0000-4000-8000-0000000000f1') ->> 'reason', 'Not approved');
select test.throws('sales cannot approve', format($$select app.door(%L, 'aal2', 'admin_do', 'payout_approve', jsonb_build_object('id', %L))$$, test.id('staff:pwsales'), '00000000-0000-4000-8000-0000000000f1'));
select app.door(test.id('staff:pwadmin'), 'aal2', 'admin_do', 'payout_approve', jsonb_build_object('id', '00000000-0000-4000-8000-0000000000f1'));
select test.ok('approved: due', (app.payout_awx_due() -> 'send') ? '00000000-0000-4000-8000-0000000000f1');
select test.eq('claimed once, with its own request id', app.payout_awx_claim('00000000-0000-4000-8000-0000000000f1') ->> 'request_id', 'payout_000000000000400080000000000000f1');
select test.eq('a second run cannot claim it', app.payout_awx_claim('00000000-0000-4000-8000-0000000000f1') ->> 'reason', 'Another run is sending it');
select test.eq('the transfer is recorded as sent', app.payout_awx_result('00000000-0000-4000-8000-0000000000f1', '{"transfer_id":"tr_bk_1","status":"PROCESSING"}'), 'sent');
select test.eq('the owner statement view sees it as not manual', (select (transfer_id like 'manual:%')::text from app.payout where reference = 'PW-1'), 'false');
select app.door(test.id('staff:pwadmin'), 'aal2', 'admin_do', 'payout_switch', '{"on": false}');
select test.eq('switched off', (app.door(test.id('staff:pwadmin'), 'aal2', 'admin_read', 'payout_approvals') ->> 'on'), 'false');
select app.door(test.id('staff:pwadmin'), 'aal2', 'admin_do', 'payout_switch', '{"on": true}');
set role anon;
select test.throws('a browser role cannot save a bank account', $$select app.owner_bank_save('x', '{}')$$, 'permission denied');
reset role;
