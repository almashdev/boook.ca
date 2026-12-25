-- R4 people money: sales credit, commissions, KPIs and the leaderboard, payroll, the company statement, staff Updates.
set timezone to 'America/Toronto';
select test.suite('staff money');
select test.mk_staff('Sid', 'sales');
select test.mk_staff('Sue', 'sales');
select test.mk_staff('Gil', 'guest_support');
select test.mk_staff('Fay', 'finance');
select test.mk_staff('Al', 'admin');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, exact_address, status)
values ('money-flat', 'property', 'Money Flat', 'Downtown', 'toronto', 10000, 'night', 'condo', 4, '5 Money Lane', 'live');
-- a stay offered by p_who, accepted, paid in full and checked out last month (p_nights nights)
create function pg_temp.stay(p_email text, p_who text, p_nights integer, p_slot integer) returns uuid language plpgsql as $$
declare v uuid; v_in date := (date_trunc('month', current_date) - interval '1 month')::date + p_slot;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'money-flat', 'check_in', current_date + 300 + p_slot, 'check_out', current_date + 300 + p_slot + p_nights, 'guests', 1, 'name', 'Mona Guest', 'email', p_email)) ->> 'booking_id')::uuid;
  if p_who is not null then perform pg_temp.door(p_who, 'staff_do', 'offer_send', jsonb_build_object('id', v)); end if;
  insert into app.offer (booking_id, status, quote, total_cents, expires_at, accepted_at) values (v, 'accepted', jsonb_build_object('nights_cents', p_nights * 10000, 'total_cents', p_nights * 10000), p_nights * 10000, now() + interval '1 day', now());
  update app.booking set check_in = v_in, check_out = v_in + p_nights, total_cents = p_nights * 10000, signed_at = now(), paid_at = now() where id = v;
  insert into app.payment (booking_id, kind, amount_cents, status, provider, payment_intent, settled_at) values (v, 'stay', p_nights * 10000, 'succeeded', 'fake', 'pi_' || v, now());
  update app.booking set status = 'completed' where id = v;
  return v;
end $$;
create temp table st as select pg_temp.stay('mona.one@example.test', 'Sid', 3, 0) as a, pg_temp.stay('mona.two@example.test', 'Gil', 2, 5) as b, pg_temp.stay('mona.one@example.test', null, 4, 10) as c;

-- ---------------------------------------------------------------- credit
select test.eq('the first Sales person to send an offer is credited', (select sales_staff_id from app.booking where id = (select a from st)), test.id('staff:Sid'));
select test.ok('guest support sending an offer is not credited', (select sales_staff_id from app.booking where id = (select b from st)) is null);
select test.eq('a returning guest goes to their last salesperson', (select sales_staff_id from app.booking where id = (select c from st)), test.id('staff:Sid'));
select test.throws('only Admin changes the credit', format($$select pg_temp.door('Fay', 'admin_do', 'credit_set', %L)$$, jsonb_build_object('id', (select b from st), 'staff_id', test.id('staff:Sue'), 'reason', 'Sue took the call')), 'administrators');
select test.throws('a support person is never credited', format($$select pg_temp.door('Al', 'admin_do', 'credit_set', %L)$$, jsonb_build_object('id', (select b from st), 'staff_id', test.id('staff:Gil'), 'reason', 'Gil answered the chat')), 'thanked in Helped');
select test.throws('a credit change needs a reason', format($$select pg_temp.door('Al', 'admin_do', 'credit_set', %L)$$, jsonb_build_object('id', (select b from st), 'staff_id', test.id('staff:Sue'))), 'reason');
select pg_temp.door('Al', 'admin_do', 'credit_set', jsonb_build_object('id', (select b from st), 'staff_id', test.id('staff:Sue'), 'reason', 'Sue took the phone call'));
select test.eq('the Admin''s credit change is kept on the stay', (select count(*) from app.booking_note where booking_id = (select b from st) and body like 'Credit:%'), 1::bigint);
select test.ok('who helped shows support too', app.stay_helped((select b from st)) ? 'Gil Test' or jsonb_array_length(app.stay_helped((select b from st))) >= 1);

