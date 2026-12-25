-- 0174 Glance (kit 0.66.0, REQ-120): what the BOOOK app shows outside the app: the Home and Lock Screen widget, and the Lock
-- Screen and Dynamic Island card of the check-in day, the check-out day or the turnover in progress. The first part is the
-- kit's sql/glance.sql.tmpl, unchanged; the second is BOOOK's: who a phone belongs to, the facts of a guest, a property owner
-- and a staff member, and the triggers that make the next minute tick look at their phones. The words are the server's
-- (src/features/mobile/glance-view.ts) and never carry a name, a place, an address or an amount.

-- Glance (kit 0.55.0, REQ-120): the phones that show the brand's widget and its Lock Screen and Dynamic Island card.
-- After platform.sql.tmpl. The tokens are device secrets: server only. No words of a card but its last one are kept.
--   app.glance_phone      one row a phone: its Firebase token, whose it is, the app's version, Apple's push-to-start token, and
--                         the running card (Apple's token for it, what it is about, what it last said)
--   app.glance_card       every card a phone was given. A card is given once: one that was swiped away stays away
--   app.glance_send       what was sent and how it went, 14 days
--   app.glance_phone_put  the app, each time it opens. Answers the cards this phone was given
--   app.glance_card_put   the app: a card runs, or the one the server knows of is gone
--   app.glance_phone_drop sign-out. With no `who`: nobody is signed in on that phone any more, and its token is the only proof it can give
--   app.glance_due        the minute tick: the iPhones to look at, claimed so two ticks never send the same card
--   app.glance_result     what happened to each send
--   app.glance_nudge      something changed for this person: look at their phones on the next tick. The business calls it from
--                         the function or trigger that writes the change
-- `who` is the business's own key for a person: 'client:<id>', 'staff:<id>'. The server checks who is signed in before it calls.
create table app.glance_phone (
  token          text primary key check (length(token) between 20 and 4096 and token !~ '\s'),
  who            text not null check (who ~ '^[a-z][a-z_]{1,19}:\S.{0,199}$'),
  platform       text not null check (platform in ('ios', 'android')),
  app            text check (length(app) <= 40),
  start_token    text check (start_token ~ '^[0-9a-f]{20,}$' and length(start_token) <= 600),
  activity       text check (length(activity) between 1 and 80),
  activity_token text check (activity_token ~ '^[0-9a-f]{20,}$' and length(activity_token) <= 600),
  activity_at    timestamptz,
  key            text check (length(key) <= 100),
  said           text check (length(said) <= 4096),
  checked_at     timestamptz,
  opened_at      timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
create index glance_phone_who on app.glance_phone (who);
create index glance_phone_due on app.glance_phone (checked_at nulls first) where platform = 'ios';
create table app.glance_card (
  token    text not null references app.glance_phone (token) on delete cascade,
  key      text not null check (key ~ '^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$'),
  given_at timestamptz not null default now(),
  ended_at timestamptz,
  ended    text check (ended in ('done', 'swiped', 'eight_hours', 'refused')),
  primary key (token, key)
);
create table app.glance_send (
  id      bigint generated always as identity primary key,
  token   text not null references app.glance_phone (token) on delete cascade,
  event   text not null check (event in ('start', 'update', 'end')),
  key     text not null,
  outcome text not null check (outcome in ('sent', 'gone', 'refused', 'retry')),
  error   text check (length(error) <= 300),
  at      timestamptz not null default now()
);
create index glance_send_token on app.glance_send (token);
create index glance_send_at on app.glance_send (at);
alter table app.glance_phone enable row level security;
alter table app.glance_card enable row level security;
alter table app.glance_send enable row level security;
revoke all on app.glance_phone, app.glance_card, app.glance_send from public, anon, authenticated;
grant select on app.glance_phone, app.glance_card, app.glance_send to service_role;

-- the running card of a phone is over: why goes on the card, the phone's slot is free
create function app.glance_over(p_token text, p_why text) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.glance_card c set ended_at = now(), ended = p_why from app.glance_phone g where g.token = p_token and c.token = g.token and c.key = g.key and c.ended_at is null;
  update app.glance_phone set activity = null, activity_token = null, activity_at = null, key = null, said = null where token = p_token;
$$;

-- p: who, token, platform, app, start (or null), draws (false: the phone does not keep the card's drawing code, so none is started)
create function app.glance_phone_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_token text := btrim(coalesce(p ->> 'token', ''));
  v_who   text := p ->> 'who';
  v_draws boolean := coalesce((p ->> 'draws')::boolean, true);
  v_start text := lower(nullif(p ->> 'start', ''));
  v_old   text;
  g       app.glance_phone;
begin
  if coalesce(p ->> 'platform', '') not in ('ios', 'android') or length(v_token) < 20 or v_token ~ '\s' or coalesce(v_who, '') !~ '^[a-z][a-z_]{1,19}:\S' then
    raise exception 'This phone could not be set up. Update the app and try again.' using errcode = '22023';
  end if;
  if v_start !~ '^[0-9a-f]{20,}$' or length(v_start) > 600 then v_start := null; end if;
  select who into v_old from app.glance_phone where token = v_token for update;
  -- another person signed in on the phone: the cards of the one before are not theirs
  if v_old is distinct from v_who then delete from app.glance_phone where token = v_token; end if;
  insert into app.glance_phone as t (token, who, platform, app, start_token) values (v_token, v_who, p ->> 'platform', left(p ->> 'app', 40), case when v_draws then v_start end)
  on conflict (token) do update set platform = excluded.platform, app = excluded.app, opened_at = now(),
    -- the app hands the start token over when Apple gives it, which is not at every open
    start_token = case when v_draws then coalesce(excluded.start_token, t.start_token) end
  returning * into g;
  -- ten phones a person, the ones opened last: nobody can fill the tick with phones
  delete from app.glance_phone where token in (select token from app.glance_phone where who = v_who and token <> v_token order by opened_at desc, token offset 9);
  if g.activity_at < now() - interval '8 hours' then perform app.glance_over(v_token, 'eight_hours'); g.key := null; end if;
  return jsonb_build_object('showing', g.key, 'seen', (select coalesce(jsonb_agg(c.key order by c.given_at), '[]'::jsonb) from app.glance_card c where c.token = v_token));
end $$;

-- p: who, token, and either {key, activity, live} (the card runs; `live` is Apple's token, which can come later) or {over: 'swiped'} (it is not on
-- the phone any more) or {over: 'done'} (the app ended it: nothing is in progress)
create function app.glance_card_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  g      app.glance_phone;
  v_key  text := p ->> 'key';
  v_id   text := left(p ->> 'activity', 80);
  v_live text := lower(nullif(p ->> 'live', ''));
begin
  select * into g from app.glance_phone where token = p ->> 'token' and who = p ->> 'who' for update;
  if g.token is null then return jsonb_build_object('ok', false); end if;
  if p ->> 'over' in ('swiped', 'done') then
    perform app.glance_over(g.token, p ->> 'over');
    return jsonb_build_object('ok', true);
  end if;
  if coalesce(v_key, '') !~ '^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$' or coalesce(v_id, '') = '' or v_live !~ '^[0-9a-f]{20,}$' or length(v_live) > 600 then
    raise exception 'This card could not be kept.' using errcode = '22023';
  end if;
  insert into app.glance_card (token, key) values (g.token, v_key) on conflict do nothing;
  update app.glance_phone set key = v_key, said = case when key = v_key and activity = v_id then said end, activity = v_id,
    activity_token = coalesce(v_live, case when activity = v_id then activity_token end),
    -- a card the server started has no token until the app has seen it: its 8 hours began when it was sent
    activity_at = case when activity = v_id or (activity is null and key = v_key) then coalesce(activity_at, now()) else now() end
  where token = g.token;
  return jsonb_build_object('ok', true);
end $$;

create function app.glance_phone_drop(p_who text, p_token text) returns void
language sql security definer set search_path = app, pg_temp as $$ delete from app.glance_phone where token = p_token and who = coalesce(p_who, who) $$;

create function app.glance_nudge(p_who text) returns void
language sql security definer set search_path = app, pg_temp as $$ update app.glance_phone set checked_at = null where who = p_who and platform = 'ios' and checked_at is not null $$;

create function app.glance_due(p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  delete from app.glance_phone where opened_at < now() - interval '90 days';
  delete from app.glance_send where at < now() - interval '14 days';
  perform app.glance_over(token, 'eight_hours') from app.glance_phone where activity_at < now() - interval '8 hours';
  with due as (
    select token from app.glance_phone
     where platform = 'ios' and (start_token is not null or activity_token is not null) and (checked_at is null or checked_at < now() - interval '5 minutes')
     order by checked_at nulls first limit least(greatest(coalesce(p_limit, 100), 1), 500) for update skip locked),
  u as (update app.glance_phone g set checked_at = now() from due where g.token = due.token returning g.*)
  select coalesce(jsonb_agg(jsonb_build_object('token', u.token, 'who', u.who, 'app', u.app, 'start', u.start_token, 'activity', u.activity_token, 'activity_at', u.activity_at,
           'key', u.key, 'hash', u.said, 'seen', (select coalesce(jsonb_agg(c.key), '[]'::jsonb) from app.glance_card c where c.token = u.token)) order by u.token), '[]'::jsonb)
    into v from u;
  return v;
end $$;

-- p: [{token, event, key, hash, outcome, error}] (kit glance runLive)
create function app.glance_result(p jsonb) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; n integer := 0; v_token text; v_event text; v_out text;
begin
  for r in select * from jsonb_array_elements(coalesce(p, '[]'::jsonb)) loop
    v_token := r ->> 'token'; v_event := r ->> 'event'; v_out := r ->> 'outcome';
    continue when not exists (select 1 from app.glance_phone where token = v_token);
    insert into app.glance_send (token, event, key, outcome, error) values (v_token, v_event, left(coalesce(r ->> 'key', ''), 100), v_out, left(r ->> 'error', 300));
    n := n + 1;
    continue when v_out = 'retry'; -- our side or an outage: nothing changed, the next look tries again
    if v_event = 'start' then
      -- a refused start is not repeated either; the phone's start token goes only when Apple no longer knows it
      insert into app.glance_card (token, key, ended_at, ended) values (v_token, r ->> 'key', case when v_out <> 'sent' then now() end, case when v_out <> 'sent' then 'refused' end) on conflict do nothing;
      if v_out = 'sent' then update app.glance_phone set key = r ->> 'key', said = r ->> 'hash', activity = null, activity_token = null, activity_at = now() where token = v_token;
      elsif v_out = 'gone' then update app.glance_phone set start_token = null where token = v_token; end if;
    elsif v_out <> 'sent' then
      perform app.glance_over(v_token, 'swiped'); -- Apple no longer knows the card: it was swiped away or it ended
    elsif v_event = 'end' then
      perform app.glance_over(v_token, 'done');
    else
      insert into app.glance_card (token, key) values (v_token, r ->> 'key') on conflict do nothing;
      update app.glance_phone set key = r ->> 'key', said = r ->> 'hash' where token = v_token;
    end if;
  end loop;
  return n;
end $$;
revoke all on function app.glance_over(text, text), app.glance_phone_put(jsonb), app.glance_card_put(jsonb), app.glance_phone_drop(text, text), app.glance_nudge(text), app.glance_due(integer), app.glance_result(jsonb) from public, anon, authenticated;
grant execute on function app.glance_over(text, text), app.glance_phone_put(jsonb), app.glance_card_put(jsonb), app.glance_phone_drop(text, text), app.glance_nudge(text), app.glance_due(integer), app.glance_result(jsonb) to service_role;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ whose phone it is
-- a guest or owner by the account session, a staff member by the id the server read from their own session; never from the body
create function app.glance_who(p_session text, p_staff uuid) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  if p_staff is not null then
    if exists (select from app.staff s where s.id = p_staff and s.active) and not app.is_agent(p_staff) then return 'staff:' || p_staff; end if;
  else
    v := app.account_who(p_session);
    if v is not null then return 'guest:' || v; end if;
  end if;
  raise exception 'Sign in again to continue.' using errcode = '42501';
end $$;

-- the sign-in the phone was opened with, as its hash: when that sign-in ends, the phone shows nothing more of the person
alter table app.glance_phone add column session text check (length(session) <= 200);
-- the app opened: keep the phone (one with no alert address is only read) and answer what it shows
create function app.glance_open(p_session text, p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_who text := app.glance_who(p_session, p_staff); v jsonb := '{"showing": null, "seen": []}'; v_card boolean;
begin
  -- of the staff only a crew member has a card: another staff phone gives the tick nothing to look at
  v_card := p_staff is null or exists (select from app.staff where id = p_staff and role = 'crew');
  if length(coalesce(p ->> 'token', '')) >= 20 then
    v := app.glance_phone_put(p || jsonb_build_object('who', v_who, 'draws', v_card and coalesce((p ->> 'draws')::boolean, true)));
    update app.glance_phone set session = case when p_staff is null then app.token_hash(p_session) else p ->> 'session' end where token = btrim(p ->> 'token');
  end if;
  return v || jsonb_build_object('facts', app.glance_facts(v_who));
end $$;
-- the minute tick asks here: a phone whose sign-in ended (signed out, expired, ended by the hub) belongs to nobody first, so its card is taken away
create function app.glance_look(p_limit integer) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.glance_phone g set who = 'over:' || split_part(g.who, ':', 2), checked_at = null
   where g.who not like 'over:%' and not case when g.who like 'guest:%'
     then exists (select from app.customer_session s where s.token_hash = g.session and s.ended_at is null and s.expires_at > now())
     else exists (select from app.staff_app_session s where s.token_hash = g.session and s.expires_at > now() and app.session_ok(s.sid, s.staff_id)) end;
  return app.glance_due(p_limit);
end $$;
create function app.glance_card_save(p_session text, p_staff uuid, p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select app.glance_card_put(p || jsonb_build_object('who', app.glance_who(p_session, p_staff))) $$;

-- ------------------------------------------------------------------ what a phone may know: references, counts, times, states
-- the card of a day starts 7 hours before its time and not before 08:00 (2 hours before an earlier time): iOS takes a card away after 8 hours
create function app.glance_from(p_at timestamptz) returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(p_at - interval '7 hours', least(((p_at at time zone 'America/Toronto')::date + time '08:00') at time zone 'America/Toronto', p_at - interval '2 hours')) $$;
create function app.glance_stays(p_customer uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.in_at, x.id), '[]'::jsonb) from (
    select k.id, k.number, k.status, t.in_at, t.out_at, app.glance_from(t.in_at) as in_from, app.glance_from(t.out_at) as out_from,
      (select o.expires_at from app.offer o where o.booking_id = k.id and o.status = 'sent' and o.expires_at > now() and k.status = 'offered' order by o.sent_at desc limit 1) as answer_by,
      k.status in ('accepted', 'confirmed', 'checked_in') and k.source <> 'owner' and app.booking_paid_cents(k.id) < coalesce(k.total_cents, k.estimate_cents) as pay,
      k.status in ('accepted', 'confirmed', 'checked_in') and k.source <> 'owner' and coalesce((app.setting('guest_id_required'))::boolean, true)
        and not exists (select from app.guest_id g where g.booking_id = k.id and g.status in ('submitted', 'approved')) as photo_id
    from app.booking k, lateral (select (k.check_in + app.stay_time(k, true)::time) at time zone 'America/Toronto' as in_at, (k.check_out + app.stay_time(k, false)::time) at time zone 'America/Toronto' as out_at) t
    where k.customer_id = p_customer and not k.is_placeholder and k.status in ('needs_info', 'offered', 'accepted', 'confirmed', 'checked_in') and k.check_out >= (now() at time zone 'America/Toronto')::date
    order by k.check_in, k.id limit 6) x $$;
create function app.glance_owner(p_customer uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'to_sign', (select count(*) from app.party_agreement a where a.owner_id = o.id and a.status = 'sent'),
    -- the same rule as the owner's own To do list (owner_home, src/lib/owner-todo.ts)
    'bank', not (exists (select from app.connect_account c where c.party_id = o.id and c.payouts_enabled) or app.payout_bank_of(o.id) is not null or exists (select from app.payout_bank b where b.party_id = o.id and b.is_current)),
    'changes', (select count(*) from app.listing l where l.owner_id = o.id and l.review = 'changes'),
    'moves', (select coalesce(jsonb_agg(jsonb_build_object('number', m.number, 'kind', m.kind, 'at', m.at) order by m.at, m.number), '[]'::jsonb) from (
      select k.number, d.kind, d.at from app.booking k join app.listing l on l.id = k.listing_id,
        lateral (select 'in' as kind, (k.check_in + app.stay_time(k, true)::time) at time zone 'America/Toronto' as at, k.check_in as day where k.status = 'confirmed'
                 union all select 'out', (k.check_out + app.stay_time(k, false)::time) at time zone 'America/Toronto', k.check_out) d
      where l.owner_id = o.id and k.status in ('confirmed', 'checked_in') and not k.is_placeholder and d.day >= (now() at time zone 'America/Toronto')::date order by d.at, k.number limit 3) m))
  from app.owner o where o.customer_id = p_customer and o.status <> 'ended' $$;
create function app.glance_facts(p_who text) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_id uuid := split_part(p_who, ':', 2)::uuid; s app.staff; v_today date := (now() at time zone 'America/Toronto')::date;
begin
  if p_who like 'guest:%' and exists (select from app.customer c where c.id = v_id and c.deleted_at is null) then
    return jsonb_build_object('kind', 'guest', 'stays', app.glance_stays(v_id), 'owner', app.glance_owner(v_id),
      -- dates people asked this person's own business for
      'asks', (select count(*) from app.supply_ask a join app.supply_request r on r.id = a.request_id join app.supply_item i on i.id = a.item_id join app.supply_business b on b.id = i.business_id
                where b.customer_id = v_id and a.answer is null and r.status = 'open'));
  elsif p_who like 'staff:%' then
    select * into s from app.staff x where x.id = v_id and x.active and not exists (select from app.revoked_sessions where sid = 'staff:' || x.id);
    if s.role = 'crew' then
      -- the one in progress, then their own, then the ones nobody has
      return jsonb_build_object('kind', 'crew', 'turnovers', (select coalesce(jsonb_agg(to_jsonb(x) order by x.status = 'started' desc, x.mine desc, x.due_at, x.id), '[]'::jsonb) from (
        select t.id, k.number, t.status, t.due_at, t.started_at, t.assignee_staff_id is not null as mine
          from app.turnover t join app.booking k on k.id = t.booking_id
         where (t.assignee_staff_id = s.id or (t.assignee_staff_id is null and t.status = 'open')) and t.status <> 'done' and k.status not in ('cancelled', 'declined') and (t.status = 'started' or k.check_out <= v_today + 14)
         order by t.status = 'started' desc, t.assignee_staff_id is not null desc, t.due_at, t.id limit 4) x));
    elsif s.id is not null then
      -- the person's own day (0148), counts only
      return jsonb_build_object('kind', 'staff', 'parts', (select coalesce(jsonb_agg(jsonb_build_object('title', d ->> 'title', 'url', split_part(d ->> 'url', '?', 1), 'count', d -> 'count') order by n), '[]'::jsonb)
        from jsonb_array_elements(app.staff_day(s.id)) with ordinality y(d, n)));
    end if;
  end if;
  return '{"kind": "none"}'; -- access ended: an empty widget, and a running card ends
end $$;

-- ------------------------------------------------------------------ a change here is looked at on the next minute
create function app.glance_booking_moved() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin perform app.glance_nudge('guest:' || new.customer_id); return null; end $$;
create trigger booking_glance after insert or update of status, check_in, check_out, listing_id, customer_id, in_time_agreed, out_time_agreed on app.booking for each row when (new.customer_id is not null) execute function app.glance_booking_moved();
create function app.glance_turnover_moved() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.assignee_staff_id is not null then perform app.glance_nudge('staff:' || new.assignee_staff_id); end if;
  if old.assignee_staff_id is distinct from new.assignee_staff_id and old.assignee_staff_id is not null then perform app.glance_nudge('staff:' || old.assignee_staff_id); end if;
  return null;
end $$;
create trigger turnover_glance after update of status, assignee_staff_id, due_at on app.turnover for each row execute function app.glance_turnover_moved();
-- a deleted account takes its phones with it
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$delete from app.push_device where customer_id = v;$o$, $n$delete from app.push_device where customer_id = v;
  delete from app.glance_phone where who in ('guest:' || v, 'over:' || v);$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('glance_who', 'glance_open', 'glance_look', 'glance_card_save', 'glance_from', 'glance_stays', 'glance_owner', 'glance_facts', 'glance_booking_moved', 'glance_turnover_moved') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 174, applied_at = now();
