-- 0195 The deposit and the start of a stay (REQ-112; reference platform REQ-1361, 1367, 1382, 1390).
-- A refused deposit hold is tried again sooner near check-in, and the guest can place it with the same card or another one.
-- A changed deposit replaces the hold. A hold is not let go while somebody wrote about damage, a claim is open, the crew
-- found damage or money is owed. Staff see Good to go or Not yet before a check-in. A stay that is not ready near its start,
-- a guest who waits at the door and a check-in, a check-out or a turnover nobody recorded are followed up by themselves. A refused photo ID asks for the exact
-- fix. The damage words and the watch come from the kit (start-watch, 0.80.0).
-- Test: db/tests/76_deposit_start.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ================================================================ from the kit: start-watch.sql.tmpl (0.80.0)
-- The start of a rental, a stay or a job (kit 0.80.0, REQ-112; reference platform REQ-1084, 1274, 1275, 1381, 1384).
-- After alerts.sql.tmpl. No placeholders.
--   app.damage_words(text, more)  the words about damage in a message, or null. A deposit waits while a customer or staff
--                                 message since the start has some, until a person says it is not damage to charge.
--   app.says_here(text)           "I'm here", "nobody is here", "waiting outside": the customer stands at the door.
--   app.watch_sync(kind, rows)    what is wrong right now, as the brand's own query sees it. Each thing opens one To do and
--                                 an alert that comes back until somebody closes the To do; the To do closes by itself
--                                 when the thing is no longer in the list.

-- A quoted email, "no damage", "damage waiver" and "damage deposit" are not about damage. p_more: the brand's own words, a
-- regular expression ('stain(s|ed)?|torn').
create function app.damage_words(p_text text, p_more text default null) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  with c as (
    select regexp_replace(regexp_replace(regexp_replace(regexp_replace(translate(left(coalesce(p_text, ''), 20000), '’‘', ''''''),
             '(\n|^)\s*(-{3,} ?(Original|Forwarded) ?[Mm]essage|_{10,}\s*\n|From: [^\n]*\n(Sent|Date): )[\s\S]*', ''),
             '(^|\n)\s*On [^\n]*[0-9][^\n]*wrote:', '', 'g'),
             '(^|\n)>[^\n]*', '', 'g'),
             '\m(no|not any|without( any)?|zero|any) (new |visible |other )?(damages?|scratch(es)?|dents?|cracks?|marks?|accidents?)(,? ?(or |nor |and )?(any |new )?(damages?|scratch(es)?|dents?|cracks?|marks?|accidents?))*\M|\m(not|isn''t|wasn''t|aren''t|never|didn''t|nothing( is| was)?|did not|don''t) (damaged?|broken?|break|cracked|crack|scratched|scratch|dented|torn|ripped|bent)(,? (or |nor |and )?(damaged?|broken?|break|cracked|crack|scratched|scratch|dented|torn|ripped|bent))*\M|\m(accidental )?damage (waiver|protection|coverage|cover|policy|deposit|hold)\M|\mdamages? deposit\M|\mby accident\M|\mscratch that\M|\mtorn between\M', ' ', 'gi') as t),
  m as (select t, regexp_instr(t, '\m(damag(e|es|ed|ing)|scratch(es|ed)?|dent(s|ed)?|scrap(ed|es)|crash(ed)? (it|into)|accidents?|crack(s|ed)?|shattered|smash(ed)?|broke|broken|snapped|bent|ripped|torn|chipped|leaking|burn(t|ed)|repair(s|ed|ing)?|stopped working|(it|item|unit|machine|tool|camera|battery|motor|engine|screen|button|switch) (does|did|do)(n''t| not) (work|turn on|start)' || coalesce('|' || nullif(p_more, ''), '') || ')\M', 1, 1, 0, 'i') as at from c)
  select case when at > 0 then btrim(case when at > 71 then '...' else '' end || regexp_replace(substr(t, greatest(at - 70, 1), 200), '\s+', ' ', 'g')
                                     || case when length(t) > greatest(at - 70, 1) + 199 then '...' else '' end) end from m $$;

-- Said at the door, so the words end the thought: "I'm here", not "I'm here to help".
create function app.says_here(p_text text) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  with t as (select translate(left(coalesce(p_text, ''), 5000), '’‘', '''''') as x)
  select x ~* ('\m(i''?m|i am|we''?re|we are)( already| just)? ((here|outside|downstairs)|at the (location|office|address|place|door|gate|entrance|building))( now| already| waiting)?\s*([.,!?\n]|$|(and|but|where|can|please|is|are)\M)'
            || '|\m(i|we)(''?ve| have|''?ve just| have just| just)? arrived\M|\mjust arrived\M'
            || '|\m(no ?one|nobody|noone)( is|''?s)? (here|there|around|answering|at the (location|office|address|place|door|gate|entrance|building))\M'
            || '|\m(waiting|standing) (here|outside)\M(?! (of|for the) )|\mwaiting for (you|someone|anyone) (here|outside|at the (door|gate|entrance))') from t $$;

create table app.watch_open (
  kind       text not null,
  key        text not null check (char_length(key) between 1 and 200),
  todo_id    uuid references app.todo (id) on delete set null,
  opened_at  timestamptz not null default now(),
  alerted_at timestamptz,
  alerts     integer not null default 0,
  alert_ids  uuid[] not null default '{}',
  primary key (kind, key)
);
create index watch_open_todo on app.watch_open (todo_id);
alter table app.watch_open enable row level security;
revoke all on app.watch_open from public, anon, authenticated, service_role;
grant select on app.watch_open to service_role;

