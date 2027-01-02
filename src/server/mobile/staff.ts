import 'server-only';
import { photoOp } from '@/lib/photo-edit';
import { editListingPhoto } from '../photo-edit';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { learnError } from '@almash/kit/learn';
import { requestHubCall } from '@almash/kit/comms';
import { randomBytes } from 'node:crypto';
import { env, origin } from '../env';
import { bugReportRoute } from '../bug-report';
import { liveMapFor, MAP_ROLES } from '../live-map';
import { fileStore, UploadProblem } from '../files';
import { uploadKey } from '@almash/kit/uploads/server';
import { signDocs } from '../sign-docs';
import { addOnce, once, picked } from '../uploads';
import { addReceipt } from '../receipts';
import { mailPassedOn, staffInbox } from '../inbox';
import { alertSeen } from '../alert-seen';
import { door } from '../session';
import { learn } from '@/features/learn/server';
import { body, fail, json, type Handler } from './kit';
import { placeThumbs } from '../public';
import { pictureDoc } from './thumbs';
import { offerMail, type MailRow } from '../stays';
import { ACTIONS, pressable, readParams, roleOk } from './staff/actions';
import { allowed, matchPage, openable, menuFor, TABS } from './staff/access';
import { after } from './staff/after';
import { breakGlassFrom, endSession, redeemCode, sha, staffFrom, type AppStaff } from './staff/auth';
import type { Doc } from './staff/doc';
import { deskAction } from '@almash/kit/agents';
import { agentDesk, agentOverview } from '../agents';
import { agentsDoc } from './staff/agents';
import { academyHomeDoc, academySectionDoc, guideDoc, REGISTRY } from './staff/pages4';

// Native API handlers for the staff slice, keyed 'METHOD /path' like the routes in src/features/mobile/routes/staff.ts.
// Every read and write goes through app.door exactly as the site's pages do: the database checks the role and the
// second step again, so a mistake in the lists in staff/access.ts can never open a page the database refuses.
const AUTH = () => fail('auth', 'Sign in again to continue.', 401);
const UUID = /^[0-9a-f-]{36}$/;
const STEP_UP = 'Confirm your second step to continue.';
const HUB_DOWN = 'Sign-in service is unavailable; try again shortly.';
const need = async (req: Request): Promise<AppStaff | null> => (await staffFrom(req)) ?? breakGlassFrom(req);
const appMap = liveMapFor(need), sendBug = bugReportRoute(need);

