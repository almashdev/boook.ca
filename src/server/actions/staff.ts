'use server';

import { redirect } from 'next/navigation';
import { safeNext } from '@almash/kit/security';
import { DbRefusal } from '@/lib/db/repo';
import { queueMail } from '../mail';
import { door, requireStaff } from '../session';

// Every staff write goes through the door (the database checks the role, the second step and the rule, and audits it).
// A refusal comes back to the same page in the database's own plain words; what was typed stays in the URL-free form.
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
async function run(f: FormData, call: 'staff_do' | 'admin_do', name: string, p: Record<string, unknown>, after?: (r: Record<string, unknown>) => Promise<string | void>): Promise<never> {
  const back = safeNext(s(f, 'back'), '/staff');
  const staff = await requireStaff(back);
  let to = back;
  try {
    const r = await door<Record<string, unknown>>(staff, call, name, p);
    to = (await after?.(r)) || back;
  } catch (e) {
    if (!(e instanceof DbRefusal)) throw e;
    redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(e.message)}`);
  }
  redirect(`${to}${to.includes('?') ? '&' : '?'}ok=1`);
}

const MAIL = { needs_info: 'stay_request_needs_info', confirmed: 'stay_request_confirmed', declined: 'stay_request_declined', cancelled: 'stay_request_cancelled' } as const;
export async function bookingStatus(f: FormData) {
  return run(f, 'staff_do', 'booking_status', { id: s(f, 'id'), status: s(f, 'status'), reply: s(f, 'reply') }, async (r) => {
    const code = MAIL[r.status as keyof typeof MAIL];
    if (code && typeof r.customer_email === 'string') {
      await queueMail(r.customer_email, code, { name: r.customer_name as string | null, number: String(r.number), listing: String(r.listing_title), checkIn: String(r.check_in), checkOut: String(r.check_out),
        guests: Number(r.guests), token: String(r.token), reply: (r.reply as string | null) ?? null }).catch(() => console.error('status mail could not be queued'));
    }
  });
}
export async function bookingNote(f: FormData) { return run(f, 'staff_do', 'booking_note', { id: s(f, 'id'), text: s(f, 'text') }); }
export async function blockAdd(f: FormData) { return run(f, 'staff_do', 'block_add', { listing_id: s(f, 'listing_id'), from: s(f, 'from'), to: s(f, 'to'), reason: s(f, 'reason') }); }
export async function blockRemove(f: FormData) { return run(f, 'staff_do', 'block_remove', { id: s(f, 'id') }); }
export async function leadAssign(f: FormData) { return run(f, 'staff_do', 'lead_assign', { id: s(f, 'id'), staff_id: s(f, 'staff_id') }); }
export async function leadNote(f: FormData) { return run(f, 'staff_do', 'lead_note', { id: s(f, 'id'), text: s(f, 'text') }); }
export async function leadStatus(f: FormData) { return run(f, 'staff_do', 'lead_status', { id: s(f, 'id'), status: s(f, 'status'), next_step: s(f, 'next_step') }); }
export async function todoClose(f: FormData) { return run(f, 'staff_do', 'todo_close', { id: s(f, 'id'), note: s(f, 'note') }); }
export async function todoSnooze(f: FormData) { return run(f, 'staff_do', 'todo_snooze', { id: s(f, 'id'), until: new Date(Date.now() + 86_400_000).toISOString() }); }
export async function alertsRead(f: FormData) { return run(f, 'staff_do', 'alerts_read', s(f, 'id') ? { id: s(f, 'id') } : {}); }
export async function listingSave(f: FormData) {
  const keys = ['id', 'category', 'title', 'description', 'search_copy', 'location_label', 'market', 'city_id', 'area_id', 'price', 'price_unit', 'monthly_price', 'max_guests', 'images', 'property_type', 'bedrooms', 'beds', 'baths', 'amenities', 'house_rules', 'check_in_time', 'check_out_time', 'exact_address', 'status'];
  const p: Record<string, unknown> = Object.fromEntries(keys.map((k) => [k, s(f, k)]));
  for (const k of ['is_sample', 'featured', 'available']) p[k] = f.get(k) === 'on';
  return run(f, 'admin_do', 'listing_save', p, async (r) => `/admin/listings/${String(r.id)}`);
}
export async function settingSet(f: FormData) {
  let value: unknown;
  try { value = JSON.parse(s(f, 'value')); } catch { redirect(`/admin/settings?error=${encodeURIComponent(`${s(f, 'key')}: the value must be valid JSON (text goes in "quotes").`)}`); }
  return run(f, 'admin_do', 'setting_set', { key: s(f, 'key'), value });
}
export async function citySet(f: FormData) { return run(f, 'admin_do', 'city_set', { id: s(f, 'id'), active: s(f, 'active') === 'true' }); }
export async function bugReport(f: FormData) { return run(f, 'staff_do', 'bug_report', { page: s(f, 'page'), body: s(f, 'body') }); }
export async function bugClose(f: FormData) { return run(f, 'admin_do', 'bug_close', { id: s(f, 'id'), status: s(f, 'status') }); }
export async function ownerStep(f: FormData) { return run(f, 'admin_do', 'owner_step', { code: s(f, 'code'), done: s(f, 'done') === 'true' }); }
