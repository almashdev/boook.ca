import 'server-only';
import { ApiFailure, APPROVAL_ACTIONS, bridgeFailure, createInternalHandler, parseApprovalAction, parseDoorCall, callStepsRoute, decodeCursor, encodeCursor, healthPayload, notSupported, REQUIRED_ACTIONS, type Route, type RouteContext } from '@almash/kit/internal';
import { HubKeys } from '@almash/kit/sso';
import { textStopsRoute } from '@almash/kit/comms';
import { DbRefusal, rpc } from '@/lib/db/repo';
import type { DbFn } from '@/lib/db/types';
import { APP_VERSION, SCHEMA_MARKER } from '@/lib/schema-marker';
import { env, SLUG } from './env';
import { liveMap } from './live-map';
import { ROLE_LABEL } from './session';

// The hub contract (/internal/v1, spec section 7). The kit checks the signature, the actor and the rate; each route is
// one database read model (db/migrations/0013_internal_api.sql). Orders are stay requests, kind "booking".
interface Page { data: unknown[]; next: { t: string; id: string } | null }
const list = (fn: DbFn, filters: readonly string[] = [], extra: Record<string, unknown> = {}) => async (c: RouteContext) => {
  const cur = decodeCursor<{ t: string; id: string }>(c.cursor);
  const p: Record<string, unknown> = { limit: c.limit, ...(cur ? { cursor_t: cur.t, cursor_id: cur.id } : {}), ...extra };
  for (const f of filters) { const v = c.url.searchParams.get(f); if (v) p[f] = v.slice(0, 120); }
  const r = await rpc<Page>(fn, { p } as never);
  return { data: r.data, next_cursor: r.next ? encodeCursor(r.next) : null };
};
const day = (c: RouteContext, k: string): string => { const v = c.url.searchParams.get(k) ?? ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new ApiFailure(400, 'bad_request', `${k} must be a date (YYYY-MM-DD).`); return v; };
const one = async (fn: 'api_lead' | 'api_order', id: string) => { const r = await rpc<unknown>(fn, { p_id: id.slice(0, 80) }); if (!r) throw new ApiFailure(404, 'not_found', 'Not found.'); return { data: r }; };
const STAFF_ROLES_FOR_LEADS = ['admin', 'sales', 'service', 'guest_support'];
const ACTION_ROLES = ['admin', 'sales', 'service', 'guest_support', 'field', 'operations', 'finance'];

const META = {
  biz: SLUG, name: 'Boook',
  roles: (Object.keys(ROLE_LABEL) as Array<keyof typeof ROLE_LABEL>).map((role) => ({ role, label: ROLE_LABEL[role], description: '', is_admin: role === 'admin', functions: [] })),
  order_kinds: ['booking'], lead_statuses: ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'],
  order_statuses: ['requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out', 'completed', 'declined', 'cancelled'],
  actions: [...REQUIRED_ACTIONS, ...APPROVAL_ACTIONS].map((action) => ({ action, target_kind: action.split('.')[0] === 'order' ? 'order' : action.split('.')[0], roles: ACTION_ROLES, money: false })),
  metrics: ['open_todos', 'open_leads', 'open_orders', 'unanswered']
};