-- p_rows, an array of: key (this one thing), code (its rule in app.alert_rule), title, detail, url, role (who does the To do),
-- priority (1), every (minutes between two alerts, none: said once), max (alerts in all, 12), quiet (true: no alert now, the
-- To do stands). Answers {opened: [keys], alerted: [keys], closed: n}. A To do a person closed means somebody took it: it is
-- not opened again and nothing more is said while the thing lasts.
create function app.watch_sync(p_kind text, p_rows jsonb, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  x jsonb; w app.watch_open; r app.alert_rule; v_todo uuid; v_n integer; v_closed integer := 0;
  v_opened jsonb := '[]'; v_alerted jsonb := '[]'; v_url text; c record;
begin
  perform pg_advisory_xact_lock(hashtext('watch:' || p_kind));
  -- gone: the To do closes by itself
  for w in delete from app.watch_open o where o.kind = p_kind
             and not exists (select 1 from jsonb_array_elements(coalesce(p_rows, '[]')) e where e ->> 'key' = o.key) returning * loop
    update app.todo set done_at = p_now where id = w.todo_id and done_at is null;
    get diagnostics v_n = row_count; v_closed := v_closed + v_n;
    update app.alert set read_at = p_now where id = any (w.alert_ids) and read_at is null;
  end loop;
  for x in select e from jsonb_array_elements(coalesce(p_rows, '[]')) e loop
    v_url := case when x ->> 'url' ~ '^/[^/\\]' then left(x ->> 'url', 300) else '/staff' end;
    select * into w from app.watch_open where kind = p_kind and key = x ->> 'key';
    if not found then
      insert into app.todo (title, priority, source, due) values (left(x ->> 'title', 300), coalesce((x ->> 'priority')::integer, 1), 'watch:' || p_kind || ':' || (x ->> 'key'), null) returning id into v_todo;
      -- a business whose To dos have an owner role, a link and words gets them filled
      for c in select attname from pg_attribute where attrelid = 'app.todo'::regclass and not attisdropped and attname in ('role', 'url', 'detail', 'kind') loop
        execute format('update app.todo set %I = coalesce($2, %1$I) where id = $1', c.attname) using v_todo,
          case c.attname when 'role' then x ->> 'role' when 'url' then v_url when 'detail' then left(x ->> 'detail', 1000) else p_kind end;
      end loop;
      insert into app.watch_open (key, kind, todo_id, opened_at) values (x ->> 'key', p_kind, v_todo, p_now) returning * into w;
      v_opened := v_opened || to_jsonb(w.key);
    elsif w.todo_id is null or exists (select 1 from app.todo t where t.id = w.todo_id and t.done_at is not null) then
      continue;   -- somebody took it
    else
      update app.todo set title = left(x ->> 'title', 300) where id = w.todo_id and title is distinct from left(x ->> 'title', 300);
      if x ->> 'detail' is not null and exists (select 1 from pg_attribute where attrelid = 'app.todo'::regclass and attname = 'detail' and not attisdropped) then
        execute 'update app.todo set detail = $2 where id = $1 and detail is distinct from $2' using w.todo_id, left(x ->> 'detail', 1000);
      end if;
    end if;
    continue when coalesce((x ->> 'quiet')::boolean, false) or w.alerts >= coalesce((x ->> 'max')::integer, 12)
      or exists (select 1 from app.todo t where t.id = w.todo_id and t.snoozed_until > p_now)
      or (w.alerted_at is not null and (x ->> 'every' is null or w.alerted_at > p_now - make_interval(mins => (x ->> 'every')::integer)));
    select * into r from app.alert_rule where rule = x ->> 'code' and enabled;
    continue when r.rule is null;
    -- the one before is read, so a person sees one line and not twelve
    update app.alert set read_at = p_now where id = any (w.alert_ids) and read_at is null;
    with a as (
      insert into app.alert (staff_id, code, tier, title, body, url, grp)
        select s.id, r.rule, r.tier, left(x ->> 'title', 200), left(x ->> 'detail', 400), v_url, r.grp
          from app.staff s where s.active and s.email not like '%@agents.invalid' and (s.role = any (r.who) or (s.owner and 'admin' = any (r.who))) returning id)
    update app.watch_open set alerted_at = p_now, alerts = alerts + 1, alert_ids = coalesce((select array_agg(id) from a), '{}') where kind = p_kind and key = w.key;
    perform app.live_bump(array['alerts', 'todos', r.topic]);
    v_alerted := v_alerted || to_jsonb(w.key);
  end loop;
  return jsonb_build_object('opened', v_opened, 'alerted', v_alerted, 'closed', v_closed);
end $$;

revoke all on function app.damage_words(text, text), app.says_here(text), app.watch_sync(text, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function app.damage_words(text, text), app.says_here(text), app.watch_sync(text, jsonb, timestamptz) to service_role;

-- ================================================================ settings and alerts
insert into app.setting (key, value, label, is_public) values
  ('deposit_words', '"stain(s|ed)?|flood(ed|ing)?|burn (hole|mark)s?|hole in the|(key|keys|fob|remote|towels?) (is|are|went) (missing|lost|gone)|lost the (key|keys|fob|remote)"',
    'Deposit: words about a home that stop a hold from going back by itself, next to the usual damage words', false),
  ('id_fixes', '[{"code":"blurry","label":"Blurry or too dark","say":"The photo is blurry or too dark to read. Lay your ID flat in good light and take the photo again."},
    {"code":"cut_off","label":"A corner is cut off","say":"Part of your ID is outside the photo. Take it again with all four corners in the picture."},
    {"code":"expired","label":"The ID has expired","say":"This ID has expired. Send a photo of an ID that is valid on the day you check in."},
    {"code":"name","label":"The name is not the guest''s","say":"The name on this ID is not the name on your stay. Send the ID of the person who signed the agreement, or write to us if your name has changed."},
    {"code":"not_id","label":"Not a photo ID","say":"This is not a government photo ID. Send your driver''s licence, passport or photo card."},
    {"code":"back_missing","label":"The back is missing","say":"We have the front of your ID. Send only a photo of the back."}]',
    'Guest ID: the exact fix a guest is asked for, by reason', false)
on conflict (key) do nothing;
update app.setting set value = '5', label = 'Deposit holds: times a refused hold is tried by itself (every 3 hours, then every 30 minutes from an hour before check-in) before it is left to the guest and staff' where key = 'deposit_hold_tries' and value = '4';
insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint) values
  ('stay_not_ready', 'A stay starts soon and is not ready', 'requests', '{admin,guest_support,operations}', 'urgent', 'requests', true, false, 'The agreement, the payment, the photo ID, the deposit or the way in is still open less than a day before check-in.'),
  ('guest_waiting', 'A guest waits at the door', 'requests', '{admin,guest_support,operations}', 'urgent', 'requests', true, false, 'A guest wrote that they are there, or called twice, around check-in and nobody has answered.'),
  ('records_missing', 'A check-in, check-out or turnover is not recorded', 'calendar', '{admin,operations,guest_support}', 'normal', 'calendar', true, false, 'The day has passed and nobody recorded it. Record it, so the deposit and the next stay can go on.')
on conflict (rule) do nothing;

-- The words join a regular expression that every deposit is read with, so a typing mistake is refused when it is saved.
create function app.deposit_words_check() returns trigger language plpgsql set search_path = app, pg_temp as $$
declare v text := new.value #>> '{}'; v_all boolean;
begin
  if coalesce(v, '') = '' then return new; end if;
  begin v_all := '' ~* ('^(' || v || ')$'); exception when invalid_regular_expression then v_all := true; end;
  if v_all or not app.damage_words('nothing to see', v) is null then raise exception 'Those damage words cannot be read. Put | between the words, with none at the start or the end, and close every bracket.'; end if;
  return new;
end $$;
revoke all on function app.deposit_words_check() from public, anon, authenticated;
create trigger setting_deposit_words before insert or update of value on app.setting for each row when (new.key = 'deposit_words') execute function app.deposit_words_check();

