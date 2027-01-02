-- 0292_say_available: a day, a slot, a place or a lead nobody has taken is "available". "Free" beside a price reads as no cost, so it
-- stays only where something costs nothing (almash REQ-150, the word available). See docs/changes/0292-say-available.md.
-- Only words change: what a function does stays the same, and replacing it keeps its grants.
do $$
declare
  f record; d text; n text; x text[]; v_hit boolean[];
  v_words text[][] := array[
    ['The nights are free. Accept', 'The nights are available. Accept'],
    ['approved by itself, the nights were free', 'approved by itself, the nights were available'],
    [''' were free. The guest has the price', ''' were available. The guest has the price'],
    ['closest free dates', 'closest available dates'],
    ['That time is not free', 'That time is not available'],
    ['That place is not free on', 'That place is not available on'],
    ['you asked about are free again', 'you asked about are available again'],
    ['so its nights are free again', 'so its nights are available again'],
    ['so this lead is free again', 'so this lead is available again'],
    ['not free on their dates', 'not available on their dates'],
    ['The nights are free again at', 'The nights are available again at'],
    ['and the nights after are free again', 'and the nights after are available again'],
    ['and the nights are free again', 'and the nights are available again'],
    ['Pick free nights', 'Pick available nights'],
    ['to the nights still free until', 'to the nights still available until'],
    ['the nights were still free', 'the nights were still available'],
    ['Free them first, or say no', 'Open them first, or say no'],
    ['or already free.', 'or already open.'],
    ['the page is no longer free', 'the page is no longer open to claim'],
    ['the page was free again', 'the page was open to claim again']];
begin
  v_hit := array_fill(false, array[array_length(v_words, 1)]);
  for f in select p.oid from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' and p.prosrc ~* '\yfree\y' order by p.proname loop
    d := pg_get_functiondef(f.oid); n := d;
    for i in 1 .. array_length(v_words, 1) loop
      if position(v_words[i][1] in n) > 0 then n := replace(n, v_words[i][1], v_words[i][2]); v_hit[i] := true; end if;
    end loop;
    if n <> d then execute n; end if;
  end loop;
  for i in 1 .. array_length(v_words, 1) loop if not v_hit[i] then raise exception 'these words were not found in any function: %', v_words[i][1]; end if; end loop;
end $$;
update app.call_script set body = replace(body::text, 'check the nights are free', 'check the nights are available')::jsonb where body::text like '%check the nights are free%';
update app.reward_tier set perks = replace(perks::text, 'when the place is free', 'when the place is available')::text[] where perks::text like '%when the place is free%';
-- the agreements that were sent or signed keep their own words (0291): a new one for a property owner says it this way
insert into app.agreement_template (version, title, body, reviewed, kind)
  select 'mgmt-2027-01', title, replace(body, 'when the nights are free', 'when the nights are available'), reviewed, kind from app.agreement_template where kind = 'management' order by created_at desc limit 1;

update app.schema_marker set version = 292, applied_at = now();
