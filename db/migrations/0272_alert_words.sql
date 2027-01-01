-- 0272_alert_words: every alert and To do reads as a person would write it (platform REQ-156). See docs/changes.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- the parts every business shares: one thing is "1 lead waits", money has its comma, the same To do is not written twice in one, and the agents need a person
do $$
declare f record; d text; n text; v_done integer := 0;
  v_money text[] := array['ask_answered', 'payouts_manual_todos', 'payout_awx_fit', 'bank_receipt_tick', '_refund_once'];
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'app' and p.prokind = 'f'
     and p.proname = any (array['_agent_handback', '_agent_handback_again', '_agent_follow_watch', '_mail_hold', 'heal_agent_crawl', '_crawl_problems', 'ask_answered', 'payouts_manual_todos', 'payout_awx_fit', 'bank_receipt_tick', '_refund_once', 'todo_rules'] || v_money) loop
    d := pg_get_functiondef(f.oid);
    n := replace(d, $o$p_item.number || ' needs a person: '$o$, $n$case p_item.number when 'Agents' then 'The agents need' else p_item.number || ' needs' end || ' a person: '$n$);
    n := replace(n, $o$v_n || ' leads wait over a day for their next message. '$o$, $n$case when v_n = 1 then '1 lead waits over a day for its next message. ' else v_n || ' leads wait over a day for their next message. ' end$n$);
    n := replace(n, $o$'somebody a colleague talks to wrote. Without an answer in an hour an agent answers'$o$, $n$'somebody a colleague already talks to wrote'$n$);
    n := replace(n, $o$'Somebody a colleague already talks to wrote an email. Without an answer in an hour an agent answers it.'$o$, $n$'Answer it within the hour, or an agent answers it.'$n$);
    n := replace(n, $o$format('%s answers in 10 minutes (%s). Pages: %s', w.down,$o$, $n$format(case when w.down = 1 then '%s answer' else '%s answers' end || ' in 10 minutes (%s). Pages: %s', w.down,$n$);
    n := replace(n, $o$format('%s answers in 10 minutes (%s). Pages: %s', w.app,$o$, $n$format(case when w.app = 1 then '%s answer' else '%s answers' end || ' in 10 minutes (%s). Pages: %s', w.app,$n$);
    if f.proname = any (v_money) then n := replace(replace(n, $o$'FM999999990.00'$o$, $n$'FM999,999,990.00'$n$), $o$'FM999990.00'$o$, $n$'FM999,999,990.00'$n$); end if;
    n := replace(n, $o$detail = concat_ws(E'\n', t.detail, v_also)$o$, $n$detail = concat_ws(E'\n', t.detail, case when v_also = any (string_to_array(app.todo_also(t.title, t.detail), E'\n')) then null else v_also end)$n$);
    if n <> d then execute n; v_done := v_done + 1; end if;
  end loop;
  if v_done < 3 then raise exception 'only % of the shared texts were found', v_done; end if;
end $$;

-- this business's own texts
-- "January 11 to January 14", with the year when it is not this one
create function app.day_span(p_from date, p_to date) returns text language sql stable set search_path = app, pg_temp as $$
  select case when p_to is null then to_char(p_from, 'FMMonth FMDD' || case when extract(year from p_from) <> y.now then ', YYYY' else '' end) || ' to further notice'
      when p_to = p_from then to_char(p_from, 'FMMonth FMDD' || case when extract(year from p_from) <> y.now then ', YYYY' else '' end)
      else to_char(p_from, 'FMMonth FMDD' || case when extract(year from p_from) <> extract(year from p_to) then ', YYYY' else '' end) || ' to '
        || to_char(p_to, 'FMMonth FMDD' || case when extract(year from p_from) <> extract(year from p_to) or extract(year from p_to) <> y.now then ', YYYY' else '' end) end
    from (select extract(year from now() at time zone 'America/Toronto') as now) y $$;
revoke all on function app.day_span(date, date) from public, anon, authenticated;
grant execute on function app.day_span(date, date) to service_role;
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, $o$v_listing.title || ', ' || v_in || ' to ' || v_out || ', ' || v_guests || ' guests'$o$, $n$v_listing.title || ', ' || app.day_span(v_in, v_out) || ', ' || v_guests || case when v_guests = 1 then ' guest' else ' guests' end$n$);
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure, $o$v_listing.title || ', ' || v_in || ' to ' || v_out,$o$, $n$v_listing.title || ', ' || app.day_span(v_in, v_out),$n$);
select pg_temp.patch_fn('app.owner_offline_ask(text,jsonb)'::regprocedure, $o$v_from || ' to ' || coalesce(v_to::text, 'further notice') || '. ' || v_n || ' stay(s) on these dates.'$o$, $n$app.day_span(v_from, v_to) || '. ' || v_n || case when v_n = 1 then ' stay' else ' stays' end || ' on these dates.'$n$);
select pg_temp.patch_fn('app.owner_offline_ask(text,jsonb)'::regprocedure, $o$v_n || ' stay(s) on these dates.'$o$, $n$v_n || case when v_n = 1 then ' stay' else ' stays' end || ' on these dates.'$n$);
select pg_temp.patch_fn('app.d_offline_decide(jsonb)'::regprocedure, $o$'We are moving or cancelling the ' || jsonb_array_length(v_stays) || ' stay(s) already on these dates and will tell you each one.'$o$, $n$case when jsonb_array_length(v_stays) = 1 then 'One stay is already on these dates. We are moving or cancelling it and will tell you which.' else 'We are moving or cancelling the ' || jsonb_array_length(v_stays) || ' stays already on these dates and will tell you about each one.' end$n$);
select pg_temp.patch_fn('app.owner_weekly()'::regprocedure, $o$v_up || ' stay(s) start in the next 30 days.$o$, $n$v_up || case when v_up = 1 then ' stay starts' else ' stays start' end || ' in the next 30 days.$n$);
select pg_temp.patch_fn('app.tick_housekeeping()'::regprocedure, $o$n || ' messages have waited more than 30 minutes.$o$, $n$n || case when n = 1 then ' message has' else ' messages have' end || ' waited more than 30 minutes.$n$);
select pg_temp.patch_fn('app.dc_stay_late(uuid)'::regprocedure, $o$' was to start on ' || k.check_in || '$o$, $n$' was to start on ' || app.day_span(k.check_in, k.check_in) || '$n$);
select pg_temp.patch_fn('app.dc_stay_late(uuid)'::regprocedure, $o$' was to end on ' || k.check_out || '$o$, $n$' was to end on ' || app.day_span(k.check_out, k.check_out) || '$n$);
select pg_temp.patch_fn('app.supply_chase(boolean)'::regprocedure, $o$r.from_date || ' to ' || r.to_date$o$, $n$app.day_span(r.from_date, r.to_date)$n$);
select pg_temp.patch_fn('app.supply_ask_mail(uuid,boolean)'::regprocedure, $o$r.from_date || ' to ' || r.to_date$o$, $n$app.day_span(r.from_date, r.to_date)$n$);
select pg_temp.patch_fn('app.supply_answer(text,uuid,boolean,text)'::regprocedure, $o$' can do ' || r.from_date || ' to ' || r.to_date$o$, $n$' can do ' || app.day_span(r.from_date, r.to_date)$n$);
select pg_temp.patch_fn('app.abandoned_requests()'::regprocedure, $o$a.title || ', ' || a.check_in || ' to ' || a.check_out || '. They$o$, $n$a.title || ', ' || case when pg_input_is_valid(a.check_in, 'date') and pg_input_is_valid(a.check_out, 'date') then app.day_span(a.check_in::date, a.check_out::date) else a.check_in || ' to ' || a.check_out end || '. They$n$);
select pg_temp.patch_fn('app.abandoned_requests()'::regprocedure, $o$string_agg(distinct x.check_in || ' to ' || x.check_out, ', ')$o$, $n$string_agg(distinct case when pg_input_is_valid(x.check_in, 'date') and pg_input_is_valid(x.check_out, 'date') then app.day_span(x.check_in::date, x.check_out::date) else x.check_in || ' to ' || x.check_out end, ', ')$n$);
select pg_temp.patch_fn('app.stock_todo(uuid)'::regprocedure, $o$v_text := i.count || ' ' || i.unit || ' left, the low level is ' || i.low_at || '.'$o$, $n$v_text := i.count || ' ' || case when i.count = 1 then regexp_replace(regexp_replace(i.unit, '(x|ch|sh|ss)es$', '\1'), '([^s])s$', '\1') else i.unit end || ' left. The low level is ' || i.low_at || '.'$n$);
select pg_temp.patch_fn('app.charge_open(uuid,text,integer,integer,text,uuid)'::regprocedure, $o$'We found ' || lower(t.label) || ' after your stay' || case when c.amount_cents is not null then ': ' || app.money(c.amount_cents) else '' end || '. The evidence$o$, $n$'After your stay we opened a charge' || case when c.amount_cents is not null then ' of ' || app.money(c.amount_cents) else '' end || ' for: ' || lower(t.label) || '. The evidence$n$);
select pg_temp.patch_fn('app.charge_open(uuid,text,integer,integer,text,uuid)'::regprocedure, $o$array_to_string(v_missing, ', '), 'A charge$o$, $n$replace(array_to_string(v_missing, ', '), '_', ' '), 'A charge$n$);
select pg_temp.patch_fn('app.d_charge_decide(jsonb)'::regprocedure, $o$'The ' || lower(t.label) || ' charge on stay ' || k.number || ' is ' || app.money(v_cents)$o$, $n$'The charge on stay ' || k.number || ' for ' || lower(t.label) || ' is ' || app.money(v_cents)$n$);
select pg_temp.patch_fn('app.d_charge_decide(jsonb)'::regprocedure, $o$'. We will send you a request for the other ' || app.money(v_rest)$o$, $n$case when v_take > 0 then '. We will send you a request for the other ' || app.money(v_rest) else '. We will send you a request to pay it' end$n$);
select pg_temp.patch_fn('app.d_stay_ask(jsonb)'::regprocedure, $o$v_title := 'Your ' || v_what || ' was taken back'$o$, $n$v_title := 'Your ' || v_what || case a.kind when 'extend' then ' were taken back' else ' was taken back' end$n$);
select pg_temp.patch_fn('app.tick_watch(timestamp with time zone)'::regprocedure, $o$w.said || ' Call them now.'$o$, $n$w.said || case when w.said ~ '[.!?]$' then '' else '.' end || ' Call them now.'$n$);
select pg_temp.patch_fn('app.supply_car_answer(uuid,text,text)'::regprocedure, $o$left(p_refused, 200) || ' Ask the owner$o$, $n$regexp_replace(left(p_refused, 200), '[.]?\s*$', '.') || ' Ask the owner$n$);
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$' is confirmed. Your share is about ' || app.money((s ->> 'owner_cents')::integer) || '.'$o$, $n$' is confirmed.' || case when coalesce((s ->> 'owner_cents')::integer, 0) > 0 then ' Your share is about ' || app.money((s ->> 'owner_cents')::integer) || '.' else '' end$n$);
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$to_char(k.check_out, 'Mon FMDD') || '. Your share is about ' || app.money((s ->> 'owner_cents')::integer) || '.'$o$, $n$to_char(k.check_out, 'Mon FMDD') || '.' || case when coalesce((s ->> 'owner_cents')::integer, 0) > 0 then ' Your share is about ' || app.money((s ->> 'owner_cents')::integer) || '.' else '' end$n$);
select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$and the nights after are free again. Your share is about ' || app.money((s ->> 'owner_cents')::integer) || '.'$o$, $n$and the nights after are free again.' || case when coalesce((s ->> 'owner_cents')::integer, 0) > 0 then ' Your share is about ' || app.money((s ->> 'owner_cents')::integer) || '.' else '' end$n$);
select pg_temp.patch_fn('app.rewards_on_stay()'::regprocedure, $o$'You earned ' || v_pts || ' points'$o$, $n$'You earned ' || to_char(v_pts, 'FM999,999,990') || ' points'$n$);
select pg_temp.patch_fn('app.rewards_on_stay()'::regprocedure, $o$' earned ' || v_pts || ' points. You have '
      || app.rewards_balance(new.customer_id) || ' points$o$, $n$' earned ' || to_char(v_pts, 'FM999,999,990') || ' points. You have '
      || to_char(app.rewards_balance(new.customer_id), 'FM999,999,990') || ' points$n$);
select pg_temp.patch_fn('app.owner_stages_tick()'::regprocedure, $o$'Owner onboarding, ' || (n ->> 'stage') || '.'$o$, $n$'Owner onboarding. Step: ' || coalesce((select d.label from app.step_def d where d.flow = 'owner' and d.code = n ->> 'stage'), replace(n ->> 'stage', '_', ' ')) || '.'$n$);
select pg_temp.patch_fn('app.owner_stages_tick()'::regprocedure, $o$'Stuck at ' || (n ->> 'stage') || '.'$o$, $n$'Stuck at the step: ' || coalesce((select d.label from app.step_def d where d.flow = 'owner' and d.code = n ->> 'stage'), replace(n ->> 'stage', '_', ' ')) || '.'$n$);
select pg_temp.patch_fn('app.owner_stages_tick()'::regprocedure, $o$' days at ' || (n ->> 'stage') || '. Use$o$, $n$' days at the step: ' || coalesce((select d.label from app.step_def d where d.flow = 'owner' and d.code = n ->> 'stage'), replace(n ->> 'stage', '_', ' ')) || '. Use$n$);

update app.schema_marker set version = 272, applied_at = now();
