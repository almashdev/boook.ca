-- The cars people post here go to the car partner by themselves (REQ-119), when its key is set (CARS_PARTNER_KEY).
-- The job sends one, keeps the partner's answer and asks now and then how far it is. Without the key, or when the
-- partner refuses a car, the Sales To do stays open as before. New: no reference row covers it.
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

alter table app.supply_item
  add column partner_state text check (partner_state in ('received', 'in_review', 'live', 'closed')),   -- a car the job sent: the partner's last answer
  add column partner_tries integer not null default 0,
  add column partner_next  timestamptz;                                                                 -- not before then
create index supply_item_partner on app.supply_item (partner_next) where kind = 'car';

-- The cars to send (state is null) and the ones to ask about. A car that Sales sent by hand is never sent again.
create function app.supply_cars_due(p_limit integer default 10) returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(x.car), '[]'::jsonb) from (
    select jsonb_build_object('id', i.id, 'state', i.partner_state, 'title', i.title, 'note', left(i.description, 1000), 'town', concat_ws(', ', b.town, b.region),
      'name', coalesce(nullif(c.name, ''), b.name), 'email', c.email, 'phone', c.phone, 'agreed_at', i.created_at) car
    from app.supply_item i join app.supply_business b on b.id = i.business_id join app.customer c on c.id = b.customer_id
    where i.kind = 'car' and i.share_ok and b.status = 'listed' and c.deleted_at is null and coalesce(i.partner_next, '-infinity') <= now()
      and ((i.partner_state is null and i.status = 'review') or (i.partner_state <> 'closed' and i.status = 'live'))
    order by i.partner_state is not null, i.partner_next nulls first, i.created_at limit least(p_limit, 50)) x $$;

-- The partner's answer. No state: it failed, so wait longer each time (15 minutes up to 16 hours); a refusal's words go on the To do.
-- The first answer returns what the owner's email needs, like d_supply_item.
create function app.supply_car_answer(p_id uuid, p_state text, p_refused text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.supply_item; b app.supply_business;
begin
  select * into i from app.supply_item where id = p_id and kind = 'car' for update;
  if not found then return null; end if;
  if p_state is null then
    update app.supply_item set partner_tries = partner_tries + 1, partner_next = now() + interval '15 minutes' * power(2, least(partner_tries, 6)) where id = i.id;
    if p_refused is not null then update app.todo set detail = 'The car partner''s site refused it: ' || left(p_refused, 200) || ' Ask the owner for a change, or send it by hand.' where ref = 'supply-item:' || i.id and done_at is null; end if;
    return null;
  end if;
  update app.supply_item set partner_state = p_state, partner_tries = 0, partner_next = now() + interval '6 hours', shared_at = coalesce(shared_at, now()), status = case status when 'review' then 'live' else status end where id = i.id;
  if i.partner_state is not null then return null; end if;
  update app.todo set done_at = now(), closed_note = 'sent to the partner' where ref = 'supply-item:' || i.id and done_at is null;
  select * into b from app.supply_business where id = i.business_id;
  return jsonb_build_object('to', (select email from app.customer where id = b.customer_id and deleted_at is null), 'name', b.name, 'title', i.title, 'slug', b.slug, 'kind', i.kind, 'published', true, 'note', null);
end $$;

-- the owner reads how far it is
select pg_temp.patch_fn('app.supply_mine(text)'::regprocedure, '''share_ok'', i.share_ok,', '''share_ok'', i.share_ok, ''partner'', i.partner_state,');
-- a change saved after a refusal goes out at the next run
select pg_temp.patch_fn('app.supply_item_save(text,jsonb)'::regprocedure, 'status = case when status = ''declined'' then ''review'' else status end where id = i.id', 'status = case when status = ''declined'' then ''review'' else status end, partner_tries = 0, partner_next = case when partner_state is null then null else partner_next end where id = i.id');

revoke all on function app.supply_cars_due(integer), app.supply_car_answer(uuid, text, text) from public, anon, authenticated;
grant execute on function app.supply_cars_due(integer), app.supply_car_answer(uuid, text, text) to service_role;
update app.schema_marker set version = 122, applied_at = now();
