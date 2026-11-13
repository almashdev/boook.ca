-- Settings: every price, fee, limit and piece of wording an Admin may change lives here, never as a constant in code.
-- Written new for Boook (the fee tiers and calculator numbers are the existing site's own content).
create table app.setting (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,59}$'),
  value      jsonb not null,
  label      text not null,
  is_public  boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references app.staff (id) on delete set null
);
create index setting_updated_by on app.setting (updated_by);
alter table app.setting enable row level security;
revoke all on app.setting from public, anon, authenticated;

create function app.setting(p_key text) returns jsonb
language sql stable security definer set search_path = app as $$ select value from app.setting where key = p_key $$;

create function app.setting_text(p_key text) returns text
language sql stable security definer set search_path = app as $$ select value #>> '{}' from app.setting where key = p_key $$;

-- What the public site may read: one object, cached by the server.
create function app.public_settings() returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from app.setting where is_public $$;

insert into app.setting (key, value, label, is_public) values
  ('brand_name',            '"BOOOK"',            'Brand name as shown', true),
  ('contact_email',         '"hello@boook.ca"',   'Public desk address', true),
  ('phone_e164',            'null',               'Shared phone line in E.164 form. Empty hides the Call, Text and WhatsApp buttons', true),
  ('reply_promise',         '"We reply within 2 hours"', 'Reply promise shown on forms and in emails', true),
  ('check_in_time',         '"16:00"',            'Default check-in time', true),
  ('check_out_time',        '"11:00"',            'Default check-out time', true),
  ('deposit_rule',          'null',               'Damage deposit rule in one sentence (call scripts and FAQ)', true),
  ('cancellation_rule',     'null',               'Cancellation rule in one sentence (call scripts and FAQ)', true),
  ('fee_tiers',             '[{"from":1,"to":1,"pct":35},{"from":2,"to":3,"pct":28},{"from":4,"to":6,"pct":22},{"from":7,"to":10,"pct":18},{"from":11,"to":null,"pct":15}]', 'Management fee by number of listings (properties and vehicles)', true),
  ('calculator',            '{"property":{"rate_min":50,"rate_max":1500,"rate":180,"occupancy_min":50,"occupancy_max":95,"occupancy":72,"cleaning_fee":80,"average_stay":3.5},"vehicle":{"rate_min":20,"rate_max":500,"rate":95,"days_max":30,"days":18,"insurance":200}}', 'Income calculator ranges and defaults', true),
  ('categories',            '[{"id":"property","label":"Properties"},{"id":"vehicle","label":"Vehicles"},{"id":"boat","label":"Boats"},{"id":"club","label":"Clubs & Lounges"},{"id":"event","label":"Events & Tickets"}]', 'Marketplace categories in order', true),
  ('samples_visible',       'true',               'Show sample listings on the marketplace, labelled as samples, until real ones are loaded', true),
  ('seo_gate_min_properties', '3',                'A place page is indexed only with at least this many real matching properties', false),
  ('seo_gate_min_facts',    '8',                  'A place page is indexed only with at least this many page facts', false),
  ('search_scope',          '"core"',             'Search scope: core (launch pages) or full', false),
  ('lead_unassigned_minutes', '10',               'Minutes before an unassigned lead raises an alert', false),
  ('lead_hold_minutes',     '15',                 'Minutes a lead is held for the person who opened it', false),
  ('request_waiting_hours', '2',                  'Hours before an unanswered stay request raises an alert', false),
  ('staff_notify_roles',    '["admin","guest_support","sales"]', 'Roles emailed about a new stay request or enquiry', false),
  ('marketing_quiet',       '{"from":21,"until":9}', 'Local hours when marketing email is held', false),
  ('ses_daily_cap',         '200',                'Daily email cap on the main provider', false),
  ('resend_daily_cap',      '100',                'Daily email cap on the fallback provider', false),
  ('game_enabled',          'true',               'Prize game on the public site', true),
  ('game_code_days',        '7',                  'Days a prize code stays valid', true),
  ('game_trigger_seconds',  '15',                 'Seconds on site before the prize game is offered', true),
  ('address_reveal_hours',  '48',                 'Hours before check-in when a paid, signed guest sees the exact address', false);

update app.schema_marker set version = 6, applied_at = now();
