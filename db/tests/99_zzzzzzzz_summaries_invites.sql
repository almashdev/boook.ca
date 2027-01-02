-- 0286: the evening and weekly summary by role, staff meetings, and calendar invites with their changes and cancellations.
set timezone to 'America/Toronto';
select test.suite('summaries and invites');
create temp table keep as select key, value from app.setting;
select test.mk_staff('IvAda', 'admin');
select test.mk_staff('IvOle', 'operations');
select test.mk_staff('IvSam', 'sales');
select test.mk_staff('IvCru', 'crew');
create function pg_temp.door(who text, call text, name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.conf(k text, v jsonb) returns void language sql as $$ update app.setting set value = value || v where key = k $$;
create function pg_temp.mail(who text) returns text language sql as $$ select lower(email) from app.staff where id = test.id('staff:' || who) $$;
select test.eq('all start switched off', (select string_agg(value ->> 'on', ',') from app.setting where key in ('staff_digest_evening', 'staff_digest_weekly', 'calendar_invites')), 'false,false,false');

-- meetings
create temp table M as select (pg_temp.door('IvSam', 'staff_do', 'meeting_save', jsonb_build_object('title', 'Week plan', 'day', current_date + 1, 'time', '10:00', 'minutes', '30', 'place', 'Office', 'people', jsonb_build_array(test.id('staff:IvOle'), test.id('staff:IvCru')))) ->> 'id')::uuid as id;
select test.eq('who made it is in it too', (select count(*) from app.staff_meeting_person x join M on M.id = x.meeting_id), 3::bigint);
select test.ok('crew see theirs and cannot add one', (select (r ->> 'may_add') = 'false' and r #>> '{rows,0,title}' = 'Week plan' and r -> 'people' = '[]' from pg_temp.door('IvCru', 'staff_read', 'meetings') r));
select test.throws('crew cannot make one', $$select pg_temp.door('IvCru', 'staff_do', 'meeting_save', '{}')$$, 'not allow');
select test.throws('only who made it, or an Admin, changes it', $$select pg_temp.door('IvOle', 'staff_do', 'meeting_cancel', (select jsonb_build_object('id', id) from M))$$, 'not allow');
select test.throws('not in the past', $$select pg_temp.door('IvSam', 'staff_do', 'meeting_save', jsonb_build_object('title', 'Late', 'day', current_date - 1, 'time', '10:00', 'people', '[]'::jsonb))$$, 'still to come');

-- summaries
create function pg_temp.at(h integer) returns timestamptz language sql as $$ select (current_date + make_interval(hours => h)) at time zone 'America/Toronto' $$;
create function pg_temp.got(t timestamptz) returns text language sql as $$ select string_agg(r ->> 'kind' || ':' || (r ->> 'name'), ',' order by r ->> 'kind', r ->> 'name') from jsonb_array_elements(app.staff_rounds_due(t)) r where r ->> 'name' like 'Iv%' $$;
select test.ok('off: nobody', pg_temp.got(pg_temp.at(19)) is null);
select pg_temp.conf('staff_digest_evening', '{"on": true}');
select test.ok('not before the hour', pg_temp.got(pg_temp.at(17)) is null);
select test.ok('the meeting of tomorrow is in it, with its own row', app.staff_round(test.id('staff:IvCru'), 'evening', pg_temp.at(19)) @> jsonb_build_array(jsonb_build_object('title', 'Meetings tomorrow', 'count', 1, 'items', jsonb_build_array(jsonb_build_array('Week plan, ' || to_char(current_date + 1, 'FMMon FMDD') || ', 10:00 am', '/staff/meetings?on=' || (select id from M))))));
select test.ok('crew see no money, leads or requests', app.staff_round(test.id('staff:IvCru'), 'weekly', pg_temp.at(19))::text !~ 'Payments|Leads|Requests|Stays signed');
select pg_temp.door('IvOle', 'staff_do', 'my_day_email', '{"which":"evening","on":false}');
select test.ok('who switched it off gets none, the others one', (select x like '%IvCru%' and x like '%IvSam%' and x not like '%IvOle%' from pg_temp.got(pg_temp.at(19)) x));
select test.ok('once a day', pg_temp.got(pg_temp.at(20)) is null);
select test.eq('the page shows each switch', (select string_agg((e ->> 'which') || ':' || (e ->> 'all_on') || ':' || (e ->> 'mine'), ',') from jsonb_array_elements(pg_temp.door('IvOle', 'staff_read', 'my_day') -> 'emails') e), 'evening:true:false,weekly:false:true,visits:false:true');
select pg_temp.conf('staff_digest_weekly', jsonb_build_object('on', true, 'weekday', extract(isodow from current_date)::integer));
select test.ok('the week goes on its day, also to who stopped the evening', pg_temp.got(pg_temp.at(9)) like '%weekly:IvOle%');
select pg_temp.conf('staff_digest_weekly', jsonb_build_object('weekday', mod(extract(isodow from current_date)::integer, 7) + 1));
update app.staff_digest_pref set weekly_on = null;
select test.ok('and on no other day', coalesce(pg_temp.got(pg_temp.at(9)), '') not like '%weekly%');

-- invites
create function pg_temp.due(ref uuid, who text) returns jsonb language sql as $$ select r from jsonb_array_elements(app.calendar_due(5000)) r where r ->> 'ref_id' = ref::text and r ->> 'to_address' = who $$;
create function pg_temp.send(r jsonb) returns boolean language sql as $$ select app.calendar_sent(r, 'Invite', '<p>x</p>', 'x', '[{"filename":"invite.ics","content":"eA==","content_type":"text/calendar"}]') $$;
select test.ok('off: no invite', pg_temp.due((select id from M), pg_temp.mail('IvOle')) is null);
select pg_temp.door('IvAda', 'admin_do', 'send_switch', '{"key":"calendar_invites","on":true}');
create temp table I1 as select pg_temp.due((select id from M), pg_temp.mail('IvOle')) as j;
select test.eq('an invite, first version', (select (j ->> 'method') || ':' || (j ->> 'sequence') || ':' || (j ->> 'uid') from I1), (select 'REQUEST:0:meeting-' || id || '@boook.ca' from M));
select test.eq('sent once', (select pg_temp.send(j) || ':' || pg_temp.send(j) from I1), 'true:false');
select test.ok('nothing new to send', pg_temp.due((select id from M), pg_temp.mail('IvOle')) is null);
select test.eq('its file goes with the email', (select r #>> '{attachments,0,filename}' from jsonb_array_elements(app.outbox_due(5000) -> 'rows') r where r ->> 'template' = 'staff_calendar_invite' limit 1), 'invite.ics');
select test.ok('the link gives the same event, and only with its token', app.calendar_file((select j ->> 'token' from I1)) ->> 'summary' = 'Week plan' and app.calendar_file(repeat('0', 64)) is null);
select pg_temp.door('IvSam', 'staff_do', 'meeting_save', jsonb_build_object('id', (select id from M), 'title', 'Week plan', 'day', current_date + 1, 'time', '11:00', 'minutes', '30', 'people', jsonb_build_array(test.id('staff:IvOle'))));
select test.eq('a change raises the version, same event', (select (j ->> 'method') || ':' || (j ->> 'sequence') || ':' || (j ->> 'uid' = (select j ->> 'uid' from I1)) || ':' || pg_temp.send(j) from (select pg_temp.due((select id from M), pg_temp.mail('IvOle')) j) x), 'REQUEST:1:true:true');
select pg_temp.conf('calendar_invites', '{"on": false}');
select pg_temp.door('IvSam', 'staff_do', 'meeting_cancel', (select jsonb_build_object('id', id) from M));
select test.eq('a cancellation follows, also with the switch off', (select (j ->> 'method') || ':' || (j ->> 'sequence') || ':' || pg_temp.send(j) from (select pg_temp.due((select id from M), pg_temp.mail('IvOle')) j) x), 'CANCEL:2:true');
select test.ok('then it is quiet', pg_temp.due((select id from M), pg_temp.mail('IvOle')) is null);

-- a confirmed stay
select pg_temp.conf('calendar_invites', '{"on": true}');
insert into app.customer (kind, email, name) values ('guest', 'iv.guest@example.test', 'Ivy Guest');
insert into app.listing (slug, category, title, location_label, exact_address, city_id, price_cents, price_unit, property_type, max_guests) values ('iv-1', 'property', 'Invite Loft', 'Downtown', '7 Hidden Lane', 'toronto', 10000, 'night', 'condo', 2);
insert into app.booking (number, listing_id, customer_id, check_in, check_out, guests, status, source) select 'BK-IV1', l.id, c.id, current_date + 20, current_date + 23, 1, 'requested', 'site' from app.listing l, app.customer c where l.slug = 'iv-1' and c.email = 'iv.guest@example.test';
create temp table K as select id from app.booking where number = 'BK-IV1';
select test.ok('a request is not in a calendar', pg_temp.due((select id from K), 'iv.guest@example.test') is null);
update app.booking set status = 'confirmed' where id = (select id from K);
create temp table I2 as select pg_temp.due((select id from K), 'iv.guest@example.test') as j;
select test.ok('a confirmed stay is, without the address', (select j ->> 'uid' = 'stay-BK-IV1@boook.ca' and j::text not like '%Hidden Lane%' and j ->> 'path' = '/account/stays/BK-IV1' from I2));
select test.ok('sent', (select pg_temp.send(j) from I2));
update app.booking set check_out = check_out + 1 where id = (select id from K);
select test.eq('a longer stay is a change', (select (j ->> 'sequence') || ':' || pg_temp.send(j) from (select pg_temp.due((select id from K), 'iv.guest@example.test') j) x), '1:true');
update app.booking set status = 'cancelled' where id = (select id from K);
select test.eq('a cancelled stay leaves the calendar', pg_temp.due((select id from K), 'iv.guest@example.test') ->> 'method', 'CANCEL');
-- a visit at the place of a guest who is on the team too: one address, one entry
insert into app.customer (kind, email, name) values ('guest', pg_temp.mail('IvOle'), 'Ole Guest');
insert into app.booking (number, listing_id, customer_id, check_in, check_out, guests, status, source) select 'BK-IV2', l.id, c.id, current_date + 60, current_date + 90, 1, 'confirmed', 'site' from app.listing l, app.customer c where l.slug = 'iv-1' and c.email = pg_temp.mail('IvOle');
insert into app.checkin_visit (booking_id, seq, due_on, status, slot_at) select id, 91, current_date + 70, 'booked', (current_date + 70 + time '10:00') at time zone 'America/Toronto' from app.booking where number = 'BK-IV2';
create temp table W as select v.id from app.checkin_visit v join app.booking k on k.id = v.booking_id where k.number = 'BK-IV2' and v.seq = 91;
select test.eq('the guest''s entry, once', (select count(*) || ':' || bool_and(pg_temp.send(r)) || ':' || bool_or((r ->> 'is_staff')::boolean) from jsonb_array_elements(app.calendar_due(5000)) r where r ->> 'ref_id' = (select id::text from W) and r ->> 'to_address' = pg_temp.mail('IvOle')), '1:true:false');
select test.ok('and the next minute has nothing to change', pg_temp.due((select id from W), pg_temp.mail('IvOle')) is null);
select test.throws('only an Admin sees the switches', $$select pg_temp.door('IvSam', 'staff_read', 'send_switches')$$, 'not allow');
select test.eq('five switches, each with a count', (select count(*) filter (where (s ->> 'people')::integer >= 0) from jsonb_array_elements(pg_temp.door('IvAda', 'staff_read', 'send_switches')) s), 5::bigint);
select test.throws('no other setting is switched there', $$select pg_temp.door('IvAda', 'admin_do', 'send_switch', '{"key":"guest_id_required","on":false}')$$, 'not known');
update app.setting s set value = k.value from keep k where k.key = s.key and s.value is distinct from k.value;
update app.listing set status = 'hidden' where slug = 'iv-1';
