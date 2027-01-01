'use client';

import { useRef, useState, useTransition } from 'react';
import { offerPreview, offerSend } from '@/server/actions/staff';
import { btn, btn2, input } from './styles';

// The offer, with a look at the exact email before it goes out. Preview runs the same checks and prices as Send, and saves nothing.
export function OfferForm({ id, back }: { id: string; back: string }) {
  const form = useRef<HTMLFormElement>(null), [busy, start] = useTransition(), [look, setLook] = useState<Awaited<ReturnType<typeof offerPreview>> | null>(null);
  const preview = () => { if (form.current?.reportValidity()) { const f = new FormData(form.current); start(async () => setLook(await offerPreview(f).catch(() => ({ error: 'The preview could not be made. Please try again.' })))); } };
  return (
    <form ref={form} action={offerSend} onInput={() => setLook(null)} className="grid md:grid-cols-4 gap-3 max-w-3xl items-end"><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} />
      <label className="text-sm">Discount (dollars)<input name="discount" type="number" inputMode="decimal" min="0" step="0.01" className={input} /></label>
      <label className="text-sm">Discount reason<input name="discount_label" maxLength={60} className={input} /></label>
      <label className="text-sm">Prize or rewards code<input name="code" placeholder="BOOOK-XXXXXX, RW-XXXXXX or a holiday code" className={input} /></label>
      <label className="text-sm">Open for (hours)<input name="hours" type="number" inputMode="numeric" min="1" max="720" placeholder="48" className={input} /></label>
      <label className="text-sm md:col-span-4">Message to the guest (optional)<textarea name="message" data-guide="offer-message" rows={2} maxLength={4000} className={input} /></label>
      {look && <div className="md:col-span-4" aria-live="polite" data-testid="offer-preview">{'error' in look ? <p role="alert" className="border-l-4 border-red-600 p-2 text-sm">{look.error}</p> : <>
        <p className="text-sm mb-2">The guest gets this email. Nothing is sent yet. <strong className="block">{look.subject}</strong></p>
        <iframe title="The offer email" sandbox="" srcDoc={look.html} className="w-full h-[28rem] border border-gray-300 bg-white" /></>}</div>}
      <div className="md:col-span-4 flex flex-wrap gap-2"><button type="button" onClick={preview} disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className={btn2} data-guide="offer-preview">{busy ? 'One moment' : 'Preview'}</button><button className={btn} data-guide="offer-send">Send the offer</button></div></form>
  );
}