const routes: Record<string, Route> = {
  'GET /health': { handle: async () => { const h = await rpc<{ db_schema: number }>('health'); return { data: healthPayload({ slug: SLUG, version: APP_VERSION, schema: SCHEMA_MARKER, dbSchema: String(h.db_schema).padStart(4, '0') }) }; } },
  'GET /meta': { handle: async () => ({ data: META }) },
  'GET /changes': { handle: async (c) => {
    const cur = decodeCursor<{ t: string }>(c.cursor);
    const r = await rpc<{ cursor: { t: string } } & Record<string, unknown>>('api_changes', { p: cur ? { cursor_t: cur.t } : {} });
    const { cursor, ...data } = r;
    return { data: { ...data, approvals: await rpc<unknown[]>('internal_approvals') }, next_cursor: encodeCursor(cursor) };
  } },
  // the hub's admin bridge (kit internal/bridge.ts): approvals, and this business's own door for the names it lists
  'GET /approvals': { actor: true, handle: async () => ({ data: await rpc('internal_approvals') }) },
  'GET /door/catalog': { actor: true, handle: async () => ({ data: await rpc('hub_catalog') }) },
  'POST /door': { actor: true, handle: async (c) => {
    const d = parseDoorCall(c.body);
    if (d.call.endsWith('_do') && !c.idempotencyKey) throw new ApiFailure(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
    try { return { data: await rpc('hub_door', { p_staff: c.actor!.staff_id, p_call: d.call, p_name: d.name, p: d.params, p_request: c.requestId }) }; }
    catch (e) { if (e instanceof DbRefusal && e.shown) throw bridgeFailure(e.code, e.message); throw e; }
  } },
  'GET /todos': { handle: list('api_todos', ['status', 'assignee', 'role']) },
  'GET /alerts': { handle: list('api_alerts', ['open']) },
  'GET /activity': { handle: list('api_activity') },
  // r44 port (0025): a Sales actor reads their own leads and the open pool, never another person's
  'GET /leads': { handle: (c) => list('api_leads', ['status', 'assignee', 'q', 'from', 'to'], c.actor?.role === 'sales' ? { only_owner: c.actor.staff_id } : {})(c) },
  'GET /leads/:id': { actor: true, roles: STAFF_ROLES_FOR_LEADS, handle: async (c) => {
    const r = await one('api_lead', c.params.id!);
    const owner = (r.data as { assignee_staff_id?: string | null }).assignee_staff_id ?? null;
    if (c.actor?.role === 'sales' && owner && owner !== c.actor.staff_id) throw new ApiFailure(404, 'not_found', 'Not found.');
    return r;
  } },
  // the Live map as the hub shows it: counts, towns and pages, no person's name
  'GET /live-map': { actor: true, roles: ['admin'], handle: async () => ({ data: await liveMap.read(null) }) },
  'GET /orders': { handle: list('api_orders', ['status', 'from', 'to', 'q', 'customer_id']) },
  'GET /orders/:id': { handle: (c) => one('api_order', c.params.id!) },
  'GET /money/summary': { actor: true, roles: ['admin', 'finance'], handle: async (c) => ({ data: await rpc('api_money_summary', { p_from: day(c, 'from'), p_to: day(c, 'to') }) }) },
  'GET /money/days': { handle: async (c) => ({ data: await rpc('api_money_days', { p_from: day(c, 'from'), p_to: day(c, 'to') }) }) },
  'GET /customers/changes': { handle: list('api_customers_changes') },
  'GET /customers/lookup': { actor: true, handle: async (c) => {
    const q = c.url.searchParams;
    const p = { id: q.get('id'), email: q.get('email'), phone: q.get('phone') };
    if (!p.id && !p.email && !p.phone) throw new ApiFailure(400, 'bad_request', 'Give an id, an email or a phone.');
    if (p.phone && !/^\+[0-9]{8,15}$/.test(p.phone)) throw new ApiFailure(400, 'bad_request', 'The phone must be in E.164 form.');
    const r = await rpc<unknown>('api_customer_lookup', { p });
    if (!r) throw new ApiFailure(404, 'not_found', 'No customer here has that.');
    return { data: r };
  } },
  // the hub's call pop-up: the Boook tab's scripts (tokens filled from settings) and its call lanes
  'GET /call-scripts': { handle: async () => ({ data: await rpc('api_call_scripts') }) },
  // the shared phone line, pushed by the hub when it changes (the tick also reads it from the hub's settings)
  'POST /settings/line': { handle: async (c) => {
    const phone = ((c.body ?? {}) as { phone_e164?: unknown }).phone_e164;
    if (phone !== null && (typeof phone !== 'string' || !/^\+[0-9]{8,15}$/.test(phone))) throw new ApiFailure(400, 'bad_request', 'phone_e164 must be in E.164 form or null.');
    return { data: await rpc('hub_line_set', { p_phone: phone }) };
  } },
  // the shared line's whole STOP list: those people get no marketing email here either (0218, REQ-132)
  'POST /comms/stops': textStopsRoute((numbers) => rpc('text_stops_set', { p_numbers: numbers })),
  // what was agreed in a call on the shared line, for the agent that serves this person now (0303, REQ-050)
  'POST /calls/steps': callStepsRoute((steps) => rpc('_agent_call_steps', { p: { ...steps } })),
  'GET /staff': { handle: list('api_staff') },
  'POST /staff/sync': { handle: async (c) => {
    const b = (c.body ?? {}) as Record<string, unknown>;
    if (typeof b.staff_id !== 'string') throw new ApiFailure(400, 'bad_request', 'staff_id is required.');
    return { data: await rpc('api_staff_sync', { p: b }) };
  } },
  'POST /staff/revoke': { handle: async (c) => ({ data: await rpc('api_staff_revoke', { p: (c.body ?? {}) as Record<string, unknown> }) }) },
  'POST /actions': { actor: true, handle: async (c) => {
    if (!c.idempotencyKey || c.idempotencyKey.length < 8 || c.idempotencyKey.length > 200) throw new ApiFailure(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
    const ap = parseApprovalAction(c.body);
    if (ap) {
      try { return { data: await rpc('internal_approval_decide', { p_staff: c.actor!.staff_id, p_id: ap.id, p_approve: ap.approve, p_reason: ap.reason, p_request: c.requestId }) }; }
      catch (e) { if (e instanceof DbRefusal && e.shown) throw bridgeFailure(e.code, e.message); throw e; }
    }
    const b = (c.body ?? {}) as { action?: string; target?: { id?: string }; params?: Record<string, unknown> };
    if (!b.action || !(REQUIRED_ACTIONS as readonly string[]).includes(b.action)) throw notSupported();
    try {
      return { data: await rpc('api_action', { p_key: c.idempotencyKey, p_staff: c.actor!.staff_id, p_action: b.action, p: { ...(b.params ?? {}), id: b.target?.id ?? null, request_id: c.requestId } }) };
    } catch (e) {
      if (e instanceof DbRefusal && e.shown) throw new ApiFailure(e.code === 'P0409' ? 409 : e.code === '42501' ? 403 : 422, e.code === 'P0409' ? 'conflict' : e.code === '42501' ? 'forbidden' : 'refused', e.message);
      throw e;
    }
  } }
};

let handler: ((req: Request) => Promise<Response>) | null = null;
export function internalHandler(): (req: Request) => Promise<Response> {
  if (handler) return handler;
  const hub = env('HUB_INTERNAL_URL');
  const keys: Record<string, string | undefined> = {};
  if (env('INTERNAL_KEY_ID')) keys[env('INTERNAL_KEY_ID')!] = env('INTERNAL_KEY_SECRET');
  if (env('INTERNAL_KEY_ID_NEXT')) keys[env('INTERNAL_KEY_ID_NEXT')!] = env('INTERNAL_KEY_SECRET_NEXT');
  // fails closed: with no hub address or no key every request is refused by the signature check
  handler = createInternalHandler({ slug: SLUG, schemaMarker: SCHEMA_MARKER, keys, hubKeys: new HubKeys(hub ?? 'http://hub.invalid'), routes });
  return handler;
}
