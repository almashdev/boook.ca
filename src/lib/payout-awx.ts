// What the payout pages (site and phone app) say about a payout that Airwallex may hold (0122).
export interface AwxPayout { tried?: boolean; waiting?: boolean; stopped?: boolean; awx_ref?: string | null }

/** One plain line for the row, or '' when Airwallex has nothing to do with it. */
export function payoutAwxLine(y: AwxPayout): string {
  if (y.stopped) return 'Not approved in Airwallex. Approve the transfer there, or cancel it there and an Admin takes it off Airwallex here.';
  if (y.tried) return `Airwallex may already hold this payout, so it is not paid by hand. ${y.waiting ? 'The site looks the last try up and tries again within the hour.' : 'Send it again and approve it: the first try is looked up before anything is sent.'}`;
  return y.waiting ? 'Approved: goes out through Airwallex. To pay it by hand, hold it first.' : '';
}
/** The words of the tick box an Admin ticks after a look in Airwallex. */
export const payoutAwxCheck = (y: AwxPayout): string => (y.stopped ? `I looked in Airwallex: transfer ${y.awx_ref ?? ''} is cancelled` : `I looked in Airwallex: no transfer has the request id ${y.awx_ref ?? ''}. If one does, taking it off here pays the person twice`);
