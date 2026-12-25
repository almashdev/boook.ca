-- 0191 Pay statements: a PDF for each person, and an email with the figures when their pay is sent (REQ-112).
-- ported from the reference platform: the staff_pay_statement email and the My pay PDF.
--   The person's statements now carry their name, the tips and the payment reference, so the PDF adds up.
--   The "pay sent" email lists the lines. It also reaches a person who has left (their last pay), by email only: a person
--   who has left still has no sign-in.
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

select pg_temp.patch_fn('app.s_my_pay(jsonb)'::regprocedure, $o$'leaderboard', case$o$, $n$'name', (select name from app.staff where id = app.me()),
    'leaderboard', case$n$);
select pg_temp.patch_fn('app.s_my_pay(jsonb)'::regprocedure, $o$'paid_method', l.paid_method) order by$o$, $n$'paid_method', l.paid_method, 'paid_ref', l.paid_ref, 'tip_cents', l.tip_cents) order by$n$);

select pg_temp.patch_fn('app.d_payroll(jsonb)'::regprocedure, 'returning id, staff_id, total_cents, currency loop', 'returning * loop');
select pg_temp.patch_fn('app.d_payroll(jsonb)'::regprocedure,
  $o$'Sent by ' || replace(p ->> 'method', 'etransfer', 'e-Transfer') || ', reference ' || v_ref || '.', '/staff/pay'$o$,
  $n$'For ' || to_char(r.period_start, 'FMMon DD') || ' to ' || to_char(r.period_end, 'FMMon DD, YYYY') || ': salary ' || app.money(x.salary_cents)
          || case when x.hours > 0 then ', hours ' || app.money(round(x.hours * x.hourly_cents)::integer) else '' end
          || case when x.commission_cents <> 0 then ', commission ' || app.money(x.commission_cents) else '' end
          || case when x.tip_cents <> 0 then ', tips ' || app.money(x.tip_cents) else '' end
          || case when x.adjust_cents <> 0 then ', adjustment ' || app.money(x.adjust_cents) else '' end
          || '. Total ' || app.money(x.total_cents) || ' ' || x.currency || '. Sent by ' || replace(p ->> 'method', 'etransfer', 'e-Transfer') || ', reference ' || v_ref || '.'
          || case when exists (select from app.staff where id = x.staff_id and active) then ' The PDF is in My pay.' else '' end, '/staff/pay'$n$);

-- a person who has left gets the email about their own pay, and nothing else
select pg_temp.patch_fn('app.staff_tell(uuid,text,text,text,text)'::regprocedure, 'where id = p_staff and active and not app.is_agent(id))', $n$where id = p_staff and (active or p_once like 'stubpaid:%') and not app.is_agent(id))$n$);
select pg_temp.patch_fn('app.staff_mail_take(integer)'::regprocedure, 'and s.active;', $n$and (s.active or m.once_key like 'stubpaid:%');$n$);

update app.schema_marker set version = 191, applied_at = now();
