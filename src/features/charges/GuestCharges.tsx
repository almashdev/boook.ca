import Image from 'next/image';
import { dollars } from '@/lib/money';
import { dayClock } from '@/lib/clock';
import { EVIDENCE, isPhoto, type Charge } from './types';

// The guest's side of charges after a stay: each one with its evidence, the days to answer, the answer form, their own
// uploads and the dispute kit. Also the arrival photos (how they found the place) and the tip for the cleaning team.
const box = 'bg-white border border-gray-200 p-5 mb-6';
const field = 'block w-full border border-gray-300 p-2 mt-1 text-base';
const btn = 'btn btn--ghost rounded-none! px-4 py-2 border border-[#0A0A0A] text-sm font-medium min-h-11 touch-manipulation active:scale-[0.98] transition-transform duration-150 ease-in-out';
const gold = 'px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold min-h-11 touch-manipulation active:scale-[0.98] transition-transform duration-150 ease-in-out';
export interface Tip { open: boolean; paid_cents: number | null; choices: number[]; base_cents: number; cleaner: string | null }
type Sp = { answered?: string; photos?: string; tipped?: string };

export function GuestCharges({ number, charges, sp }: { number: string; charges: Charge[]; sp: Sp }) {
  if (!charges.length) return null;
  return (<section id="charges" className={box} aria-labelledby="charges-h"><h2 id="charges-h" className="text-xl font-bold mb-1">Charges after the stay</h2>
    {sp.answered && <p role="status" className="border-l-4 border-[#C9A84C] p-2 text-sm mb-2">Thank you. Your answer is with our Finance team.</p>}
    <ul className="divide-y divide-gray-100">{charges.map((c) => <li key={c.id} className="py-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><span className="min-w-0 break-words"><strong>{c.number} {c.kind_label}</strong>: {c.reason}</span><span className="font-medium">{c.amount_cents ? dollars(c.amount_cents, true) : 'amount to come'}</span></div>
      <p className="text-gray-700 mt-1">{c.help}</p>
      <p className="mt-1">{c.status === 'captured' ? `Charged ${dayClock(c.decided_at ?? c.created_at)}${c.collected_cents ? `, ${dollars(c.collected_cents, true)} from your deposit hold` : ''}` : c.answered_at ? 'Your answer is in. Finance decides next and we email you.' : `You can answer until ${dayClock(c.answer_by ?? c.created_at)}`}</p>
      {c.evidence.some(isPhoto) && <ul className="grid grid-cols-3 sm:grid-cols-5 gap-2 mt-2">{c.evidence.filter(isPhoto).map((e) => <li key={e.id}><a href={`/api/evidence/${e.id}`} target="_blank" rel="noopener"><Image unoptimized width={200} height={200} src={`/api/evidence/${e.id}`} alt={e.label} loading="lazy" className="aspect-square w-full object-cover border border-gray-200" /></a><span className="text-xs block break-words">{e.label}</span></li>)}</ul>}
      <ul className="mt-2 list-disc pl-5">{c.evidence.filter((e) => !isPhoto(e)).map((e) => <li key={e.id} className="break-words">{e.label.startsWith(EVIDENCE[e.kind] ?? e.kind) ? e.label : `${EVIDENCE[e.kind] ?? e.kind}: ${e.label}`}{e.key ? <> (<a className="underline" href={`/api/evidence/${e.id}`}>open</a>)</> : ''}</li>)}</ul>
      <p className="mt-2"><a className="underline" href={`/account/stays/${number}/charges/${c.number}/kit`}>Download everything about this charge (PDF)</a></p>
      {c.status === 'proposed' && !c.answered_at && <form action="/api/account/charge" method="post" className="mt-3 grid gap-2"><input type="hidden" name="number" value={number} /><input type="hidden" name="charge" value={c.number} />
        <fieldset className="flex flex-wrap gap-4"><legend className="font-medium">Your answer</legend><label className="flex items-center gap-1"><input type="radio" name="agree" value="yes" required /> I agree</label><label className="flex items-center gap-1"><input type="radio" name="agree" value="no" /> I do not agree</label></fieldset>
        <label>Why (needed if you do not agree)<textarea name="answer" rows={3} maxLength={2000} className={field} /></label><div><button className={gold}>Send my answer</button></div></form>}
      {c.status === 'proposed' && <form action="/api/account/charge" method="post" encType="multipart/form-data" className="mt-3 flex flex-wrap gap-2 items-end"><input type="hidden" name="number" value={number} /><input type="hidden" name="charge" value={c.number} />
        <label>Add your own photo or document<input name="file" type="file" accept="image/jpeg,image/png,application/pdf" required className="block mt-1" /></label>
        <label>What it shows<input name="label" maxLength={200} className={field} /></label><button className={btn}>Add it</button></form>}
    </li>)}</ul></section>);
}

