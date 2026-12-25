select test.suite('offer words');
select test.ok('the agents know the five things and the country', (select rules like '%cars, boats, jet skis, chauffeurs and small stays%' and rules like '%in Canada%' from app.agent_setting));
select test.ok('no agent rule, brief or tool offers clubs, tickets or the USA', not exists (
  select 1 from (select rules as t from app.agent_setting union all select brief from app.agent_role union all select about || params::text from app.agent_tool) x where t ~* '(\mtickets?\M|\mclubs?\M|\mUSA\M)'));
select test.ok('no setting offers clubs, tickets or the USA', not exists (select 1 from app.setting where key || label || value::text ~* '(tickets|\mclubs?\M|\mUSA\M)'));
select test.eq('the other categories stay, in order', (select jsonb_agg(c ->> 'id') from app.setting, jsonb_array_elements(value) c where key = 'categories'), '["property", "vehicle", "boat"]'::jsonb);
select test.eq('the reply promise names no time until an Admin does', app.public_settings() ->> 'reply_promise', 'We reply as soon as we can, every day');
select test.throws('a tickets click is refused', $$select app.referral_click('any-place', 'tickets', 'v1')$$, 'not available');
