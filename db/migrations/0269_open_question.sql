-- 0269_open_question: A chat whose message holds a question nobody answered yet stays on the waiting list, under the answer the site had (platform REQ-142, REQ-145). See docs/changes/0269_open_question.md.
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


select pg_temp.patch_fn('app.visitor_chat_send(text, text, jsonb)'::regprocedure, $o$declare t app.chat_thread;$o$, $n$declare t app.chat_thread; v_waits boolean := coalesce((p ->> 'open')::boolean, false);$n$);
-- a chat that waited before this message still waits: an automatic answer now is not the answer to what was asked then
select pg_temp.patch_fn('app.visitor_chat_send(text, text, jsonb)'::regprocedure, $o$  else
    update app.chat_thread set status = 'waiting'$o$, $n$  else
    v_waits := v_waits or t.status = 'waiting';
    update app.chat_thread set status = 'waiting'$n$);
select pg_temp.patch_fn('app.visitor_chat_send(text, text, jsonb)'::regprocedure, $o$    update app.chat_thread set status = 'open' where id = t.id;
    perform app.reply_out(jsonb_build_object('channel', 'chat', 'ref', t.id::text, 'by', 'code'));
    perform app.live_bump(array['inbox']);
    return app.visitor_chat_read(p_key);
  end if;$o$, $n$    if not v_waits then
      update app.chat_thread set status = 'open' where id = t.id;
      perform app.reply_out(jsonb_build_object('channel', 'chat', 'ref', t.id::text, 'by', 'code'));
      perform app.live_bump(array['inbox']);
      return app.visitor_chat_read(p_key);
    end if;
  end if;$n$);

update app.schema_marker set version = 269, applied_at = now();
