'use client';
import { useRouter } from 'next/navigation';
import { useAirwallexCard } from '@almash/kit/payments/airwallex-card';
import { cardFormTrouble, settleCard } from '@/server/actions/pay';

// The card form: Airwallex's Drop-in (card, Apple Pay, Google Pay) in a dialog that opens when the guest presses Pay.
// Card numbers never reach this site. After the card is confirmed the server reads the payment from Airwallex again
// and confirms the stay (or the tip), then the guest goes back. When the form itself is the problem (an old page, a script
// that did not load, a window that stays empty), the kit's one button loads the page again: the server then gives a new
// form, or says that the payment is done or being checked. `checkoutToken` is always the one of this drawing of the page.
export function AirwallexCard({ checkoutToken, paymentId, total, back, hold = false }: { checkoutToken: string; paymentId: string; total: string; back: string; hold?: boolean }) {
  const router = useRouter();
  const card = useAirwallexCard({ token: checkoutToken, pay: `${hold ? 'Hold' : 'Pay'} ${total}`, settle: () => settleCard(paymentId), onPaid: () => router.push(back),
    look: { brand: 'BOOOK', color: '#0A0A0A', reportPath: '/api/track', onTrouble: (what) => cardFormTrouble(paymentId, what) } });
  return (
    <div className="grid gap-3" translate="no" data-testid="airwallex-card">
      <p className="text-sm text-gray-700">Your card details open in our payment provider&apos;s secure window when you press the button. We never see your card number.</p>
      <p role="alert" className="border-l-4 border-red-600 bg-white p-3 text-sm" hidden={!card.message}>{card.message}</p>
      <button type="button" disabled={card.busy} aria-busy={card.busy} title={card.busy ? 'Waiting for the payment window' : undefined} onClick={card.press}
        className="py-3 bg-[#0A0A0A] text-white font-medium transition-opacity duration-200 disabled:opacity-60">{card.label}</button>
    </div>
  );
}
