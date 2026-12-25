-- 0172 platform REQ-120: a phone that changes hands never shows the alerts of the person before.
-- An alert waits for a phone, not for a person, so the ones still waiting are deleted when somebody else signs in on that phone.
-- Boook has no planned alerts: an alert is due the moment it is made, so the clean-up by created_at in app.push_result is already by due time.
-- Test: db/tests/71_push_owner.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.push_register(text, text, text, uuid)'::regprocedure, $o$  insert into app.push_device (customer_id,$o$,
$n$  -- the row is locked first, so an alert queued at this moment waits for the new owner to be known
  perform from app.push_device where token = p_token for update;
  delete from app.push_outbox o using app.push_device d where d.token = p_token and o.device_id = d.id and o.status = 'queued'
    and (d.customer_id, d.staff_id) is distinct from (case when v_staff is null then v_customer end, v_staff);
  insert into app.push_device (customer_id,$n$);

update app.schema_marker set version = 172, applied_at = now();
