import Constants from 'expo-constants';
import { createAppUploads, appSender, type AppUploads } from '@almash/kit/native-app/uploads';
import { readAnswer, Refused, WORDS, type Sender } from '@almash/kit/uploads';
import { getToken } from './session';
import { bugReportFinisher } from '@almash/kit/native-app/BugReport';
import { getStaffToken, sendBug } from './api-staff';
import { namedBox } from './named-box';
import { netFetch } from './net';

// The app's upload queue (kit uploads, REQ-112): a photo goes up by itself with a key made here, and a save that needs photos is
// sent once they are in. A person can be staff and a guest or an owner at once, so every group names its side and the account it
// belongs to: nothing goes out under another account, and what is not of the person signed in on that side leaves the phone.
type Side = 'staff' | 'account';
/** undefined: not known yet. null: signed out. */
const now: Record<Side, string | null | undefined> = { staff: undefined, account: undefined };
export const own = (side: Side, what: string): string => `${side}.${now[side] ?? 'none'}.${what}`;
const mine = (group: string) => { const [side, id] = group.split('.'); return !!id && now[side as Side] === id; };
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const BASE = extra.apiBase ?? 'https://boook.ca/api/m/v1', BUILD = { 'x-boook-build': String(extra.build ?? 1) };
type Token = () => Promise<string | null>;
/** The site takes 12 MB a file. */
export const MB = 11;

/** The route is told when the photo was picked: photos of a place keep that order whatever arrives first. */
const to = (token: Token, url: (a: Record<string, string>) => string, field = 'photos'): Sender => {
  const send = appSender({ url: (a) => `${BASE}${url(a)}`, getToken: token, headers: () => BUILD, field });
  return async (job, ctx) => { if (!mine(job.group)) throw new Error('not signed in yet'); return send({ ...job, args: { ...job.args, picked: String(job.born) } }, ctx); };
};
/** What a waiting save carries: whose it is, and its fields. */
type Save = { group: string; a: Record<string, string>; body?: unknown };
async function post(token: Token, group: string, path: string, key: string, body: FormData | string): Promise<void> {
  if (!mine(group)) throw new Error('not signed in yet');
  const t = await token();
  if (!t) throw new Refused(WORDS.signIn);
  const r = await netFetch(`${BASE}${path}`, { method: 'POST', headers: { ...BUILD, accept: 'application/json', authorization: `Bearer ${t}`, 'idempotency-key': key, ...(typeof body === 'string' ? { 'content-type': 'application/json' } : {}) }, body });
  readAnswer(r.status, await r.text(), WORDS);
}
/** A save of the account: its fields and the ids of its files. */
const save = (path: (a: Record<string, string>) => string) => async (args: unknown, files: Array<Record<string, unknown>>, { key }: { key: string }) => {
  const { group, a } = args as Save, f = new FormData();
  for (const [k, v] of Object.entries(a)) f.append(k, v);
  for (const x of files) if (typeof x.id === 'string') f.append('files', x.id);
  await post(getToken, group, path(a), key, f);
};
const stay = (what: string) => (a: Record<string, string>) => `/stays/${a.number}/${what}`;

export const uploads: AppUploads = createAppUploads({
  senders: {
    turnover: to(getStaffToken, () => '/staff/upload?kind=turnover'), checkin: to(getStaffToken, () => '/staff/upload?kind=checkin'), listing: to(getStaffToken, () => '/staff/upload?kind=listing'), expense: to(getStaffToken, () => '/staff/upload?kind=expense'),
    arrival: to(getToken, stay('arrival-photos')), issue: to(getToken, stay('issue')), id: to(getToken, stay('guest-id')), charge: to(getToken, () => '/charges/upload', 'file'),
    'bug-shot': to(getStaffToken, () => '/staff/bug-report', 'shot'),
    place: to(getToken, (a) => `/owner/properties/${a.listing}/photos`), supply: to(getToken, () => '/listings/upload')
  },
  finishers: {
    act: (args, _files, { key }) => post(getStaffToken, (args as Save).group, '/staff/act', key, JSON.stringify((args as Save).body)),
    'bug-report': async (args, files, ctx) => { const { group, body } = args as Save; if (!mine(group)) throw new Error('not signed in yet'); return bugReportFinisher(sendBug)(body, files, ctx); },
    issue: save(stay('issue')), id: save(stay('guest-id')), charge: save(() => '/charges/upload')
  }
});
/** The same queue for the kit's bug report form, which names its groups itself. */
export const bugUploads: AppUploads = namedBox(uploads, (g) => own('staff', g), (group, body): Save => ({ group, a: {}, body }));
/** The save of a group once its photos are in. false: nobody is signed in. */
export const saveLater = (group: string, kind: 'act' | 'issue' | 'id' | 'charge', o: { a?: Record<string, string>; body?: unknown; label: string; href: string }): boolean =>
  mine(group) && !!uploads.finishWhenSent({ group, kind, args: { group, a: o.a ?? {}, body: o.body } satisfies Save, label: o.label, href: o.href });

/** What belongs to an account that is not signed in on its side leaves the phone. */
function tidy(): void {
  const gone = new Set([...uploads.jobs, ...uploads.finishes].map((x) => x.group).filter((g) => now[g.split('.')[0] as Side] !== undefined && !mine(g)));
  for (const g of gone) uploads.clear(g);
}
uploads.on(tidy);
/** Who is signed in on each side: their id, null once they signed out, undefined while nobody knows (no connection, or a session that ran out: the same person signs in again). */
export function setSide(side: Side, id: string | null | undefined): void { if (id !== undefined && now[side] !== id) { now[side] = id; tidy(); uploads.wake(); } }
/** A group for the next save: one that still waits keeps its own photos, so a second save never mixes with it. */
export function nextGroup(base: string): string {
  const free = Array.from({ length: 20 }, (_, n) => `${base}:${n}`).filter((g) => !uploads.finishes.some((f) => f.group === g));
  return free.find((g) => uploads.group(g).length) ?? free[0] ?? base;
}
/** Told each time photos or their save have arrived: the screen in front reads again (nav/fresh.ts). */
export const onArrived = (l: () => void): (() => void) => uploads.onSaved(l);
