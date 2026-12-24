-- 0099: a percent reads as people write it, in offers and agreements, and no function prints a "#" from to_char again.
select test.eq('a whole percent', app.pct_text(13.0), '13');
select test.eq('a part percent keeps its digits', app.pct_text(4.50) || ' ' || app.pct_text(8.875), '4.5 8.88');
select test.eq('ten stays ten', app.pct_text(10), '10');
select test.eq('no function asks to_char for an optional digit with #',
  (select coalesce(string_agg(p.proname, ', '), 'none') from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prosrc ~ $$'FM[0-9.,]*#+'$$), 'none');
