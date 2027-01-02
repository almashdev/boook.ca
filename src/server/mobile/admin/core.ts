// The admin slice's handlers, written against injected dependencies so node --test can run them without the database
// (src/server/mobile/admin.ts wires the real ones). Every handler asks for an Admin first; every read and write goes
// through the same door names as the site's /admin pages and actions (src/server/actions/staff.ts and heal.ts).
import { changeRows, deskAction, type AgentOverview } from '@almash/kit/agents';
import { MOBILE_API_VERSION } from '../../../features/mobile/contract.ts';
import { readSetting, settingForm, type SettingRow } from '../../../lib/settings-form.ts';

export type StaffLike = { id: string; role: string; aal?: string };
type Code = 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app';
export type AdminCtx = { req: Request; url: URL; id: string | null };
export type AdminHandler = (c: AdminCtx) => Promise<Response>;
type Call = 'admin_read' | 'admin_do' | 'staff_read' | 'staff_do';
type Obj = Record<string, unknown>;

export interface AdminDeps {
  /** The staff behind the bearer session (checked against the database), or null. */
  staff: (req: Request) => Promise<StaffLike | null>;
  door: <T>(staff: StaffLike, call: Call, name: string, p?: Obj) => Promise<T>;
  rpc: <T>(fn: string, args?: Obj) => Promise<T>;
  cacheStats: () => Obj;
  deck: () => { deck: unknown; updates: unknown };
  learnRead: (staff: string) => Promise<unknown>;
  learnSave: (staff: string, f: FormData) => Promise<{ ok: true } | { ok: false; error: string }>;
  investorRead: (staff: string) => Promise<unknown>;
  investorDo: (op: 'saveInvestor' | 'sendLink' | 'saveDocument' | 'archive', staff: string, f: FormData) => Promise<{ ok: boolean; message: string }>;
  /** The Google consent address for this Admin session, with a one-time state bound to it. Null when Google is not set up. */
  gscStart: (staff: StaffLike) => string | null;
  /** A short signed link to one library version (PDF) or its deck link, after the database checks the Admin. Null when unknown. */
  investorVersion: (staff: string, version: string) => Promise<{ kind: 'pdf' | 'link'; url: string } | null>;
  hubUp: () => Promise<boolean>;
  breakGlass: (req: Request, password: string, code: string) => Promise<{ ok: true; token: string; minutes: number } | { ok: false; error: string; status: number }>;
}

const H = { 'cache-control': 'no-store', 'x-boook-mobile-api': String(MOBILE_API_VERSION) };
export const ok = (data: unknown, status = 200) => Response.json({ ok: true, data }, { status, headers: H });
export const refuse = (code: Code, error: string, status: number) => Response.json({ ok: false, code, error }, { status, headers: H });

const MAX_BODY = 64 * 1024;
async function readBody(req: Request): Promise<Obj> {
  const t = await req.text();
  if (t.length > MAX_BODY) throw new RangeError('too big');
  const v: unknown = t ? JSON.parse(t) : {};
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {};
}
// Same reading as the site's s(f, k): a trimmed string, anything else is ''.
const s = (b: Obj, k: string) => { const v = b[k]; return typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : ''; };
const on = (b: Obj, k: string) => b[k] === true || b[k] === 'on' || b[k] === 'true';
const pick = (b: Obj, keys: string[]) => Object.fromEntries(keys.map((k) => [k, s(b, k)]));
/** A FormData with the same field names the site's forms send, so kit parsers read JSON from the app unchanged. */
function formOf(b: Obj, keys: string[]): FormData {
  const f = new FormData();
  for (const k of keys) { const v = b[k]; if (typeof v === 'string') f.set(k, v); else if (v === true) f.set(k, 'on'); else if (typeof v === 'number') f.set(k, String(v)); }
  return f;
}

