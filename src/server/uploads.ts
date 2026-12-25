import 'server-only';
import { createHash } from 'node:crypto';
import { storeOnce, uploadKey, type Rpc } from '@almash/kit/uploads/server';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { removeFiles, saveUpload, UploadLater, UploadProblem, type Saved } from './files';
import type { Guest } from './guest';

// Files a phone or a browser sends behind the person (kit uploads, 0192): one request a file, with a key made on the device.
// The same key gives the first answer again and stores nothing twice. A plain form and an older app send no key: as before.
export interface Sender { /** the account's id, from the session */ id: string; /** a guest or an owner: their hourly limit counts */ customer: boolean }
interface One { place: string; key: string | null; file: File; prefix: string; pdf?: boolean; forPublic?: boolean }
type Row = Record<string, unknown>;

const BUSY = 'We are still saving this one. Please try again in a moment.';
/** Runs a save once for the key of its request. */
export async function once<T extends Row>(who: string, place: string, key: string | null, run: () => Promise<T>): Promise<T> {
  const r = await storeOnce<T>(rpc as Rpc, { owner: who, place, key }, run);
  if (!r.ok) throw new UploadLater(BUSY);
  return r.answer;
}
/** The file's name in the store: the same for every try of one key, different for every account. */
const nameOf = (who: string, place: string, key: string) => createHash('sha256').update(`${who}\n${place}\n${key}`).digest('hex').slice(0, 36);

/** Stores one file and records it, once for its key. A refused record leaves no file. */
export async function addOnce(who: Sender, o: One, record: (saved: Saved) => Promise<Row>): Promise<Row> {
  return once(who.id, o.place, o.key, async () => {
    const saved = await saveUpload(o.file, o.prefix, o.pdf, who.customer ? who.id : undefined, o.forPublic, o.key ? nameOf(who.id, o.place, o.key) : undefined);
    try { return await record(saved); } catch (e) {
      // an earlier try may have been recorded with its answer lost: then the file is in use, and that is the answer
      const known = o.key ? await rpc<string | null>('upload_known', { p_key: saved.key }).catch(() => 'unsure') : null;
      if (known === 'unsure') throw e;
      if (known) return { id: known };
      await removeFiles([saved.key]);
      throw e;
    }
  });
}

/** One file that waits for its save (a photo ID, a problem, a charge). The caller has checked that this account may send it. */
export async function holdFile(who: Sender, o: Omit<One, 'place'> & { key: string }): Promise<{ id: string }> {
  await addOnce(who, { ...o, place: 'stay-file' }, async (saved) => ({ ...saved }));
  return { id: o.key };
}
/** The files a save names, in its order. Those an earlier try of the save already used are left out. */
async function heldFiles(who: string, ids: string[], prefix: string): Promise<Saved[]> {
  if (!ids.length || ids.length > 20 || ids.some((i) => !uploadKey(i))) throw new UploadProblem('Add at least one photo.');
  const got = await rpc<Array<Saved & { used: boolean }>>('upload_taken', { p_owner: who, p_keys: ids });
  if (got.length !== new Set(ids).size || got.some((f) => !f.key.startsWith(`${prefix}/`))) throw new UploadProblem('A photo did not arrive. Add it again.');
  return got.filter((f) => !f.used).map(({ used, ...f }) => { void used; return f; });
}
/** The part of a guest the saves below need. */
type Me = Pick<Guest, 'id' | 'session'>;

/** Files of a guest for a stay, before their save. */
async function holdStayFile(me: Me, number: string, what: 'id' | 'issue', file: File, key: string): Promise<{ id: string }> {
  await rpc('account_file_ok', { p_session: me.session, p_number: number, p_for: what });
  return holdFile({ id: me.id, customer: true }, { key, file, prefix: `${what === 'id' ? 'guest-id' : 'issues'}/${number}`, pdf: what === 'id' });
}
async function holdChargeFile(me: Me, charge: string, file: File, key: string): Promise<{ id: string }> {
  if (!(await rpc<string | null>('account_charge_upload_ok', { p_session: me.session, p_charge: charge }))) throw new UploadProblem('This charge is already decided.');
  return holdFile({ id: me.id, customer: true }, { key, file, prefix: `charges/${charge}`, pdf: true });
}
const sendId = (me: Me, number: string, ids: string[], key: string | null): Promise<Row> => once(me.id, 'guest-id', key, async () => {
  const files = await heldFiles(me.id, ids.slice(0, 2), `guest-id/${number}`);
  if (files.length) await removeFiles((await rpc<{ old_keys: string[] | null }>('account_id_submit', { p_session: me.session, p_number: number, p_files: files })).old_keys ?? []);
  return { ok: true };
});
const addIssuePhotos = (me: Me, number: string, issue: string, ids: string[], key: string | null): Promise<Row> => once(me.id, 'issue-photos', key, async () => {
  const files = await heldFiles(me.id, ids, `issues/${number}`);
  if (files.length) await rpc('account_issue_photos', { p_session: me.session, p_issue: issue, p_files: files });
  return { ok: true };
});
const addChargeFiles = (me: Me, charge: string, label: string, ids: string[], key: string | null): Promise<Row> => once(me.id, 'charge-files', key, async () => {
  for (const f of await heldFiles(me.id, ids, `charges/${charge}`)) await rpc('account_charge_answer', { p_session: me.session, p: { charge, label, ...f } });
  return { ok: true };
});
/**
 * What a queue sends for a stay, the same from the site and from the app: a file by itself, then the save that names its files.
 * null: it is neither, and the caller reads its own form.
 */
