-- 0292: the database never calls a night, a day, a place or a lead "free" in words a person reads: it is "available". The sources are
-- checked by tests/lint/say-available.test.mjs.
select test.suite('say available');
create function pg_temp.bad(p text) returns text language sql immutable as $$
  select (regexp_match(p, '(\y(?:nights?|days?|dates?|times?|slots?|places?|leads?|weeks?)\y[^.?!:;"''<>{}()|]{0,40}\y(?:is|are|was|were|look|still|not) free\y(?! (?:of|page|parking|to request))|\yfree (?:nights|days|dates|times|slots|tonight|again|until|these|leads?)\y|\ynot free\y|\yalready free\y|''\)? were free\y|\yFree them\y)', 'i'))[1] $$;
select test.ok('the check finds the word', pg_temp.bad('The nights are free again.') is not null and pg_temp.bad('Pick free nights.') is not null and pg_temp.bad('request your dates for free') is null and pg_temp.bad('Posting is free.') is null);
-- the agents' own word rules name the word to look for it
select test.eq('no function writes it', (select coalesce(string_agg(p.proname || ': ' || pg_temp.bad(regexp_replace(p.prosrc, '--[^\n]*', '', 'g')), ' | ' order by p.proname), 'none') from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind in ('f', 'p')
  and p.proname !~ '^_agent_' and pg_temp.bad(regexp_replace(p.prosrc, '--[^\n]*', '', 'g')) is not null), 'none');
select test.eq('nor a setting, a call script, a reward or an agreement that is sent from now on', (select coalesce(string_agg(w || ': ' || pg_temp.bad(t), ' | '), 'none') from (
    select 'setting ' || key as w, label || ' ' || value::text as t from app.setting union all select 'script', body::text from app.call_script union all select 'reward', perks::text from app.reward_tier
    union all (select distinct on (kind) 'agreement ' || version, body from app.agreement_template order by kind, created_at desc)) x where pg_temp.bad(t) is not null), 'none');
