-- 0181 (REQ-116): self-healing clears old rate limits again. The step named a column the table does not have, so it failed
-- each time it ran. A count now goes when its own window is over: a limit that still counts is never lifted.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.heal_run_action(text, jsonb, app.heal_incident, timestamptz)'::regprocedure,
  $o$where at < p_now - interval '1 day'$o$, $n$where window_start + window_length < p_now$n$);

update app.schema_marker set version = 181, applied_at = now();
