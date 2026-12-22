-- 0094 REQ-112 (reference platform REQ-1268): a place whose guest is still in is not free until the guest is checked out.
-- A stay past its check-out day kept only its own nights, so the next nights could be offered while the guest was still inside.
-- Staff already get the alert "Guest still in after check-out" (tick_operations); checking the stay out frees the nights at once.
-- Test: db/tests/57_still_in.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.date_conflicts(uuid,date,date,uuid)'::regprocedure,
  $o$and k.check_in < p_out and p_in < k.check_out$o$,
  $n$and k.check_in < p_out
      and (p_in < k.check_out or (k.status = 'checked_in' and k.check_out < (now() at time zone 'America/Toronto')::date))$n$);

-- The public calendar and the feed the booking channels read show such a stay as taken through tonight, a day at a time: the real
-- leaving day is not known, and an open end would close the place everywhere because of one missed check-out.
create function app.stay_until(k app.booking) returns date language sql stable security definer set search_path = app, pg_temp as $$
  select case when k.status = 'checked_in' then greatest(k.check_out, (now() at time zone 'America/Toronto')::date + case when k.check_out < (now() at time zone 'America/Toronto')::date then 1 else 0 end) else k.check_out end $$;
revoke all on function app.stay_until(app.booking) from public, anon, authenticated;
grant execute on function app.stay_until(app.booking) to service_role;
select pg_temp.patch_fn('app.listing_page(text)'::regprocedure, $o$select k.check_in, k.check_out from app.booking k where k.listing_id = l.id and k.status in ('confirmed', 'checked_in') and k.check_out > current_date$o$,
  $n$select k.check_in, app.stay_until(k) as check_out from app.booking k where k.listing_id = l.id and k.status in ('confirmed', 'checked_in') and app.stay_until(k) > current_date$n$);
select pg_temp.patch_fn('app.ical_export(text)'::regprocedure, $o$'to', k.check_out, 'summary', 'Reserved'$o$, $n$'to', app.stay_until(k), 'summary', 'Reserved'$n$);
select pg_temp.patch_fn('app.ical_export(text)'::regprocedure, $o$and k.check_out >= current_date - 1$o$, $n$and app.stay_until(k) >= current_date - 1$n$);

update app.schema_marker set version = 94, applied_at = now();
