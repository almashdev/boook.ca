-- 0299_guest_signature: a guest sees the signature they drew on their own signed agreement (REQ-186). See docs/changes.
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
-- the same answer feeds the stay page, its PDF and the app; it is read by the session of the guest whose stay it is, and nobody else
select pg_temp.patch_fn('app.account_stay(text,text)'::regprocedure, $o$'signer_name', s.signer_name, 'document', s.document)$o$, $n$'signer_name', s.signer_name, 'document', s.document, 'drawn_png', s.drawn_png)$n$);

update app.schema_marker set version = 299, applied_at = now();