export const LISTING_KEYS = ['weekend_price', 'cleaning_fee', 'weekly_discount_pct', 'monthly_discount_pct', 'min_nights', 'deposit', 'access_code', 'access_notes', 'id', 'category', 'title', 'description', 'search_copy', 'location_label', 'market', 'city_id', 'area_id', 'price', 'price_unit', 'monthly_price', 'max_guests', 'images', 'property_type', 'bedrooms', 'beds', 'baths', 'amenities', 'house_rules', 'check_in_time', 'check_out_time', 'exact_address', 'status'];
const UUID = /^[0-9a-f-]{36}$/;
/** A PDF is at most 20 MB (the kit and the database check it again); the rest is room for the form's own fields. */
export const UPLOAD_MAX_BYTES = 20 * 1024 * 1024 + 64 * 1024;
/** The multipart body, read through a counter so a body without a length or a lying one is cut off at the cap. */
export async function readUpload(req: Request, max = UPLOAD_MAX_BYTES): Promise<FormData | null> {
  const ct = req.headers.get('content-type') ?? '';
  if (!/^multipart\/form-data;/i.test(ct) || !req.body) throw new SyntaxError('not multipart');
  if (Number(req.headers.get('content-length') ?? '0') > max) return null;
  let n = 0;
  const cap = new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, ctl) { n += chunk.byteLength; if (n > max) ctl.error(new RangeError('too big')); else ctl.enqueue(chunk); } });
  try { return await new Response(req.body.pipeThrough(cap), { headers: { 'content-type': ct } }).formData(); } catch (e) { if (e instanceof RangeError) return null; throw new SyntaxError('bad multipart'); }
}

/** One write: the door call, its fields read from the JSON body exactly as the site's action reads its form. */
type Write = { call: 'admin_do' | 'staff_do'; name: string; params: (b: Obj) => Obj | string };
export const WRITES: Record<string, Write> = {
  'POST /admin/listings/save': { call: 'admin_do', name: 'listing_save', params: (b) => ({ ...pick(b, LISTING_KEYS), is_sample: on(b, 'is_sample'), featured: on(b, 'featured'), available: on(b, 'available'), instant_book: on(b, 'instant_book') }) },
  'POST /admin/listings/owner': { call: 'admin_do', name: 'listing_owner', params: (b) => pick(b, ['listing_id', 'owner_id']) },
  'POST /admin/listings/feeds/add': { call: 'staff_do', name: 'feed_add', params: (b) => pick(b, ['listing_id', 'name', 'url']) },
  'POST /admin/listings/feeds/remove': { call: 'staff_do', name: 'feed_remove', params: (b) => pick(b, ['id']) },
  'POST /admin/staff/pay': { call: 'admin_do', name: 'staff_pay_set', params: (b) => pick(b, ['staff_id', 'salary', 'hourly', 'currency', 'commission_pct', 'reason']) },
  'POST /admin/taxes/save': { call: 'admin_do', name: 'tax_save', params: (b) => ({ ...pick(b, ['id', 'city_id', 'code', 'label', 'rate', 'base', 'max_nights']), active: on(b, 'active') }) },
  'POST /admin/terms/publish': { call: 'admin_do', name: 'terms_publish', params: (b) => pick(b, ['audience', 'url', 'title', 'summary']) },
  'POST /admin/rewards/tier': { call: 'admin_do', name: 'rewards_tier', params: (b) => ({ code: s(b, 'code'), name: s(b, 'name'), min_points: Number(s(b, 'min_points')) || 0, occasion_pct: s(b, 'occasion_pct'), perks: s(b, 'perks') }) },
  'POST /admin/rewards/action': { call: 'admin_do', name: 'rewards_action', params: (b) => ({ code: s(b, 'code'), points: Number(s(b, 'points')) || 0, on: on(b, 'on') }) },
  'POST /admin/rewards/adjust': { call: 'admin_do', name: 'rewards_adjust', params: (b) => ({ email: s(b, 'email'), points: Number(s(b, 'points')) || 0, reason: s(b, 'reason') }) },
  // Money: prepared and approved exactly as the site does; the database and the send job decide what moves.
  'POST /admin/payouts/switch': { call: 'admin_do', name: 'payout_switch', params: (b) => ({ on: s(b, 'on') === 'true' || b.on === true }) },
  'POST /admin/payouts/bank-verify': { call: 'admin_do', name: 'payout_bank_verify', params: (b) => pick(b, ['id']) },
  'POST /admin/payouts/approve': { call: 'admin_do', name: 'payout_approve', params: (b) => pick(b, ['id']) },
  'POST /admin/seo/city': { call: 'admin_do', name: 'city_set', params: (b) => ({ id: s(b, 'id'), active: s(b, 'active') === 'true' || b.active === true }) },
  'POST /admin/seo/facts': { call: 'admin_do', name: 'place_facts', params: (b) => pick(b, ['slug', 'population', 'lat', 'lng', 'source']) },
  'POST /admin/seo/disconnect': { call: 'admin_do', name: 'gsc_disconnect', params: () => ({}) },
  'POST /admin/health/owner-step': { call: 'admin_do', name: 'owner_step', params: (b) => ({ code: s(b, 'code'), done: s(b, 'done') === 'true' || b.done === true }) },
  'POST /admin/health/bug-close': { call: 'admin_do', name: 'bug_close', params: (b) => pick(b, ['id', 'status']) }
};
const HEAL: Record<string, { fn: string; params: (b: Obj) => Obj; done: (b: Obj) => string }> = {
  'POST /admin/self-healing/resolve': { fn: 'heal_resolve', params: (b) => ({ incident: s(b, 'incident'), note: s(b, 'note') }), done: () => 'Resolved.' },
  'POST /admin/self-healing/save-fix': { fn: 'heal_save_fix', params: (b) => ({ incident: s(b, 'incident'), action: s(b, 'action') }), done: () => 'Saved to the fix library and resolved.' },
  'POST /admin/self-healing/toggle': { fn: 'heal_playbook_toggle', params: (b) => ({ id: s(b, 'id'), enabled: s(b, 'enabled') === 'true' || b.enabled === true }), done: (b) => (s(b, 'enabled') === 'true' || b.enabled === true ? 'Switched on.' : 'Switched off.') }
};
const INVESTOR: Record<string, { op: 'saveInvestor' | 'sendLink' | 'saveDocument' | 'archive'; keys: string[] }> = {
  'POST /admin/investors/save-investor': { op: 'saveInvestor', keys: ['id', 'name', 'email', 'status', 'note'] },
  'POST /admin/investors/send-link': { op: 'sendLink', keys: ['id', 'name'] },
  'POST /admin/investors/save-document': { op: 'saveDocument', keys: ['item', 'title', 'kind', 'kind_label', 'note', 'link_url'] },
  'POST /admin/investors/archive': { op: 'archive', keys: ['item', 'archived'] }
};
const ACADEMY_KEYS = ['op', 'pass_pct', 'gate', 'slug', 'id', 'title', 'blurb', 'scenes', 'prompt', 'options', 'answer', 'explain'];

