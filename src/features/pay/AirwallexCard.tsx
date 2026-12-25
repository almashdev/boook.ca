'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { payWithAirwallex } from '@almash/kit/payments/airwallex-browser';
import { settleCard } from '@/server/actions/pay';

// The card form: Airwallex's Drop-in (card, Apple Pay, Google Pay) in a dialog that opens when the guest presses Pay.
// Card numbers never reach this site. After the card is confirmed the server reads the payment from Airwallex again
// and confirms the stay (or the tip), then the guest goes back.
export function AirwallexCard({ checkoutToken, paymentId, total, back }: { checkoutToken: string; paymentId: string; total: string; back: string }) {
  const router = useRouter();
  const session = useRef(checkoutToken);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  async function pay() {
    setBusy(true); setMsg('');
    const r = await payWithAirwallex(session.current, { brand: 'BOOOK', color: '#0A0A0A', reportPath: '/api/track' }).catch(() => ({ ok: false, error: 'The payment window did not load. Check your connection and try again.' }));
    if (!r.ok) { setBusy(false); setMsg(r.error ?? 'The card was not accepted. Try another card.'); return; }
    const done = await settleCard(paymentId);
    setBusy(false);
    if (done.ok) router.push(back); else setMsg(done.message ?? 'The payment could not be confirmed.');
  }
  return (
    <div className="grid gap-3" translate="no" data-testid="airwallex-card">
      <p className="text-sm text-gray-700">Your card details open in our payment provider&apos;s secure window when you press the button. We never see your card number.</p>
      <p role="alert" className="border-l-4 border-red-600 bg-white p-3 text-sm" hidden={!msg}>{msg}</p>
      <button type="button" disabled={busy} aria-busy={busy} title={busy ? 'Waiting for the payment window' : undefined} onClick={() => void pay()}
        className="py-3 bg-[#0A0A0A] text-white font-medium transition-opacity duration-200 disabled:opacity-60">{busy ? 'Paying' : `Pay ${total}`}</button>
    </div>
  );
}
