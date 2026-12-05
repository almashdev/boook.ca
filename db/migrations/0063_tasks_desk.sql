-- 0063 the Tasks desk and the Deposits desk (REQ-068 parity with the reference platform's To do desk): every open task in one list, grouped by role in the
-- page, with the tasks closed in the last 7 days underneath. Reads only; closing and snoozing use the existing todo_close and todo_snooze.
-- ported from carmacars staff To do desk, re-written for stays.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.s_tasks(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'open', (select coalesce(jsonb_agg(to_jsonb(t) order by t.priority, t.created_at desc), '[]'::jsonb) from (
      select d.id, d.kind, d.title, d.detail, d.role, d.url, d.priority, d.due, d.created_at, d.snoozed_until,
        (select name from app.staff where id = d.assignee_staff_id) as assignee
      from app.todo d where d.done_at is null order by d.priority, d.created_at desc limit 300) t),
    'done', (select coalesce(jsonb_agg(to_jsonb(t) order by t.done_at desc), '[]'::jsonb) from (
      select d.id, d.title, d.role, d.done_at, d.closed_note from app.todo d where d.done_at > now() - interval '7 days' order by d.done_at desc limit 100) t)) $$;
revoke all on function app.s_tasks(jsonb) from public, anon, authenticated;
grant execute on function app.s_tasks(jsonb) to service_role;

-- Deposit holds still to settle, oldest check-out first: held, with the check-out date, the crew's turnover and any open charge.
-- A hold is released from the stay page by Finance (d_deposit_release); this desk only lists them.
create function app.s_deposits(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(d) order by d.check_out, d.number), '[]'::jsonb) from (
    select y.id as payment_id, k.id as booking_id, k.number, l.title as listing, k.check_out, y.amount_cents, y.created_at as held_at,
      coalesce(t.status, 'none') as turnover, coalesce(t.damage_found, false) as damage_found,
      (select count(*) from app.stay_charge c where c.booking_id = k.id and c.status = 'proposed')::integer as open_charges,
      (k.check_out < (now() at time zone 'America/Toronto')::date) as past_check_out
    from app.payment y join app.booking k on k.id = y.booking_id join app.listing l on l.id = k.listing_id left join app.turnover t on t.booking_id = k.id
    where y.kind = 'deposit_hold' and y.status = 'held' order by k.check_out, k.number limit 300) d $$;
revoke all on function app.s_deposits(jsonb) from public, anon, authenticated;
grant execute on function app.s_deposits(jsonb) to service_role;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:unanswered'' then return app.s_unanswered(p);', 'when ''staff_read:unanswered'' then return app.s_unanswered(p);
    when ''staff_read:tasks'' then return app.s_tasks(p);
    when ''staff_read:deposits'' then return app.s_deposits(p);');
insert into app.hub_door_allow (call, name, area, label, path) values ('staff_read', 'tasks', 'work', 'Tasks', '/staff/tasks'), ('staff_read', 'deposits', 'money', 'Deposits', '/staff/deposits');
update app.schema_marker set version = 63, applied_at = now();
