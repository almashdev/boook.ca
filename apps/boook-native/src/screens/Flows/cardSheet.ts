import type { CardPay } from '../../api-flows';

export type SheetResult = { status: 'success' | 'inProgress' | 'cancelled' } | { status: 'error'; message: string };

/** The session the native sheet takes, from what the server read off the Airwallex payment (amount in dollars, as the SDK wants). */
export function sessionFor(p: CardPay & { sheet: NonNullable<CardPay['sheet']> }) {
  const s = p.sheet;
  // the card is kept for the damage deposit hold, as on the site: a merchant-initiated consent made while paying
  const keep = s.save && !!s.customer;
  return {
    type: keep ? ('RecurringWithIntent' as const) : ('OneOff' as const), ...(s.customer ? { customerId: s.customer } : {}), paymentIntentId: s.intent, currency: s.currency, countryCode: 'CA',
    amount: p.amount_cents / 100, clientSecret: s.secret, isBillingRequired: false, autoCapture: s.mode === 'auto', paymentMethods: ['card'],
    ...(keep ? { nextTriggeredBy: 'merchant' as const, merchantTriggerReason: 'unscheduled' as const } : {})
  };
}

/** Opens Airwallex's own native payment sheet. Card numbers never reach BOOOK or this app's code. */
export async function payWithSheet(p: CardPay & { sheet: NonNullable<CardPay['sheet']> }): Promise<SheetResult> {
  try {
    const awx = await import('airwallex-payment-react-native');
    await awx.initialize(p.sheet.env === 'demo' ? 'demo' : 'production', false);
    return await awx.presentEntirePaymentFlow(sessionFor(p));
  } catch (e) {
    return { status: 'error', message: e instanceof Error && e.message ? e.message : 'The payment window did not open. Check your connection and try again.' };
  }
}
