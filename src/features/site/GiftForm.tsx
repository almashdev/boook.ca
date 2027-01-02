'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { DateField } from '@almash/kit/ui/date-field';
import { sendForm } from './SiteContext';
import { GIFT } from '@/lib/invoice';

// The order of a gift card. A refusal stands beside the button and what was typed stays; then the page to pay opens.
const field = 'block w-full border border-gray-300 p-3 mt-1 text-base bg-white text-foreground';
export function GiftForm({ amount, min, max, today }: { amount: string; min: number; max: number; today: string }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), router = useRouter();
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? '');
    setBusy(true); setError('');
    const r = await sendForm({ form: "gift_order", name: v('name'), email: v('email'), message: v('message'), detail: { amount: v('amount'), to_name: v('to_name'), to_email: v('to_email'), send_on: v('send_on') } });
    if (r.ok) router.push(`${String(r.data.go)}?ordered=1`); else { setError(r.error); setBusy(false); }
  }
  return (
    <form onSubmit={send} className="grid sm:grid-cols-2 gap-4 text-sm" data-testid="gift-order">
      <label className="sm:col-span-2">{amount}<input name="amount" type="number" inputMode="decimal" required min={min} max={max} step="0.01" className={field} /></label>
      <label>Your name<input name="name" required minLength={2} maxLength={120} autoComplete="name" className={field} /></label>
      <label>Your email<input name="email" type="email" required maxLength={200} autoComplete="email" className={field} /></label>
      <label>Who it is for (optional)<input name="to_name" maxLength={120} className={field} /></label>
      <label>Their email (empty: we send the code to you)<input name="to_email" type="email" maxLength={200} className={field} /></label>
      <label className="sm:col-span-2">A message on the card (optional)<textarea name="message" maxLength={300} rows={3} className={field} /></label>
      <label>Send it on (empty: when your payment is in)<DateField name="send_on" min={today} className={field} /></label>
      <div className="sm:col-span-2 grid gap-3">
        {error && <p role="alert" className="border-l-4 border-red-600 bg-white p-3 text-foreground">{error}</p>}
        <button disabled={busy} className="py-3 min-h-11 bg-[#0A0A0A] text-white font-medium disabled:opacity-60">{busy ? 'One moment' : GIFT.button}</button>
      </div>
    </form>
  );
}