-- ================================================================ the deposit hold
-- The holds that are due, one rule for the job and for the guest's own button. With a booking the guest asks, so the wait
-- between two tries and the number of tries do not count. The card is the one of the last hold that worked, else the stay's.
create function app.hold_due(p_booking uuid default null) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('booking_id', k.id, 'number', k.number, 'amount_cents', o.deposit_cents, 'provider', y.provider, 'customer', coalesce(h.provider_customer, y.provider_customer), 'payment_intent', coalesce(h.payment_intent, y.payment_intent),
      'try', (select count(*) from app.payment x where x.booking_id = k.id and x.kind = 'deposit_hold' and x.status <> 'pending'))), '[]'::jsonb)
  from app.booking k
  join lateral (select * from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by accepted_at desc limit 1) o on true
  join lateral (select * from app.payment y where y.booking_id = k.id and y.kind = 'stay' and y.status = 'succeeded' and (app.card_provider(y.provider) or y.provider = 'fake') order by settled_at desc limit 1) y on true
  left join lateral (select x.payment_intent, x.provider_customer from app.payment x where x.booking_id = k.id and x.kind = 'deposit_hold' and x.status in ('expired', 'released', 'held') and x.provider = y.provider and x.payment_intent is not null order by x.created_at desc limit 1) h on true
  left join lateral (select x.status, x.created_at from app.payment x where x.booking_id = k.id and x.kind = 'deposit_hold' and x.status <> 'pending' order by x.created_at desc, x.settled_at desc nulls last limit 1) last on true
  cross join lateral (select count(*) as n from app.payment f where f.booking_id = k.id and f.kind = 'deposit_hold' and f.status = 'failed') f
  cross join lateral (select (k.check_in + app.stay_time(k, true)::time) at time zone 'America/Toronto' - interval '1 hour' <= now() as near, coalesce(app.setting_int('deposit_hold_tries'), 5) as tries) w
  where k.status in ('confirmed', 'checked_in') and o.deposit_cents > 0 and (p_booking is null or k.id = p_booking)
    and (k.check_in::timestamp at time zone 'America/Toronto') <= now() + make_interval(hours => (app.setting('deposit_hold_hours'))::integer)
    and k.check_out >= (now() at time zone 'America/Toronto')::date
    and not exists (select from app.booking_moment m where m.booking_id = k.id and m.moment = 'deposit_by_staff')
    and (last.status is null or last.status = 'expired' or (last.status = 'failed' and (p_booking is not null
      -- two tries are kept for the last hour, when the guest is on the way
      or (w.near and f.n < w.tries and last.created_at <= now() - interval '30 minutes')
      or (not w.near and f.n < greatest(w.tries - 2, 1) and last.created_at <= now() - interval '3 hours'))))
    -- the guest has the card page open: the job waits, so there are never two holds
    and (p_booking is not null or not exists (select from app.payment x where x.booking_id = k.id and x.kind = 'deposit_hold' and x.status = 'pending' and x.created_at > now() - interval '20 minutes')) $$;
create or replace function app.deposits_due() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$ select app.hold_due(null) $$;

-- The job and the guest's button can ask at the same moment: the same answer counts once, and a second hold goes back.
select pg_temp.patch_fn('app.deposit_result(jsonb)'::regprocedure, $o$  select * into k from app.booking where id = (p ->> 'booking_id')::uuid;$o$,
  $n$  select * into k from app.booking where id = (p ->> 'booking_id')::uuid for update;
  if v_ok and exists (select from app.payment x where x.kind = 'deposit_hold' and x.provider_ref = p ->> 'ref') then return app.booking_mail(k) || jsonb_build_object('ok', true, 'mail', null, 'amount', app.money((p ->> 'amount_cents')::integer)); end if;
  if v_ok and exists (select from app.payment x where x.booking_id = k.id and x.kind = 'deposit_hold' and x.status = 'held') then return app.booking_mail(k) || jsonb_build_object('ok', true, 'mail', null, 'extra', true, 'amount', app.money((p ->> 'amount_cents')::integer)); end if;
  -- the old card said no after the guest placed the hold with another one: nothing to tell anybody
  if not v_ok and exists (select from app.payment x where x.booking_id = k.id and x.kind = 'deposit_hold' and x.status = 'held') then return app.booking_mail(k) || jsonb_build_object('ok', false, 'mail', null, 'amount', app.money((p ->> 'amount_cents')::integer)); end if;$n$);
select pg_temp.patch_fn('app.deposit_result(jsonb)'::regprocedure, $o$'The card refused the hold. Call the guest before check-in.'$o$, $n$'The card refused the hold. It is tried again by itself, and the guest can use another card on their stay page.'$n$);
select pg_temp.patch_fn('app.deposit_result(jsonb)'::regprocedure, $o$'Ask the guest for another card before check-in.'$o$, $n$'The guest got an email with a button to use another card. Call them if it is still open close to check-in.'$n$);

-- a changed deposit replaces the hold: the new amount is held first, then the old hold goes back. Once the card refused the new
-- amount, the hold there is stays and is renewed as it is.
create or replace function app.deposits_reauth_due() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('payment_id', y.id, 'booking_id', k.id, 'number', k.number, 'amount_cents', case when c.changed then o.deposit_cents else y.amount_cents end, 'changed', c.changed, 'provider', y.provider, 'payment_intent', y.payment_intent, 'customer', y.provider_customer)), '[]'::jsonb)
  from app.payment y join app.booking k on k.id = y.booking_id
  left join lateral (select o.deposit_cents from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by accepted_at desc limit 1) o on true
  cross join lateral (select coalesce(k.status in ('confirmed', 'checked_in') and o.deposit_cents > 0 and o.deposit_cents <> y.amount_cents
    and not exists (select from app.todo t where t.ref = 'rehold:' || k.id || ':' || o.deposit_cents), false) as changed) c
  where y.kind = 'deposit_hold' and y.status = 'held' and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed')
    and (y.settled_at < now() - make_interval(days => coalesce((app.setting('deposit_reauth_days'))::integer, 6)) or c.changed) $$;
select pg_temp.patch_fn('app.deposit_renewed(jsonb)'::regprocedure, $o$  if not coalesce((p ->> 'ok')::boolean, false) then$o$,
  $n$  if not coalesce((p ->> 'ok')::boolean, false) and coalesce((p ->> 'amount_cents')::integer, y.amount_cents) <> y.amount_cents then
    perform app.todo_open('deposit', 'The changed deposit on ' || (select number from app.booking where id = y.booking_id) || ' could not be held', 'The card refused a hold of ' || app.money((p ->> 'amount_cents')::integer) || '. The hold of ' || app.money(y.amount_cents) || ' is still there. Agree with the guest what happens next.', 'guest_support', '/staff/requests/' || y.booking_id, 'rehold:' || y.booking_id || ':' || (p ->> 'amount_cents'), 1, current_date);
    return jsonb_build_object('ok', false);
  end if;
  if not coalesce((p ->> 'ok')::boolean, false) then$n$);
