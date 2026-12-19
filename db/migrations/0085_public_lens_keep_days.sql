-- 0085 REQ-103: the public settings carry Lens's keep days (app.lens_setting.keep_days, 0084), so the privacy page states the
-- days an Admin set instead of a number typed in the page.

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

select pg_temp.patch_fn('app.public_settings()'::regprocedure,
  $o$select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from app.setting where is_public$o$,
  $n$select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) || jsonb_build_object('lens_keep_days', (select l.keep_days from app.lens_setting l)) from app.setting where is_public$n$);
update app.schema_marker set version = 85, applied_at = now();
