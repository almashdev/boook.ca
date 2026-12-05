-- 0066 payment reminder (REQ-068, REQ-030): a stay the guest signed but has not paid gets one reminder email after
-- pay_reminder_hours, and Guest support gets a To do to call. Closes the balance_overdue gap in the notification map.
-- ported from carmacars balance reminders, re-written for stays (one reminder, no instalments).
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('pay_reminder_hours', '24', 'Hours after the guest signs when an unpaid stay gets one reminder (0: no reminder)', false);

select pg_temp.patch_fn('app.tick_stays()'::regprocedure,
  '  -- a hold the card network lets go after about a week',
  $n$  -- a signed stay still unpaid after pay_reminder_hours: one reminder to the guest and a call for Guest support
  for k in select b.* from app.booking b where b.status = 'accepted' and b.paid_at is null and b.signed_at is not null
           and coalesce((app.setting('pay_reminder_hours'))::integer, 0) > 0
           and b.signed_at < now() - make_interval(hours => (app.setting('pay_reminder_hours'))::integer) loop
    insert into app.booking_moment (booking_id, moment) values (k.id, 'payment_reminder') on conflict do nothing;
    if found then
      v_mails := v_mails || (app.booking_mail(k) || jsonb_build_object('mail', 'payment_reminder'));
      perform app.todo_open('payment_reminder', 'Unpaid signed stay ' || k.number || ': follow up', 'The guest signed and has not paid. A reminder email went out.', 'guest_support', '/staff/requests/' || k.id, 'payrem:' || k.id, 2, current_date);
    end if;
  end loop;
  -- a hold the card network lets go after about a week$n$);

update app.schema_marker set version = 66, applied_at = now();