select pg_temp.patch_fn('app.deposit_renewed(jsonb)'::regprocedure, $o$values (y.booking_id, 'deposit_hold', 'card', y.amount_cents,$o$, $n$values (y.booking_id, 'deposit_hold', 'card', coalesce((p ->> 'amount_cents')::integer, y.amount_cents),$n$);

-- Where the deposit of a stay is, for its guest and for staff. state: later (its day has not come), soon (the job places it
-- in minutes), needed (somebody has to act), done.
create function app.hold_state(p_booking uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('amount_cents', o.deposit_cents, 'refused', coalesce(last.status = 'failed' and not last.no_card, false), 'same_card', c.card and not coalesce(last.no_card, false),
    'state', case when last.status in ('held', 'captured', 'released') or exists (select from app.booking_moment m where m.booking_id = k.id and m.moment = 'deposit_by_staff') then 'done'
      when (k.check_in::timestamp at time zone 'America/Toronto') > now() + make_interval(hours => (app.setting('deposit_hold_hours'))::integer) then 'later'
      when c.card and coalesce(last.status, 'expired') = 'expired' then 'soon' else 'needed' end)
  from app.booking k
  join lateral (select o.deposit_cents from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by accepted_at desc limit 1) o on true
  cross join lateral (select exists (select from app.payment y where y.booking_id = k.id and y.kind = 'stay' and y.status = 'succeeded' and (app.card_provider(y.provider) or y.provider = 'fake')) as card) c
  -- the job says so in the note when the processor kept no card
  left join lateral (select x.status, coalesce(x.note ~ 'was not kept|no card on file', false) and x.status = 'failed' as no_card from app.payment x where x.booking_id = k.id and x.kind = 'deposit_hold' and x.status <> 'pending' order by x.created_at desc, x.settled_at desc nulls last limit 1) last on true
  where k.id = p_booking and k.status in ('confirmed', 'checked_in') and o.deposit_cents > 0 and k.check_out >= (now() at time zone 'America/Toronto')::date $$;

-- The guest places the hold: with the card of the stay (the answer goes to deposit_result), or on the card page.
create function app.account_hold(p_session text, p_number text, p_how text) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; h jsonb; y app.payment;
begin
  select * into k from app.booking where number = p_number and customer_id = app.account_who(p_session) for update;
  if k.id is null then raise exception 'That stay is not in your account.' using errcode = '42501'; end if;
  h := app.hold_state(k.id);
  if h is null or h ->> 'state' in ('done', 'soon', 'later') then return jsonb_build_object('nothing', true); end if;
  if not app.rate_limit('hold:' || k.id, 8, interval '1 hour') then raise exception 'That is a lot of tries. Wait a while, or write to us and we help you.'; end if;
  if p_how = 'same' then
    if not (h ->> 'same_card')::boolean then raise exception 'We have no card of yours. Use another card.'; end if;
    return coalesce(app.hold_due(k.id) -> 0, jsonb_build_object('nothing', true));
  end if;
  delete from app.payment where booking_id = k.id and kind = 'deposit_hold' and status = 'pending' and provider_ref is null;
  select * into y from app.payment where booking_id = k.id and kind = 'deposit_hold' and status = 'pending' and amount_cents = (h ->> 'amount_cents')::integer and created_at > now() - interval '40 minutes' order by created_at desc limit 1;
  if y.id is null then insert into app.payment (booking_id, kind, method, amount_cents, note) values (k.id, 'deposit_hold', 'card', (h ->> 'amount_cents')::integer, 'Placed by the guest') returning * into y; end if;
  return app.booking_mail(k) || jsonb_build_object('payment_id', y.id, 'amount_cents', y.amount_cents);
end $$;

-- What became of a card page for a hold: held, or gone (closed without a card). extra: this one is not needed, so the
-- caller lets it go at the card processor.
create function app.hold_settle(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare y app.payment; k app.booking;
begin
  select * into y from app.payment where id = (p ->> 'payment_id')::uuid and kind = 'deposit_hold';
  select * into k from app.booking where id = y.booking_id for update;
  select * into y from app.payment where id = y.id for update;
  if not coalesce((p ->> 'ok')::boolean, false) then
    delete from app.payment where id = y.id and status = 'pending';
    return jsonb_build_object('ok', false);
  end if;
  if y.id is null then return jsonb_build_object('ok', false, 'extra', true); end if;
  if y.status <> 'pending' then return jsonb_build_object('ok', y.status in ('held', 'captured'), 'extra', y.status in ('failed', 'expired')); end if;
  if k.status not in ('confirmed', 'checked_in') or exists (select from app.payment x where x.booking_id = k.id and x.kind = 'deposit_hold' and x.status = 'held') then
    delete from app.payment where id = y.id;
    return jsonb_build_object('ok', k.status in ('confirmed', 'checked_in'), 'extra', true);
  end if;
  update app.payment set status = 'held', provider = coalesce(p ->> 'provider', provider), provider_ref = coalesce(p ->> 'ref', provider_ref), payment_intent = p ->> 'ref', provider_customer = nullif(p ->> 'customer', ''), settled_at = now(), created_at = now() where id = y.id;
  update app.todo set done_at = now() where ref in ('holdfail:' || k.id, 'nohold:' || k.id) and done_at is null;
  perform app.activity_add('held', 'booking', k.id::text, 'The guest placed the ' || app.money(y.amount_cents) || ' deposit hold on ' || k.number, '/staff/requests/' || k.id, null);
  perform app.live_bump(array['money', 'requests']);
  return jsonb_build_object('ok', true, 'extra', false);
end $$;
create function app.payment_is_hold(p_payment uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$ select exists (select from app.payment where id = p_payment and kind = 'deposit_hold') $$;
-- card pages for a hold that nobody came back from: the job reads each one at the card processor
create function app.holds_open() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('payment_id', y.id, 'ref', y.provider_ref, 'provider', y.provider, 'old', y.created_at < now() - interval '1 hour')), '[]'::jsonb)
  from app.payment y where y.kind = 'deposit_hold' and y.status = 'pending' and y.created_at < now() - interval '5 minutes' $$;

-- a hold the card processor did not let go when it was asked (no answer): asked again until it does
create table app.hold_drop (
  ref      text primary key check (length(ref) between 3 and 200),
  provider text not null,
  at       timestamptz not null default now()
);
alter table app.hold_drop enable row level security;
revoke all on app.hold_drop from public, anon, authenticated;
-- p.ref with done: it is gone; p.ref alone: ask again later. Answers what is still to let go; a hold lapses by itself within a month.
create function app.hold_drops(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if (p ->> 'done')::boolean then delete from app.hold_drop where ref = p ->> 'ref';
  elsif p ->> 'ref' is not null then insert into app.hold_drop (ref, provider) values (p ->> 'ref', coalesce(p ->> 'provider', 'airwallex')) on conflict do nothing; end if;
  delete from app.hold_drop where at < now() - interval '31 days';
  return (select coalesce(jsonb_agg(jsonb_build_object('ref', d.ref, 'provider', d.provider) order by d.at), '[]'::jsonb) from app.hold_drop d);
end $$;

-- ================================================================ what a deposit waits for
create table app.deposit_word_check (
  booking_id uuid not null references app.booking (id) on delete cascade,
  source     text not null check (length(source) between 3 and 80),
  note       text not null check (length(note) between 5 and 500),
  checked_by uuid references app.staff (id) on delete set null,
  at         timestamptz not null default now(),
  primary key (booking_id, source)
);
create index deposit_word_check_by on app.deposit_word_check (checked_by);
alter table app.deposit_word_check enable row level security;
revoke all on app.deposit_word_check from public, anon, authenticated;

-- Everything that keeps a hold where it is, most important first. A row with a source can be cleared by a person who read
-- it ("Not damage to charge"); the others are sorted out where they are.
create function app.deposit_blockers(p_booking uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  -- a check-in recorded late counts from the time it was planned for
  with k as (select b.*, least(b.checked_in_at, (b.check_in + app.stay_time(b, true)::time) at time zone 'America/Toronto') as since,
      (b.check_out + 60)::timestamp at time zone 'America/Toronto' as until, c.phone, app.setting_text('deposit_words') as more, b.checked_in_at is not null or b.status in ('checked_in', 'checked_out', 'completed') as stayed
    from app.booking b join app.customer c on c.id = b.customer_id where b.id = p_booking),
  said as (
    select 'chat:' || m.id as source, m.created_at as at, case m.author when 'guest' then 'The guest wrote' else 'We wrote' end as who, app.damage_words(m.body, k.more) as t
      from k join app.chat_thread h on h.booking_id = k.id or (h.booking_id is null and h.customer_id = k.customer_id) join app.chat_message m on m.thread_id = h.id
      where m.author in ('guest', 'staff') and not coalesce(app.is_agent(m.staff_id), false) and m.created_at between k.since and k.until
    union all select 'text:' || m.id, m.at, case m.direction when 'in' then 'The guest texted' else 'We texted' end, app.damage_words(m.body, k.more)
      from k join app.phone_thread h on h.phone = k.phone join app.phone_message m on m.thread_id = h.id where (m.direction = 'in' or m.sent_by is not null) and m.at between k.since and k.until
    union all select 'issue:' || i.id, i.created_at, 'The guest reported', case when i.category = 'damage' then left(i.body, 200) else app.damage_words(i.body, k.more) end
      from k join app.stay_issue i on i.booking_id = k.id
    union all select 'note:' || n.id, n.at, 'A note says', app.damage_words(n.body, k.more)
      from k join app.booking_note n on n.booking_id = k.id where n.author is not null and n.at between k.since and k.until),
  b as (
    select 1 as o, 'turnover' as kind, 'The turnover is not done yet' as label, null::text as text, t.due_at as at, null::text as source from k join app.turnover t on t.booking_id = k.id where t.status <> 'done' and k.status in ('checked_out', 'completed')
    union all select 2, 'charge', case when count(*) = 1 then 'A charge is not decided' else count(*) || ' charges are not decided' end, string_agg(left(c.reason, 120), '; ' order by c.created_at), min(c.created_at), null from k join app.stay_charge c on c.booking_id = k.id where c.status = 'proposed' having count(*) > 0
    union all select 3, 'claim', 'A claim of ' || app.money(c.amount_cents) || ' is open', left(c.reason, 200), c.created_at, null from k join app.stay_claim c on c.booking_id = k.id where c.status in ('draft', 'sent', 'disputed')
    union all select 4, 'damage', 'The crew found damage', left(t.notes, 200), t.done_at, 'turnover:' || t.id from k join app.turnover t on t.booking_id = k.id
      where t.damage_found and not exists (select from app.stay_charge c where c.booking_id = k.id and c.kind = 'damage')
    union all select 5, 'owed', app.money(app.booking_balance_cents(k.id)) || ' is still owed for the stay', null, null, null from k where app.booking_balance_cents(k.id) > 0
    union all select 6, 'message', s.who || ' about damage', s.t, s.at, s.source from said s, k where s.t is not null and k.stayed)
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', b.kind, 'label', b.label, 'text', b.text, 'at', b.at, 'source', b.source)) order by b.o, b.at), '[]'::jsonb)
  from b where b.source is null or not exists (select from app.deposit_word_check c where c.booking_id = p_booking and c.source = b.source) $$;

-- "Not damage to charge": a person read it, with the reason
create function app.d_deposit_clear(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; v_why text := nullif(btrim(p ->> 'reason'), ''); b jsonb;
begin
  perform app.need_role('finance', 'operations');
  select * into k from app.booking where id = (p ->> 'id')::uuid;
  select e into b from jsonb_array_elements(app.deposit_blockers(k.id)) e where e ->> 'source' = p ->> 'source';
  if b is null then raise exception 'That was already read, or it is gone.'; end if;
  if v_why is null or length(v_why) < 5 then raise exception 'Write why this is not damage to charge.'; end if;
  insert into app.deposit_word_check (booking_id, source, note, checked_by) values (k.id, p ->> 'source', left(v_why, 500), app.me()) on conflict do nothing;
  perform app.activity_add('checked', 'booking', k.id::text, left('Not damage to charge on ' || k.number || ': ' || v_why, 300), '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
  return jsonb_build_object('id', k.id);
end $$;

create or replace function app.d_deposit_release(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare y app.payment; k app.booking; b jsonb; v_why text := nullif(btrim(p ->> 'reason'), ''); v_admin boolean := current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true';
begin
  perform app.need_role('finance');
  update app.payment set status = 'released', settled_at = now(), created_by = coalesce(created_by, app.me()) where id = (p ->> 'payment_id')::uuid and kind = 'deposit_hold' and status = 'held' returning * into y;
  if not found then raise exception 'That hold is not open.'; end if;
  select * into k from app.booking where id = y.booking_id;
  b := app.deposit_blockers(k.id);
  if jsonb_array_length(b) > 0 and not (v_admin and length(coalesce(v_why, '')) >= 10) then
    raise exception '%', case b -> 0 ->> 'kind' when 'turnover' then 'The turnover is not done yet. Release the hold once the crew''s check-out photos are in.'
      when 'charge' then 'Decide the open charges on this stay first (charge or waive).'
      else 'This hold waits: ' || (select string_agg(distinct lower(left(e ->> 'label', 1)) || substr(e ->> 'label', 2), ', ') from jsonb_array_elements(b) e) || '. Sort that out first.' end
      || case when v_admin then ' Or write why it goes back anyway, in 10 letters or more.' else ' An Admin can release it with a written reason.' end;
  end if;
  update app.todo set done_at = now() where ref = 'deposit:' || k.id and done_at is null;
  perform app.activity_add('released', 'booking', k.id::text, left('Deposit hold released on ' || k.number || case when jsonb_array_length(b) > 0 then ' by an Admin although ' || (select string_agg(distinct lower(left(e ->> 'label', 1)) || substr(e ->> 'label', 2), ', ') from jsonb_array_elements(b) e) || ': ' || v_why else '' end, 500), '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
  return app.booking_mail(k) || jsonb_build_object('provider', y.provider, 'payment_intent', y.payment_intent, 'amount', app.money(y.amount_cents));
end $$;

-- by itself: only when nothing waits. After the hold days a turnover nobody recorded does not keep it.
create or replace function app.deposits_to_release() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('payment_id', y.id, 'booking_id', k.id)), '[]'::jsonb)
  from app.payment y join app.booking k on k.id = y.booking_id
  where y.kind = 'deposit_hold' and y.status = 'held' and k.status in ('checked_out', 'completed', 'cancelled')
    and (k.status = 'cancelled'
      or exists (select from app.turnover t where t.booking_id = k.id and t.status = 'done' and t.done_at < now() - interval '24 hours'
                 and not exists (select from jsonb_array_elements(t.checklist) e where (e ->> 'problem')::boolean))
      or k.checked_out_at < now() - make_interval(days => coalesce((app.setting('deposit_hold_days'))::integer, 30)))
    and not exists (select from jsonb_array_elements(app.deposit_blockers(k.id)) e where e ->> 'kind' <> 'turnover') $$;
select pg_temp.patch_fn('app.deposit_auto_release(uuid)'::regprocedure, $o$begin
  update app.payment$o$, $n$begin
  -- somebody wrote about damage since the list was made
  if exists (select from app.payment x, jsonb_array_elements(app.deposit_blockers(x.booking_id)) e where x.id = p_payment and e ->> 'kind' <> 'turnover') then return null; end if;
  update app.payment$n$);
select pg_temp.patch_fn('app.s_deposits(jsonb)'::regprocedure, $o$      (k.check_out < (now()$o$, $n$      app.deposit_blockers(k.id) as blockers,
      (k.check_out < (now()$n$);

-- ================================================================ good to go, or not yet
-- The lines of GoodToGo (kit ready). open: the same thing in words when it is not done, for refusals and alerts.
create function app.stay_ready(p_booking uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  with k as (select b.*, app.booking_balance_cents(b.id) as owed, app.hold_state(b.id) as hold, g.status as id_status, c.phone, l.exact_address, l.access_code, l.access_notes,
      coalesce((app.setting('guest_id_required'))::boolean, true) as id_needed,
      (select t.id from app.turnover t join app.booking x on x.id = t.booking_id where t.listing_id = b.listing_id and t.booking_id <> b.id and t.status <> 'done' and x.check_out <= b.check_in and x.check_out > b.check_in - 60 and x.status <> 'cancelled' order by t.due_at limit 1) as turnover
    from app.booking b join app.customer c on c.id = b.customer_id join app.listing l on l.id = b.listing_id left join app.guest_id g on g.booking_id = b.id where b.id = p_booking and b.source <> 'owner'),
  lines as (
    select 1 as o, 'sign' as key, 'Agreement signed' as label, k.signed_at is not null as done, 'the agreement is not signed' as open, 'It is signed on the offer page.' as hint, null::text as href, null::text as act, 'the guest' as who, false as optional from k
    union all select 2, 'pay', 'Paid in full', k.paid_at is not null and k.owed = 0, case when k.owed > 0 then app.money(k.owed) || ' is not paid' else 'the stay is not paid' end, case when k.owed > 0 then app.money(k.owed) || ' is left.' else 'It is paid on the offer page, after the agreement.' end, null, null, 'the guest', false from k
    union all select 3, 'id', 'Photo ID approved', coalesce(k.id_status = 'approved', false), case k.id_status when 'submitted' then 'the photo ID waits for our check' when 'rejected' then 'the photo ID was refused' else 'the photo ID is not sent' end,
        case k.id_status when 'submitted' then 'It waits for our check.' when 'rejected' then 'We asked for it again.' else 'It is sent from the stay page.' end, case when k.id_status = 'submitted' then '#guest-id' end, case when k.id_status = 'submitted' then 'Check the ID' end, case when k.id_status is distinct from 'submitted' then 'the guest' end, false from k where k.id_needed
    union all select 4, 'deposit', 'Deposit of ' || app.money((k.hold ->> 'amount_cents')::integer) || ' held', k.hold ->> 'state' = 'done', 'the deposit is not held',
        case k.hold ->> 'state' when 'later' then 'It is placed by itself ' || app.setting_int('deposit_hold_hours') || ' hours before the check-in day.' when 'soon' then 'It is being placed now.' else case when (k.hold ->> 'refused')::boolean then 'The card refused it. The guest can use another card on the stay page.' else 'No card is kept. The guest can add one on the stay page.' end end,
        null, null, case when k.hold ->> 'state' = 'needed' then 'the guest' end, false from k where k.hold is not null
    union all select 5, 'place', 'The place is ready', k.turnover is null, 'the turnover before it is not done', 'The turnover after the stay before is not done.', '/staff/turnovers/' || k.turnover, 'Open the turnover', null, false from k
    union all select 6, 'way', 'Address and way in', nullif(btrim(k.exact_address), '') is not null and coalesce(nullif(btrim(k.access_code), ''), nullif(btrim(k.access_notes), '')) is not null, 'the address or the way in is missing', 'Add the address and the code or the notes, so the guest can get in.', null, null, 'an Admin', false from k
    union all select 7, 'phone', 'Mobile number of the guest', nullif(btrim(k.phone), '') is not null, 'the mobile number is missing', 'It helps on the day of arrival.', null, null, 'the guest', true from k)
  select coalesce(jsonb_agg(jsonb_build_object('key', key, 'label', label, 'done', done, 'open', open, 'hint', hint, 'href', href, 'act', act, 'who', who, 'optional', optional) order by o), '[]'::jsonb) from lines $$;
-- what is still missing, in words ('' when it is good to go)
create function app.stay_missing(p_booking uuid, p_skip text default '') returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(string_agg(e ->> 'open', ', ' order by n), '') from jsonb_array_elements(app.stay_ready(p_booking)) with ordinality x(e, n)
  where not (e ->> 'done')::boolean and not (e ->> 'optional')::boolean and e ->> 'key' <> p_skip $$;

select pg_temp.patch_fn('app.d_check_in(jsonb)'::regprocedure, $o$declare k app.booking;$o$, $n$declare k app.booking; v_left text; v_why text := nullif(btrim(p ->> 'reason'), '');$n$);
select pg_temp.patch_fn('app.d_check_in(jsonb)'::regprocedure, $o$  update app.booking set status = 'checked_in'$o$, $n$  v_left := app.stay_missing(k.id);
  if v_left <> '' and length(coalesce(v_why, '')) < 5 then raise exception 'Not yet: %. Sort it out first, or write why the guest goes in anyway.', v_left; end if;
  update app.booking set status = 'checked_in'$n$);
select pg_temp.patch_fn('app.d_check_in(jsonb)'::regprocedure, $o$'Guest checked in: ' || k.number,$o$, $n$left('Guest checked in: ' || k.number || case when v_left <> '' then ' although ' || v_left || '. Why: ' || v_why else '' end, 500),$n$);
select pg_temp.patch_fn('app.s_now(jsonb)'::regprocedure, $o$'arrivals', (select coalesce(jsonb_agg(to_jsonb(r) order by r.check_in)$o$, $n$'arrivals', (select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('missing', app.stay_missing(r.id)) order by r.check_in)$n$);
select pg_temp.patch_fn('app.stay_ops(uuid)'::regprocedure, $o$    'id_required', coalesce($o$, $n$    'ready', (select app.stay_ready(b.id) from app.booking b where b.id = p_booking and b.status in ('offered', 'accepted', 'confirmed')),
    'hold_waits', (select app.deposit_blockers(p_booking) from app.payment y where y.booking_id = p_booking and y.kind = 'deposit_hold' and y.status = 'held' limit 1),
    'id_fixes', app.setting('id_fixes'),
    'id_required', coalesce($n$);

-- ================================================================ the photo ID asks for the exact fix
alter table app.guest_id add column code text check (code ~ '^[a-z_]{2,20}$');
select pg_temp.patch_fn('app.d_id_review(jsonb)'::regprocedure, $o$v_reason text := nullif(trim(p ->> 'reason'), '');$o$,
  $n$v_reason text := nullif(trim(p ->> 'reason'), ''); v_code text := nullif(p ->> 'code', ''); v_say text;$n$);
select pg_temp.patch_fn('app.d_id_review(jsonb)'::regprocedure, $o$  if not v_ok and (v_reason is null$o$, $n$  if not v_ok and v_code is not null and v_code <> 'other' then
    select e ->> 'say' into v_say from jsonb_array_elements(app.setting('id_fixes')) e where e ->> 'code' = v_code;
    if v_say is null then raise exception 'Pick what is wrong with the ID.'; end if;
    v_reason := concat_ws(' ', v_say, v_reason);
  end if;
  if not v_ok and (v_reason is null$n$);
select pg_temp.patch_fn('app.d_id_review(jsonb)'::regprocedure, $o$else left(v_reason, 300) end, reviewed_by$o$, $n$else left(v_reason, 300) end, code = case when v_ok then null else coalesce(v_code, 'other') end, reviewed_by$n$);
-- only the back was missing: the front stays, and one photo is enough
create function app.id_keeps_front(p_booking uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  -- two photos of one moment do not say which is the front: then both are asked for
  select exists (select from app.guest_id g where g.booking_id = p_booking and g.status = 'rejected' and g.code = 'back_missing')
    and (select count(*) > 0 and count(*) = count(distinct f.created_at) from app.stay_file f where f.booking_id = p_booking and f.kind = 'guest_id' and f.purged_at is null) $$;
select pg_temp.patch_fn('app.account_id_submit(text,text,jsonb)'::regprocedure, $o$content_type, bytes, by_customer) values (k.id, 'guest_id', f ->> 'key', f ->> 'content_type', (f ->> 'bytes')::integer, v_customer)$o$,
  $n$content_type, bytes, by_customer, created_at) values (k.id, 'guest_id', f ->> 'key', f ->> 'content_type', (f ->> 'bytes')::integer, v_customer, clock_timestamp())$n$);
select pg_temp.patch_fn('app.account_id_submit(text,text,jsonb)'::regprocedure, $o$  select coalesce(jsonb_agg(storage_key), '[]'::jsonb) into v_old from app.stay_file where booking_id = k.id and kind = 'guest_id' and purged_at is null;
  update app.stay_file set purged_at = now() where booking_id = k.id and kind = 'guest_id' and purged_at is null;$o$,
  $n$  if jsonb_array_length(p_files) = 1 and app.id_keeps_front(k.id) then
    -- the first photo is the front: anything after it makes room for the new back
    with old as (update app.stay_file f set purged_at = now() where f.booking_id = k.id and f.kind = 'guest_id' and f.purged_at is null
        and f.id <> (select x.id from app.stay_file x where x.booking_id = k.id and x.kind = 'guest_id' and x.purged_at is null order by x.created_at, x.id limit 1) returning f.storage_key)
    select coalesce(jsonb_agg(storage_key), '[]'::jsonb) into v_old from old;
  else
    select coalesce(jsonb_agg(storage_key), '[]'::jsonb) into v_old from app.stay_file where booking_id = k.id and kind = 'guest_id' and purged_at is null;
    update app.stay_file set purged_at = now() where booking_id = k.id and kind = 'guest_id' and purged_at is null;
  end if;$n$);
select pg_temp.patch_fn('app.account_id_submit(text,text,jsonb)'::regprocedure, $o$set status = 'submitted', reason = null,$o$, $n$set status = 'submitted', reason = null, code = null,$n$);
-- sent again: the same To do opens again, so nobody has to look for it
select pg_temp.patch_fn('app.account_id_submit(text,text,jsonb)'::regprocedure, $o$  perform app.alert_raise('identity_review',$o$,
  $n$  update app.todo set done_at = null, snoozed_until = null, detail = 'The guest sent their photo ID again.', due = current_date, created_at = now() where ref = 'id:' || k.id and done_at is not null;
  perform app.alert_raise('identity_review',$n$);
select pg_temp.patch_fn('app.account_stay_ops(text,text)'::regprocedure, $o$'id_reason', g.reason,$o$, $n$'id_reason', g.reason, 'id_back_only', app.id_keeps_front(k.id), 'hold', app.hold_state(k.id),$n$);
-- a refused ID is reminded once, a day later, with the same exact fix; the general reminder is for an ID never sent
select pg_temp.patch_fn('app.tick_operations()'::regprocedure, $o$g.status in ('submitted', 'approved')) loop$o$, $n$g.status in ('submitted', 'approved', 'rejected')) loop$n$);
select pg_temp.patch_fn('app.tick_operations()'::regprocedure, $o$  update app.turnover x set due_at$o$, $n$  for k in select b.*, g.reason as id_reason from app.booking b join app.guest_id g on g.booking_id = b.id where g.status = 'rejected' and g.reviewed_at < now() - interval '24 hours' and g.reviewed_at > '2026-12-24 12:00Z'
           and b.status in ('accepted', 'confirmed') and b.check_in >= (now() at time zone 'America/Toronto')::date loop
    insert into app.booking_moment (booking_id, moment) values (k.id, 'guest_id_again') on conflict do nothing;
    if found then v_mails := v_mails || (app.booking_mail((select b from app.booking b where b.id = k.id)) || jsonb_build_object('mail', 'guest_id_refused', 'reason', k.id_reason)); end if;
  end loop;
  update app.turnover x set due_at$n$);

-- ================================================================ the watch: every minute
create function app.tick_watch(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_start jsonb; v_here jsonb; v_rec jsonb; v_dep jsonb; v_local timestamp := p_now at time zone 'America/Toronto'; v_night boolean; v_day boolean; t record;
begin
  v_night := extract(hour from v_local) < 7 or extract(hour from v_local) >= 22;
  v_day := extract(hour from v_local) between 9 and 19;
  -- a stay that starts within a day and is not ready: said once, then every 30 minutes from 3 hours before check-in
  select coalesce(jsonb_agg(jsonb_build_object('key', s.id, 'code', 'stay_not_ready', 'role', 'guest_support', 'url', '/staff/requests/' || s.id,
      'title', s.number || ' starts ' || to_char(s.in_at at time zone 'America/Toronto', 'Mon FMDD, FMHH12:MI am') || ' and is not ready', 'detail', 'Still open: ' || s.missing || '.',
      'every', case when p_now > s.in_at - interval '3 hours' then 30 end, 'quiet', v_night and p_now < s.in_at - interval '3 hours')), '[]'::jsonb) into v_start
  from (select k.id, k.number, i.in_at, app.stay_missing(k.id, 'place') as missing from app.booking k cross join lateral (select (k.check_in + app.stay_time(k, true)::time) at time zone 'America/Toronto' as in_at) i
        where k.check_in between v_local::date - 1 and v_local::date + 1 and k.source <> 'owner' and p_now between i.in_at - interval '24 hours' and i.in_at + interval '6 hours'
          and (k.status in ('accepted', 'confirmed') or (k.status = 'offered' and exists (select from app.offer o where o.booking_id = k.id and o.status = 'sent' and o.expires_at > p_now)))) s
  where s.missing <> '';
  v_start := app.watch_sync('start', v_start, p_now);
  -- a guest who says they are there, or calls twice in an hour, and nobody has answered: every 10 minutes
  select coalesce(jsonb_agg(jsonb_build_object('key', w.id, 'code', 'guest_waiting', 'role', 'guest_support', 'url', '/staff/requests/' || w.id, 'title', 'The guest of ' || w.number || ' waits at ' || w.title,
      'detail', w.said || ' Call them now.', 'every', 10)), '[]'::jsonb) into v_here
  from (select k.id, k.number, l.title, x.said from app.booking k join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id
        cross join lateral (select (k.check_in + app.stay_time(k, true)::time) at time zone 'America/Toronto' as in_at) i
        cross join lateral (
          -- the last time we answered: a person in the chat, a text we typed, a call we took or made
          select greatest((select max(m.created_at) from app.chat_message m join app.chat_thread h on h.id = m.thread_id where (h.booking_id = k.id or h.customer_id = k.customer_id) and m.author = 'staff' and not coalesce(app.is_agent(m.staff_id), false)),
            (select max(m.at) from app.phone_message m join app.phone_thread h on h.id = m.thread_id where h.phone = c.phone and m.direction = 'out' and m.sent_by is not null),
            (select max(q.started_at) from app.phone_call q join app.phone_thread h on h.id = q.thread_id where h.phone = c.phone and (q.direction = 'out' or q.answered_at is not null)), '-infinity') as at) a
        cross join lateral (
          select 'They wrote: ' || left(m.body, 160) as said from app.chat_message m join app.chat_thread h on h.id = m.thread_id where (h.booking_id = k.id or h.customer_id = k.customer_id) and m.author = 'guest'
              and m.created_at between i.in_at - interval '2 hours' and i.in_at + interval '6 hours' and m.created_at > a.at and app.says_here(m.body)
          union all select 'They texted: ' || left(m.body, 160) from app.phone_message m join app.phone_thread h on h.id = m.thread_id where h.phone = c.phone and m.direction = 'in'
              and m.at between i.in_at - interval '2 hours' and i.in_at + interval '6 hours' and m.at > a.at and app.says_here(m.body)
          union all select 'They called twice and nobody answered.' from app.phone_call q join app.phone_thread h on h.id = q.thread_id where h.phone = c.phone and q.direction = 'in' and q.missed
              and q.started_at between i.in_at - interval '2 hours' and i.in_at + interval '6 hours' and q.started_at > a.at
              and exists (select from app.phone_call q2 where q2.thread_id = q.thread_id and q2.direction = 'in' and q2.missed and q2.id <> q.id and q2.started_at > a.at and q2.started_at between q.started_at - interval '1 hour' and q.started_at)
          limit 1) x
        where k.status in ('accepted', 'confirmed') and k.check_in between v_local::date - 1 and v_local::date + 1 and p_now between i.in_at - interval '2 hours' and i.in_at + interval '7 hours') w;
  v_here := app.watch_sync('here', v_here, p_now);
  -- a turnover a day late: its crew member is told first, once a day for two days
  if v_day then
    for t in select x.id, x.assignee_staff_id, b.id as booking_id, b.number, x.due_at from app.turnover x join app.booking b on b.id = x.booking_id join app.staff s on s.id = x.assignee_staff_id and s.active and s.role = 'crew'
             where x.status <> 'done' and b.status in ('checked_out', 'completed') and x.due_at between p_now - interval '72 hours' and p_now - interval '24 hours' loop
      insert into app.booking_moment (booking_id, moment) values (t.booking_id, 'turnover_chase:' || v_local::date) on conflict do nothing;
      if found then insert into app.alert (staff_id, code, tier, title, body, url, grp, ref) values (t.assignee_staff_id, 'records_missing', 'normal', 'Finish the turnover after ' || t.number, 'It is still open. Add the photos and tick the list, or tell Operations what is in the way.', '/staff/turnovers/' || t.id, 'calendar', 'chase:' || t.id || ':' || v_local::date) on conflict do nothing; end if;
    end loop;
  end if;
  -- what nobody recorded: once a day, between 9 am and 8 pm. One that is open stays open until it is recorded. Nothing from
  -- before these rules went live is asked for.
  select coalesce(jsonb_agg(jsonb_build_object('key', r.key, 'code', 'records_missing', 'role', 'operations', 'url', r.url, 'title', r.title, 'detail', r.detail, 'every', 1440, 'max', 7, 'priority', 2, 'quiet', not v_day)), '[]'::jsonb) into v_rec
  from (select 'in:' || k.id as key, '/staff/requests/' || k.id as url, 'Was the guest of ' || k.number || ' checked in?' as title, 'Check-in was on ' || to_char(k.check_in, 'Mon FMDD') || ' and nobody recorded it. Record it, or cancel the stay if nobody came.' as detail
          from app.booking k where k.status = 'confirmed' and k.source <> 'owner' and k.check_in < v_local::date and k.check_in >= '2026-12-24' and (k.check_in >= v_local::date - 14 or exists (select from app.watch_open o where o.kind = 'records' and o.key = 'in:' || k.id))
        union all select 'out:' || k.id, '/staff/requests/' || k.id, 'Has the guest of ' || k.number || ' left?', 'Check-out was on ' || to_char(k.check_out, 'Mon FMDD') || ' and nobody recorded it. The turnover and the deposit wait for it.'
          from app.booking k where k.status = 'checked_in' and k.check_out < v_local::date and k.check_out >= '2026-12-24' and (k.check_out >= v_local::date - 14 or exists (select from app.watch_open o where o.kind = 'records' and o.key = 'out:' || k.id))
        union all select 'turn:' || x.id, '/staff/turnovers/' || x.id, 'The turnover after ' || b.number || ' is not recorded', 'It was due ' || to_char(x.due_at at time zone 'America/Toronto', 'Mon FMDD') || '. The deposit waits for its photos.'
          from app.turnover x join app.booking b on b.id = x.booking_id left join app.staff s on s.id = x.assignee_staff_id and s.active and s.role = 'crew'
          where x.status <> 'done' and b.status in ('checked_out', 'completed') and x.due_at >= '2026-12-24' and (x.due_at > p_now - interval '30 days' or exists (select from app.watch_open o where o.kind = 'records' and o.key = 'turn:' || x.id)) and x.due_at < p_now - case when s.id is null then interval '24 hours' else interval '72 hours' end) r
  -- one that opens at night waits for the morning
  where v_day or exists (select from app.watch_open o where o.kind = 'records' and o.key = r.key);
  v_rec := app.watch_sync('records', v_rec, p_now);
  -- a deposit that waits only because somebody wrote about damage: Finance reads it, once a day
  select coalesce(jsonb_agg(jsonb_build_object('key', d.id, 'code', 'deposit_due', 'role', 'finance', 'url', '/staff/requests/' || d.id || '#deposit', 'title', 'Read before the deposit on ' || d.number || ' goes back',
      'detail', left('Is it damage to charge? ' || (d.b -> 0 ->> 'label') || ': ' || coalesce(d.b -> 0 ->> 'text', ''), 300), 'every', 1440, 'max', 5, 'priority', 2, 'quiet', not v_day)), '[]'::jsonb) into v_dep
  from (select k.id, k.number, app.deposit_blockers(k.id) as b from app.booking k where k.status in ('checked_out', 'completed') and exists (select from app.payment y where y.booking_id = k.id and y.kind = 'deposit_hold' and y.status = 'held')) d
  where jsonb_array_length(d.b) > 0 and not exists (select from jsonb_array_elements(d.b) e where e ->> 'source' is null);
  v_dep := app.watch_sync('deposit', v_dep, p_now);
  return jsonb_build_object('start', v_start, 'here', v_here, 'records', v_rec, 'deposit', v_dep);
end $$;

-- ================================================================ the door and the grants
select pg_temp.patch_fn((select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname = 'door'), $o$    when 'staff_do:deposit_release' then$o$,
  $n$    when 'staff_do:deposit_clear' then return app.d_deposit_clear(p);
    when 'staff_do:deposit_release' then$n$);
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('hold_due', 'hold_state', 'account_hold', 'hold_settle', 'holds_open', 'hold_drops', 'payment_is_hold', 'deposit_blockers', 'd_deposit_clear', 'stay_ready', 'stay_missing', 'id_keeps_front', 'tick_watch') loop
    execute format('revoke all on function %s from public, anon, authenticated', f); execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 195, applied_at = now();