export function queuedIssue(me: Me, number: string, f: FormData, key: string | null): Promise<Row> | null {
  const photo = filesOf(f, 'photos', 1, key)[0], issue = String(f.get('issue') ?? '');
  if (UUID.test(issue)) return addIssuePhotos(me, number, issue, idsOf(f), key);
  return !key ? null : photo ? holdStayFile(me, number, 'issue', photo, key) : once(me.id, 'issue', key, () => addIssue(me, number, f, []));
}
const KINDS = new Set(['access', 'cleanliness', 'appliance', 'plumbing', 'heating_cooling', 'wifi', 'noise', 'safety', 'damage', 'other']);
export const addIssue = (me: Me, number: string, f: FormData, files: Saved[]): Promise<{ id: string }> => rpc('account_issue_add', { p_session: me.session, p_number: number,
  p: { category: KINDS.has(String(f.get('category'))) ? String(f.get('category')) : '', body: String(f.get('body') ?? ''), urgent: f.get('urgent') === 'on', on_arrival: f.get('on_arrival') === 'on', files } });
export function queuedId(me: Me, number: string, f: FormData, key: string | null): Promise<Row> | null {
  const side = filesOf(f, 'photos', 1, key)[0], ids = idsOf(f);
  if (key && !side && !ids.length) throw new UploadProblem('Add a photo of the front of your ID.');
  return key && side ? holdStayFile(me, number, 'id', side, key) : ids.length ? sendId(me, number, ids, key) : null;
}
export function queuedCharge(me: Me, charge: string, f: FormData, key: string | null): Promise<Row> | null {
  const file = filesOf(f, 'file', 1, key)[0], ids = idsOf(f);
  if (key && !file && !ids.length) throw new UploadProblem('Choose a photo or a document.');
  return key && file ? holdChargeFile(me, charge, file, key) : ids.length ? addChargeFiles(me, charge, String(f.get('label') ?? ''), ids, key) : null;
}
export const addStaffEvidence = (staff: string, number: string, ids: string[], key: string | null, put: (f: Saved) => Promise<unknown>): Promise<Row> => once(staff, 'charge-files', key, async () => {
  for (const f of await heldFiles(staff, ids, `charges/${number}`)) await put(f);
  return { ok: true };
});

/** When the photo was picked, from the device: photos keep that order whatever arrives first. */
export const picked = (f: FormData): number | null => { const n = Number(f.get('picked')); return Number.isSafeInteger(n) && n > 0 ? n : null; };
const list = (f: FormData, field: string, max: number) => (f.getAll(field) as unknown[]).filter((p): p is File => p instanceof File && p.size > 0).slice(0, max);
/** The files of a request. With a key there is one. */
export const filesOf = (f: FormData, field: string, max: number, key: string | null): File[] => list(f, field, key ? 1 : max);
export const idsOf = (f: FormData): string[] => f.getAll('files').map(String);

const H = { 'cache-control': 'no-store' };
/**
 * The answer of an upload route: JSON for a queue (it asks for it), the page again for a plain form. `run` turns a refusal into
 * its words, and into 503 what can go through later, which the queue tries again by itself.
 */
export function replies(req: Request, page: string, hash = '') {
  const queue = (req.headers.get('accept') ?? '').includes('application/json');
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${page}${page.includes('?') ? '&' : '?'}${q}${hash}`, ...H } });
  const no = (message: string, status = 422) => (queue ? Response.json({ ok: false, message }, { status, headers: H }) : go(`error=${encodeURIComponent(message)}`));
  return {
    key: queue ? uploadKey(req.headers) : null, queue, no,
    signIn: (to: string) => (queue ? Response.json({ ok: false }, { status: 401, headers: H }) : new Response(null, { status: 303, headers: { location: `${to}?next=${encodeURIComponent(page)}`, ...H } })),
    async run(q: string, work: () => Promise<Row | void>): Promise<Response> {
      try { const r = await work(); return queue ? Response.json({ ok: true, ...r }, { headers: H }) : go(q); } catch (e) {
        if (e instanceof UploadLater) return no(e.message, 503);
        if (e instanceof UploadProblem || e instanceof DbRefusal) return no(e.message, e instanceof DbRefusal && e.later ? 503 : 422);
        throw e;
      }
    }
  };
}

export const UUID = /^[0-9a-f-]{36}$/, STAY = /^BK-\d{4,9}$/, CHARGE = /^BKC-\d{4,9}$/;
export const NOT_FOUND = () => new Response('Not found', { status: 404 });
/** A route that takes photos of one record: who sends them, where they go and what records each. */
export function photoRoute<W extends { id: string }>(o: {
  who: () => Promise<W | null>; customer: boolean; signIn: string; /** the form field with the record's id */ of: string; stay?: boolean; page: (id: string) => string; hash?: string; ok?: string;
  max: number; place: string; prefix: string; record: (who: W, id: string, saved: Saved, form: FormData) => Promise<Row>; none?: string; forPublic?: boolean;
}) {
  return async function POST(req: Request): Promise<Response> {
    const who = await o.who();
    const f = await req.formData().catch(() => null);
    const id = String(f?.get(o.of) ?? '');
    if (!f || !(o.stay ? STAY : UUID).test(id)) return NOT_FOUND();
    const r = replies(req, o.page(id), o.hash);
    if (!who) return r.signIn(o.signIn);
    const photos = filesOf(f, 'photos', o.max, r.key);
    if (!photos.length) return r.no(o.none ?? 'Choose at least one photo.');
    return r.run(o.ok ?? 'ok=1', async () => {
      let last: Row = {};
      for (const file of photos) last = await addOnce({ id: who.id, customer: o.customer }, { place: o.place, key: r.key, file, prefix: `${o.prefix}/${id}`, forPublic: o.forPublic }, (saved) => o.record(who, id, saved, f));
      return { id: last.id };
    });
  };
}
