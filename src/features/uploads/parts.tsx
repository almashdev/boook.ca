'use client';
import '@almash/kit/uploads/uploads.css';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useUploads } from '@almash/kit/uploads';
import { MultiPhoto, type MultiPhotoProps } from '@almash/kit/uploads/picker';
import { UploadTray } from '@almash/kit/uploads/tray';
import { deleteAccount, signOut } from '@/server/actions/guest';
import { forget, queueOf, type Fields, type Queue } from './queue';

// The upload parts of the site's pages: the picker, the tray, and the forms whose save waits for photos while the person goes on.
type Outbox = ReturnType<typeof queueOf>;
/** The server takes 12 MB a file; a photo is made smaller on the device first. */
const MB = 11, PDF = 'image/*,application/pdf';
const textOf = (f: HTMLFormElement): Fields => [...new FormData(f)].filter((x): x is [string, string] => typeof x[1] === 'string');

export function Tray({ queue, user }: { queue: Queue; user: string | null }) {
  const router = useRouter();
  return <UploadTray box={queueOf(queue)} user={user} onSaved={() => router.refresh()} link={(href, text, className) => <Link href={href} className={className}>{text}</Link>} />;
}
/** Photos the route stores for good: nothing waits for them. */
export function Photos({ queue, ...p }: Omit<MultiPhotoProps, 'box' | 'alone'> & { queue: Queue }) {
  return <MultiPhoto box={queueOf(queue)} maxMb={MB} alone {...p} />;
}

/** Photos of a visit or a turnover: stored on it as they arrive, and its finish waits for them. `files` are those it has. */
export function VisitPhotos({ kind, id, files, label, damage }: { kind: 'checkin' | 'turnover'; id: string; files: string[]; label: string; damage?: boolean }) {
  const box = useUploads(queueOf('staff')), router = useRouter(), group = `${kind}:${id}`;
  const [shows, setShows] = useState(false), asked = useRef('');
  useEffect(() => {
    const done = box.group(group).filter((j) => j.state === 'done');
    // one the page shows below leaves the picker
    for (const j of done) if (files.includes(String(j.result?.id))) box.remove(j.id);
    const now = done.map((j) => j.id).join();
    if (now && now !== asked.current && !box.group(group).some((j) => j.state === 'waiting' || j.state === 'sending')) { asked.current = now; router.refresh(); }
  });
  return (<>
    {damage && <label className="text-sm flex items-center gap-2 min-h-11"><input type="checkbox" checked={shows} onChange={(e) => setShows(e.target.checked)} /> The next photos show damage</label>}
    <MultiPhoto box={box} group={group} sender={kind} args={{ id, ...(shows ? { kind: 'damage_photo' } : {}) }} label={label} max={60} already={files.length} maxMb={MB} testId="visit-photos" />
  </>);
}
/** The finish of a visit or a turnover. All photos in: the button works as before. Some on their way: the form waits for them and the person goes on. */
export function FinishForm({ kind, id, have, min, ready = true, action, label, list, className, button, children }: {
  kind: 'checkin' | 'turnover'; id: string; /** photos it has, and the fewest it needs */ have: number; min: number; ready?: boolean;
  action: (f: FormData) => Promise<unknown>; label: string; /** where the person goes next */ list: string; className: string; button: string; children: ReactNode;
}) {
  const box = useUploads(queueOf('staff')), router = useRouter(), group = `${kind}:${id}`;
  const queued = box.group(group), short = Math.max(0, min - have - queued.length), waits = box.finishes.some((f) => f.group === group);
  function submit(e: FormEvent<HTMLFormElement>) {
    // too few photos, or a checklist line open: the server says so now
    if (!box.unsent(group) || !ready || short) return;
    if (box.finishWhenSent({ group, kind: 'finish', args: [['what', kind], ...textOf(e.currentTarget)], label, href: `${list}/${id}` })) { e.preventDefault(); router.push(list); }
  }
  return (
    <form action={async (f: FormData) => { await action(f); }} onSubmit={submit} className={className}>{children}
      <div><button className={button} disabled={kind === 'checkin' && short > 0}>{kind === 'checkin' ? 'The visit is done' : 'The place is ready'}</button></div>
      {short > 0 && <p className="text-xs text-[var(--text-2)]">Add {short} more photo{short === 1 ? '' : 's'} first.</p>}
      {waits ? <p role="status" className="text-sm">This is saved when the last photo is in. You can carry on.</p> : queued.length > 0 && !short && <p className="text-xs text-[var(--text-2)]">You can press this while the photos are still being sent.</p>}
    </form>
  );
}

