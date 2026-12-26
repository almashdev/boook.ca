-- 0245 A chat that ended no longer stands on the list of people who wait, and a chat an agent answered does not stay open for ever (REQ-050).
-- Test: 58_zz_agents_always.sql, at its end.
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

-- a chat left a week ago with no address and no stay on it is over. One that closed by itself and has an email or a stay still owes an answer
select pg_temp.patch_fn('app._agent_person_wrote(text,timestamptz)'::regprocedure, $o$  select exists (select 1 from app.chat_message m$o$, $n$  select exists (select 1 from app.chat_thread c where split_part(p_conv, ':', 1) = 'chat' and c.id::text = split_part(p_conv, ':', 2) and c.status = 'closed' and c.closed_at > p_since and c.closed_at < now() - interval '7 days'
                   and c.email is null and c.booking_id is null and c.customer_id is null)
      or exists (select 1 from app.chat_message m$n$);
-- a person who closes a chat is done with it, so its To do goes too. An agent that closes one ends nothing a person owes
select pg_temp.patch_fn('app.d_chat_close(jsonb)'::regprocedure, $o$  perform app.reply_out($o$, $n$  update app.todo set done_at = now() where not app.is_agent(app.me()) and done_at is null and source like 'agent\_handback:%' and right(source, 41) = 'chat:' || t.id;
  perform app.reply_out($n$);
-- our own test chats, by the words we wrote in them: they wait for nobody
update app.todo d set done_at = now() where d.done_at is null and d.source like 'agent\_handback:%'
   and exists (select 1 from app.chat_message m where right(d.source, 41) = 'chat:' || m.thread_id and m.author = 'guest' and m.body ilike '%test by our own team%');
update app.chat_thread c set status = 'closed', closed_at = now() where c.status <> 'closed' and exists (select 1 from app.chat_message m where m.thread_id = c.id and m.author = 'guest' and m.body ilike '%test by our own team%');

update app.schema_marker set version = 245, applied_at = now();
