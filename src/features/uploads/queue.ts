'use client';
import { bugReportFinisher, bugShotSender } from '@almash/kit/bug-report/queue';
import { createUploads, formSender, readAnswer, Refused, WORDS, type Finisher, type Sender } from '@almash/kit/uploads';

// The two upload queues of this site (kit uploads, REQ-112): staff and guests sign in side by side, so each has its own. A photo
// goes to its route by itself with a key made here; a save that needs photos is sent once they are in.
const toRoute = (url: string, field = 'photos'): Sender => formSender(url, { field });
/** The route is told when the photo was picked: photos of a place keep that order whatever arrives first. */
const inOrder = (url: string): Sender => { const send = toRoute(url); return (job, ctx) => send({ ...job, args: { ...job.args, picked: String(job.born) } }, ctx); };
/** A save: its form's fields and the ids of its files, with the key of the save. */
export type Fields = Array<[string, string]>;
const save = (url: string): Finisher => async (args, files, { key }) => {
  const f = new FormData();
  for (const [k, v] of args as Fields) f.append(k, v);
  for (const r of files) if (typeof r.id === 'string') f.append('files', r.id);
  const r = await fetch(url, { method: 'POST', body: f, headers: { accept: 'application/json', 'idempotency-key': key }, signal: AbortSignal.timeout(60_000) });
  if (r.redirected) throw new Refused(WORDS.signIn);
  readAnswer(r.status, await r.text(), WORDS);
};

const QUEUES = {
  staff: createUploads({
    name: 'boook-staff',
    senders: { checkin: toRoute('/api/staff/checkin-photo'), turnover: toRoute('/api/staff/turnover-photo'), listing: inOrder('/api/staff/listing-photo'), charge: toRoute('/api/staff/charge-evidence', 'file'), 'bug-shot': bugShotSender() },
    finishers: { 'bug-report': bugReportFinisher(), finish: save('/api/staff/finish'), charge: save('/api/staff/charge-evidence') }
  }),
  account: createUploads({
    name: 'boook-account',
    senders: { arrival: toRoute('/api/account/arrival-photo'), issue: toRoute('/api/account/issue'), id: toRoute('/api/account/guest-id'), charge: toRoute('/api/account/charge', 'file'), place: inOrder('/api/owner/photo'), listing: inOrder('/api/account/listing-photo') },
    finishers: { issue: save('/api/account/issue'), id: save('/api/account/guest-id'), charge: save('/api/account/charge') }
  })
};
export type Queue = keyof typeof QUEUES;
export const queueOf = (q: Queue) => QUEUES[q];
/** Before every sign-out: nothing of this person stays on the device. Never holds the sign-out up. */
export const forget = (q: Queue): Promise<unknown> => Promise.race([queueOf(q).signOut(), new Promise((r) => setTimeout(r, 1500))]);