export function makeAdminHandlers(d: AdminDeps): Record<string, AdminHandler> {
  /** Every handler starts here: no staff session is 401; a staff member who is not an Admin is refused, as requireAdmin does. */
  const admin = (fn: (c: AdminCtx, staff: StaffLike) => Promise<Response>): AdminHandler => async (c) => {
    const staff = await d.staff(c.req);
    if (!staff) return refuse('auth', 'Sign in again to continue.', 401);
    if (staff.role !== 'admin') return refuse('refused', 'This part of BOOOK is for Admins.', 403);
    return fn(c, staff);
  };
  const read = (name: string, call: Call = 'admin_read') => admin(async (_c, st) => ok(await d.door(st, call, name)));
  const H: Record<string, AdminHandler> = {
    'GET /admin/listings': read('listings', 'staff_read'),
    'GET /admin/logs': read('audit'),
    'GET /admin/email': read('outbox'),
    'GET /admin/payouts': read('payout_approvals'),
    'GET /admin/rewards': admin(async (_c, st) => ok(await d.door(st, 'admin_read', 'rewards', {}))),
    'GET /admin/taxes': read('taxes'),
    'GET /admin/terms': read('terms_notices'),
    'GET /admin/staff': admin(async (_c, st) => { const [staff, terms] = await Promise.all([d.door(st, 'admin_read', 'staff'), d.door(st, 'admin_read', 'pay_terms')]); return ok({ staff, terms }); }),
    'GET /admin/health': admin(async (_c, st) => { const [health, stuck] = await Promise.all([d.door(st, 'admin_read', 'health'), d.door(st, 'admin_read', 'help_stuck')]); return ok({ health, stuck, cache: d.cacheStats() }); }),
    'GET /admin/kpis': admin(async (c, st) => { const w = c.url.searchParams.get('week') ?? ''; return ok(await d.door(st, 'admin_read', 'kpis', { week: /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : '' })); }),
    'GET /admin/seo': admin(async (_c, st) => { const [seo, gsc] = await Promise.all([d.door(st, 'admin_read', 'seo'), d.door(st, 'admin_read', 'gsc')]); return ok({ seo, gsc }); }),
    'GET /admin/settings': admin(async (_c, st) => { const [rows, email_rules] = await Promise.all([d.door(st, 'admin_read', 'settings'), d.rpc('admin_email_rules_read', { p_by: st.id })]); return ok({ rows: (rows as SettingRow[]).map((r) => ({ ...r, form: settingForm(r) })), email_rules }); }),
    // the same controls and the same reading as the site (lib/settings-form.ts); `value` in JSON is what app versions before this one send
    'POST /admin/settings/set': admin(async (c, st) => {
      const b = await readBody(c.req), key = s(b, 'key');
      const row = (await d.door<SettingRow[]>(st, 'admin_read', 'settings')).find((r) => r.key === key);
      if (!row) return refuse('bad_request', 'That setting does not exist.', 400);
      let value: unknown;
      if (b.fields && typeof b.fields === 'object') {
        const fields = b.fields as Record<string, string | boolean | string[]>;
        const got = readSetting(row, (name) => fields[name]);
        if ('error' in got) return refuse('bad_request', got.error, 400);
        value = got.value;
      } else { try { value = JSON.parse(s(b, 'value')); } catch { return refuse('bad_request', 'Update the app to change this setting.', 400); } }
      return ok(await d.door(st, 'admin_do', 'setting_set', { key, value }));
    }),
    'GET /admin/listings/:id': admin(async (c, st) => {
      const id = c.id ?? '';
      const isNew = id === 'new';
      if (!isNew && !UUID.test(id)) return refuse('not_found', 'This listing does not exist.', 404);
      const data = await d.door<{ listing: unknown | null; cities: unknown[]; areas: unknown[]; types: unknown[] }>(st, 'admin_read', 'listing', { id: isNew ? '00000000-0000-0000-0000-000000000000' : id });
      if (!isNew && !data.listing) return refuse('not_found', 'This listing does not exist.', 404);
      const [feeds, owners] = isNew ? [null, null] : await Promise.all([d.door(st, 'staff_read', 'feeds', { id }), d.door(st, 'staff_read', 'owners')]);
      return ok({ ...data, feeds, owners });
    }),
    'GET /admin/academy': admin(async (_c, st) => ok(await d.learnRead(st.id))),
    'GET /admin/deck': admin(async () => ok(d.deck())),
    'GET /admin/investors': admin(async (_c, st) => ok(await d.investorRead(st.id))),
    'GET /admin/addresses': admin(async (c) => ok(await d.rpc('address_search', { p_q: (c.url.searchParams.get('q') ?? '').slice(0, 120) }))),
    'GET /admin/self-healing': admin(async (_c, st) => ok(await d.rpc('heal_status', { p_by: st.id }))),
    'GET /admin/reply-channels': admin(async () => ok(await d.rpc('reply_channel_matrix', {}))),
    'GET /admin/agents': admin(async (_c, st) => { const o = await d.rpc<AgentOverview>('agent_overview', { p_staff: st.id }); return ok({ ...o, changes: changeRows({ did: o?.did, roles: o?.roles ?? [] }) }); }),
    'POST /admin/agents/act': admin(async (c, st) => {
      const a = deskAction(formOf(await readBody(c.req), ['action', 'role', 'title', 'detail', 'id', 'on', 'note', 'topic', 'ask', 'answer', 'website']));
      if (!a) return refuse('bad_request', 'That action is not available.', 400);
      if (st.aal !== 'aal2') return refuse('refused', 'Confirm your second step to continue.', 403);
      await d.rpc('agent_desk_do', { p_staff: st.id, p_action: a.action, p: a.p });
      return ok({});
    }),
    'GET /admin/lens': admin(async (_c, st) => ok(await d.rpc('lens_read', { p_by: st.id, p_aal: st.aal, p_name: 'lens_overview', p: { days: 7 } }))),
    'GET /admin/break-glass': async () => ok({ hub_up: await d.hubUp() }),
    'POST /admin/break-glass/sign-in': async (c) => {
      const b = await readBody(c.req);
      const password = typeof b.password === 'string' ? b.password : '', code = typeof b.code === 'string' ? b.code : '';
      if (!password || password.length > 200 || !code) return refuse('bad_request', 'Type the password and the code.', 400);
      const r = await d.breakGlass(c.req, password, code);
      return r.ok ? ok({ token: r.token, expires_in_minutes: r.minutes }) : refuse(r.status === 429 ? 'rate' : 'refused', r.error, r.status);
    },
    'POST /admin/settings/email-rule': admin(async (c, st) => {
      const b = await readBody(c.req);
      await d.rpc('admin_email_rule_set', { p_by: st.id, p: { template: s(b, 'template'), mode: s(b, 'mode') || null } });
      return ok({});
    }),
    // The consent screen is opened by the app in the system's own auth session; the callback stores the token server side.
    'POST /admin/seo/connect': admin(async (_c, st) => {
      const url = d.gscStart(st);
      return url ? ok({ url }) : refuse('refused', 'Google is not set up for this site yet.', 422);
    }),
    // A PDF from the phone's document picker: the same server function as the site's form (kit adminSaveDocument), which
    // caps the size, reads the type from the bytes and lets the database build the storage key. The file name is never read.
    'POST /admin/investors/upload': admin(async (c, st) => {
      const f = await readUpload(c.req);
      if (!f) return refuse('bad_request', 'The PDF must be under 20 MB.', 413);
      const file = f.get('file');
      if (!file || typeof file !== 'object' || !('arrayBuffer' in file)) return refuse('bad_request', 'Choose a PDF.', 400);
      const form = new FormData();
      for (const k of ['item', 'title', 'kind', 'kind_label', 'note']) { const v = f.get(k); if (typeof v === 'string') form.set(k, v); }
      form.set('file', file as Blob);
      const r = await d.investorDo('saveDocument', st.id, form);
      return r.ok ? ok({ message: r.message }) : refuse('refused', r.message, 422);
    }),
    'GET /admin/investors/version/:id': admin(async (c, st) => {
      if (!UUID.test(c.id ?? '')) return refuse('not_found', 'This version does not exist.', 404);
      const v = await d.investorVersion(st.id, c.id!);
      return v ? ok(v) : refuse('not_found', 'This version does not exist.', 404);
    }),
    'POST /admin/academy/save': admin(async (c, st) => {
      const r = await d.learnSave(st.id, formOf(await readBody(c.req), ACADEMY_KEYS));
      return r.ok ? ok({}) : refuse('refused', r.error, 422);
    })
  };
  for (const [key, w] of Object.entries(WRITES)) {
    H[key] = admin(async (c, st) => {
      const p = w.params(await readBody(c.req));
      if (typeof p === 'string') return refuse('bad_request', p, 400);
      return ok(await d.door<Obj>(st, w.call, w.name, p) ?? {});
    });
  }
  for (const [key, h] of Object.entries(HEAL)) {
    H[key] = admin(async (c, st) => { const b = await readBody(c.req); await d.rpc(h.fn, { p_by: st.id, p: h.params(b) }); return ok({ message: h.done(b) }); });
  }
  for (const [key, i] of Object.entries(INVESTOR)) {
    H[key] = admin(async (c, st) => {
      const r = await d.investorDo(i.op, st.id, formOf(await readBody(c.req), i.keys));
      return r.ok ? ok({ message: r.message }) : refuse('refused', r.message, 422);
    });
  }
  return H;
}
