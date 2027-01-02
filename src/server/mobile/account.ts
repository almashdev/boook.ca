import 'server-only';
import { editListingPhoto } from '../photo-edit';
import qrcode from 'qrcode-generator';
import { addressKey, encryptField, fieldKeysFromEnv, last4 } from '@almash/kit/security';
import { investorEmail, investorLibrary, investorMe, investorNoticesRead, newToken, sha256Hex, validLink, downloadName } from '@almash/kit/investor';
import { signFileUrl } from '@almash/kit/storage';
import { normalisePhone } from '@almash/kit/track';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { foldEmail } from '@/features/mobile/contract';
import { kitPdf } from '@/features/charges/kit';
import { agreementPdf, receiptPdf, statementPdf, yearCsv, yearPdf, type OwnerYear, type PaperStay } from '@/features/documents/papers';
import type { Statement } from '@/features/owner/StatementView';
import { qrAddress } from '@/lib/cross-sell';
import { env, origin, rateIp } from '../env';
import { fileStore, removeFiles, saveUpload, UploadProblem } from '../files';
import { investorDeps, investorFeedItems } from '../investor';
import { payoutRefresh, payoutSetupUrl } from '../owners';
import { startTip } from '../tips';
import { owedFor, payOwed } from '../owed';
import { askEmailChange } from '../email-change';
import { guestHold } from '../deposit-hold';
import { uploadKey } from '@almash/kit/uploads/server';
import { addOnce, filesOf, picked, queuedCharge, queuedId, queuedIssue } from '../uploads';
import { fail, json, type Handler } from './kit';
import { placeThumbs } from '../public';
import { buildHandlers, type Deps } from './account/handlers.ts';
import { CHARGE, Problem, STAY, UUID } from './account/pure.ts';

// Native API handlers for the account slice, keyed 'METHOD /path' like the routes in src/features/mobile/routes/account.ts.
// The logic is in ./account/handlers.ts (tested with a fake database); this file only connects it to the real one.
const inv = investorDeps();
const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const deps: Deps = {
  rpc: (fn, args) => rpc(fn as never, args as never),
  upload: async (file, prefix, allowPdf, customerId) => { try { return await saveUpload(file, prefix, allowPdf, customerId); } catch (e) { if (e instanceof UploadProblem) throw new Problem(e.message); throw e; } },
  removeFiles,
  encryptDigits: (digits) => encryptField(digits, fieldKeysFromEnv(process.env)),
  last4,
  normalisePhone,
  tip: (session, t) => startTip(session, t),
  owed: owedFor,
  payOwed,
  hold: guestHold,
  emailChange: askEmailChange,
  chargeKit: async (session, charge) => {
    const k = await rpc<Parameters<typeof kitPdf>[0] | null>('account_charge_kit', { p_session: session, p_charge: charge });
    return k ? { name: `boook-dispute-kit-${charge}.pdf`, b64: b64(await kitPdf(k)) } : null;
  },
  paper: {
    stay: async (stay, kind, who, balance) => {
      const s = stay as PaperStay;
      if (kind === 'agreement') return s.agreement ? { name: `boook-agreement-${s.number}.pdf`, b64: b64(await agreementPdf(s)) } : null;
      return { name: `boook-receipt-${s.number}.pdf`, b64: b64(await receiptPdf(s, who, balance)) };
    },
    statement: async (s) => ({ name: `boook-statement-${(s as Statement).period.slice(0, 7)}.pdf`, b64: b64(await statementPdf(s as Statement)) }),
    year: async (y, csv) => { const v = y as OwnerYear; return csv ? { name: `boook-${v.year}.csv`, content_type: 'text/csv', b64: Buffer.from(yearCsv(v)).toString('base64') } : { name: `boook-${v.year}.pdf`, content_type: 'application/pdf', b64: b64(await yearPdf(v)) }; }
  },
  evidence: async (session, id) => {
    const f = await rpc<{ key: string; content_type: string } | null>('account_evidence_file', { p_session: session, p_evidence: id });
    const obj = f ? await fileStore()?.get(f.key) : null;
    return f && obj ? { content_type: f.content_type, b64: b64(obj.body) } : null;
  },
  ownerFile: async (session, id) => {
    const f = await rpc<{ key: string; content_type: string } | null>('owner_file', { p_session: session, p_id: id });
    const obj = f ? await fileStore()?.get(f.key) : null;
    return f && obj ? { content_type: f.content_type, b64: b64(obj.body) } : null;
  },
  photo: async (session, id) => {
    const f = await rpc<{ key: string; content_type: string } | null>('photo_get', { p_id: id, p_session: session, p_staff: null });
    const obj = f ? await fileStore()?.get(f.key) : null;
    return f && obj ? { content_type: f.content_type, b64: b64(obj.body) } : null;
  },
  photoEdit: async (session, listingId, photoId, op) => {
    const p = { listing_id: listingId, photo_id: photoId };
    try {
      await editListingPhoto(listingId, op, () => rpc('owner_photo_edit_source', { p_session: session, p }), (from, key) => rpc('owner_photo_edit', { p_session: session, p: { ...p, from, key } }));
      return null;
    } catch (e) { if (e instanceof UploadProblem || e instanceof DbRefusal) return e.message; throw e; }
  },
  payoutSetup: (who, back) => payoutSetupUrl(who, back),
  payoutRefresh,
  qr: (text) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (q.isDark(y, x) ? '1' : '0')).join('')); },
  qrAddress: (slug) => qrAddress(origin(), slug),
  ipKey: async (req) => (await addressKey(rateIp(req.headers), env('VISITOR_SALT') ?? 'local')) ?? 'unknown',
  foldEmail,
  thumbs: () => placeThumbs(origin()),
  investor: {
    start: async (email) => {
      const t = await newToken();
      const m = investorEmail(inv.brand, { kind: 'sign_in', link: `${origin()}/investor/in/${t.token}` });
      await inv.call('sign_in_request', { email, link_sha256: t.sha256, subject: m.subject, html: m.html, text: m.text });
    },
    use: async (token) => {
      const s = await newToken();
      const r = await inv.call<{ ok: boolean }>('sign_in_use', { link_sha256: await sha256Hex(token), session_sha256: s.sha256 }).catch(() => ({ ok: false }));
      return r.ok ? s.token : null;
    },
    me: (session) => investorMe(inv, session),
    library: (session) => investorLibrary(inv, session),
    feed: () => investorFeedItems(),
    read: (session) => investorNoticesRead(inv, session),
    file: async (session, item) => {
      const f = await inv.call<{ version_id: string; file_kind: 'pdf' | 'link'; link_url: string | null; title: string; version: number }>('library_file', { session: await sha256Hex(session), item }).catch(() => null);
      if (!f) return null;
      if (f.file_kind === 'link') return f.link_url && validLink(f.link_url) ? { kind: 'link', url: f.link_url, title: f.title } : null;
      return { kind: 'pdf', title: f.title, url: await signFileUrl(inv.fileSecret, 'GET', f.version_id, { ttlSeconds: 300, filename: downloadName(f.title, f.version), base: `${origin()}/investor/file` }) };
    },
    end: async (session) => { await inv.call('sign_out', { session: await sha256Hex(session) }).catch(() => undefined); }
  }
};
const HANDLERS_FORM = buildHandlers(deps);

