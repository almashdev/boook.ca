import { GIFT, invoiceLead, invoiceRows, invoiceTitle, SAID, type GiftTerms, type InvoiceView } from '../../lib/invoice.ts';
import { acts, card, f, form, kv, text, type Block, type Doc } from './staff/doc.ts';

// An invoice and the order of a gift card as the app draws them (0280): the same words as the site's pages. Pure.
export function invoiceDoc(token: string, v: InvoiceView & { steps: string[] | null; help: string }): Doc {
  const blocks: Array<Block | null> = [card('What it is for', kv(invoiceRows(v)), v.note ? text(v.note) : null),
    v.open_cents > 0 ? card('Pay by Interac e-Transfer', ...(v.steps ? [...v.steps.map((x, i) => text(`${i + 1}. ${x}`)), v.said_at ? text(SAID) : acts({ do: 'money:said', label: 'I sent the e-Transfer', p: { token } })] : [text(`Write to ${v.help} with ${v.number} and we will send you a way to pay.`)])) : null,
    text(`Is something not right? Write to ${v.help}.`, true)];
  return { path: `/invoice/${token}`, title: invoiceTitle(v), lead: invoiceLead(v), blocks: blocks.filter(Boolean) as Block[] };
}
export function giftDoc(t: GiftTerms): Doc {
  return { path: '/gift-cards', title: GIFT.title, lead: GIFT.lead, blocks: [card('How it works', { t: 'steps', items: GIFT.steps }),
    card('Order a gift card', form([f('need_amount', GIFT.amount(t), 'number', { required: true, min: t.min_cents / 100, max: t.max_cents / 100 }), f('name', 'Your name', 'text', { required: true, min: 2, max: 120 }), f('email', 'Your email', 'email', { required: true, max: 200 }),
      f('need_to_name', 'Who it is for (optional)', 'text', { max: 120 }), f('need_to_email', 'Their email (empty: we send the code to you)', 'email', { max: 200 }), f('message', 'A message on the card (optional)', 'long', { max: 300 }), f('need_send_on', 'Send it on (empty: when your payment is in)', 'date')], { do: 'form:gift_order', label: GIFT.button }))] };
}
