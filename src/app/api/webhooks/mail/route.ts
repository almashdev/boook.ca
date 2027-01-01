import { takeMail } from '@almash/kit/mail-in';
import { rpc } from '@/lib/db/repo';
import { env } from '@/server/env';
import { settings } from '@/server/public';

// An email to one of our desks (REQ-142). Cloudflare hands each one to our mail worker, which signs it with MAIL_IN_SECRET and sends it here;
// an Interac notice about an e-Transfer to our payment address goes to app.bank_receipt_take instead (0261). Anything unsigned is refused, and without the secret the door is shut. A customer's email becomes a lead (app.inbound_mail_take), which code,
// the website's AI, an agent and then a person answer. A failure answers 500, so the worker sends it again.
export const dynamic = 'force-dynamic';
const DESKS = ['hello', 'support', 'billing', 'privacy'].map((d) => `${d}@boook.ca`);
const CUSTOMER = /\b(book(ing)?|stay(ing)?|rent(al|ing)?|check[- ]?(in|out)|guests?|nights?|cottage|condo|villa|yacht|my (place|property)|BK-?\d+)\b/i;
export const POST = async (req: Request): Promise<Response> => takeMail(req, { secret: env('MAIL_IN_SECRET') ?? '', ours: DESKS, customer: CUSTOMER, file: (p) => rpc('inbound_mail_take', { p }),
  payTo: [(await settings()).etransfer_email].filter(Boolean), receipt: (p) => rpc('bank_receipt_take', { p }) });
