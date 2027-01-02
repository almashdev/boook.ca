'use client';
import { useState } from 'react';
import { CaptureForm, captureSent } from '@almash/kit/leads/capture';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { dayRange } from '@/lib/dates';

// the alert sits inside the request form, so its field has a name of its own
const ALERT = { email: 'alert_email' };
/** The chosen nights are taken: the next available dates of the same length, and "Tell me when these dates open". */
export function DatesOpen({ slug, from, to, open, onPick }: { slug: string; from: string; to: string; open: Array<{ from: string; to: string }>; onPick: (from: string, to: string) => void }) {
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [done, setDone] = useState('');
  const key = `${from}/${to}`;
  const send = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.trim())) { setNote('Type your email address.'); return; }
    setBusy(true); setNote('');
    const r = await fetch('/api/date-watch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ listing: slug, check_in: from, check_out: to, email }) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (r?.ok) { captureSent('dates_open'); setDone(key); } else setNote(j?.error ?? 'We could not reach the site. Check your connection and try again.');
  };
  // on the input itself, so Enter stops here and the form's steps never read it
  const onEnter = (el: HTMLInputElement | null) => {
    if (!el) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); void send(); } };
    el.addEventListener('keydown', key);
    return () => el.removeEventListener('keydown', key);
  };
  return (
    <div className="bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-4 text-sm grid gap-3" data-testid="dates-taken">
      <p role="status"><strong>Some of these nights are taken.</strong>{open.length > 0 ? ' Available for the same number of nights:' : ''}</p>
      {open.length > 0 && <div className="flex flex-wrap gap-2">{open.map((o) => <button key={o.from} type="button" onClick={() => onPick(o.from, o.to)} className="min-h-11 px-3 bg-white border border-[#0A0A0A] font-medium">{dayRange(o.from, o.to)}</button>)}</div>}
      {done === key ? <p role="status" className="font-medium">Done. We email you once if {dayRange(from, to)} opens. One click in that email stops it.</p> : (
        <div><CaptureForm form="dates_open" fields={ALERT} /><label htmlFor="do-email" className="block font-medium mb-1">Tell me when these dates open</label>
          <div className="flex flex-wrap gap-2"><input id="do-email" name="alert_email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} ref={onEnter} className="flex-1 min-w-48 h-11 border border-gray-300 bg-white px-3" />
            <button type="button" onClick={() => void send()} disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="h-11 px-4 bg-[#0A0A0A] text-white font-medium">{busy ? 'Saving' : 'Tell me'}</button></div>
          <AppleRelayNote inputId="do-email" className="text-xs text-gray-600 mt-1" />
          {note && <p role="alert" className="text-red-700 mt-1">{note}</p>}</div>)}
    </div>
  );
}