/** Files picked for the next save: a save that still waits keeps its own, so a second one never mixes with it. */
function nextGroup(box: Outbox, base: string): string {
  const all = Array.from({ length: 20 }, (_, n) => `${base}:${n}`).filter((g) => !box.finishes.some((f) => f.group === g));
  return all.find((g) => box.group(g).length) ?? all[0] ?? base;
}
interface Look { /** the brand's classes, as on the rest of the page */ field: string; button: string }
/** Photos and documents of a charge, many at once, with one label. */
export function EvidenceForm({ queue, charge, args, label, href, look, button }: { queue: Queue; charge: string; args: Record<string, string>; label: string; href: string; look: Look; button: string }) {
  const box = useUploads(queueOf(queue)), group = nextGroup(box, `charge:${charge}`);
  const [said, setSaid] = useState('');
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!box.group(group).length) { setSaid('Choose a photo or a document first.'); return; }
    const form = e.currentTarget;
    if (!box.finishWhenSent({ group, kind: 'charge', args: [...Object.entries(args), ...textOf(form)], label: `Evidence for ${charge}`, href })) { setSaid(box.words.signIn); return; }
    form.reset(); setSaid('Thank you. It joins the charge as soon as it has arrived. You can carry on.');
  }
  return (
    <form onSubmit={submit} className="mt-3 grid gap-2 w-full">
      <MultiPhoto box={box} group={group} sender="charge" args={args} label={label} accept={PDF} max={20} maxMb={MB} testId="charge-files" />
      <label className="text-sm">What {box.group(group).length > 1 ? 'they show' : 'it shows'}<input name="label" maxLength={200} className={look.field} /></label>
      <div><button className={look.button}>{button}</button></div>
      <p role="status" className="text-sm empty:hidden">{said}</p>
    </form>
  );
}
/** The guest's photo ID: held in memory only, never on the device. */
export function IdForm({ number, look, backOnly = false }: { number: string; look: Look; backOnly?: boolean }) {
  const box = useUploads(queueOf('account')), group = `id:${number}`, waits = box.finishes.some((f) => f.group === group && f.state !== 'refused' && !box.lost(f));
  const [said, setSaid] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!box.group(group).length) { setSaid(`Add a photo of the ${backOnly ? 'back' : 'front'} of your ID.`); return; }
    setSaid(box.finishWhenSent({ group, kind: 'id', args: [['number', number]], label: 'Your photo ID', href: `/account/stays/${number}#guest-id` }) ? '' : box.words.signIn);
  }
  return (
    <form onSubmit={submit} className="grid gap-3">
      <MultiPhoto box={box} group={group} sender="id" args={{ number }} label={backOnly ? 'The back of your ID' : 'Front, and the back if it has one'} hint="It is sent straight to us and is not kept on this device." accept={PDF} max={backOnly ? 1 : 2} maxMb={MB} keep={false} chooseLabel="Choose from your photos" testId="guest-id-photos" />
      <div><button className={look.button} disabled={waits}>Send my ID</button></div>
      <p role="status" className="text-sm empty:hidden">{waits ? 'We are sending your ID. You can carry on here: keep this page open until it is in.' : said}</p>
    </form>
  );
}
/** A problem during a stay. The words go out at once; the photos follow and join the report. */
export function IssueForm({ number, look, children }: { number: string; look: Look; children: ReactNode }) {
  const box = useUploads(queueOf('account')), router = useRouter(), group = nextGroup(box, `issue:${number}`);
  const [said, setSaid] = useState<{ bad: boolean; text: string } | null>(null), [busy, setBusy] = useState(false), key = useRef('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, photos = box.group(group).length;
    setBusy(true); setSaid(null); key.current ||= crypto.randomUUID();
    try {
      const r = await fetch('/api/account/issue', { method: 'POST', body: new FormData(form), headers: { accept: 'application/json', 'idempotency-key': key.current } });
      const a = await r.json().catch(() => null) as { ok?: boolean; id?: string; message?: string } | null;
      if (!r.ok || !a?.ok || !a.id) { if (r.status < 500) key.current = ''; setSaid({ bad: true, text: a?.message ?? (r.status === 401 ? 'Sign in again, then send the report.' : 'That did not go through. Please try again, or call us.') }); return; }
      key.current = '';
      if (photos) box.finishWhenSent({ group, kind: 'issue', args: [['number', number], ['issue', a.id]], label: 'The photos of your report', href: `/account/stays/${number}#issues` });
      form.reset(); router.refresh();
      setSaid({ bad: false, text: `We have your report. A person on our team answers here and by email.${photos ? ' Your photos follow by themselves.' : ''}` });
    } catch { setSaid({ bad: true, text: 'No connection. Your words are still here: send them again in a moment, or call us.' }); } finally { setBusy(false); }
  }
  return (
    <form action="/api/account/issue" method="post" encType="multipart/form-data" onSubmit={submit} className="grid gap-2"><input type="hidden" name="number" value={number} />{children}
      <MultiPhoto box={box} group={group} sender="issue" args={{ number }} label="Photos (up to 6, optional)" max={6} maxMb={MB} testId="issue-photos" />
      <div><button className={look.button} disabled={busy}>Send the report</button></div>
      {said && <p role={said.bad ? 'alert' : 'status'} className={`text-sm border-l-4 p-2 ${said.bad ? 'border-red-600' : 'border-[#C9A84C]'}`}>{said.text}</p>}
    </form>
  );
}

/** Sign out, with every file of this person off the device first. */
export function SignOut({ queue, className }: { queue: Queue; className: string }) {
  if (queue === 'account') return <form action={async () => { await forget('account'); await signOut(); }}><button className={className}>Sign out</button></form>;
  return <form action="/sso/logout" method="post" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; void forget('staff').finally(() => f.submit()); }}><button className={className}>Sign out</button></form>;
}
export function DeleteAccountForm({ className, children }: { className: string; children: ReactNode }) {
  return <form action={async (f: FormData) => { if (String(f.get('confirm')).trim().toLowerCase() === 'delete') await forget('account'); await deleteAccount(f); }} className={className}>{children}</form>;
}
