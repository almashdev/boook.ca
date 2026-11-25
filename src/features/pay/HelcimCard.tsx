'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { payWithHelcim } from '@almash/kit/payments/helcim-browser';
import { settleCard } from '@/server/actions/pay';

// The card form (owner rule 2026-11-24: cards run on Helcim only), ported from EJAR: Helcim's card window (HelcimPay.js,
// opened when the guest presses Pay). Card numbers never reach this site. After the card is confirmed the server reads
// the payment from Helcim again and confirms the stay (or the tip), then the guest goes back.
export function HelcimCard({ checkoutToken, paymentId, total, back }: { checkoutToken: string; paymentId: string; total: string; back: string }) {
  const router = useRouter();
  const session = useRef(checkoutToken);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  async function pay() {
    setBusy(true); setMsg('');
    const r = await payWithHelcim(session.current).catch(() => ({ ok: false, error: 'The card window did not load. Check your connection and try again.', token: session.current }));
    session.current = r.token;
    if (!r.ok) { setBusy(false); setMsg(r.error ?? 'The card was not accepted. Try another card.'); return; }
    const done = await settleCard(paymentId);
    setBusy(false);
    if (done.ok) router.push(back); else setMsg(done.message ?? 'The payment could not be confirmed.');
  }
  return (
    <div className="grid gap-3" translate="no" data-testid="helcim-card">
      <p className="text-sm text-gray-700">Your card details open in our card processor&apos;s secure window when you press the button. We never see your card number.</p>
      <p role="alert" className="border-l-4 border-red-600 bg-white p-3 text-sm" hidden={!msg}>{msg}</p>
      <button type="button" disabled={busy} aria-busy={busy} title={busy ? 'Waiting for the card window' : undefined} onClick={() => void pay()}
        className="py-3 bg-[#0A0A0A] text-white font-medium transition-opacity duration-200 disabled:opacity-60">{busy ? 'Paying' : `Pay ${total}`}</button>
    </div>
  );
}
