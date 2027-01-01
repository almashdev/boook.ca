// What each stay status means to the guest, in plain words.
export const STATUS_WORDS: Record<string, string> = { requested: 'We are checking your dates', needs_info: 'We asked you a question', offered: 'Offer ready: sign and pay', accepted: 'Signed: payment is next', confirmed: 'Confirmed',
  checked_in: 'You are checked in', checked_out: 'Checked out', completed: 'Finished', declined: 'Dates not available', cancelled: 'Cancelled' };

/** A request whose first day has gone by without a payment: nothing is owed and nothing is left to sign. */
export const datesPassed = (r: { status: string; check_in: string }, today: string): boolean => ['requested', 'needs_info', 'offered', 'accepted'].includes(r.status) && r.check_in.slice(0, 10) < today;
export const PASSED = { title: 'These dates have passed', signed: 'You owe nothing for them. Reply to our email and we find you another place or other dates.', open: 'Nothing was charged. Pick other dates, or reply to our email and we find a place for you.' };
/** Until the offer the figure is the nights alone; from the offer on it is the total with the taxes in it. */
export const estimateWords = (status: string, money: string): [string, string] => (['requested', 'needs_info', 'declined'].includes(status) ? ['Estimate', `${money} before taxes and fees`] : ['Total', money]);
