-- 0143 The site chat answers the common questions at once. The server works the answer out from the settings and the
-- listing (src/features/site/chat-answers.ts, fixed words, no model) and passes it as p.auto; the database stores it as a
-- system message and leaves the thread open without an alert. Any other question waits for a person exactly as before, and
-- so does every message after a person has joined, and every message sent while an earlier one still waits for a person.
-- Test: db/tests/60_chat_answers.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.visitor_chat_send(text,text,jsonb)'::regprocedure, $o$  perform app.alert_raise('chat_waiting'$o$,
  $n$  if nullif(trim(p ->> 'auto'), '') is not null and not exists (select from app.chat_message m where m.thread_id = t.id and m.author = 'staff')
     and coalesce((select m.author from app.chat_message m where m.thread_id = t.id order by m.id desc offset 1 limit 1), 'system') <> 'guest' then
    insert into app.chat_message (thread_id, author, body) values (t.id, 'system', left(trim(p ->> 'auto'), 2000));
    update app.chat_thread set status = 'open' where id = t.id;
    perform app.reply_out(jsonb_build_object('channel', 'chat', 'ref', t.id::text, 'by', 'code'));
    perform app.live_bump(array['inbox']);
    return app.visitor_chat_read(p_key);
  end if;
  perform app.alert_raise('chat_waiting'$n$);
update app.schema_marker set version = 143, applied_at = now();
