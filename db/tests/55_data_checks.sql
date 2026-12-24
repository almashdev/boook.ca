-- REQ-029: data checks (0088, kit data-checks). Each check shows for a test owner or guest, a warning can be put off or
-- confirmed with a reason, a blocking one cannot, staff remind once a day, the owner sees the pop-up in their account.
select test.suite('data checks');
select test.mk_staff('DcSales', 'sales'), test.mk_staff('DcCrew', 'crew');
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin
  insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day');
  return v;
end $$;
create function pg_temp.keys(p jsonb) returns text language sql as $$ select coalesce(string_agg(x ->> 'key', ',' order by x ->> 'key'), '') from jsonb_array_elements(p) x $$;

insert into app.customer (id, kind, name, email, phone) values
  (test.id('cust:dco'), 'owner', 'Odessa', 'dc-owner@example.test', '+447700900123'),
  (test.id('cust:dcg'), 'guest', 'Gus', 'dc-guest@example.test', null),
  (test.id('cust:dcok'), 'owner', 'Fine Owner', 'dc-fine@example.test', '+14165550142');
insert into app.owner (id, customer_id, company) values (test.id('owner:dc'), test.id('cust:dco'), 'Maple Homes Inc'), (test.id('owner:dcok'), test.id('cust:dcok'), null);
insert into app.listing (id, slug, category, property_type, status, review, title, location_label, price_cents, price_unit, owner_id, market, exact_address) values
  (test.id('listing:dc'), 'dc-owner-house', 'property', 'house', 'live', 'approved', 'Birch house', 'Riverdale', 20000, 'night', test.id('owner:dc'), 'Toronto', '12 Example Road, Vancouver BC V5K 0A1');
insert into app.payout_bank (party_id, account_holder, institution_no, transit_no, account_no, account_last4) values (test.id('owner:dcok'), 'Someone Else', '001', '12345', 'enc', '1234');
insert into app.booking (id, listing_id, customer_id, status, check_in, check_out) values
  (test.id('book:dc'), test.id('listing:dc'), test.id('cust:dcg'), 'confirmed', current_date + 5, current_date + 8);
insert into app.signature (booking_id, template_version, document, document_sha256, signer_name) values (test.id('book:dc'), '2026-11', 'doc', 'sha', 'Rita Other');

-- every check shows for its test person
select test.eq('every registry row has its function', (select count(*)::int from app.data_check_unwired()), 0);
select test.eq('the owner: agreement, payout, phone, name and region', pg_temp.keys(app.data_issues_of('owner', test.id('owner:dc'))), 'owner_agreement,owner_name,owner_payout,owner_phone,owner_property_region');
select test.eq('the payout name check: an account in someone else''s name', pg_temp.keys(app.data_issues_of('owner', test.id('owner:dcok'))), 'owner_payout_name');
select test.eq('the guest: phone, name and the signer', pg_temp.keys(app.data_issues_of('guest', test.id('cust:dcg'))), 'guest_name,guest_phone,guest_signer');
select test.ok('the message names the place and the fix', (select x ->> 'message' like '%BC, not Ontario%' and x ->> 'fix' <> '' from jsonb_array_elements(app.data_issues_of('owner', test.id('owner:dc'))) x where x ->> 'key' = 'owner_property_region'));

-- staff read them on the owner page, the stay request page and the list
select test.eq('the owner page carries the pop-up', jsonb_array_length(app.door(test.id('staff:DcSales'), 'aal2', 'staff_read', 'owner', jsonb_build_object('id', test.id('owner:dc'))) -> 'data_checks'), 5);
select test.eq('the stay request page carries the guest''s', jsonb_array_length(app.door(test.id('staff:DcSales'), 'aal2', 'staff_read', 'request', jsonb_build_object('id', test.id('book:dc'))) -> 'data_checks'), 3);
select test.ok('the list has both people', (select (j -> 'owners') @> jsonb_build_array(jsonb_build_object('id', test.id('owner:dc'))) and (j -> 'guests') @> jsonb_build_array(jsonb_build_object('id', test.id('cust:dcg'))) from (select app.door(test.id('staff:DcSales'), 'aal2', 'staff_read', 'data_checks', '{}') j) x));
select test.throws('the crew does not see the list', format($$select app.door(%L, 'aal2', 'staff_read', 'data_checks', '{}')$$, test.id('staff:DcCrew')), 'does not allow');

