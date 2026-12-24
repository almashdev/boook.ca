'use server';

import { door, requireStaff } from '../session';
import { DbRefusal } from '@/lib/db/repo';
import { RULE_FIELDS } from '@/lib/pricing-rules';
import type { Found, Records } from '@/lib/records';
import { run, s } from './run';

// The writes of the pricing, daily summary, crew plan, supplies and search pages (0105 to 0107). The database checks each one.
export async function pricingRuleSave(f: FormData) {
  return run(f, 'admin_do', 'pricing_rule_save', { id: s(f, 'id'), listing_id: s(f, 'listing_id'), kind: s(f, 'kind'), name: s(f, 'name'), active: f.get('active') === 'on', yearly: f.get('yearly') === 'on', ...Object.fromEntries(RULE_FIELDS.map((k) => [k, s(f, k)])) });
}
export async function pricingRuleRemove(f: FormData) { return run(f, 'admin_do', 'pricing_rule_remove', { id: s(f, 'id') }); }
export async function pricingSwitch(f: FormData) { return run(f, 'admin_do', 'pricing_switch', { on: s(f, 'on') === 'true' }); }
export async function pricingApply(f: FormData) { return run(f, 'admin_do', 'pricing_apply', { listing_id: s(f, 'listing_id'), key: s(f, 'key') }); }
export async function myDayEmail(f: FormData) { return run(f, 'staff_do', 'my_day_email', { on: s(f, 'on') === 'true' }); }
export async function supplySave(f: FormData) { return run(f, 'staff_do', 'supply_save', { id: s(f, 'id'), listing_id: s(f, 'listing_id'), name: s(f, 'name'), unit: s(f, 'unit'), count: s(f, 'count'), low_at: s(f, 'low_at'), buy_note: s(f, 'buy_note') }); }
export async function supplyCount(f: FormData) { return run(f, 'staff_do', 'supply_count', { id: s(f, 'id'), count: s(f, 'count') }); }
export async function supplyRemove(f: FormData) { return run(f, 'staff_do', 'supply_remove', { id: s(f, 'id') }); }

/** The search of stays, payments and guests. A POST, so a guest's name, email or phone never stands in an address or a log. */
export async function recordsFind(_last: Found | null, f: FormData): Promise<Found> {
  const kind = s(f, 'kind'), staff = await requireStaff('/staff/records');
  const ask = { q: s(f, 'q'), status: s(f, 'status'), from: s(f, 'from'), to: s(f, 'to'), page: s(f, 'page') || '1' };
  try { return { ask, data: await door<Records>(staff, 'staff_read', 'records', { kind, ...ask }), error: null }; }
  catch (e) { if (e instanceof DbRefusal) return { ask, data: null, error: e.message }; throw e; }
}