-- ---------------------------------------------------------------- commissions
select app.commissions_refresh((date_trunc('month', current_date) - interval '1 month')::date);
select test.eq('Sid earns the low tier on 7 nights', (select sum(amount_cents) from app.staff_commission where staff_id = test.id('staff:Sid') and status = 'accrued')::integer, 7000);
select test.eq('Sue earns on her credited stay', (select sum(amount_cents) from app.staff_commission where staff_id = test.id('staff:Sue'))::integer, 2000);
select test.eq('a refresh twice changes nothing', app.commissions_refresh((date_trunc('month', current_date) - interval '1 month')::date), 0);
insert into app.payment (booking_id, kind, amount_cents, status, provider, settled_at) values ((select a from st), 'refund', 10000, 'succeeded', 'fake', now());
select app.commissions_refresh((date_trunc('month', current_date) - interval '1 month')::date);
select test.eq('a refund lowers an accrued line in place', (select amount_cents from app.staff_commission where booking_id = (select a from st) and status = 'accrued'), 2000);
select test.throws('this month cannot be approved yet', format($$select pg_temp.door('Al', 'admin_do', 'commission_approve', %L)$$, jsonb_build_object('month', current_date)), 'once it has ended');
select test.throws('Finance cannot approve commissions', format($$select pg_temp.door('Fay', 'admin_do', 'commission_approve', %L)$$, jsonb_build_object('month', current_date - 40)), 'administrators');
select pg_temp.door('Al', 'admin_do', 'commission_approve', jsonb_build_object('month', (date_trunc('month', current_date) - interval '1 month')::date));
select test.eq('approved', (select count(*) from app.staff_commission where status = 'approved'), 3::bigint);
select test.ok('Sid is told: a bell and an email', exists (select from app.alert where staff_id = test.id('staff:Sid') and code = 'staff_update') and exists (select from app.staff_mail where staff_id = test.id('staff:Sid')));
insert into app.payment (booking_id, kind, amount_cents, status, provider, settled_at) values ((select c from st), 'refund', 10000, 'succeeded', 'fake', now());
select app.commissions_refresh((date_trunc('month', current_date) - interval '1 month')::date);
select test.eq('a refund after approval is an adjustment line, the approved one untouched', (select amount_cents from app.staff_commission where booking_id = (select c from st) and kind = 'adjust'), -1000);
select test.eq('the approved line is unchanged', (select amount_cents from app.staff_commission where booking_id = (select c from st) and kind = 'earn'), 4000);
select test.throws('Sales cannot read everyone''s commissions', $$select pg_temp.door('Sid', 'staff_read', 'commissions', '{}')$$, 'role does not allow');
select test.throws('paying needs a reference', format($$select pg_temp.door('Fay', 'staff_do', 'commission_pay', %L)$$, jsonb_build_object('ids', jsonb_build_array((select id from app.staff_commission where staff_id = test.id('staff:Sue') limit 1)), 'method', 'etransfer')), 'reference');
select pg_temp.door('Fay', 'staff_do', 'commission_pay', jsonb_build_object('ids', jsonb_build_array((select id from app.staff_commission where staff_id = test.id('staff:Sue') limit 1)), 'method', 'etransfer', 'reference', 'ET-1001'));
select test.eq('Sue''s line is paid', (select status from app.staff_commission where staff_id = test.id('staff:Sue') limit 1), 'paid');
select test.eq('My pay shows Sid his own lines only', jsonb_array_length(pg_temp.door('Sid', 'staff_read', 'my_pay', '{}') -> 'commissions'), 3);

