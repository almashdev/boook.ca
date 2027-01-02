-- 0299 The database part of the staff tools (almash REQ-046, REQ-141). The hub reads what a person wrote and how hot the lead is; "take the next
-- available lead" gives the hottest; a waiting chat says the last three messages; an agent that hands back sends the person to the record itself;
-- a customer's chat words stay with the roles of the inbox; My pay reads your own tips only.
-- Test: db/tests/79_staff_tools.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $patch$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $patch$;

-- ---------------------------------------------------------------- 1. the hub reads what the person wrote
-- Their own words on one line, at most 500 characters; without any, what they asked for; null when neither is known.
create function app.lead_words(d app.lead) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select left(coalesce(nullif(btrim(regexp_replace(d.message, '\s+', ' ', 'g')), ''),
    (select 'Asked for ' || l.title || ', ' || to_char(k.check_in, 'FMMonth FMDD') || ' to ' || to_char(k.check_out, 'FMMonth FMDD, YYYY') || ', ' || k.guests || case k.guests when 1 then ' guest' else ' guests' end
       from app.booking k join app.listing l on l.id = k.listing_id where k.id = d.booking_id),
    (select 'Looked at ' || l.title from app.listing l where d.source in ('unfinished_form', 'phone_box') and l.slug = substring(d.path from '^/book/([a-z0-9-]+)')),
    case when d.form = 'owner_application' then 'Wants us to manage a property' || coalesce(' in ' || nullif(btrim(d.market), ''), '') when d.form = 'game_claim' then 'Won a prize' || coalesce(': ' || (d.detail ->> 'prize'), '') end), 500) $$;
revoke all on function app.lead_words(app.lead) from public, anon, authenticated;
select pg_temp.patch_fn('app.api_lead_row(app.lead)'::regprocedure, $o$'url', '/staff/leads/' || d.id)$o$, $n$'url', '/staff/leads/' || d.id, 'message', app.lead_words(d), 'heat', (app.lead_heat(d) ->> 'score')::integer)$n$);
select pg_temp.patch_fn('app.api_order_row(app.booking)'::regprocedure, $o$'url', '/staff/requests/' || k.id)$o$, $n$'url', '/staff/requests/' || k.id,
    'message', left(nullif(btrim(regexp_replace(k.message, '\s+', ' ', 'g')), ''), 500))$n$);

-- ---------------------------------------------------------------- 2. the hottest first, before a list is cut
-- The leads list looked at the newest 500 only, so an older hot lead was missing. A closed lead has no heat and is not worked out.
select pg_temp.patch_fn('app.s_leads(jsonb)'::regprocedure, $o$select d.*, app.lead_heat(d) as heat,$o$,
  $n$select d.*, case when d.status in ('won', 'lost', 'spam', 'merged') then '{"score": 0, "why": []}'::jsonb else app.lead_heat(d) end as heat,$n$);
select pg_temp.patch_fn('app.s_leads(jsonb)'::regprocedure, $o$order by d.created_at desc limit 500)$o$, $n$order by d.created_at desc limit case when p ->> 'sort' = 'newest' then 500 end)$n$);
-- "take the next available lead" gave the oldest one of the day
select pg_temp.patch_fn('app.lead_take(uuid,jsonb)'::regprocedure, $o$order by (l.created_at > now() - interval '24 hours') desc, l.created_at limit 1$o$,
  $n$order by (app.lead_heat(l) ->> 'score')::integer desc, l.created_at limit 1$n$);

