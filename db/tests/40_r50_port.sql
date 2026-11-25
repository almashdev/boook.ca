-- 0048: whose money paid an expense, the photo tries, owners sign first, the e-Transfer email.
select test.suite('r50 port');
select test.eq('the e-Transfer email starts as the desk address', app.setting('etransfer_email'), app.setting('contact_email'));
select test.eq('it is public (the offer reads it)', (select is_public from app.setting where key = 'etransfer_email'), true);
select test.throws('own money with no reimbursement state is refused', $$insert into app.owner_expense (listing_id, spent_on, amount_cents, category, note, charge_owner, paid_with) select id, current_date, 100, 'other', 'abc', false, 'own' from app.listing limit 1$$, 'owner_expense_reimburse');
select test.eq('the reimbursement decision is only the server''s', has_function_privilege('anon', 'app.d_reimbursement_decide(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.d_reimbursement_decide(jsonb)', 'execute'), false);
select test.eq('the reminder is only the server''s', has_function_privilege('anon', 'app.d_agreement_remind(jsonb)', 'execute'), false);
select test.eq('a photo counts its tries', (select count(*)::int from information_schema.columns where table_schema = 'app' and table_name = 'listing_photo' and column_name = 'std_tries'), 1);

select test.mk_staff('R50Ops', 'operations'), test.mk_staff('R50Fin', 'finance'), test.mk_staff('R50Fin2', 'finance'), test.mk_staff('R50Sales', 'sales');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.prop() returns uuid language sql as $$ select id from app.listing where owner_id is not null and category = 'property' order by created_at limit 1 $$;
select test.throws('whose money must be chosen', $$select pg_temp.door('R50Ops', 'staff_do', 'expense_add', jsonb_build_object('listing_id', pg_temp.prop(), 'amount', '12.00', 'category', 'supplies', 'note', 'Light bulbs'))$$, 'whose money');
create temp table r50e as select (pg_temp.door('R50Ops', 'staff_do', 'expense_add', jsonb_build_object('listing_id', pg_temp.prop(), 'amount', '12.00', 'category', 'supplies', 'note', 'Light bulbs', 'paid_with', 'own')) ->> 'id')::uuid as id;
select test.eq('own money is owed', (select reimburse_status from app.owner_expense where id = (select id from r50e)), 'owed');
select test.eq('Finance gets a To do to pay it back', (select count(*)::int from app.todo where ref = 'reimbursement:' || (select id from r50e) and role = 'finance' and done_at is null), 1);
select test.eq('the hub inbox lists it as a money item', (select count(*)::int from jsonb_array_elements(app.internal_approvals()) x where x ->> 'id' = 'reimbursement:' || (select id from r50e) and (x ->> 'money')::boolean), 1);
select test.eq('the person sees what is owed to them', jsonb_array_length(pg_temp.door('R50Ops', 'staff_read', 'expenses', '{}') -> 'owed') >= 1, true);
select test.throws('operations cannot pay it back', format($$select pg_temp.door('R50Ops', 'staff_do', 'reimbursement_decide', '{"id":"%s","decision":"paid"}')$$, (select id from r50e)), 'role does not allow');
select test.throws('a decline needs the reason', format($$select pg_temp.door('R50Fin', 'staff_do', 'reimbursement_decide', '{"id":"%s","decision":"declined"}')$$, (select id from r50e)), 'Say why');
select pg_temp.door('R50Fin', 'staff_do', 'reimbursement_decide', jsonb_build_object('id', (select id from r50e), 'decision', 'paid'));
select test.eq('paid back, the To do closed', (select reimburse_status || ':' || (select count(*) from app.todo where ref = 'reimbursement:' || e.id and done_at is null) from app.owner_expense e where id = (select id from r50e)), 'paid:0');
select test.eq('the person is told', (select count(*)::int from app.staff_mail where once_key = 'reimbursement:' || (select id from r50e) || ':paid'), 1);
select test.throws('decided once', format($$select pg_temp.door('R50Fin2', 'staff_do', 'reimbursement_decide', '{"id":"%s","decision":"paid"}')$$, (select id from r50e)), 'already decided');
create temp table r50f as select (pg_temp.door('R50Fin', 'staff_do', 'expense_add', jsonb_build_object('listing_id', pg_temp.prop(), 'amount', '9.00', 'category', 'supplies', 'note', 'Soap refill', 'paid_with', 'own')) ->> 'id')::uuid as id;
select test.throws('Finance does not pay back their own expense', format($$select pg_temp.door('R50Fin', 'staff_do', 'reimbursement_decide', '{"id":"%s","decision":"paid"}')$$, (select id from r50f)), 'Someone else');
select test.eq('company money owes nothing', (pg_temp.door('R50Ops', 'staff_do', 'expense_add', jsonb_build_object('listing_id', pg_temp.prop(), 'amount', '5.00', 'category', 'supplies', 'note', 'Batteries', 'paid_with', 'company')) ? 'id')
  and not exists (select from app.owner_expense where note = 'Batteries' and reimburse_status is not null), true);

-- owners sign first: approving an owner sends the agreement for every property at once, filled in from the profile
create temp table r50o as select pg_temp.door('R50Sales', 'staff_do', 'owner_approve', jsonb_build_object('email', 'rhea.r50@example.test', 'name', 'Rhea Test')) as j;
select test.eq('the agreement is waiting for the new owner', (select count(*)::int from app.party_agreement where owner_id = ((select j ->> 'id' from r50o))::uuid and status = 'sent' and listing_id is null), 1);
select test.eq('filled in from the profile', (select document like '%Rhea Test%' from app.party_agreement where owner_id = ((select j ->> 'id' from r50o))::uuid and status = 'sent'), true);
select test.eq('a reminder can be sent', pg_temp.door('R50Sales', 'staff_do', 'agreement_remind', jsonb_build_object('owner_id', (select j ->> 'id' from r50o))) ->> 'ok', 'true');
select test.throws('nothing to remind once nothing waits', format($$select pg_temp.door('R50Sales', 'staff_do', 'agreement_remind', '{"owner_id":"%s"}')$$, gen_random_uuid()), 'not found');

-- photos: a take that never finishes is flagged after three tries
create temp table r50p as select id from app.listing_photo where listing_id = pg_temp.prop() order by created_at limit 1;
update app.listing_photo set std_status = 'working', std_at = now() - interval '1 hour', std_tries = 3 where id = (select id from r50p);
select app.photo_std_take(5);
select test.eq('flagged failed with the reason, not taken again', (select std_status || ':' || (std_error like '%three times%')::text from app.listing_photo where id = (select id from r50p)), 'failed:true');
select test.eq('Operations get a To do', (select count(*)::int from app.todo where ref = 'photo_failed:' || (select id from r50p) and role = 'operations'), 1);
select test.eq('guests never see a photo that is not made to the standard', (select images::text not like '%' || (select id from r50p)::text || '%' from app.listing where id = pg_temp.prop()), true);
select test.eq('a stay keeps the guest''s book choice', (select count(*)::int from information_schema.columns where table_schema = 'app' and table_name = 'booking' and column_name in ('book_choice', 'book_choice_note')), 2);
select test.eq('requests waiting for an answer are in the hub inbox', (select count(*) = (select count(*) from app.booking where status = 'requested') from jsonb_array_elements(app.internal_approvals()) x where x ->> 'kind' = 'booking_request'), true);