-- ---------------------------------------------------------------- KPIs and the leaderboard
select test.ok('a Sales scorecard has the month''s nights target', (select bool_or(k ->> 'key' = 'nights_month') from jsonb_array_elements(app.staff_scorecard(test.id('staff:Sid')) -> 'kpis') k));
select test.ok('a rate with no cases is neither met nor missed', (select (k -> 'met') = 'null'::jsonb from jsonb_array_elements(app.staff_scorecard(test.id('staff:Gil')) -> 'kpis') k where k ->> 'key' = 'first_reply'));
select test.ok('Helped counts the person''s logged work', (app.staff_scorecard(test.id('staff:Fay')) ->> 'helped')::integer >= 1);
select test.throws('the team board is for Admin', $$select pg_temp.door('Sid', 'admin_read', 'kpis', '{}')$$, 'administrators');
select test.ok('the leaderboard shows no money', (select bool_and(not (x ? 'amount_cents')) from jsonb_array_elements(app.sales_leaderboard(null)) x));

-- ---------------------------------------------------------------- payroll
select test.throws('pay terms need a reason', format($$select pg_temp.door('Al', 'admin_do', 'staff_pay_set', %L)$$, jsonb_build_object('staff_id', test.id('staff:Gil'), 'salary', '1200')), 'reason');
select test.throws('support earns no commission rate', format($$select pg_temp.door('Al', 'admin_do', 'staff_pay_set', %L)$$, jsonb_build_object('staff_id', test.id('staff:Gil'), 'salary', '1200', 'commission_pct', '5', 'reason', 'Hired in November')), 'Only Sales');
select pg_temp.door('Al', 'admin_do', 'staff_pay_set', jsonb_build_object('staff_id', test.id('staff:Gil'), 'salary', '1217', 'reason', 'Hired in November'));
select pg_temp.door('Al', 'admin_do', 'staff_pay_set', jsonb_build_object('staff_id', test.id('staff:Fay'), 'hourly', '8', 'reason', 'Part time hours'));
create temp table run as select (pg_temp.door('Fay', 'staff_do', 'payroll', jsonb_build_object('step', 'start', 'start', current_date - 14, 'end', current_date - 1)) ->> 'id')::uuid as id;
select test.eq('salary by the days of the period', (select salary_cents from app.payroll_line where run_id = (select id from run) and staff_id = test.id('staff:Gil')), 56015);
select test.ok('Sid''s approved commissions go on the run', (select commission_cents from app.payroll_line where run_id = (select id from run) and staff_id = test.id('staff:Sid')) = 6000);
select test.throws('an overlapping run is refused', format($$select pg_temp.door('Fay', 'staff_do', 'payroll', %L)$$, jsonb_build_object('step', 'start', 'start', current_date - 3, 'end', current_date + 10)), 'already covers');
select test.throws('an adjustment needs its reason', format($$select pg_temp.door('Fay', 'staff_do', 'payroll', %L)$$, jsonb_build_object('step', 'line', 'id', (select id from run), 'line_id', (select id from app.payroll_line where run_id = (select id from run) and staff_id = test.id('staff:Fay')), 'hours', '20', 'adjust', '10')), 'payroll_line_check');
select pg_temp.door('Fay', 'staff_do', 'payroll', jsonb_build_object('step', 'line', 'id', (select id from run), 'line_id', (select id from app.payroll_line where run_id = (select id from run) and staff_id = test.id('staff:Fay')), 'hours', '20', 'adjust', '10', 'adjust_note', 'Weekend cover'));
select test.eq('hours times the rate plus the adjustment', (select total_cents from app.payroll_line where run_id = (select id from run) and staff_id = test.id('staff:Fay')), 17000);
select pg_temp.door('Fay', 'staff_do', 'payroll', jsonb_build_object('step', 'send', 'id', (select id from run)));
select test.ok('the Admin is alerted', exists (select from app.alert where code = 'payroll_approval'));
select test.throws('Finance cannot approve a pay run', format($$select pg_temp.door('Fay', 'staff_do', 'payroll', %L)$$, jsonb_build_object('step', 'approve', 'id', (select id from run))), 'Only an Admin');
select test.eq('stubs stay hidden until approval', jsonb_array_length(pg_temp.door('Gil', 'staff_read', 'my_pay', '{}') -> 'stubs'), 0);
select pg_temp.door('Al', 'staff_do', 'payroll', jsonb_build_object('step', 'approve', 'id', (select id from run)));
select test.eq('approved: Gil sees her stub', jsonb_array_length(pg_temp.door('Gil', 'staff_read', 'my_pay', '{}') -> 'stubs'), 1);
select pg_temp.door('Al', 'staff_do', 'payroll', jsonb_build_object('step', 'paid', 'id', (select id from run), 'method', 'wise', 'reference', 'WISE-77'));
select test.eq('paid: the run is closed', (select status from app.payroll_run where id = (select id from run)), 'paid');
select test.eq('the commissions on it are paid by payroll', (select count(*) from app.staff_commission where paid_method = 'payroll'), 2::bigint);
-- REQ-112: the statement carries what its PDF needs, and the email about pay sent lists the lines
select test.eq('a statement carries the name, the tips and the reference', (select concat_ws('|', d ->> 'name', d -> 'stubs' -> 0 ->> 'tip_cents', d -> 'stubs' -> 0 ->> 'paid_ref') from (select pg_temp.door('Gil', 'staff_read', 'my_pay', '{}') as d) x), 'Gil|0|WISE-77');
select test.ok('the pay email lists the lines and the total', (select line like 'For %: salary $560.15%. Total $560.15 %Sent by wise, reference WISE-77. The PDF is in My pay.' from app.staff_mail where staff_id = test.id('staff:Gil') and once_key like 'stubpaid:%'));

