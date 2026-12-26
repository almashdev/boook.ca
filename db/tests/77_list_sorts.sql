-- 0211 (platform REQ-112): each person's sort of each list.
select test.suite('list_sorts');
select app.list_sort_save('person-a', 'stays', 'az'), app.list_sort_save('person-a', 'stays', 'oldest'), app.list_sort_save('person-b', 'tasks-sales', 'newest');
select test.eq('one sort for each list, the last one', app.list_sorts('person-a'), '{"stays": "oldest"}'::jsonb);
select test.eq('each person has their own', app.list_sorts('person-b'), '{"tasks-sales": "newest"}'::jsonb);
select test.eq('a person who chose nothing has none', app.list_sorts('person-c'), '{}'::jsonb);
select test.throws('an unknown sort is refused', $$select app.list_sort_save('person-a', 'stays', 'random')$$, 'list_sort_sort_check');
select test.throws('a list name with other signs is refused', $$select app.list_sort_save('person-a', 'Stays; drop', 'az')$$, 'list_sort_list_check');
select app.list_sort_save('person-d', 'list-' || n, 'az') from generate_series(1, 310) n;
select test.eq('at most 300 lists a person', (select count(*) from app.list_sort where person = 'person-d'), 300::bigint);
select test.ok('no browser role reads or saves one', not has_table_privilege('anon', 'app.list_sort', 'select') and not has_table_privilege('authenticated', 'app.list_sort', 'select')
  and not has_function_privilege('anon', 'app.list_sorts(text)', 'execute') and not has_function_privilege('authenticated', 'app.list_sort_save(text, text, text)', 'execute'));
select test.ok('the server writes only through the function', not has_table_privilege('service_role', 'app.list_sort', 'insert') and has_function_privilege('service_role', 'app.list_sort_save(text, text, text)', 'execute'));
