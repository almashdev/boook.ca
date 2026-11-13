// What each stay status means to the guest, in plain words.
export const STATUS_WORDS: Record<string, string> = { requested: 'We are checking your dates', needs_info: 'We asked you a question', offered: 'Offer ready: sign and pay', accepted: 'Signed: payment is next', confirmed: 'Confirmed',
  checked_in: 'You are checked in', checked_out: 'Checked out', completed: 'Finished', declined: 'Dates not available', cancelled: 'Cancelled' };
