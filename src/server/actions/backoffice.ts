'use server';

import { door, requireStaff } from '../session';
import { DbRefusal } from '@/lib/db/repo';
import { RULE_FIELDS } from '@/lib/pricing-rules';
import type { Found, Records } from '@/lib/records';
import { run, s } from './run';

// The writes of the pricing, daily summary, crew plan, supplies and search pages (0147 to 0149). The database checks each one.
export async function pricingRuleSave(f: FormData) {
  return run(f, 'admin_do', 'pricing_rule_save', { id: s(f, 'id'), listing_id: s(f, 'listing_id'), kind: s(f, 'kind'), name: s(f, 'name'), active: f.get('active') === 'on', yearly: f.get('yearly') === 'on', ...Object.fromEntries(RULE_FIELDS.map((k) => [k, s(f, k)])) });
}
export async function pricingRuleRemove(f: FormData) { return run(f, 'admin_do', 'pricing_rule_remove', { id: s(f, 'id') }); }
export async function pricingSwitch(f: FormData) { return run(f, 'admin_do', 'pricing_switch', { on: s(f, 'on') === 'true' }); }
export async function pricingApply(f: FormData) { return run(f, 'admin_do', 'pricing_apply', { listing_id: s(f, 'listing_id'), key: s(f, 'key') }); }
export async function myDayEmail(f: FormData) { return run(f, 'staff_do', 'my_day_email', { on: s(f, 'on') === 'true', which: s(f, 'which') }); }
// campaigns (0285) and staff meetings (0286)
const WORDS = ['id', 'kind', 'audience', 'subject', 'heading', 'body', 'button_label', 'button_path'] as const;
/** Saved, then shown: the exact email and who would get it. */
export async function campaignSave(f: FormData) { return run(f, 'staff_do', 'campaign_save', Object.fromEntries(WORDS.map((k) => [k, s(f, k)])), async (r) => `/staff/campaigns?show=${String(r.id)}`); }
export async function campaignRemove(f: FormData) { return run(f, 'staff_do', 'campaign_remove', { id: s(f, 'id') }); }
export async function campaignApprove(f: FormData) { return run(f, 'admin_do', 'campaign_approve', { id: s(f, 'id'), version: s(f, 'version'), people: s(f, 'people') }); }
export async function campaignStop(f: FormData) { return run(f, 'admin_do', 'campaign_stop', { id: s(f, 'id') }); }
export async function sendSwitch(f: FormData) { return run(f, 'admin_do', 'send_switch', { key: s(f, 'key'), on: s(f, 'on') === 'true' }); }
export async function meetingSave(f: FormData) { return run(f, 'staff_do', 'meeting_save', { ...Object.fromEntries(['id', 'title', 'day', 'time', 'minutes', 'place', 'note'].map((k) => [k, s(f, k)])), people: f.getAll('people').map(String) }); }
export async function meetingCancel(f: FormData) { return run(f, 'staff_do', 'meeting_cancel', { id: s(f, 'id') }); }
export async function supplySave(f: FormData) { return run(f, 'staff_do', 'stock_save', { id: s(f, 'id'), listing_id: s(f, 'listing_id'), name: s(f, 'name'), unit: s(f, 'unit'), count: s(f, 'count'), low_at: s(f, 'low_at'), buy_note: s(f, 'buy_note') }); }
export async function supplyCount(f: FormData) { return run(f, 'staff_do', 'stock_count', { id: s(f, 'id'), count: s(f, 'count') }); }
export async function supplyRemove(f: FormData) { return run(f, 'staff_do', 'stock_remove', { id: s(f, 'id') }); }

/** The search of stays, payments and guests. A POST, so a guest's name, email or phone never stands in an address or a log. */
export async function recordsFind(_last: Found | null, f: FormData): Promise<Found> {
  const kind = s(f, 'kind'), staff = await requireStaff('/staff/records');
  const ask = { q: s(f, 'q'), status: s(f, 'status'), from: s(f, 'from'), to: s(f, 'to'), page: s(f, 'page') || '1' };
  try { return { ask, data: await door<Records>(staff, 'staff_read', 'records', { kind, ...ask }), error: null }; }
  catch (e) { if (e instanceof DbRefusal) return { ask, data: null, error: e.message }; throw e; }
}
