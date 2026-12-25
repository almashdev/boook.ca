'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { payWithAirwallex } from '@almash/kit/payments/airwallex-browser';
import { FORM_FRESH_MS, formAnswer, OLD_PAGE, unconfirmed, type FormAnswer } from '@/lib/card-form';
import { cardFormTrouble, settleCard } from '@/server/actions/pay';

// The card form: Airwallex's Drop-in (card, Apple Pay, Google Pay) in a dialog that opens when the guest presses Pay.
// Card numbers never reach this site. After the card is confirmed the server reads the payment from Airwallex again
// and confirms the stay (or the tip), then the guest goes back. When the form itself is the problem, the one button loads
// the page again: the server then gives a new form, or says that the payment is done or being checked.
export function AirwallexCard({ checkoutToken, paymentId, total, back }: { checkoutToken: string; paymentId: string; total: string; back: string }) {
  const router = useRouter();
  const since = useRef(0);
  const [busy, setBusy] = useState(false), [trouble, setTrouble] = useState<FormAnswer | null>(null);
  useEffect(() => { since.current = Date.now(); }, [checkoutToken]);
  async function pay(): Promise<FormAnswer | null> {
    if (Date.now() - since.current > FORM_FRESH_MS) return OLD_PAGE;
    const r = await payWithAirwallex(checkoutToken, { brand: 'BOOOK', color: '#0A0A0A', reportPath: '/api/track' }).catch(() => ({ ok: false, error: null }));
    if (!r.ok) return formAnswer(r.error);
    const done = await settleCard(paymentId).catch(() => null);
    if (!done?.ok) return unconfirmed(done?.message);
    router.push(back);
    return null;
  }
  async function press() {
    setBusy(true);
    if (trouble?.again) { location.reload(); return; }
    setTrouble(null);
    const t = await pay();
    setBusy(false); setTrouble(t);
    if (t?.tell) void cardFormTrouble(paymentId).catch(() => undefined);
  }
  return (
    <div className="grid gap-3" translate="no" data-testid="airwallex-card">
      <p className="text-sm text-gray-700">Your card details open in our payment provider&apos;s secure window when you press the button. We never see your card number.</p>
      <p role="alert" className="border-l-4 border-red-600 bg-white p-3 text-sm" hidden={!trouble}>{trouble?.message}</p>
      <button type="button" disabled={busy} aria-busy={busy} title={busy ? 'Waiting for the payment window' : undefined} onClick={() => void press()}
        className="py-3 bg-[#0A0A0A] text-white font-medium transition-opacity duration-200 disabled:opacity-60">{busy ? (trouble?.again ? 'Loading' : 'Paying') : trouble?.again ?? `Pay ${total}`}</button>
    </div>
  );
}
