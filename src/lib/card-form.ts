// What the card button says when the card form itself is the problem (REQ-112): an old page, a form that did not load, or a
// payment not confirmed yet. Each has one answer: load the page again. Pure, so it is tested without a browser.

/** A page is given a form that still works for at least 10 minutes. A page open for longer is loaded again before it pays,
 *  because an old form opens as an empty window. */
export const FORM_FRESH_MS = 10 * 60_000;

export interface FormAnswer {
  message: string;
  /** The button's words when loading the page again is the answer; null: the guest can press Pay again. */
  again: string | null;
  /** Staff are told: the form did not load for this guest. */
  tell: boolean;
}
const NOT_LOADED: FormAnswer = { message: 'The card form did not load. Nothing was charged. Check your connection, then load it again.', again: 'Load the card form again', tell: true };
export const OLD_PAGE: FormAnswer = { message: 'This page was open for a while. Nothing was charged. Load the card form again to pay.', again: 'Load the card form again', tell: false };

/** The kit's error (null: its script did not load) as what the guest sees. */
export function formAnswer(error: string | null | undefined): FormAnswer {
  if (error === null || /form did not load/i.test(error ?? '')) return NOT_LOADED;
  if (/timed out|out of date/i.test(error ?? '')) return OLD_PAGE;
  // the card may be charged: the page is read again and says so, the form is not used a second time
  if (/could not confirm|reload the page/i.test(error ?? '')) return unconfirmed();
  return { message: error || 'The card was not accepted. Try another card.', again: null, tell: false };
}
export const unconfirmed = (message?: string): FormAnswer => ({ message: message || 'We could not confirm the payment yet. Load this page again in a moment: you are never charged twice.', again: 'Load this page again', tell: false });
