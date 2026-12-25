-- 0148: the daily summary per role, lead heat, the offer reminder, dates picked and nothing sent, search and files, the nightly stay sweep.
set timezone to 'America/Toronto';
select test.suite('staff day');
select test.mk_staff('SdDora', 'admin');
select test.mk_staff('SdSal', 'sales');
select test.mk_staff('SdSid', 'sales');
select test.mk_staff('SdFin', 'finance');
select test.mk_staff('SdGus', 'guest_support');
select test.mk_staff('SdOlga', 'operations');
select test.mk_staff('SdCruz', 'crew');
create function pg_temp.door(who text, call text, name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.has(d jsonb, t text) returns boolean language sql as $$ select exists (select from jsonb_array_elements(d) e where e ->> 'title' = t) $$;
insert into app.listing (id, slug, category, title, location_label, price_cents, price_unit, property_type, max_guests) values (test.id('listing:sd'), 'sd-loft', 'property', 'SD Loft', 'Main', 20000, 'night', 'loft', 4);
insert into app.customer (id, name, email, phone) values (test.id('cust:sd'), 'Sweep Guest', 'sd.sweep.guest@example.test', '+15555550142'), (test.id('cust:sd2'), 'Other Guest', 'sd.other.guest@example.test', '+15555550187');
create function pg_temp.mk(p_id text, p_status text, a integer, b integer, extra jsonb default '{}') returns uuid language plpgsql as $$
begin
  insert into app.booking (id, number, customer_id, listing_id, status, check_in, check_out, guests, estimate_cents, total_cents, placed_at)
  values (test.id('bk:' || p_id), 'SD-' || p_id, test.id('cust:' || coalesce(extra ->> 'cust', 'sd')), test.id('listing:sd'), p_status, current_date + a, current_date + b, 2, 40000, 40000, now() - interval '1 hour');
  return test.id('bk:' || p_id);
end $$;
select pg_temp.mk('ARR', 'confirmed', 0, 2);
select pg_temp.mk('REQ', 'requested', 200, 203);
select pg_temp.mk('OLD', 'requested', -5, -2, '{"cust":"sd2"}');

-- ---------------------------------------------------------------- the summary, by role
select test.ok('guest support reads today''s arrivals', pg_temp.has(app.staff_day(test.id('staff:SdGus')), 'Arriving today'));
select test.ok('and the requests that wait', pg_temp.has(app.staff_day(test.id('staff:SdGus')), 'Requests waiting for an answer'));
select test.ok('but no money', not pg_temp.has(app.staff_day(test.id('staff:SdGus')), 'Money to collect'));
select test.ok('finance reads the money to collect', pg_temp.has(app.staff_day(test.id('staff:SdFin')), 'Money to collect'));
select test.ok('finance has no turnovers', not pg_temp.has(app.staff_day(test.id('staff:SdFin')), 'Turnovers today'));
select test.ok('sales has no arrivals', not pg_temp.has(app.staff_day(test.id('staff:SdSal')), 'Arriving today'));
select test.ok('no guest name, email or phone in any summary', not exists (select from app.staff s where app.staff_day(s.id)::text ~* 'sweep guest|other guest|@example\.test|5555550'));
update app.staff set active = false where id = test.id('staff:SdSid');
select test.eq('somebody who left has no summary', app.staff_day(test.id('staff:SdSid')), '[]'::jsonb);
update app.staff set active = true where id = test.id('staff:SdSid');
create temp table noon as select date_trunc('day', now()) as d;
select test.eq('nothing before the set hour', app.staff_digest_due((select d + interval '6 hours 59 minutes' from noon)), '[]'::jsonb);
select pg_temp.door('SdGus', 'staff_do', 'my_day_email', '{"on":false}');
select test.eq('the page says it is off for me', pg_temp.door('SdGus', 'staff_read', 'my_day') ->> 'email_on', 'false');
select test.mk_staff('SdBot', 'finance');
update app.agent_role set staff_id = test.id('staff:SdBot') where role = 'finance';
create temp table due as select app.staff_digest_due((select d + interval '7 hours' from noon)) as j;
select test.ok('at seven it goes to finance', exists (select from due, jsonb_array_elements(j) e where e ->> 'staff_id' = test.id('staff:SdFin')::text));
select test.ok('not to the one who switched it off', not exists (select from due, jsonb_array_elements(j) e where e ->> 'staff_id' = test.id('staff:SdGus')::text));
select test.ok('nobody gets an empty one', not exists (select from due, jsonb_array_elements(j) e where jsonb_array_length(e -> 'parts') = 0));
select test.ok('and no agent account gets one', app.is_agent(test.id('staff:SdBot')) and not exists (select from app.staff_digest_pref where app.is_agent(staff_id)));
update app.agent_role set staff_id = null where role = 'finance';
update app.staff set active = false where id = test.id('staff:SdBot');
select test.eq('once a day', app.staff_digest_due((select d + interval '9 hours' from noon)), '[]'::jsonb);
update app.setting set value = '{"on": false, "hour": 7}' where key = 'staff_digest';
select test.eq('switched off for everyone', app.staff_digest_due((select d + interval '31 hours' from noon)), '[]'::jsonb);
update app.setting set value = '{"on": true, "hour": 7}' where key = 'staff_digest';
select test.eq('an Admin''s own summary is not held for the other summary', app.admin_email_route('sd.x@example.test', 'staff_daily', 'x'), 'now');
select test.lives('crew may open their own day', format($$select app.door(%L, 'aal2', 'staff_read', 'my_day', '{}')$$, test.id('staff:SdCruz')));

-- ---------------------------------------------------------------- lead heat
insert into app.lead (id, name, email, phone, form, status, source, created_at, booking_id, visitor) values
  (test.id('lead:hot'), 'Hot', 'sd.hot@example.test', '+15555550144', 'stay_request', 'new', 'website', now() - interval '2 hours', test.id('bk:ARR'), 'v-hot'),
  (test.id('lead:cold'), 'Cold', 'sd.cold@example.test', null, 'contact', 'new', 'website', now() - interval '1 minute', null, null),
  (test.id('lead:old'), 'Old', 'sd.old@example.test', null, 'contact', 'contacted', 'website', now() - interval '40 days', null, null),
  (test.id('lead:won'), 'Won', 'sd.won@example.test', '+15555550145', 'stay_request', 'won', 'website', now(), null, null);
create function pg_temp.heat(l text) returns integer language sql as $$ select (app.lead_heat(d) ->> 'score')::integer from app.lead d where d.id = test.id('lead:' || l) $$;
-- asked 30, both contacts 10, today 25, $400 5, unanswered 10, last day 10
select test.eq('points add up', pg_temp.heat('hot'), 90);
insert into app.visitor_signal (visitor, kind, path) values ('v-hot', 'contact_click', '/');
select test.eq('a tap to call adds, 100 is the most', pg_temp.heat('hot'), 100);
select test.ok('hot, then a new message, then an old one', pg_temp.heat('hot') > pg_temp.heat('cold') and pg_temp.heat('cold') > pg_temp.heat('old'));
select test.eq('an old one never goes under zero', pg_temp.heat('old'), 0);
select test.eq('a closed lead has no heat', pg_temp.heat('won'), 0);
select test.ok('the reason is in words', (select app.lead_heat(d) -> 'why' ? 'Asked for a stay' and app.lead_heat(d) -> 'why' ? 'Check-in today' from app.lead d where id = test.id('lead:hot')));
create temp table lst as select e ->> 'id' as id, n from jsonb_array_elements(pg_temp.door('SdDora', 'staff_read', 'leads')) with ordinality x(e, n);
select test.ok('the list has the hottest first', (select n from lst where id = test.id('lead:hot')::text) < (select n from lst where id = test.id('lead:cold')::text) and (select n from lst where id = test.id('lead:cold')::text) < (select n from lst where id = test.id('lead:won')::text));
select test.ok('or the newest first when asked', (select pg_temp.door('SdDora', 'staff_read', 'leads', '{"sort":"newest"}') -> 0 ->> 'id') = test.id('lead:won')::text);
update app.lead set owner_id = test.id('staff:SdSal') where id = test.id('lead:hot');
select test.ok('another rep''s lead stays out of my list', pg_temp.door('SdSid', 'staff_read', 'leads')::text not like '%' || test.id('lead:hot') || '%');
select test.ok('and out of my summary', app.staff_day(test.id('staff:SdSid'))::text not like '%' || test.id('lead:hot') || '%');

-- ---------------------------------------------------------------- the offer reminder
select pg_temp.mk('OFF', 'offered', 210, 213, '{"cust":"sd2"}');
insert into app.offer (id, booking_id, token, status, sent_at, expires_at, quote, total_cents)
  values (test.id('offer:OFF'), test.id('bk:OFF'), 'tok-sd-off-0123456789abcdef', 'sent', now() - interval '20 hours', now() + interval '13 hours', '{}', 40000);
create function pg_temp.reminders() returns integer language sql as $$ select count(*)::integer from jsonb_array_elements(app.tick_stays() -> 'mails') m where m ->> 'mail' = 'stay_offer_reminder' $$;
select test.eq('too early: 13 hours left', pg_temp.reminders(), 0);
update app.offer set expires_at = now() + interval '11 hours' where id = test.id('offer:OFF');
update app.setting set value = '0' where key = 'offer_reminder_hours';
select test.eq('0 hours: none', pg_temp.reminders(), 0);
update app.setting set value = '12' where key = 'offer_reminder_hours';
select test.eq('11 hours left: one reminder', pg_temp.reminders(), 1);
select test.eq('and never a second', pg_temp.reminders(), 0);
select test.eq('it follows the guest''s choice for stay reminders', app.notify_type_of('stay_offer_reminder'), app.notify_type_of('check_in_soon'));

-- ---------------------------------------------------------------- dates picked, nothing sent
insert into app.visitor_signal (visitor, kind, path, at, detail) values
  ('v-1', 'dates_picked', '/stays/sd-loft', now() - interval '50 minutes', jsonb_build_object('listing', 'sd-loft', 'check_in', current_date + 90, 'check_out', current_date + 93)),
  ('v-2', 'dates_picked', '/stays/sd-loft', now() - interval '50 minutes', jsonb_build_object('listing', 'sd-loft', 'check_in', current_date + 95, 'check_out', current_date + 96, 'refused', true)),
  ('v-3', 'dates_picked', '/stays/sd-loft', now() - interval '5 minutes', jsonb_build_object('listing', 'sd-loft', 'check_in', current_date + 120, 'check_out', current_date + 121)),
  ('v-4', 'dates_picked', '/stays/sd-loft', now() - interval '50 minutes', jsonb_build_object('listing', 'sd-loft', 'check_in', current_date + 130, 'check_out', current_date + 131));
insert into app.lead (id, name, email, form, status, source, visitor) values (test.id('lead:asked'), 'Asked', 'sd.asked@example.test', 'stay_request', 'new', 'website', 'v-4');
create temp table mailn as select count(*) as n from app.notification_outbox;
-- the day turns at midnight: in the first 50 minutes of it there is nothing from today to read
create temp table ab as select app.abandoned_requests() as n;
select test.ok('one To do for the place, the ones who stopped only', extract(hour from now()) = 0 or ((select n from ab) = 1 and exists (select from app.todo where ref like 'abandoned:%' and detail like '2 visitors picked dates today and stopped:%' and detail like '%1 met the minimum%' and role = 'sales')));
select test.eq('the same day makes no second', app.abandoned_requests(), 0);
-- a day that does not exist, typed into the price address, must not stop the job for everyone
insert into app.visitor_signal (visitor, kind, path, at, detail) values ('v-badday', 'dates_picked', '/', now() - interval '1 hour', '{"listing": "sd-loft", "check_in": "2026-02-31", "check_out": "2026-99-99"}');
select test.eq('a day that does not exist does not stop it', app.abandoned_requests(), 0);
delete from app.visitor_signal where visitor = 'v-badday';
select test.eq('nobody is emailed', (select count(*) from app.notification_outbox), (select n from mailn));
insert into app.lead (id, name, email, form, status, source, visitor) values (test.id('lead:wrote'), 'Wrote', 'sd.wrote@example.test', 'contact', 'new', 'website', 'v-1');
create temp table ab2 as select app.abandoned_requests() as n;
select test.ok('one who wrote to us that day: a call back on that lead', extract(hour from now()) = 0 or ((select n from ab2) = 1 and exists (select from app.todo where ref = 'abandoned_lead:' || test.id('lead:wrote'))));
update app.setting set value = '0' where key = 'abandoned_request_minutes';
select test.eq('0 minutes: off', app.abandoned_requests(), 0);

-- ---------------------------------------------------------------- search and files
insert into app.payment (booking_id, kind, method, amount_cents, status, settled_at) values (test.id('bk:ARR'), 'stay', 'etransfer', 15000, 'succeeded', now());
select test.eq('a stay by the guest''s name', pg_temp.door('SdGus', 'staff_read', 'records', '{"kind":"stays","q":"sweep gue"}') ->> 'total', '2');
select test.eq('by the end of a phone number', pg_temp.door('SdGus', 'staff_read', 'records', '{"kind":"stays","q":"5550187"}') ->> 'total', '2');
select test.eq('a percent sign is only a character', pg_temp.door('SdGus', 'staff_read', 'records', '{"kind":"stays","q":"%"}') ->> 'total', '0');
select test.eq('by status', pg_temp.door('SdGus', 'staff_read', 'records', '{"kind":"stays","q":"SD-","status":"confirmed"}') ->> 'total', '1');
select test.throws('guest support cannot list payments', format($$select app.door(%L, 'aal2', 'staff_read', 'records', '{"kind":"payments"}')$$, test.id('staff:SdGus')), 'role');
select test.throws('crew cannot search', format($$select app.door(%L, 'aal2', 'staff_read', 'records', '{"kind":"stays"}')$$, test.id('staff:SdCruz')), 'role');
select test.eq('finance finds the payment', pg_temp.door('SdFin', 'staff_read', 'records', '{"kind":"payments","q":"SD-ARR"}') -> 'rows' -> 0 ->> 'amount_cents', '15000');
select test.ok('contacts are masked on the page', pg_temp.door('SdGus', 'staff_read', 'records', '{"kind":"guests","q":"sweep"}')::text not like '%sweep.guest@%' and pg_temp.door('SdGus', 'staff_read', 'records', '{"kind":"guests","q":"sweep"}')::text not like '%5555550142%');
select test.throws('sales cannot take the stays file', format($$select app.door(%L, 'aal2', 'staff_do', 'records_export', '{"kind":"stays"}')$$, test.id('staff:SdSal')), 'role');
select test.throws('finance cannot take the guest list', format($$select app.door(%L, 'aal2', 'staff_do', 'records_export', '{"kind":"guests"}')$$, test.id('staff:SdFin')), 'role');
select test.ok('an Admin takes the guest list with contacts', pg_temp.door('SdDora', 'staff_do', 'records_export', '{"kind":"guests","q":"sweep"}')::text like '%sd.sweep.guest@example.test%');
select test.ok('the audit log says who, what and how many', exists (select from app.audit_log where actor = test.id('staff:SdDora')::text and action = 'export' and subject = 'guests' and detail ->> 'rows' = '1' and detail ->> 'searched' = 'true'));
select test.ok('and never the words searched for', not exists (select from app.audit_log where detail::text like '%sweep%'));

-- ---------------------------------------------------------------- the nightly sweep
create function pg_temp.keys(b text) returns text[] language sql as $$ select array(select e ->> 'key' from jsonb_array_elements(app.data_issues_of('stay', test.id('bk:' || b))) e order by 1) $$;
select test.eq('a confirmed stay with no signature', pg_temp.keys('ARR'), array['stay_signature']);
select test.eq('an open request with its dates gone', pg_temp.keys('OLD'), array['stay_late']);
update app.booking set paid_at = now() where id = test.id('bk:ARR');
select test.ok('marked paid with $150 of $400', 'stay_money' = any (pg_temp.keys('ARR')));
insert into app.payment (booking_id, kind, method, amount_cents, status, settled_at) values (test.id('bk:ARR'), 'stay', 'etransfer', 25000, 'succeeded', now());
select test.ok('paid in full: quiet', not 'stay_money' = any (pg_temp.keys('ARR')));
insert into app.payment (booking_id, kind, method, amount_cents, status, settled_at) values (test.id('bk:ARR'), 'stay', 'etransfer', 100, 'succeeded', now());
select test.ok('a dollar too much is found', 'stay_money' = any (pg_temp.keys('ARR')));
update app.offer set expires_at = now() - interval '2 hours' where id = test.id('offer:OFF');
select test.eq('an offered request with its offer past the end', pg_temp.keys('OFF'), array['stay_offer']);
delete from app.turnover where booking_id = test.id('bk:ARR');
select test.ok('no turnover job', 'stay_turnover' = any (pg_temp.keys('ARR')));
select app.turnover_make(test.id('bk:ARR'));
insert into app.payment (id, booking_id, kind, method, amount_cents, status) values (test.id('pay:hold'), test.id('bk:OLD'), 'deposit_hold', 'card', 50000, 'held');
update app.booking set status = 'cancelled' where id = test.id('bk:OLD');
select test.eq('a hold left open on a cancelled stay', pg_temp.keys('OLD'), array['stay_hold']);
select test.ok('before three in the morning nothing runs', app.stay_sweep_run((select d + interval '2 hours' from noon)) is null);
create temp table sw as select app.stay_sweep_run((select d + interval '3 hours' from noon), 10000) as j;
select test.ok('a To do for the hold goes to Finance', exists (select from app.todo where kind = 'stay_check' and ref like 'stay_check:' || test.id('bk:OLD') || ':stay_hold:%' and role = 'finance' and done_at is null));
select test.ok('once a night', app.stay_sweep_run((select d + interval '4 hours' from noon)) is null);
update app.payment set status = 'released' where id = test.id('pay:hold');
select app.stay_sweep_run((select d + interval '27 hours' from noon), 10000);
select test.ok('fixed: the To do closes by itself', exists (select from app.todo where ref like 'stay_check:' || test.id('bk:OLD') || ':stay_hold:%' and done_at is not null and closed_note like 'Fixed%'));
select test.ok('the page lists the stays with problems', pg_temp.door('SdDora', 'staff_read', 'data_checks') -> 'stays' @> '[{"number":"SD-ARR"}]');