-- ---------------------------------------------------------------- company statement
select app.tick_staff_money();
select test.eq('the tick drafts last month''s company statement', (select status from app.company_statement where period = (date_trunc('month', current_date) - interval '1 month')::date), 'draft');
select test.eq('it counts the stays checked out last month', (select count(*) from app.company_statement c, jsonb_array_elements(c.figures -> 'stays') x where x ->> 'listing' = 'Money Flat'), 3::bigint);
select test.ok('Finance is alerted', exists (select from app.alert where code = 'company_statement'));
select test.throws('Finance cannot make it final', format($$select pg_temp.door('Fay', 'staff_do', 'company', %L)$$, jsonb_build_object('step', 'final', 'month', current_date - 35)), 'Only an Admin');
select pg_temp.door('Al', 'staff_do', 'company', jsonb_build_object('step', 'final', 'month', (date_trunc('month', current_date) - interval '1 month')::date));
select test.throws('a final statement never changes', format($$select pg_temp.door('Fay', 'staff_do', 'company', %L)$$, jsonb_build_object('step', 'build', 'month', (date_trunc('month', current_date) - interval '1 month')::date)), 'is final');
select test.throws('Sales cannot read the company statement', $$select pg_temp.door('Sid', 'staff_read', 'company', '{}')$$, 'role does not allow');
select test.ok('staff mail waits for the tick', jsonb_array_length(app.staff_mail_take(100)) >= 3);
-- a person who has left still gets the email about their own pay, and no other
update app.staff set active = false where id = test.id('staff:Gil');
select app.staff_tell(test.id('staff:Gil'), 'Another note', 'Not about pay sent.', '/staff/pay', 'left:other');
select test.ok('no other note reaches a person who left', not exists (select from app.staff_mail where once_key = 'left:other'));
update app.staff_mail set queued = false where staff_id = test.id('staff:Gil') and once_key like 'stubpaid:%';
select test.eq('the pay email still goes to them', jsonb_array_length(app.staff_mail_take(100)), 1);
update app.staff set active = true where id = test.id('staff:Gil');
