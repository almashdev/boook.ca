select test.suite('calendar');
-- uses the listing, staff and booking of the earlier suites (Gina: +10 to +13, requested)
create temp table b1 as select id, listing_id from app.booking limit 1;
select test.eq('no conflict yet', jsonb_array_length(app.date_conflicts((select listing_id from b1), current_date + 10, current_date + 13, (select id from b1))), 0);
-- acceptance 2: a manual block over an open request is allowed and shows on both
create temp table blk as select app.door(test.id('staff:Ada'), 'aal2', 'staff_do', 'block_add', jsonb_build_object('listing_id', (select listing_id from b1), 'from', current_date + 12, 'to', current_date + 15, 'reason', 'Deep clean')) as j;
select test.eq('the block reports the request it overlaps', (select jsonb_array_length(j -> 'conflicts') from blk), 1);
select test.eq('the request shows the block', (select app.door(test.id('staff:Ada'), 'aal2', 'staff_read', 'request', jsonb_build_object('id', (select id from b1))) -> 'conflicts' -> 0 ->> 'label'), 'Deep clean');
select test.ok('the calendar marks the stay as a clash', (select (app.door(test.id('staff:Ada'), 'aal2', 'staff_read', 'calendar', jsonb_build_object('from', current_date, 'to', current_date + 30)) -> 'listings')::text like '%"clash": true%'));
select test.ok('a conflict alert was raised', (select count(*) from app.alert where code = 'calendar_conflict') >= 1);
select test.throws('a blocked stay cannot be confirmed', format($$select app.door(%L, 'aal2', 'staff_do', 'booking_status', '{"id":"%s","status":"confirmed"}')$$, test.id('staff:Ada'), (select id from b1)), 'blocked on the calendar');
-- the check-out day is free: a block that starts on the check-out day does not clash
select app.door(test.id('staff:Ada'), 'aal2', 'staff_do', 'block_remove', jsonb_build_object('id', (select j ->> 'id' from blk)));
select app.door(test.id('staff:Ada'), 'aal2', 'staff_do', 'block_add', jsonb_build_object('listing_id', (select listing_id from b1), 'from', current_date + 13, 'to', current_date + 14));
select test.eq('check-out day is free for the next block', jsonb_array_length(app.date_conflicts((select listing_id from b1), current_date + 10, current_date + 13, (select id from b1))), 0);
select test.lives('confirm the stay', format($$select app.door(%L, 'aal2', 'staff_do', 'booking_status', '{"id":"%s","status":"confirmed"}')$$, test.id('staff:Ada'), (select id from b1)));
select test.eq('the request to-do closed itself', (select count(*) from app.todo where kind = 'stay_request' and done_at is null), 0::bigint);
select test.ok('answered_at is set', (select answered_at is not null from app.booking where id = (select id from b1)));
-- a second request for overlapping nights is taken, flagged, and cannot be confirmed
create temp table r2 as select app.capture(jsonb_build_object('form', 'stay_request', 'name', 'Otto Other', 'email', 'otto@example.test', 'listing', 't-loft-1', 'check_in', current_date + 11, 'check_out', current_date + 13)) as j;
select test.eq('the overlap is reported on capture', (select jsonb_array_length(j -> 'conflicts') from r2), 1);
select test.throws('no double booking', format($$select app.door(%L, 'aal2', 'staff_do', 'booking_status', '{"id":"%s","status":"confirmed"}')$$, test.id('staff:Ada'), (select j ->> 'booking_id' from r2)), 'already has');
select test.throws('a block over a confirmed stay is refused', format($$select app.door(%L, 'aal2', 'staff_do', 'block_add', '{"listing_id":"%s","from":"%s","to":"%s"}')$$, test.id('staff:Ada'), (select listing_id from b1), current_date + 11, current_date + 12), 'confirmed stay');
select test.ok('the public page lists the taken nights without names', (select jsonb_array_length(app.listing_page('t-loft-1') -> 'taken') = 2 and app.listing_page('t-loft-1')::text not like '%Gina%'));
select test.throws('needs_info wants a message', format($$select app.door(%L, 'aal2', 'staff_do', 'booking_status', '{"id":"%s","status":"needs_info"}')$$, test.id('staff:Ada'), (select j ->> 'booking_id' from r2)), 'what you need');
select test.lives('decline the second request', format($$select app.door(%L, 'aal2', 'staff_do', 'booking_status', '{"id":"%s","status":"declined","reply":"Those nights are taken."}')$$, test.id('staff:Ada'), (select j ->> 'booking_id' from r2)));
select test.throws('a declined request stays declined', format($$select app.door(%L, 'aal2', 'staff_do', 'booking_status', '{"id":"%s","status":"confirmed"}')$$, test.id('staff:Ada'), (select j ->> 'booking_id' from r2)), 'cannot become');
select test.throws('operations cannot answer requests', format($$select app.door(%L, 'aal2', 'staff_do', 'booking_status', '{"id":"%s","status":"cancelled"}')$$, test.id('staff:Olive'), (select id from b1)), 'role does not allow');
select test.lives('operations can block nights', format($$select app.door(%L, 'aal2', 'staff_do', 'block_add', '{"listing_id":"%s","from":"%s","to":"%s"}')$$, test.id('staff:Olive'), (select listing_id from b1), current_date + 40, current_date + 42));
