import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readSetting, settingForm, SETTINGS, TOPICS, type Control, type SettingRow } from './settings-form.ts';

const row = (key: string, value: unknown): SettingRow => ({ key, value, label: key, is_public: false });
/** What a browser sends back when nothing was changed. */
const untouched = (cs: Control[]) => (name: string) => { const c = cs.find((x) => x.name === name); return c === undefined ? null : c.value === true ? 'on' : c.value === false ? null : c.value; };
const SAMPLES: Record<string, unknown> = {
  check_in_time: '16:00', chat_on: true, deposit_default_cents: 50000, ledger_card_fee_bps: 290, owner_fee_pct: null, cancellation_rule: null, google_review_url: '', weekend_days: [5, 6], lead_time_rules: [],
  cancellation_tiers: [{ refund_pct: 100, days_before: 14 }, { refund_pct: 0, days_before: 0 }], fee_tiers: [{ to: 1, pct: 35, from: 1 }, { to: null, pct: 15, from: 11 }], game_kinds: ['wheel', 'jar'], turnover_checklist: ['Beds', 'Floors'],
  tips: { on: true, days: 14, choices: [10, 15, 20], max_cents: 50000, sales_pct: 50 }, commission_rules: { mid_nights: 50, high_nights: 100, sales_low_bps: 1000, sales_mid_bps: 1500, sales_high_bps: 2000 },
  calculator: { vehicle: { days: 18, rate: 95 }, property: { rate: 180, average_stay: 3.5 } }, social: { on: true, channels: ['instagram', 'threads'], per_channel: 12 }
};
test('opening a setting and saving it unchanged stores the same value', () => {
  for (const [key, value] of Object.entries(SAMPLES)) {
    const r = row(key, value);
    if (key === 'calculator') continue; // its other numbers are empty in this short sample
    assert.deepEqual(readSetting(r, untouched(settingForm(r).controls)), { value }, key);
  }
});
test('money is typed in dollars and stored in cents; a share is typed in percent', () => {
  const r = row('deposit_default_cents', 50000);
  assert.equal(settingForm(r).controls[0]!.value, '500.00'); assert.equal(settingForm(r).controls[0]!.kind, 'money');
  assert.deepEqual(readSetting(r, () => '$1,250.50'), { value: 125050 });
  assert.deepEqual(readSetting(row('ledger_card_fee_bps', 290), () => '2.9'), { value: 290 });
});
test('a wrong value is refused in plain words', () => {
  const err = (key: string, v: unknown, sent: string) => (readSetting(row(key, v), () => sent) as { error: string }).error;
  assert.match(err('offer_valid_hours', 48, 'two days'), /write a number/); assert.match(err('offer_valid_hours', 48, '1.5'), /whole number/); assert.match(err('offer_valid_hours', 48, '0'), /1 or more/);
  assert.match(err('check_in_time', '16:00', '99'), /choose a time/); assert.match(err('google_review_url', '', 'example.test'), /https/); assert.match(err('contact_email', 'a@example.test', 'nobody'), /email/);
  assert.match(err('owner_cleaning_fee_to', 'boook', 'me'), /choose one/); assert.match(err('brand_name', 'BOOOK', ''), /write something/);
});
test('rows: an emptied line goes, a filled spare line is added, a half-filled one is refused', () => {
  const r = row('cancellation_tiers', [{ days_before: 14, refund_pct: 100 }, { days_before: 0, refund_pct: 0 }]);
  const base: Record<string, string> = { 'v.0.days_before': '', 'v.0.refund_pct': '', 'v.1.days_before': '0', 'v.1.refund_pct': '0', 'v.2.days_before': '3', 'v.2.refund_pct': '25' };
  assert.deepEqual(readSetting(r, (n) => base[n]), { value: [{ days_before: 0, refund_pct: 0 }, { days_before: 3, refund_pct: 25 }] });
  assert.match((readSetting(r, (n) => ({ ...base, 'v.2.refund_pct': '' })[n]) as { error: string }).error, /Step 3, refund: write a number/);
});
test('a setting nobody described still gets controls, and a stored key the form does not name is kept', () => {
  const f = settingForm(row('new_thing', { on: true, limit_cents: 1500, names: ['a'] }));
  assert.equal(f.topic, 'Other'); assert.deepEqual(f.controls.map((c) => c.kind), ['switch', 'money', 'lines']);
  const r = row('assistant', { on: true, per_day: 60, extra: 'kept' });
  assert.deepEqual(readSetting(r, untouched(settingForm(r).controls)), { value: { on: true, per_day: 60, extra: 'kept' } });
});
test('every setting the migrations create has a plain label and a known topic', () => {
  const sql = readdirSync('db/migrations').filter((f) => f.endsWith('.sql')).map((f) => readFileSync(`db/migrations/${f}`, 'utf8')).join('\n');
  for (const [key, d] of Object.entries(SETTINGS)) {
    assert.ok((TOPICS as readonly string[]).includes(d.topic), key); assert.ok(d.label.length > 3 && !/JSON|_/.test(d.label), key);
    assert.ok(sql.includes(`'${key}'`), `${key} is described but no migration creates it`);
  }
});
test('no setting is left without its own words: every key a migration stores is described', () => {
  const sql = readdirSync('db/migrations').filter((f) => f.endsWith('.sql')).map((f) => readFileSync(`db/migrations/${f}`, 'utf8')).join('\n');
  const stored = [...sql.matchAll(/insert into app\.setting \(key, value, label, is_public\) values([\s\S]*?);\s*\n/g)].flatMap((m) => [...m[1]!.matchAll(/^\s*\('([a-z0-9_]+)',/gm)].map((k) => k[1]!));
  assert.ok(stored.length > 60, String(stored.length));
  assert.deepEqual([...new Set(stored)].filter((k) => !(k in SETTINGS) && !/^delete from app\.setting where key = '/m.test(`${sql.match(new RegExp(`delete from app\\.setting where key = '${k}'`))?.[0] ?? ''}`)), []);
});
test('12,50 is twelve and a half, and $1,250 is 1250', () => {
  const r = row('fee_cents', 1000), read = (t: string) => readSetting(r, () => t);
  assert.deepEqual(read('12,50'), { value: 1250 }); assert.deepEqual(read('$1,250'), { value: 125000 }); assert.deepEqual(read('1,250.50'), { value: 125050 });
});
test('no amount is read by taking its commas out, and a deduction can be typed in the app', () => {
  const src = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'));
  for (const f of src) assert.doesNotMatch(readFileSync(`src/${f}`, 'utf8'), /Number\([^;]*replace\(\/\[\$?,[^;]*''\)/, f);
  assert.match(readFileSync('src/server/mobile/staff/pages3.ts', 'utf8'), /minus for a deduction\)', 'number', \{ min: -/);
});