-- answers
select test.throws('a blocking issue cannot be put off', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_answer', '{"key":"owner_agreement","subject_id":"%s","answer":"later"}')$$, test.id('staff:DcSales'), test.id('owner:dc')), 'cannot be put off');
select test.throws('It is correct needs the reason', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_answer', '{"key":"owner_phone","subject_id":"%s","answer":"correct"}')$$, test.id('staff:DcSales'), test.id('owner:dc')), 'Say why');
select app.door(test.id('staff:DcSales'), 'aal2', 'staff_do', 'data_check_answer', jsonb_build_object('key', 'owner_phone', 'subject_id', test.id('owner:dc'), 'answer', 'correct', 'reason', 'Lives in London, a UK mobile is right'));
select test.ok('confirmed: the phone check is closed', position('owner_phone' in pg_temp.keys(app.data_issues_of('owner', test.id('owner:dc')))) = 0);
select test.eq('the answer is audited by the door', (select count(*)::int from app.audit_log where action = 'staff_do' and subject = 'data_check_answer' and detail ->> 'via' = 'portal'), 1);
update app.customer set phone = '+447700900999' where id = test.id('cust:dco');
select test.ok('a new value opens it again', position('owner_phone' in pg_temp.keys(app.data_issues_of('owner', test.id('owner:dc')))) > 0);

-- the owner's own pop-up and Remind me later
create temp table dcs as select pg_temp.session(test.id('cust:dco')) s;
select test.eq('the owner sees the pop-up in their account', jsonb_array_length(app.owner_home((select s from dcs)) -> 'data_checks'), 5);
select test.eq('Remind me later closes a warning for the owner', jsonb_array_length(app.owner_data_check_later((select s from dcs), '{"key":"owner_name"}') -> 'issues'), 4);
select test.throws('the owner cannot put off a blocking one', format($$select app.owner_data_check_later(%L, '{"key":"owner_payout"}')$$, (select s from dcs)), 'cannot be put off');

-- the reminder
select app.door(test.id('staff:DcSales'), 'aal2', 'staff_do', 'data_check_remind', jsonb_build_object('subject', 'owner', 'subject_id', test.id('owner:dc')));
select test.eq('the owner gets one notice naming what to fix', (select count(*)::int from app.notice where code = 'owner_fix_details' and customer_id = test.id('cust:dco') and data::text like '%outside Ontario%'), 1);
select test.ok('the reminder reopens Remind me later', position('owner_name' in pg_temp.keys(app.data_issues_of('owner', test.id('owner:dc')))) > 0);
select test.throws('one reminder a day', format($$select app.door(%L, 'aal2', 'staff_do', 'data_check_remind', '{"subject":"owner","subject_id":"%s"}')$$, test.id('staff:DcSales'), test.id('owner:dc')), 'last day');
select app.door(test.id('staff:DcSales'), 'aal2', 'staff_do', 'data_check_remind', jsonb_build_object('subject', 'guest', 'subject_id', test.id('cust:dcg')));
select test.eq('the guest gets theirs', (select count(*)::int from app.notice where code = 'guest_fix_details' and customer_id = test.id('cust:dcg')), 1);

-- fixed records have nothing open
update app.customer set name = 'Rita Other', phone = '+14165550143' where id = test.id('cust:dcg');
select test.eq('a fixed guest has nothing open', jsonb_array_length(app.data_issues_of('guest', test.id('cust:dcg'))), 0);
select test.eq('browser roles cannot run the checks', has_function_privilege('anon', 'app.data_issues_of(text, uuid)', 'execute') or has_function_privilege('authenticated', 'app.s_data_checks(jsonb)', 'execute'), false);
-- leave the shared tables as the later suites expect (one payout bank there)
delete from app.payout_bank where party_id = test.id('owner:dcok');