export function ArrivalPhotos({ number, count, open, sp }: { number: string; count: number; open: boolean; sp: Sp }) {
  if (!open && !count) return null;
  return (<section id="arrival" className={box} aria-labelledby="arrival-h"><h2 id="arrival-h" className="text-xl font-bold mb-1">Photos on arrival</h2>
    <p className="text-sm text-gray-700">Take a few photos as you arrive. If anything is already broken or dirty, they show it was not you. {count > 0 ? `You added ${count}.` : ''}</p>
    {sp.photos && <p role="status" className="border-l-4 border-[#C9A84C] p-2 text-sm my-2">Thank you, your photos are saved with the stay.</p>}
    {open && <form action="/api/account/arrival-photo" method="post" encType="multipart/form-data" className="mt-2 flex flex-wrap gap-2 items-end"><input type="hidden" name="number" value={number} />
      <label className="text-sm">Photos (up to 6 at a time)<input name="photos" type="file" accept="image/jpeg,image/png" multiple required className="block mt-1" /></label><button className={btn}>Save the photos</button></form>}
  </section>);
}

export function TipBox({ number, tip, sp }: { number: string; tip: Tip | null; sp: Sp }) {
  if (!tip || (!tip.open && !tip.paid_cents)) return null;
  if (tip.paid_cents) return <section id="tip" className={box}><h2 className="text-xl font-bold mb-1">Thank you for your tip</h2><p className="text-sm">{dollars(tip.paid_cents, true)} goes in full to our team.</p></section>;
  return (<section id="tip" className={box} aria-labelledby="tip-h"><h2 id="tip-h" className="text-xl font-bold mb-1">Thank {tip.cleaner ?? 'your cleaner'}</h2>
    <p className="text-sm text-gray-700">If you liked how the place was looked after, you can leave a tip. All of it goes to the people who cleaned and looked after your stay.</p>
    {sp.tipped && <p role="status" className="border-l-4 border-[#C9A84C] p-2 text-sm my-2">Thank you. Your tip is on its way.</p>}
    <form action="/api/account/tip" method="post" className="mt-3 grid gap-3"><input type="hidden" name="number" value={number} />
      <fieldset className="flex flex-wrap gap-2"><legend className="text-sm font-medium mb-1">Pick an amount</legend>
        {tip.choices.map((p) => <label key={p} className="cursor-pointer"><input type="radio" name="pct" value={p} className="peer sr-only" /><span className={`${btn} inline-block peer-checked:bg-[#0A0A0A] peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2`}>{p}% ({dollars(Math.round(tip.base_cents * p / 100), true)})</span></label>)}
        <label className="cursor-pointer"><input type="radio" name="pct" value="" defaultChecked className="peer sr-only" /><span className={`${btn} inline-block peer-checked:bg-[#0A0A0A] peer-checked:text-white`}>My own amount</span></label></fieldset>
      <label className="text-sm max-w-xs">Your own amount ($)<input name="amount" type="number" inputMode="decimal" min="1" step="0.01" className={field} /></label>
      <label className="text-sm">A note for the team (optional)<input name="note" maxLength={300} className={field} /></label>
      <div><button className={gold}>Leave the tip</button></div></form></section>);
}
