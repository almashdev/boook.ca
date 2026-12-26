-- 0227 Holiday greetings are on (almash REQ-132). The hub has sent the list of people who texted STOP, so nobody on it is greeted.
--   * Nothing goes out while our mailing address in Settings is empty, or before the list has arrived. An Admin stops all greetings with one switch.
--   * A greeting row holds a name and an email address. An account that is deleted leaves the greetings too.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(v_def, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$  update app.customer_session set ended_at = now() where customer_id = v and ended_at is null;$o$,
  $n$  delete from app.greeting_send where email = lower(btrim(v_email));
  update app.customer_session set ended_at = now() where customer_id = v and ended_at is null;$n$);

update app.greeting_settings set enabled = true where id;

update app.schema_marker set version = 227, applied_at = now();
