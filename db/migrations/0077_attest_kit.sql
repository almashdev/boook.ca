-- 0077 REQ-094: attestation moves onto the kit (@almash/kit/attest, sql/attest.sql.tmpl). The kit's challenges are signed
-- and carry their own id, so the nonce table goes; a seen-challenge table and the kit's key put function take its place.
-- The key table, attest_key_get and attest_key_bump from 0076 already match the kit's signatures and stay.
drop function app.attest_nonce_issue(text);
drop function app.attest_nonce_use(text);
drop function app.attest_key_save(jsonb);
drop table app.attest_nonce;

create table app.attest_seen (
  id         text primary key,
  expires_at timestamptz not null
);
create index attest_seen_expires on app.attest_seen (expires_at);
alter table app.attest_seen enable row level security;
revoke all on app.attest_seen from public, anon, authenticated, service_role;

create function app.attest_key_put(p jsonb) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into app.attest_key (key_id, public_key) values (p ->> 'key_id', p ->> 'public_key') on conflict (key_id) do nothing
$$;
create function app.attest_seen(p_id text) returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  delete from app.attest_seen where expires_at < now();
  insert into app.attest_seen (id, expires_at) values (p_id, now() + interval '1 hour') on conflict do nothing;
  return found;
end $$;
revoke all on function app.attest_key_put(jsonb), app.attest_seen(text) from public, anon, authenticated;
grant execute on function app.attest_key_put(jsonb), app.attest_seen(text) to service_role;
update app.schema_marker set version = 77, applied_at = now();
