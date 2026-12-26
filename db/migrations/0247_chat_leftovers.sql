-- 0247 REQ-135: a chat keeps no To do that has its answer, and does not close by itself while a person still owes an answer.
-- Found on the live site: "somebody waits since yesterday" was our own test of the chat, refused before 0194 and never closed.
-- 1. A chat closed by itself a day after an agent wrote "a person will reply", although nobody had. When we can reach the person (an email, an
--    account, a stay) it now stays open while that To do is open, up to 14 days.
-- 2. The waits of our own tests end (0245 closed the tests), and a To do of a chat that has its answer ends.
-- Test: db/tests/99_waiting.sql
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.tick_guest_ops()'::regprocedure, $o$x.last_at < now() - make_interval(hours => coalesce((app.setting('chat_idle_close_hours'))::integer, 24))$o$,
  $n$x.last_at < now() - make_interval(hours => coalesce((app.setting('chat_idle_close_hours'))::integer, 24))
      and (x.last_at < now() - interval '14 days' or coalesce(x.email, x.customer_id::text, x.booking_id::text) is null
        or not exists (select from app.todo o where o.done_at is null and o.source like 'agent\_handback:%:chat:' || x.id))$n$);

update app.reply_event e set replied_at = now() from app.chat_thread t where e.channel = 'chat' and e.ref = t.id::text and e.replied_at is null and t.status = 'closed'
   and t.booking_id is null and t.customer_id is null and t.email is null and exists (select from app.chat_message m where m.thread_id = t.id and m.author = 'guest' and m.body ~* '\mtest by our (own )?team\M');
update app.todo o set done_at = now(), closed_note = 'The chat has its answer' from app.chat_thread t where o.done_at is null and o.source = 'reply_unanswered:chat:' || t.id and t.status <> 'waiting';

update app.schema_marker set version = 247, applied_at = now();