// The app's upload queue (0192) sends one file a request with a key of its own, and each save with one too: the same contract and
// the same functions as the site's routes. An app build without the queue sends no key and is answered as before.
const MAX_ONE = 14_000_000;
const queued = (route: string, of: RegExp, run: (me: { id: string; session: string }, of: string, f: FormData, key: string) => Promise<Record<string, unknown>> | null, field?: string): Handler => async (c) => {
  const key = uploadKey(c.req.headers);
  if (!key) return HANDLERS_FORM[route]!(c);
  if (Number(c.req.headers.get('content-length') ?? '0') > MAX_ONE) throw new UploadProblem('This file is too big. The most is 12 MB.');
  const f = await c.req.formData().catch(() => { throw new SyntaxError('form'); }), id = field ? String(f.get(field) ?? '') : c.id ?? '';
  if (!of.test(id)) return fail('not_found', 'We could not find that.', 404);
  return json({ ok: true, data: (await run({ id: c.me!.id, session: c.session! }, id, f, key)) ?? {} });
};
const photo = (place: string, prefix: string, fn: 'account_checkin_photo' | 'owner_photo_add', p: (id: string, f: FormData) => Record<string, unknown>) => (me: { id: string; session: string }, id: string, f: FormData, key: string) => {
  const file = filesOf(f, 'photos', 1, key)[0];
  if (!file) throw new UploadProblem('Choose at least one photo.');
  return addOnce({ id: me.id, customer: true }, { place, key, file, prefix: `${prefix}/${id}` }, (saved) => rpc(fn, { p_session: me.session, p: { ...p(id, f), ...saved } }));
};
export const HANDLERS: Record<string, Handler> = {
  ...HANDLERS_FORM,
  'POST /stays/:id/issue': queued('POST /stays/:id/issue', STAY, queuedIssue),
  'POST /stays/:id/guest-id': queued('POST /stays/:id/guest-id', STAY, queuedId),
  'POST /charges/upload': queued('POST /charges/upload', CHARGE, queuedCharge, 'charge'),
  'POST /owner/files': queued('POST /owner/files', /^[a-z]{1,20}$/, (me, kind, f, key) => {
    const file = filesOf(f, 'file', 1, key)[0], t = (k: string) => String(f.get(k) ?? '').slice(0, 40);
    if (!file) throw new UploadProblem('Choose a photo or a PDF.');
    return addOnce({ id: me.id, customer: true }, { place: 'owner-file', key, file, prefix: `owner-files/${me.id}`, pdf: true }, (saved) => rpc('owner_file_add', { p_session: me.session, p: { kind, listing_id: t('listing_id'), expires_on: t('expires_on'), ...saved } }));
  }, 'kind'),
  'POST /stays/:id/arrival-photos': queued('POST /stays/:id/arrival-photos', STAY, photo('arrival-photo', 'checkin', 'account_checkin_photo', (number) => ({ number }))),
  'POST /owner/properties/:id/photos': queued('POST /owner/properties/:id/photos', UUID, photo('listing-photo', 'listings', 'owner_photo_add', (listing_id, f) => ({ listing_id, picked: picked(f) })))
};