export const HANDLERS: Record<string, Handler> = {
  'POST /staff/auth/start': async () => {
    // the verifier stays on this phone; only its hash travels through the browser (PKCE). Nothing is stored here.
    const verifier = randomBytes(48).toString('base64url'), state = randomBytes(18).toString('base64url');
    return json({ ok: true, data: { verifier, state, url: `${origin()}/staff/app-handoff?c=${sha(verifier)}&state=${state}`, fresh_url: `${origin()}/staff/app-handoff?c=${sha(verifier)}&state=${state}&fresh=1` } });
  },
  'POST /staff/auth/redeem': async ({ req }) => {
    const b = await body(req);
    const r = await redeemCode(b.code, b.verifier, b.device);
    // one answer for every cause: wrong, used, expired, or the person is no longer active
    if (!r) return fail('refused', 'This sign-in link has expired. Start again from the staff sign-in.', 422);
    return json({ ok: true, data: { token: r.token, role: r.role, expires_in_hours: 12 } });
  },
  'POST /staff/auth/sign-out': async ({ req }) => { const s = await need(req); if (s) await (s.token_hash ? endSession(s.token_hash) : rpc('session_end', { p_sid: s.sid, p_reason: 'sign_out' })); return json({ ok: true, data: {} }); },
  'GET /staff/menu': async ({ req }) => {
    const s = await need(req); if (!s) return AUTH();
    return json({ ok: true, data: { id: s.id, name: s.name, role: s.role, tabs: TABS[s.role], more: menuFor(s.role), grace: s.grace, step_up_ok: s.step_up_ok } });
  },
  'GET /staff/screen': async ({ req, url }) => {
    const s = await need(req); if (!s) return AUTH();
    const want = new URL(url.searchParams.get('path') ?? '', 'http://x.invalid');
    const q: Record<string, string> = {};
    want.searchParams.forEach((v, k) => { q[k] = v.slice(0, 200); });
    url.searchParams.forEach((v, k) => { if (k !== 'path') q[k] = v.slice(0, 200); });
    const m = matchPage(want.pathname);
    if (!m) return fail('not_found', 'This page is not available.', 404);
    if (!allowed(m.rule, s.role)) return fail('refused', 'This page is not for your role.', 403);
    if (m.id && !/^[0-9a-f-]{36}$/.test(m.id) && m.rule.pattern !== '/staff/academy/[slug]') return fail('not_found', 'This page is not available.', 404);
    const ctx = { role: s.role, id: m.id, q, me: s.id };
    // the page a staff member opened in the app reads the alerts that point at it, as on the website
    await alertSeen(s.id, [], want.pathname + want.search);
    let out: Doc;
    try {
      if (m.rule.pattern === '/staff/guide') out = guideDoc(await learn.guides(s.id), q.portal);
      else if (m.rule.pattern === '/staff/agents') out = agentsDoc(await agentOverview(s.id));
      else if (m.rule.pattern === '/staff/academy') out = academyHomeDoc(await learn.home(s.id));
      else if (m.rule.pattern === '/staff/academy/[slug]') out = academySectionDoc(await learn.section(s.id, m.id!));
      else {
        const page = REGISTRY[m.rule.pattern];
        if (!page) return fail('not_found', 'This page is not available.', 404);
        const reads = page.reads(ctx);
        const data: Record<string, unknown> = {};
        await Promise.all(reads.map(async (r, i) => {
          try { data[r.key] = await door(s, r.write ? 'staff_do' : r.admin ? 'admin_read' : 'staff_read', r.name, r.p ?? {}); }
          catch (e) { if (i === 0 && !('soft' in r)) throw e; if (!('soft' in r) || !(e instanceof DbRefusal)) throw e; data[r.key] = r.soft; }
        }));
        if (reads.length > 0 && (data[reads[0]!.key] === null || data[reads[0]!.key] === undefined) && !('soft' in reads[0]!)) return fail('not_found', 'This page is not available.', 404);
        out = page.build(ctx, data);
        // the site's Live map above the list, for the same roles (REQ-112); it renews itself like the page on the site
        if (m.rule.pattern === '/staff/visitors' && MAP_ROLES.includes(s.role)) {
          const map = await appMap.read(s).catch(() => undefined);
          out = { ...out, refresh_s: 20, blocks: [{ t: 'livemap', data: map ?? null, live: { ask: '/staff/live-map' } }, ...out.blocks] };
        }
      }
    } catch (e) {
      if (e instanceof DbRefusal) return fail('refused', e.message, 422);
      if (m.rule.pattern.startsWith('/staff/academy') || m.rule.pattern === '/staff/guide') return fail('refused', learnError(e), 422);
      throw e;
    }
    out = pictureDoc(out, await placeThumbs(origin()));
    return json({ ok: true, data: { ...openable(pressable(out, s.role), s.role), path: want.pathname + want.search } });
  },
  // the map keeps itself new: who is here now every few seconds (?now=1), the whole map when something came in (?since=)
  'GET /staff/live-map': async ({ req }) => {
    const r = await appMap.GET(req), b = (await r.json()) as { error?: string };
    if (r.ok) return json({ ok: true, data: b });
    if (r.status === 401) return AUTH();
    // no longer allowed: the phone takes the visitors off its screen
    if (r.status === 403) return fail('not_found', b.error ?? 'You do not have access.', 404);
    return fail('refused', b.error ?? 'The map could not be read.', 503);
  },
  'POST /staff/bug-report': ({ req }) => sendBug(req),
  'POST /staff/act': async ({ req }) => {
    const s = await need(req); if (!s) return AUTH();
    const b = await body(req);
    const key = typeof b.do === 'string' ? b.do : '';
    const p = (b.p && typeof b.p === 'object' && !Array.isArray(b.p) ? b.p : {}) as Record<string, unknown>;
    if (key === 'learn_quiz' || key === 'learn_seen') {
      const slug = typeof p.slug === 'string' && /^[a-z0-9][a-z0-9-]{1,60}$/.test(p.slug) ? p.slug : null;
      if (!slug) return fail('bad_request', 'Which section? Refresh and try again.', 400);
      try {
        if (key === 'learn_seen') { if (typeof p.lesson === 'string') await learn.seen(s.id, p.lesson); return json({ ok: true, data: {} }); }
        const answers: number[] = []; for (let i = 0; i < 100 && `a_${i}` in p; i++) { const n = Number(p[`a_${i}`]); if (!Number.isInteger(n) || n < 0) return fail('bad_request', 'Answer every question, then send your answers.', 400); answers.push(n); }
        if (!answers.length) return fail('bad_request', 'Answer every question, then send your answers.', 400);
        await learn.attempt(s.id, slug, answers);
        return json({ ok: true, data: { go: `/staff/academy/${slug}` } });
      } catch (e) { return fail('refused', learnError(e), 422); }
    }
    if (key === 'agent') {
      const form = new FormData();
      for (const [k, v] of Object.entries(p)) if (typeof v === 'string') form.set(k, v);
      const a = deskAction(form);
      if (!a) return fail('bad_request', 'That action is not available.', 400);
      try { await agentDesk(s, a); } catch (e) { if (e instanceof DbRefusal) return fail('refused', e.message, 422); throw e; }
      return json({ ok: true, data: {} });
    }
    // the inbox (0277): the same way as on the website, and an email that was set aside is a customer's
    if (key === 'inbox' || key === 'mail_customer') {
      if (!allowed(matchPage('/staff/inbox')!.rule, s.role)) return fail('refused', 'This is not for your role.', 403);
      if (key === 'mail_customer') {
        try { return json({ ok: true, data: { go: `/staff/leads/${await mailPassedOn(s, String(p.id ?? ''))}` } }); }
        catch (e) { return fail('refused', e instanceof DbRefusal ? e.message : 'That did not work. Try again.', 422); }
      }
      const r = await staffInbox(s, { ...p, action: p.action === 'email' ? 'email' : 'do' }), now = (r.data as { c?: string } | undefined)?.c;
      if (!r.ok) return fail('refused', String(r.error), 422);
      // linking changes the key of a conversation: the app goes on with the new one
      return json({ ok: true, data: now && now !== p.c ? { go: `/staff/inbox?c=${encodeURIComponent(now)}` } : {} });
    }
    if (key === 'lead_call') {
      if (!['admin', 'sales', 'guest_support', 'operations', 'finance'].includes(s.role)) return fail('refused', 'This is not for your role.', 403);
      const id = typeof p.id === 'string' && UUID.test(p.id) ? p.id : '';
      const t = await door<{ phone: string; name: string | null; about: { kind: string; id: string } }>(s, 'staff_read', 'lead_call', { id });
      const base = env('HUB_INTERNAL_URL'), keyId = env('HUB_KEY_ID'), secret = env('HUB_KEY_SECRET');
      const r = await requestHubCall(base && keyId && secret ? { base, keyId, secret } : null, { to: t.phone, staffId: s.id, about: t.about, name: t.name });
      if (!r.ok) return fail('refused', r.message, 422);
      return json({ ok: true, data: { call_url: r.url } });
    }
    if (key === 'photo_edit') {
      const op = photoOp(p.action), ids = { listing_id: String(p.listing_id ?? ''), photo_id: String(p.photo_id ?? '') };
      if (!op || !UUID.test(ids.listing_id) || !UUID.test(ids.photo_id)) return fail('bad_request', 'That action is not available.', 400);
      try {
        await editListingPhoto(ids.listing_id, op, () => door(s, 'staff_read', 'photo_edit_source', ids), (from, key) => door(s, 'staff_do', 'photo_edit', { ...ids, from, key, via: 'app' }));
      } catch (e) { if (e instanceof UploadProblem || e instanceof DbRefusal) return fail('refused', e.message, 422); throw e; }
      return json({ ok: true, data: {} });
    }
    const spec = ACTIONS[key];
    if (!spec) return fail('bad_request', 'That action is not available.', 400);
    if (!roleOk(spec, s.role)) return fail('refused', 'This is not for your role.', 403);
    if (spec.money) {
      if (s.grace) return json({ ok: false, code: 'refused', error: HUB_DOWN }, 503);
      if (!s.step_up_ok) return Response.json({ ok: false, code: 'refused', error: STEP_UP, step_up: true }, { status: 403, headers: { 'cache-control': 'no-store' } });
    }
    const input: Record<string, unknown> = { ...p };
    if (key === 'checkin_complete') {
      const items = String(p._items ?? '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 40);
      const checklist: Record<string, boolean> = {};
      for (let i = 0; i < items.length; i++) { const a = p[`ok_${i}`]; if (a !== 'yes' && a !== 'no') return fail('bad_request', 'Answer every checklist line.', 400); checklist[items[i]!] = a === 'yes'; }
      input.checklist = checklist;
    }
    if (['booking_create', 'owner_approve', 'partner_add'].includes(key) && typeof input.phone === 'string' && input.phone.trim()) {
      const { normalisePhone } = await import('@almash/kit/track');
      const phone = normalisePhone(input.phone.trim());
      if (!phone) return fail('bad_request', 'That phone number does not look right. Please check it.', 400);
      input.phone = phone;
    }
    if (typeof input.email === 'string') input.email = input.email.toLowerCase();
    const r = readParams(spec, input);
    if (!r.ok) return fail('bad_request', r.error, 400);
    const params: Record<string, unknown> = { ...r.p, via: 'app' };
    // a document to sign: the email goes out with the change, and staff read at once when it cannot
    if (spec.name === 'sign_doc_act') {
      const d = await signDocs.act(s, String(params.id), params);
      if (!d.ok) return fail('refused', d.message, 422);
      return d.lost?.length ? fail('refused', `Saved, but the email to ${d.lost.join(' and ')} did not go out. Check the address.`, 422) : json({ ok: true, data: {} });
    }
    if (key === 'todo_snooze') params.until = new Date(Date.now() + 86_400_000).toISOString();
    // a visit or a turnover finished while its photos were on their way: the app's queue may send it more than once (0192)
    const res = await once(s.id, 'finish', key === 'checkin_complete' || key === 'turnover_done' ? uploadKey(req.headers) : null, async () => (await door<Record<string, unknown> | null>(s, spec.call, spec.name, params)) ?? {});
    if (key === 'offer_preview') { const m = await offerMail(res as unknown as MailRow); return json({ ok: true, data: { look: { title: m.subject, text: m.text } } }); }
    let go = spec.after ? await after(spec.after, res, r.p) : undefined;
    if (key === 'booking_create') go = `/staff/requests/${String(res.booking_id)}`;
    if (key === 'statement_build') go = `/staff/statements/${String(res.id)}`;
    return json({ ok: true, data: { ...(go ? { go } : {}) } });
  },
  'POST /staff/upload': async ({ req, url }) => {
    const s = await need(req); if (!s) return AUTH();
    const kind = url.searchParams.get('kind');
    const form = await req.formData().catch(() => null);
    const id = typeof form?.get('id') === 'string' ? String(form!.get('id')) : '';
    if (!UUID.test(id) || (kind !== 'turnover' && kind !== 'checkin' && kind !== 'listing' && kind !== 'expense')) return fail('bad_request', 'Choose or take at least one photo.', 400);
    const photos = (form!.getAll('photos') as unknown[]).filter((x): x is File => x instanceof File && x.size > 0).slice(0, kind === 'listing' ? 20 : 12);
    if (!photos.length) return fail('bad_request', 'Choose or take at least one photo.', 400);
    const damage = form!.get('kind') === 'damage_photo', key = uploadKey(req.headers);
    if (kind === 'expense') { const r = await addReceipt(s, id, photos[0]!, key); return json({ ok: true, data: { added: 1, id: r.id } }); }
    const o = { turnover: ['turnover-photo', 'turnovers'], checkin: ['checkin-photo', 'checkins'], listing: ['listing-photo', 'listings'] }[kind] as [string, string];
    let last: Record<string, unknown> = {};
    for (const file of key ? photos.slice(0, 1) : photos) last = await addOnce({ id: s.id, customer: false }, { place: o[0], key, file, prefix: `${o[1]}/${id}` }, (saved) => (
      kind === 'turnover' ? door(s, 'staff_do', 'turnover_file', { turnover_id: id, kind: damage ? 'damage_photo' : 'checkout_photo', ...saved })
        : kind === 'checkin' ? door(s, 'staff_do', 'checkin', { op: 'file', id, ...saved }) : door(s, 'staff_do', 'photo_add', { listing_id: id, ...saved, picked: picked(form!) })));
    return json({ ok: true, data: { added: key ? 1 : photos.length, id: last.id } });
  },
  'GET /staff/file/:id': async ({ req, id }) => {
    const s = await need(req); if (!s) return AUTH();
    if (!id || !UUID.test(id)) return fail('not_found', 'Not found.', 404);
    // a property photo is not a staff file: the same read as the site's /api/photos, for a place that is not live yet too
    const f = await (new URL(req.url).searchParams.get('of') === 'photo' ? rpc<{ key: string; content_type: string } | null>('photo_get', { p_id: id, p_staff: s.id })
      : door<{ key: string; content_type: string } | null>(s, 'staff_read', 'file', { id })).catch((e) => { if (e instanceof DbRefusal) return null; throw e; });
    const obj = f ? await fileStore()?.get(f.key) : null;
    if (!f || !obj) return fail('not_found', 'Not found.', 404);
    return new Response(obj.body as BodyInit, { headers: { 'content-type': f.content_type, 'cache-control': 'private, no-store', 'content-disposition': 'inline', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
  }
};