-- ---------------------------------------------------------------- 3. a waiting chat says the last three messages (kit sql/reply-words-all.sql.tmpl)
create or replace function app.reply_todo_words() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  with w as (
    select t.id, '/staff/inbox/' || c.ref as url, 'They wrote: ' || m.body as detail
      from app.todo t
      cross join lateral (select case when split_part(t.source, ':', 3) ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then split_part(t.source, ':', 3)::uuid end as ref) c
      -- each message is cut to its share of 390 letters before they are joined, so the newest, which is last, is never the one that is lost
      left join lateral (select string_agg(case when length(y.body) > y.room then left(y.body, y.room - 3) || '...' else y.body end, ' / ' order by y.id) as body
                           from (select x.id, x.body, (390 / count(*) over ())::integer as room
                                   from (select z.id, z.created_at, max(z.created_at) over () as last, btrim(regexp_replace(z.body, '\s+', ' ', 'g')) as body from app.chat_message z
                                          where z.thread_id = c.ref and z.author = 'guest' order by z.id desc limit 3) x
                                  where x.body <> '' and x.created_at > x.last - interval '1 day') y) m on true
     where t.done_at is null and t.source like 'reply_unanswered:chat:%' and c.ref is not null
       -- a To do that others were joined into keeps its own words
       and coalesce(jsonb_array_length(nullif(to_jsonb(t) -> 'merged', 'null')), 0) = 0)
  update app.todo t set url = w.url, detail = coalesce(w.detail, t.detail) from w
   where t.id = w.id and (t.url is distinct from w.url or (w.detail is not null and t.detail is distinct from w.detail));
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- 4. what an agent hands back opens the record itself
create function app._agent_handback_url(p_ref text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case split_part(x.k, ':', 1) when 'lead' then '/staff/leads/' when 'chat' then '/staff/inbox/' when 'problem' then '/staff/issues/' when 'visit' then '/staff/checkins/' when 'statement' then '/staff/statements/'
              when 'request' then '/staff/requests/' when 'no_answer' then '/staff/requests/' when 'hold' then '/staff/requests/' end || split_part(x.k, ':', 2)
    from (select split_part(p_ref, '@', 1) as k) x where split_part(x.k, ':', 2) ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' $$;
revoke all on function app._agent_handback_url(text) from public, anon, authenticated;
select pg_temp.patch_fn('app._agent_handback(app.agent_item)'::regprocedure, $o$'/staff/agents?on=' || p_item.id$o$, $n$coalesce(app._agent_handback_url(p_item.source_ref), '/staff/agents?on=' || p_item.id)$n$);
-- what is open from before gets the same address
update app.todo t set url = app._agent_handback_url(split_part(t.source, ':', 3) || ':' || split_part(t.source, ':', 4))
 where t.done_at is null and t.source like 'agent\_handback:%' and t.url like '/staff/agents%' and app._agent_handback_url(split_part(t.source, ':', 3) || ':' || split_part(t.source, ':', 4)) is not null;

-- ---------------------------------------------------------------- 5. a customer's words stay with the roles that may open the inbox
-- The To do of a waiting chat or email holds what the customer wrote, so a role that may not open the inbox (Finance, Crew) does not get that To do.
-- One that was written for them, by role, stays theirs. Jobs and the hub have no staff role here and read everything.
create function app.todo_shown(d app.todo) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select app.todo_seen(d.role, d.assignee_staff_id)
    and (coalesce(nullif(current_setting('app.staff_role', true), ''), 'admin') in ('admin', 'sales', 'guest_support', 'operations')
      or current_setting('app.staff_owner', true) = 'true'
      or d.role is not distinct from current_setting('app.staff_role', true)
      or not (coalesce(d.url, '') like '/staff/inbox%' or coalesce(d.source, '') ~ '^reply_unanswered:(chat|email):'
        or exists (select from jsonb_array_elements(d.merged) m where m ->> 'url' like '/staff/inbox%' or m ->> 'source' ~ '^reply_unanswered:(chat|email):'))) $$;
revoke all on function app.todo_shown(app.todo) from public, anon, authenticated;
select pg_temp.patch_fn('app.s_tasks(jsonb)'::regprocedure, 'app.todo_seen(d.role, d.assignee_staff_id)', 'app.todo_shown(d)');
select pg_temp.patch_fn('app.s_today(jsonb)'::regprocedure, 'from app.todo where app.todo_seen(role, assignee_staff_id)', 'from app.todo where app.todo_shown(todo)');
select pg_temp.patch_fn('app.s_today(jsonb)'::regprocedure, 'app.todo_seen(role, assignee_staff_id)', 'app.todo_shown(d)');
select pg_temp.patch_fn('app.d_todo_assign(jsonb)'::regprocedure, 'app.todo_seen(role, assignee_staff_id)', 'app.todo_shown(todo)');
select pg_temp.patch_fn('app.d_todo_snooze(jsonb)'::regprocedure, 'app.todo_seen(role, assignee_staff_id)', 'app.todo_shown(todo)');
select pg_temp.patch_fn('app.d_todo_close(jsonb)'::regprocedure, 'app.todo_seen(t.role, t.assignee_staff_id)', 'app.todo_shown(t)');

-- ---------------------------------------------------------------- 6. My pay reads your own tips only, for Admin and Finance too
select pg_temp.patch_fn('app.s_tips(jsonb)'::regprocedure, $o$(current_setting('app.staff_role', true) in ('admin', 'finance') or ts.staff_id = app.me())$o$,
  $n$((current_setting('app.staff_role', true) in ('admin', 'finance') and p ->> 'mine' is distinct from 'true') or ts.staff_id = app.me())$n$);

-- ---------------------------------------------------------------- 7. the chats are read by the roles of the inbox only
-- The one inbox asks for the role itself. The two older reads, the list of chats (the hub) and one chat, did not: Finance got both.
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:inbox' then return$o$, $n$    when 'staff_read:inbox' then
      if not p ? 'what' then perform app.need_role('guest_support', 'sales', 'operations'); end if;
      return$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_read:thread' then return$o$, $n$    when 'staff_read:thread' then
      perform app.need_role('guest_support', 'sales', 'operations');
      return$n$);

update app.schema_marker set version = 299, applied_at = now();
