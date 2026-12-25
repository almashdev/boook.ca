-- 0141 REQ-034: a percent reads as people write it. to_char has no "#" for an optional digit, so offers said "HST 13.0#%"
-- and the owner and partner agreements "35.##%". New offers and agreements say "HST 13%", "4.5%" and "35%"; text already
-- signed or sent stays as it was. Test: db/tests/60_percent_words.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.pct_text(p numeric) returns text language sql immutable set search_path = app, pg_temp as $$ select trim_scale(round(p, 2))::text $$;
revoke all on function app.pct_text(numeric) from public, anon, authenticated;
grant execute on function app.pct_text(numeric) to service_role;

select pg_temp.patch_fn(p.oid::regprocedure, x.o, x.n) from (values
  ('price_quote', $o$trim(to_char(t.rate_bps / 100.0, 'FM990.0#'))$o$, 'app.pct_text(t.rate_bps / 100.0)'),
  ('owner_notice_stay', $o$trim(to_char((s ->> 'fee_pct')::numeric, 'FM990.##'))$o$, $n$app.pct_text((s ->> 'fee_pct')::numeric)$n$),
  ('d_agreement_send', $o$trim(to_char(v_fee, 'FM990.##'))$o$, 'app.pct_text(v_fee)'),
  ('d_agreement_send', $o$trim(to_char(v_default, 'FM990.##'))$o$, 'app.pct_text(v_default)'),
  ('party_agreement_partner', $o$trim(to_char(app.partner_pct(x.id), 'FM990.##'))$o$, 'app.pct_text(app.partner_pct(x.id))')) x(f, o, n)
  join pg_proc p on p.proname = x.f and p.pronamespace = 'app'::regnamespace;

update app.schema_marker set version = 141, applied_at = now();
