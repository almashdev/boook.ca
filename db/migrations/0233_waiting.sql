-- 0233 Nobody waits without an end, and nothing goes out too late (REQ-135; the CarmaCars checks of Dec 25 and 26 repeated here).
--   1. a chat nobody answers: the team is told again every hour of the day, the person gets one message that we still have it,
--      it never closes by itself while they wait, and its To do closes with the answer or when a person closes the chat
--   2. a photo ID a person approved in the last year counts for the guest's next stays
--   3. an email about today is not sent tomorrow, and Admins hear the first time the mail service refuses
--   4. a phone alert that can wait does not wake a guest at night
--   5. "Only a person writes": no automatic follow-up, marketing or agent message to that person
--   6. the shared line opens the person who booked last with that number, not the oldest record
--   7. a job says when it last did something, not only that it ran
--   9. one email never goes out twice when two runs read the queue at once, and staff see where a chat answer goes
--   8. a drafted social caption opens with the words people search for
-- Test: db/tests/99_waiting.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('chat_again_minutes', '60', 'Tell the team again about an unanswered chat every this many minutes, 08:00 to 22:00', false),
  ('chat_holding_minutes', '30', 'Tell the person once that we still have their message after this many minutes (0 is off)', false),
  ('guest_id_keep_days', '365', 'Days an approved photo ID counts for the next stays of the same guest (0 is off)', false),
  ('push_night', '{"from": 22, "until": 8}', 'Night hours: a phone alert that can wait goes out in the morning', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ 5. only a person writes
create table app.person_only (
  id uuid primary key default gen_random_uuid(),
  email text, phone text, by_staff uuid references app.staff (id) on delete set null, at timestamptz not null default now(),
  check (email is not null or phone is not null)
);
create unique index person_only_email on app.person_only (email) where email is not null;
create index person_only_phone on app.person_only (phone) where phone is not null;
create index person_only_by_staff on app.person_only (by_staff);
alter table app.person_only enable row level security;
revoke all on app.person_only from public, anon, authenticated;
grant select, insert, update, delete on app.person_only to service_role;

create function app.only_person_writes(p_email text, p_phone text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select from app.person_only o where o.email = lower(btrim(p_email)) or o.phone = p_phone) $$;
revoke execute on function app.only_person_writes(text, text) from public, anon, authenticated;
grant execute on function app.only_person_writes(text, text) to service_role;

create function app.d_person_only(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid := (p ->> 'id')::uuid; v_on boolean := coalesce((p ->> 'on')::boolean, false); v_mail text; v_phone text; v_what text;
begin
  perform app.need_role('guest_support', 'sales', 'operations');
  select lower(btrim(l.email)), nullif(btrim(l.phone), ''), 'lead' into v_mail, v_phone, v_what from app.lead l where l.id = v_id and app.lead_seen(l.owner_id);
  if not found then select lower(btrim(c.email)), nullif(btrim(c.phone), ''), 'booking' into v_mail, v_phone, v_what from app.booking k join app.customer c on c.id = k.customer_id where k.id = v_id; end if;
  if v_what is null then raise exception 'That person was not found.'; end if;
  v_mail := nullif(v_mail, '');
  if v_mail is null and v_phone is null then raise exception 'There is no email or phone number to keep this for.'; end if;
  delete from app.person_only where email = v_mail or phone = v_phone;
  if v_on then insert into app.person_only (email, phone, by_staff) values (v_mail, v_phone, app.me()); end if;
  perform app.activity_add(case when v_on then 'paused' else 'resumed' end, v_what, v_id::text, case when v_on then 'Only a person writes from now on' else 'Automatic messages are on again' end,
    case v_what when 'lead' then '/staff/leads/' else '/staff/requests/' end || v_id, app.me());
  perform app.live_bump(array['leads', 'requests']);
  return jsonb_build_object('on', v_on);
end $$;
revoke execute on function app.d_person_only(jsonb) from public, anon, authenticated;
grant execute on function app.d_person_only(jsonb) to service_role;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:chat_close' then return app.d_chat_close(p);$o$, $n$    when 'staff_do:chat_close' then return app.d_chat_close(p);
    when 'staff_do:person_only' then return app.d_person_only(p);$n$);
select pg_temp.patch_fn('app._agent_opted_out(text, text)'::regprocedure, 'select exists (select 1 from app.email_suppression s', 'select app.only_person_writes(p_email, p_phone) or exists (select 1 from app.email_suppression s');
select pg_temp.patch_fn('app.lead_quiet(app.lead_who)'::regprocedure, 'or exists (select from app.staff s', 'or app.only_person_writes(p.email, p.phone) or exists (select from app.staff s');
select pg_temp.patch_fn('app.email_may_send(text, text)'::regprocedure, $o$and not (p_category = 'marketing' and app.email_texted_stop(p_address))$o$, $n$and not (p_category = 'marketing' and (app.email_texted_stop(p_address) or app.only_person_writes(p_address, null)))$n$);
select pg_temp.patch_fn('app.s_lead(jsonb)'::regprocedure, $o$'me', app.me(),$o$, $n$'me', app.me(), 'person_only', app.only_person_writes(d.email, d.phone),$n$);
select pg_temp.patch_fn('app.stay_ops(uuid)'::regprocedure, $o$'helped', app.stay_helped(p_booking),$o$, $n$'helped', app.stay_helped(p_booking),
    'person_only', (select app.only_person_writes(c.email, c.phone) from app.booking b join app.customer c on c.id = b.customer_id where b.id = p_booking),$n$);

-- ------------------------------------------------------------------ 1. a chat nobody answers
alter table app.reply_event add column again_at timestamptz, add column held_at timestamptz;
select pg_temp.patch_fn('app.reply_out(jsonb)'::regprocedure, $o$and replied_at is null;$o$, $n$and replied_at is null;
  update app.todo set done_at = now(), closed_note = 'Answered' where source = 'reply_unanswered:' || (p ->> 'channel') || ':' || left(p ->> 'ref', 120) and done_at is null;$n$);
select pg_temp.patch_fn('app.d_chat_close(jsonb)'::regprocedure, $o$if not found then raise exception 'That chat is closed already.'; end if;$o$, $n$if not found then raise exception 'That chat is closed already.'; end if;
  perform app.reply_out(jsonb_build_object('channel', 'chat', 'ref', t.id::text, 'by', 'person'));$n$);
-- a new message on a conversation that was answered starts the count again
select pg_temp.patch_fn('app.reply_in(jsonb)'::regprocedure, 'replied_by = null, alerted = false', 'replied_by = null, alerted = false, again_at = null, held_at = null');
-- it closed after a day without an answer, with "The chat is closed" to the person who waited
do $do$ declare f record; n integer := 0; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'app' and position('app.setting(''chat_idle_close_hours'')' in p.prosrc) > 0 loop
    perform pg_temp.patch_fn(f.sig, $o$where x.status <> 'closed' and x.last_at <$o$, $n$where (x.status = 'open' or (x.status = 'waiting' and x.last_at < now() - interval '14 days')) and x.last_at <$n$); n := n + 1;
  end loop;
  if n <> 1 then raise exception 'the function that closes chats was not found once'; end if;
end $do$;

-- every minute, after reply_watch: tell the team again, and the person once. It returns the emails the server sends.
create function app.chat_waits(p_now timestamptz default now()) returns jsonb language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare r record; v_mail jsonb := '[]'::jsonb; v_hour integer := extract(hour from p_now at time zone 'America/Toronto'); v_again integer := app.setting_int('chat_again_minutes'); v_hold integer := app.setting_int('chat_holding_minutes');
  v_say constant text := 'Thank you for waiting. We still have your message, and a person on our team will answer it here.';
begin
  for r in select e.id as event, e.received_at, e.again_at, e.held_at, t.*, k.number, c.email as c_email, c.phone as c_phone
             from app.reply_event e join app.chat_thread t on t.id::text = e.ref left join app.booking k on k.id = t.booking_id left join app.customer c on c.id = t.customer_id
            where e.channel = 'chat' and e.replied_at is null and t.status = 'waiting' and e.received_at < p_now - make_interval(mins => least(v_again, coalesce(nullif(v_hold, 0), v_again))) for update of e skip locked loop
    if v_again > 0 and v_hour >= 8 and v_hour < 22 and coalesce(r.again_at, r.received_at) < p_now - make_interval(mins => v_again) then
      update app.reply_event set again_at = p_now where id = r.event;
      perform app.alert_raise('chat_waiting', 'Still waiting for an answer: ' || coalesce(r.name, 'a visitor') || coalesce(' on ' || r.number, ''),
        'They wrote ' || to_char(r.received_at at time zone 'America/Toronto', 'Mon FMDD, FMHH12:MI am') || '.', '/staff/inbox/' || r.id, 'chat:' || r.id || ':again:' || to_char(p_now, 'YYYYMMDDHH24MI'));
    end if;
    if v_hold > 0 and r.held_at is null and r.received_at between p_now - interval '1 day' and p_now - make_interval(mins => v_hold) and not app.only_person_writes(coalesce(r.email, r.c_email), r.c_phone) then
      update app.reply_event set held_at = p_now where id = r.event;
      insert into app.chat_message (thread_id, author, body) values (r.id, 'system', v_say);
      if r.booking_id is not null and r.customer_id is not null then
        perform app.notice_add(r.customer_id, null, 'chat_reply', 'We still have your message about stay ' || r.number, v_say, '/account/stays/' || r.number || '#messages', false, '{}'::jsonb, 'chathold:' || r.event || ':' || extract(epoch from r.received_at)::bigint);
      elsif r.email is not null and (r.guest_seen_at is null or r.guest_seen_at < p_now - interval '2 minutes') then
        v_mail := v_mail || jsonb_build_object('email', r.email, 'name', r.name, 'body', v_say, 'once', 'chathold:' || r.event || ':' || extract(epoch from r.received_at)::bigint);
      end if;
    end if;
  end loop;
  return v_mail;
end $$;
revoke execute on function app.chat_waits(timestamptz) from public, anon, authenticated;
grant execute on function app.chat_waits(timestamptz) to service_role;

-- ------------------------------------------------------------------ 2. an approved ID counts for the next stay
alter table app.guest_id add column from_booking uuid references app.booking (id) on delete set null, add column carry boolean not null default true;
create index guest_id_from_booking on app.guest_id (from_booking);
create function app.guest_id_carry() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.guest_id (booking_id, customer_id, status, submitted_at, reviewed_by, reviewed_at, from_booking)
  select new.id, g.customer_id, 'approved', g.submitted_at, g.reviewed_by, g.reviewed_at, coalesce(g.from_booking, g.booking_id)
    from app.guest_id g where g.customer_id = new.customer_id and g.booking_id <> new.id and g.status = 'approved' and g.carry and g.reviewed_at > now() - make_interval(days => app.setting_int('guest_id_keep_days'))
     -- a later ID that was refused, or waits, stops it: a person looks again
     and not exists (select from app.guest_id x where x.customer_id = g.customer_id and x.status <> 'approved' and greatest(x.submitted_at, x.reviewed_at) >= g.reviewed_at)
   order by g.reviewed_at desc limit 1
  on conflict (booking_id) do nothing;
  return new;
end $$;
revoke execute on function app.guest_id_carry() from public, anon, authenticated;
grant execute on function app.guest_id_carry() to service_role;
create trigger booking_guest_id_carry after update of status on app.booking for each row when (new.status in ('accepted', 'confirmed') and old.status is distinct from new.status) execute function app.guest_id_carry();
-- the ID showed the old name: with a new name it is asked for again
create function app.guest_id_new_name() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin update app.guest_id set carry = false where customer_id = new.id and carry; return new; end $$;
revoke execute on function app.guest_id_new_name() from public, anon, authenticated;
grant execute on function app.guest_id_new_name() to service_role;
create trigger customer_guest_id_name after update of name on app.customer for each row when (lower(btrim(old.name)) is distinct from lower(btrim(new.name)) and old.name is not null) execute function app.guest_id_new_name();
select pg_temp.patch_fn('app.stay_ops(uuid)'::regprocedure, $o$jsonb_build_object('status', g.status, 'reason', g.reason,$o$, $n$jsonb_build_object('status', g.status, 'reason', g.reason, 'from', (select b.number from app.booking b where b.id = g.from_booking),$n$);
-- staff can still ask for the ID again on a stay that took it over
select pg_temp.patch_fn('app.d_id_review(jsonb)'::regprocedure, $o$where booking_id = (p ->> 'id')::uuid and status = 'submitted' returning * into g;$o$, $n$, from_booking = null
  where booking_id = (p ->> 'id')::uuid and (status = 'submitted' or (not v_ok and status = 'approved' and from_booking is not null)) returning * into g;$n$);

-- ------------------------------------------------------------------ 3. email about today
create table app.mail_late (template text primary key, hours integer not null check (hours between 1 and 240));
alter table app.mail_late enable row level security;
revoke all on app.mail_late from public, anon, authenticated;
grant select, insert, update on app.mail_late to service_role;
insert into app.mail_late (template, hours) values ('check_out_due', 6), ('late_check_out_notice', 6), ('check_in_soon', 24), ('stay_offer_reminder', 12), ('payment_reminder', 24), ('finish_request', 24), ('dates_open', 24),
  ('staff_daily', 12), ('admin_digest', 20), ('notice_digest', 24), ('holiday_greeting', 20);
alter table app.notification_outbox add column expires_at timestamptz;
create function app.outbox_expiry() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if new.expires_at is null then select new.created_at + make_interval(hours => m.hours) into new.expires_at from app.mail_late m where m.template = new.template; end if;
  return new;
end $$;
revoke execute on function app.outbox_expiry() from public, anon, authenticated;
grant execute on function app.outbox_expiry() to service_role;
create trigger notification_outbox_expiry before insert on app.notification_outbox for each row execute function app.outbox_expiry();
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$from (select * from app.notification_outbox where status = 'queued' and send_after <= now()$o$, $n$from (select * from app.notification_outbox where status = 'queued' and send_after <= now() and (expires_at is null or expires_at > now())$n$);
create function app.mail_drop_late() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  update app.notification_outbox set status = 'failed', last_error = left('Too late to help, so not sent. ' || coalesce(last_error, ''), 500) where status = 'queued' and expires_at <= now();
  get diagnostics n = row_count;
  if n > 0 then perform app.alert_raise('site_health', 'Email was not sent in time', n || ' email' || case when n = 1 then '' else 's' end || ' about that day did not go out in time, so nobody gets it late. Open Admin, Email log.', '/admin/email', 'outbox-late:' || current_date); end if;
  return n;
end $$;
revoke execute on function app.mail_drop_late() from public, anon, authenticated;
grant execute on function app.mail_drop_late() to service_role;
-- the first refusal, not the sixth twelve hours later. The words of the mail service, without an address in them.
select pg_temp.patch_fn('app.outbox_result(jsonb)'::regprocedure, $o$  if exists (select from jsonb_array_elements(p) o2 where o2 ->> 'status' = 'failed') then$o$, $n$  if exists (select from jsonb_array_elements(p) o2 where o2 ->> 'status' = 'retry') then
    perform app.alert_raise('site_health', 'The mail service refused an email', 'It is tried again by itself. It said: ' || (select left(regexp_replace(o2 ->> 'error', '[^\s<>@]+@[^\s<>@]+', 'an address', 'g'), 200) from jsonb_array_elements(p) o2 where o2 ->> 'status' = 'retry' limit 1), '/admin/email', 'outbox-refused:' || current_date);
  end if;
  if exists (select from jsonb_array_elements(p) o2 where o2 ->> 'status' = 'failed') then$n$);

-- ------------------------------------------------------------------ 4. phone alerts at night
alter table app.push_outbox add column can_wait boolean not null default false;
create function app.push_is_night(p_now timestamptz) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select case when f = u then false when f > u then h >= f or h < u else h >= f and h < u end
    from (select (app.setting('push_night') ->> 'from')::integer as f, (app.setting('push_night') ->> 'until')::integer as u, extract(hour from p_now at time zone 'America/Toronto')::integer as h) x $$;
revoke execute on function app.push_is_night(timestamptz) from public, anon, authenticated;
grant execute on function app.push_is_night(timestamptz) to service_role;
-- an alert that belongs to a notice waits unless the notice is urgent, about money or a booking, or an answer to a message
select pg_temp.patch_fn('app.push_queue(uuid, text, text, text, text)'::regprocedure, $o$insert into app.push_outbox (device_id, title, body, url, tag) select d.id, left(p_title, 120), left(p_body, 240), p_url, p_tag from$o$,
  $n$insert into app.push_outbox (device_id, title, body, url, tag, can_wait) select d.id, left(p_title, 120), left(p_body, 240), p_url, p_tag,
      exists (select from app.notice n where p_tag = 'notice:' || n.id and not n.urgent and n.code <> 'chat_reply' and (n.plan ->> 'locked') = 'false') from$n$);
select pg_temp.patch_fn('app.push_due(integer)'::regprocedure, $o$and created_at > now() - interval '1 day' order by$o$, $n$and created_at > now() - interval '1 day' and not (can_wait and app.push_is_night(now())) order by$n$);

-- ------------------------------------------------------------------ 6. whose call it is
select pg_temp.patch_fn('app.api_customer_lookup(jsonb)'::regprocedure, 'order by c.created_at limit 1', 'order by coalesce((select max(k.placed_at) from app.booking k where k.customer_id = c.id), c.created_at) desc, c.id limit 1');

-- ------------------------------------------------------------------ 7. what a job did
alter table app.job_run add column last_did_at timestamptz, add column last_did text check (length(last_did) <= 200);
select pg_temp.patch_fn('app.job_results(jsonb)'::regprocedure, $o$    returning fails_in_row into v_fails;$o$, $n$    returning fails_in_row into v_fails;
    if r ->> 'did' is not null then update app.job_run set last_did_at = now(), last_did = left(r ->> 'did', 200) where name = r ->> 'name'; end if;$n$);
select pg_temp.patch_fn('app.s_health(jsonb)'::regprocedure, $o$'last_ok_at', last_ok_at,$o$, $n$'last_ok_at', last_ok_at, 'last_did_at', last_did_at, 'last_did', last_did,$n$);
-- a notice whose email could not be queued is due again, for a day
create function app.notices_again(p_ids bigint[]) returns integer language sql security definer set search_path = app, pg_temp as $$
  with u as (update app.notice set emailed = false where id = any (p_ids) and created_at > now() - interval '1 day' returning 1) select count(*)::integer from u $$;
revoke execute on function app.notices_again(bigint[]) from public, anon, authenticated;
grant execute on function app.notices_again(bigint[]) to service_role;
-- a topic the writer could not finish rests for 30 days, so the next one gets its turn
create table app.note_rest (topic_id text primary key check (length(topic_id) <= 200), at timestamptz not null default now(), why text check (length(why) <= 300));
alter table app.note_rest enable row level security;
revoke all on app.note_rest from public, anon, authenticated;
grant select, insert, update on app.note_rest to service_role;
create function app.note_resting() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(topic_id), '[]'::jsonb) from app.note_rest where at > now() - interval '30 days' $$;
create function app.note_rest_add(p_topic text, p_why text) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.note_rest (topic_id, why) values (left(p_topic, 200), left(p_why, 300)) on conflict (topic_id) do update set at = now(), why = excluded.why $$;
revoke execute on function app.note_resting(), app.note_rest_add(text, text) from public, anon, authenticated;
grant execute on function app.note_resting(), app.note_rest_add(text, text) to service_role;

-- ------------------------------------------------------------------ 8. a caption opens with the words people search for
select pg_temp.patch_fn('app.social_compose(integer, text, date)'::regprocedure, $o$'Staying in ' || coalesce(x ->> 'name', 'the city') || '? Furnished places for$o$, $n$'Short term rentals in ' || coalesce(x ->> 'name', 'the city') || ': furnished places for$n$);
select pg_temp.patch_fn('app.social_compose(integer, text, date)'::regprocedure, $o$'Own a condo, a house or a cottage you do not use all year? BOOOK lists it,$o$, $n$'Property management for your condo, house or cottage: BOOOK lists it,$n$);
select pg_temp.patch_fn('app.social_compose(integer, text, date)'::regprocedure, $o$'How a BOOOK stay works: ask$o$, $n$'How to book a furnished rental: ask$n$);
select pg_temp.patch_fn('app.social_compose(integer, text, date)'::regprocedure, $o$'Arriving late? The way in$o$, $n$'Self check-in, also late at night: the way in$n$);
select pg_temp.patch_fn('app.social_compose(integer, text, date)'::regprocedure, $o$'Between every stay our team$o$, $n$'Cleaned between every stay: our team$n$);

-- ------------------------------------------------------------------ 9. the reader takes the emails it reads
-- a second run in the same minute gets the others. A run that died gives its emails back after 10 minutes; send_after
-- stays as it is, so the alert about waiting email still counts them.
alter table app.notification_outbox add column claimed_until timestamptz;
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, ' STABLE SECURITY DEFINER', ' SECURITY DEFINER');
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$  select jsonb_build_object(
    'rows',$o$, $n$  with due as (select id from app.notification_outbox where status = 'queued' and send_after <= now() and (expires_at is null or expires_at > now()) and (claimed_until is null or claimed_until <= now())
               and (template is distinct from 'supply_invite' or (app.setting_bool('supply_invites_on') and created_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'))
             order by (category = 'marketing'), send_after limit p_limit for update skip locked),
  taken as (update app.notification_outbox o set claimed_until = now() + interval '10 minutes' from due d where o.id = d.id returning o.id)
  select jsonb_build_object(
    'rows',$n$);
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$from (select * from app.notification_outbox where status = 'queued' and send_after <= now() and (expires_at is null or expires_at > now())
               and (template is distinct from 'supply_invite' or (app.setting_bool('supply_invites_on') and created_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'))
             order by (category = 'marketing'), send_after limit p_limit) o)$o$, $n$from (select * from app.notification_outbox where id in (select id from taken) order by (category = 'marketing'), send_after) o)$n$);
select pg_temp.patch_fn('app.outbox_result(jsonb)'::regprocedure, '      attempts = attempts + case', '      claimed_until = null, attempts = attempts + case');
-- where an answer in the chat goes: a stopped or bounced address is said before the reply is typed
select pg_temp.patch_fn('app.s_thread(jsonb)'::regprocedure, $o$'email', t.email, 'page'$o$, $n$'email', t.email, 'mail_ok', app.email_may_send(coalesce(t.email, (select c.email from app.customer c where c.id = t.customer_id)), 'transactional'), 'page'$n$);

update app.schema_marker set version = 233, applied_at = now();
