-- 0244 REQ-135: a chat keeps no To do that is done, and does not close while a person still owes an answer.
-- Found on the live site: "somebody waits since yesterday" was our own test of the chat, refused before 0194 and never closed.
-- 1. Closing a chat by hand also ends the To do an agent left for it.
-- 2. A chat closed by itself a day after an agent wrote "a person will reply", although nobody had. It now stays open while that To do is open.
-- 3. Our own tests (their text says so, and there is no customer and no email of a customer) are closed, with their To dos, and a To do of a chat that has its answer ends.
-- Test: db/tests/99_waiting.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.d_chat_close(jsonb)'::regprocedure, $o$'ref', t.id::text, 'by', 'person'));$o$, $n$'ref', t.id::text, 'by', 'person'));
  update app.todo set done_at = now(), closed_note = 'The chat was closed' where done_at is null and source like 'agent\_handback:%:chat:' || t.id;$n$);
select pg_temp.patch_fn('app.tick_guest_ops()'::regprocedure, $o$x.last_at < now() - make_interval(hours => coalesce((app.setting('chat_idle_close_hours'))::integer, 24))$o$,
  $n$x.last_at < now() - make_interval(hours => coalesce((app.setting('chat_idle_close_hours'))::integer, 24))
      and (x.last_at < now() - interval '14 days' or not exists (select from app.todo o where o.done_at is null and o.source like 'agent\_handback:%:chat:' || x.id))$n$);

with ours as (
  update app.chat_thread t set status = 'closed', closed_at = now()
   where t.status <> 'closed' and t.booking_id is null and t.customer_id is null and t.email is null
     and exists (select from app.chat_message m where m.thread_id = t.id and m.author = 'guest' and m.body ~* '\mtest by our (own )?team\M')
  returning t.id)
update app.reply_event e set replied_at = now() from ours where e.channel = 'chat' and e.ref = ours.id::text and e.replied_at is null;
update app.todo o set done_at = now(), closed_note = 'The chat has its answer or was our own test' from app.chat_thread t
 where o.done_at is null and (o.source = 'reply_unanswered:chat:' || t.id and t.status <> 'waiting'
    or o.source like 'agent\_handback:%:chat:' || t.id and t.status = 'closed' and t.booking_id is null and t.customer_id is null and t.email is null
       and exists (select from app.chat_message m where m.thread_id = t.id and m.author = 'guest' and m.body ~* '\mtest by our (own )?team\M'));

update app.schema_marker set version = 244, applied_at = now();
