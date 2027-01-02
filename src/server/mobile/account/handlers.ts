import type { Ctx, Handler } from '../kit.ts';
import { pictured, type Thumbs } from '../thumbs.ts';
import { photoOp, unusedFiles, type PhotoOp } from '../../../lib/photo-edit.ts';
import { MOBILE_API_VERSION } from '../../../features/mobile/contract.ts';
import { normalisePhone } from '@almash/kit/track';
import type { OwedRow } from '@almash/kit/payments/owed';
import { arrivalList, askTimes, askWords, stayFacts, stayNext, staySteps } from '../../../lib/stay-steps.ts';
import { LAST_PART } from '../../../lib/pay-plan.ts';
import { dayClock } from '../../../lib/clock.ts';
import { torontoToday } from '../../../lib/toronto-day.ts';
import { lastTwelve, rates, type PerfMonth } from '../../../lib/performance.ts';
import { BIRTHDAY, CHARGE, INVESTOR_TOKEN, investorBearer, investorLinkToken, accountDigits, PARTNER_KEY, Problem, STAY, str, text, UUID } from './pure.ts';

// The account slice's handlers, built from their dependencies so each one runs under node --test with a fake database.
// The person always comes from the bearer session (guest routes) or from the investor's own session (investor routes);
// a customer id in a body is never read. The partner id and key are the partner page's credential, as on the site.
export interface Saved { key: string; content_type: string; bytes: number }
export interface Deps {
  rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T>;
  upload(file: File, prefix: string, allowPdf: boolean, customerId: string): Promise<Saved>;
  removeFiles(keys: string[]): Promise<void>;
  encryptDigits(digits: string): Promise<string>;
  last4(digits: string): string;
  normalisePhone(raw: string): string | null;
  tip(session: string, t: { number: string; pct: number | null; amount: string; note: string }): Promise<{ url: string }>;
  owed(session: string, number: string | null): Promise<OwedRow[]>;
  payOwed(session: string, key: string): Promise<string>;
  hold(session: string, number: string, how: 'same' | 'other'): Promise<{ done: true } | { refused: true } | { url: string }>;
  chargeKit(session: string, charge: string): Promise<{ name: string; b64: string } | null>;
  evidence(session: string, id: string): Promise<{ content_type: string; b64: string } | null>;
  photo(session: string, id: string): Promise<{ content_type: string; b64: string } | null>;
  /** A file an owner sent for a check, only theirs. */
  ownerFile(session: string, id: string): Promise<{ content_type: string; b64: string } | null>;
  /** The guest's receipt or signed agreement, one statement or a year of an owner: PDFs (or a CSV) made on the server. */
  paper: {
    stay(stay: unknown, kind: 'receipt' | 'agreement', who: { name: string | null; email: string }, balance: number): Promise<{ name: string; b64: string } | null>;
    statement(s: unknown): Promise<{ name: string; b64: string }>;
    year(y: unknown, csv: boolean): Promise<{ name: string; content_type: string; b64: string }>;
  };
  /** One edit of an owner's photo; answers the reason when it is refused. */
  photoEdit(session: string, listingId: string, photoId: string, op: PhotoOp): Promise<string | null>;
  payoutSetup(who: { party_id: string; email: string; account_id: string | null }, back: string): Promise<string>;
  payoutRefresh(who: { party_id: string; account_id: string | null }): Promise<void>;
  qr(text: string): string[];
  qrAddress(slug: string): string;
  ipKey(req: Request): Promise<string>;
  investor: {
    start(email: string): Promise<void>;
    use(token: string): Promise<string | null>;
    me(session: string): Promise<unknown | null>;
    library(session: string): Promise<unknown>;
    feed(): unknown;
    read(session: string): Promise<void>;
    file(session: string, item: string): Promise<{ kind: 'pdf' | 'link'; url: string; title: string } | null>;
    end(session: string): Promise<void>;
  };
  foldEmail(v: unknown): string;
  /** The public photo of each live place, for the rows of a list. */
  thumbs(): Promise<Thumbs>;
  emailChange(session: string, email: string): Promise<void>;
}

type StayRow = Parameters<typeof stayFacts>[0] & { checkin_opens_at: string };
type PlanRow = Omit<NonNullable<Parameters<typeof stayFacts>[3]>, 'asks'> & { has_phone: boolean; has_second_contact: boolean; asks: Array<{ ends_at: string | null; status: string; kind: string; want_date: string | null; want_time: string | null; auto?: boolean; pay_by?: string | null; pay_hours?: number; last_part?: boolean }> };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const H = { 'cache-control': 'no-store', 'x-boook-mobile-api': String(MOBILE_API_VERSION) };
const ok = (data: unknown) => Response.json({ ok: true, data }, { headers: H });
type Code = 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app';
const no = (code: Code, error: string, status: number) => Response.json({ ok: false, code, error }, { status, headers: H });
const MAX_JSON = 16 * 1024, MAX_FORM = 80 * 1024 * 1024;
async function json(req: Request): Promise<Record<string, unknown>> {
  const t = await req.text();
  if (t.length > MAX_JSON) throw new RangeError('too big');
  const v: unknown = t ? JSON.parse(t) : {};
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
async function form(req: Request): Promise<FormData> {
  if (Number(req.headers.get('content-length') ?? '0') > MAX_FORM) throw new RangeError('too big');
  const f = await req.formData().catch(() => null);
  if (!f) throw new SyntaxError('form');
  return f;
}
const field = (f: FormData, k: string, max = 2000) => { const v = f.get(k); return typeof v === 'string' ? v.trim().slice(0, max) : ''; };
const files = (f: FormData, k: string, n: number) => (f.getAll(k) as unknown[]).filter((p): p is File => typeof p === 'object' && p !== null && 'arrayBuffer' in p && (p as File).size > 0).slice(0, n);
const S = (c: Ctx) => ({ p_session: c.session! });
const stay = (c: Ctx) => (c.id && STAY.test(c.id) ? c.id : null);
const BAD_STAY = () => no('not_found', 'This stay is not yours or no longer exists.', 404);
const BAD_ID = () => no('not_found', 'We could not find that.', 404);

export function buildHandlers(d: Deps): Record<string, Handler> {
  const say = (e: unknown) => (e instanceof Problem ? no('refused', e.message, 422) : null);
  /** Runs a database action for the signed-in person and answers {}. A Problem (upload) is a refusal in plain words. */
  const act = (fn: string, args: (c: Ctx, b: Record<string, unknown>) => Record<string, unknown> | Response, then?: (r: unknown) => unknown): Handler => async (c) => {
    const b = await json(c.req); const a = args(c, b);
    if (a instanceof Response) return a;
    const r = await d.rpc(fn, a);
    return ok(then ? then(r) : {});
  };
  const read = (fn: string, args: (c: Ctx) => Record<string, unknown> | Response): Handler => async (c) => { const a = args(c); if (a instanceof Response) return a; return ok(await d.rpc(fn, a)); };
  /** Saves uploads, records each, deletes the files if the database refuses. */
  async function saveAll(c: Ctx, list: File[], prefix: string, allowPdf: boolean): Promise<Saved[]> {
    const saved: Saved[] = [];
    try { for (const f of list) saved.push(await d.upload(f, prefix, allowPdf, c.me!.id)); }
    catch (e) { await d.removeFiles(saved.map((s) => s.key)); throw e; }
    return saved;
  }
  const withFiles = (build: (c: Ctx, f: FormData) => { prefix: string; list: File[]; allowPdf: boolean; none?: string; record: (saved: Saved[]) => Promise<unknown> } | Response): Handler => async (c) => {
    const f = await form(c.req); const o = build(c, f);
    if (o instanceof Response) return o;
    if (o.none && o.list.length === 0) return no('bad_request', o.none, 400);
    let saved: Saved[] = [];
    try { saved = await saveAll(c, o.list, o.prefix, o.allowPdf); return ok(await o.record(saved) ?? {}); }
    catch (e) { await d.removeFiles(saved.map((s) => s.key)); const r = say(e); if (r) return r; throw e; }
  };
  const listing = (c: Ctx) => (c.id && UUID.test(c.id) ? c.id : null);
  const owned = (fn: string, args: (c: Ctx, b: Record<string, unknown>, id: string) => Record<string, unknown>, then?: (r: unknown) => unknown): Handler => async (c) => {
    const id = listing(c); if (!id) return BAD_ID();
    const r = await d.rpc(fn, { ...S(c), p: args(c, await json(c.req), id) });
    return ok(then ? then(r) : {});
  };

  return {
    // ---------------------------------------------------------------- guest account
    'POST /account/fix': act('account_fix', (c, b) => {
      const fix = str(b, 'fix', 30);
      return /^[a-z_]{2,30}$/.test(fix) ? { ...S(c), p: { fix, value: str(b, 'value', 300) } } : no('bad_request', 'What would you like to change?', 400);
    }),
    'GET /account/email': async (c) => ok((await d.rpc('account_email_state', S(c))) ?? { email: null }),
    'POST /account/email': async (c) => { await d.emailChange(c.session!, d.foldEmail((await json(c.req)).email)); return ok({}); },
    'POST /account/devices/end': async (c) => ok(await d.rpc('account_end_others', { ...S(c), p_device: str(await json(c.req), 'device', 64) || null })),
    'POST /account/delete': async (c) => {
      if (str(await json(c.req), 'confirm', 20).toLowerCase() !== 'delete') return no('bad_request', 'Type the word delete to confirm.', 400);
      await d.rpc('account_delete', S(c)); return ok({});
    },
    'GET /account/export': async (c) => {
      const [stays, notices, rewards, notifications] = await Promise.all([d.rpc('account_stays', S(c)), d.rpc('account_notices', S(c)), d.rpc('account_rewards', S(c)).catch(() => null), d.rpc('account_notify_prefs', S(c)).catch(() => null)]);
      return ok({ exported_at: new Date().toISOString(), person: { name: c.me!.name, email: c.me!.email, phone: c.me!.phone }, stays, notices, rewards, notifications });
    },
    'GET /account/rewards': read('account_rewards', (c) => S(c)),
    'POST /rewards/redeem': act('account_rewards_redeem', (c, b) => ({ ...S(c), p_points: Math.floor(Number(b.points)) || 0 }), (r) => r),
    'POST /rewards/cancel': act('account_rewards_cancel', (c, b) => ({ ...S(c), p_code: str(b, 'code', 40) })),
    'POST /rewards/birthday': act('account_birthday', (c, b) => (BIRTHDAY.test(str(b, 'birthday', 10)) ? { ...S(c), p_day: str(b, 'birthday', 10) } : no('bad_request', 'Pick your date of birth.', 400))),

    // ---------------------------------------------------------------- still to pay
    'GET /owed': async (c) => ok(await d.owed(c.session!, null)),
    'POST /owed/pay': async (c) => {
      const key = str(await json(c.req), 'key', 60);
      if (!/^(stay:BK-\d{4,9}|claim:[0-9a-f-]{36})$/.test(key)) return BAD_ID();
      try { return ok({ url: await d.payOwed(c.session!, key) }); }
      catch (e) { if (e instanceof Error && e.message === 'provider') return no('refused', 'The payment page could not open. Please try again in a moment.', 422); throw e; }
    },

    // ---------------------------------------------------------------- one stay
    'GET /stays/:id/more': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      const me = { ...S(c), p_number: n };
      const [owed, s, ops, more, plan] = await Promise.all([d.owed(c.session!, n), d.rpc<StayRow | null>('account_stay', me).catch(() => null), d.rpc<Parameters<typeof stayFacts>[1]>('account_stay_ops', me).catch(() => null), d.rpc<Parameters<typeof stayFacts>[2]>('account_stay_more', me).catch(() => null), d.rpc<PlanRow | null>('account_stay_plan', me).catch(() => null)]);
      if (!s) return BAD_STAY();
      const checkin = ['confirmed', 'checked_in'].includes(s.status) ? await d.rpc('account_checkin', me).catch(() => null) : null;
      const f = plan ? stayFacts(s, ops, more, plan, dayClock(s.checkin_opens_at), torontoToday()) : null;   // the same steps as the site, worked out once
      return ok({ owed, more, checkin, plan: plan && { ...plan, asks: plan.asks.map((a) => ({ ...a, what: askWords(a), until: a.ends_at ? dayClock(a.ends_at) : null,
        unpaid: a.pay_by ? `Added to your stay. Pay by ${dayClock(a.pay_by)}, or the nights come off again.` : a.last_part ? (a.status === 'accepted' ? LAST_PART.added : LAST_PART.ask) : a.status === 'approved' && a.auto ? `If the nights are not paid within ${a.pay_hours ?? 24} hours, or before your check-out time if that is sooner, they come off again and you owe nothing for them.` : null })), ...askTimes(plan) }, steps: f ? staySteps(f) : [], next: f ? stayNext(f) : null, ready: f && plan ? arrivalList(f, plan) : [] });
    },
    'POST /stays/:id/extend-quote': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      const out = str(await json(c.req), 'check_out', 10);
      return DATE.test(out) ? ok(await d.rpc('account_extend_quote', { ...S(c), p_number: n, p_out: out })) : no('bad_request', 'Pick your new check-out day.', 400);
    },
    'POST /stays/:id/ask': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      const b = await json(c.req);
      return ok(await d.rpc('account_ask', { ...S(c), p_number: n, p: { kind: str(b, 'kind', 20), check_out: str(b, 'check_out', 10), time: str(b, 'time', 5), note: str(b, 'note', 500) } }));
    },
    'POST /stays/:id/ask-withdraw': async (c) => {
      const n = stay(c), id = str(await json(c.req), 'id', 40); if (!n) return BAD_STAY(); if (!UUID.test(id)) return BAD_ID();
      await d.rpc('account_ask_withdraw', { ...S(c), p_number: n, p_id: id }); return ok({});
    },
    'POST /stays/:id/ask-accept': async (c) => {
      const n = stay(c), id = str(await json(c.req), 'id', 40); if (!n) return BAD_STAY(); if (!UUID.test(id)) return BAD_ID();
      return ok(await d.rpc('account_ask_accept', { ...S(c), p_number: n, p_id: id }));   // the app opens the offer to pay
    },
    'GET /stays/:id/house-guide': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      const g = await d.rpc('account_house_guide', { ...S(c), p: { number: n } });
      return g ? ok(g) : no('not_found', 'The house guide opens with your check-in details.', 404);
    },
    'GET /stays/:id/receipt': (c) => paper(c, 'receipt'),
    'GET /stays/:id/agreement': (c) => paper(c, 'agreement'),
    'POST /stays/:id/contact': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      const b = await json(c.req), raw = str(b, 'phone', 40), phone = raw ? d.normalisePhone(raw) : null;
      if (raw && !phone) return no('bad_request', 'That phone number does not look right. Please check it.', 400);
      await d.rpc('account_contact_set', { ...S(c), p_number: n, p: { name: str(b, 'name', 120), phone } }); return ok({});
    },
    'POST /stays/:id/checkin-pick': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      const b = await json(c.req); await d.rpc('account_checkin_pick', { ...S(c), p_number: n, p_visit: str(b, 'visit', 60), p_at: str(b, 'at', 60) }); return ok({});
    },
    'POST /stays/:id/cancel': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      await d.rpc('account_cancel_ask', { ...S(c), p_number: n, p_reason: str(await json(c.req), 'reason', 300) }); return ok({});
    },
    'POST /stays/:id/self-check': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      const b = await json(c.req); await d.rpc('account_self_check', { ...S(c), p_number: n, p_step: b.step === 'out' ? 'out' : 'in', p_note: str(b, 'note', 200) || null }); return ok({});
    },
    'POST /stays/:id/claim': async (c) => {
      if (!stay(c)) return BAD_STAY();
      const b = await json(c.req), id = str(b, 'id', 40);
      if (!/^[0-9a-f-]{8,40}$/.test(id)) return BAD_ID();
      await d.rpc('account_claim_answer', { ...S(c), p_claim: id, p_accept: b.accept === true, p_text: str(b, 'text', 2000) || null }); return ok({});
    },
    'POST /stays/:id/review': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      const b = await json(c.req);
      return ok(await d.rpc('account_review_submit', { ...S(c), p_number: n, p: { rating: text(b, 'rating'), cleanliness: text(b, 'cleanliness'), accuracy: text(b, 'accuracy'), communication: text(b, 'communication'), location: text(b, 'location'), body: str(b, 'body') } }));
    },
    'POST /stays/:id/chat': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      await d.rpc('account_chat_send', { ...S(c), p_number: n, p_body: str(await json(c.req), 'body') }); return ok({});
    },
    'POST /stays/:id/issue': withFiles((c, f) => {
      const n = stay(c); if (!n) return BAD_STAY();
      const category = field(f, 'category', 30);
      return { prefix: `issues/${n}`, list: files(f, 'photos', 6), allowPdf: false,
        record: (saved) => d.rpc('account_issue_add', { ...S(c), p_number: n, p: { category: ['access', 'cleanliness', 'appliance', 'plumbing', 'heating_cooling', 'wifi', 'noise', 'safety', 'damage', 'other'].includes(category) ? category : '', body: field(f, 'body'), urgent: field(f, 'urgent') === 'on', on_arrival: field(f, 'on_arrival') === 'on', files: saved } }) };
    }),
    'POST /stays/:id/guest-id': withFiles((c, f) => {
      const n = stay(c); if (!n) return BAD_STAY();
      return { prefix: `guest-id/${n}`, list: [...files(f, 'front', 1), ...files(f, 'back', 1)], allowPdf: true, none: 'Add a photo of the front of your ID.',
        record: async (saved) => { const r = await d.rpc<{ old_keys: string[] }>('account_id_submit', { ...S(c), p_number: n, p_files: saved }); await d.removeFiles(r.old_keys ?? []); return {}; } };
    }),
    'POST /stays/:id/arrival-photos': withFiles((c, f) => {
      const n = stay(c); if (!n) return BAD_STAY();
      return { prefix: `checkin/${n}`, list: files(f, 'photos', 6), allowPdf: false, none: 'Choose at least one photo.',
        record: async (saved) => { for (const s of saved) await d.rpc('account_checkin_photo', { ...S(c), p: { number: n, ...s } }); return {}; } };
    }),
    'POST /stays/:id/deposit': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      try {
        const r = await d.hold(c.session!, n, str(await json(c.req), 'how', 10) === 'same' ? 'same' : 'other');
        return 'refused' in r ? no('refused', 'The card refused the hold again and nothing was charged. Use another card.', 422) : ok('url' in r ? r : { url: null });
      } catch (e) { if (e instanceof Error && (e.message === 'not-open' || e.message === 'provider')) return no('refused', 'The card page could not open. Nothing was charged. Please try again in a moment, or write to us.', 422); throw e; }
    },
    'POST /stays/:id/tip': async (c) => {
      const n = stay(c); if (!n) return BAD_STAY();
      const b = await json(c.req), pct = text(b, 'pct', 3);
      try { return ok(await d.tip(c.session!, { number: n, pct: /^\d{1,3}$/.test(pct) ? Number(pct) : null, amount: text(b, 'amount', 12), note: str(b, 'note', 300) })); }
      catch (e) { if (e instanceof Error && e.message === 'not-open') return no('refused', 'Card payment is not open yet. Thank you for the thought.', 422); throw e; }
    },
    'POST /charges/upload': withFiles((c, f) => {
      const charge = field(f, 'charge', 20);
      if (!CHARGE.test(charge)) return BAD_ID();
      return { prefix: `charges/${charge}`, list: files(f, 'file', 1), allowPdf: true, none: 'Choose a photo or a document.',
        record: async (saved) => {
          if (!(await d.rpc<string | null>('account_charge_upload_ok', { ...S(c), p_charge: charge }))) throw new Problem('This charge is already decided.');
          return d.rpc('account_charge_answer', { ...S(c), p: { charge, label: field(f, 'label', 200), ...saved[0] } });
        } };
    }),
    'GET /charges/:id/kit': async (c) => {
      if (!c.id || !CHARGE.test(c.id)) return BAD_ID();
      const k = await d.chargeKit(c.session!, c.id);
      return k ? ok(k) : BAD_ID();
    },
    'GET /evidence/:id': async (c) => {
      if (!c.id || !UUID.test(c.id)) return BAD_ID();
      const e = await d.evidence(c.session!, c.id);
      return e ? ok(e) : BAD_ID();
    },

    // ---------------------------------------------------------------- owner portal
    'GET /owner/stays': async (c) => {
      const [stays, t] = await Promise.all([d.rpc<Array<{ listing: string }>>('owner_stays', S(c)), d.thumbs()]);
      return ok(stays.map((s) => pictured(s, t.title[s.listing])));
    },
    'GET /owner/payouts': async (c) => { const [payouts, bank] = await Promise.all([d.rpc('owner_payouts', S(c)), d.rpc('owner_bank', S(c))]); return ok({ ...(payouts as object), bank }); },
    'POST /owner/bank': async (c) => {
      const b = await json(c.req), digits = accountDigits(b.account_no);
      if (!digits) return no('bad_request', 'The account number is 7 to 12 digits.', 400);
      let enc: string;
      try { enc = await d.encryptDigits(digits); } catch { return no('refused', 'Bank details cannot be saved right now. Please try again later.', 422); }
      await d.rpc('owner_bank_save', { ...S(c), p: { account_holder: str(b, 'holder', 120), institution_no: str(b, 'institution_no', 3), transit_no: str(b, 'transit_no', 5), account_no: enc, account_last4: d.last4(digits) } });
      return ok({});
    },
    'POST /owner/payout-setup': async (c) => {
      const who = await d.rpc<{ party_id: string; email: string; account_id: string | null } | null>('payout_who', S(c));
      if (!who) return no('not_found', 'This account has no payouts to set up.', 404);
      try { return ok({ url: await d.payoutSetup(who, '/owner/payouts') }); }
      catch (e) { return no('refused', e instanceof Error && e.message.startsWith('Nothing to set up') ? e.message : 'The payout setup page could not open. Please try again in a moment.', 422); }
    },
    'POST /owner/payout-check': async (c) => { const who = await d.rpc<{ party_id: string; account_id: string | null } | null>('payout_who', S(c)); if (who) await d.payoutRefresh(who); return ok({}); },
    'GET /owner/documents': read('owner_documents', (c) => S(c)),
    'GET /owner/statements': read('owner_statements', (c) => S(c)),
    'GET /owner/statements/:id': async (c) => {
      if (!c.id || !UUID.test(c.id)) return BAD_ID();
      const s = await d.rpc('owner_statement', { ...S(c), p_id: c.id });
      return s ? ok(s) : BAD_ID();
    },
    'GET /owner/statements/:id/pdf': async (c) => {
      if (!c.id || !UUID.test(c.id)) return BAD_ID();
      const s = await d.rpc('owner_statement', { ...S(c), p_id: c.id });
      return s ? ok(await d.paper.statement(s)) : BAD_ID();
    },
    'GET /owner/year/:id': async (c) => {
      if (!/^20\d\d$/.test(c.id ?? '')) return BAD_ID();
      return ok(await d.paper.year(await d.rpc('owner_year', { ...S(c), p_year: Number(c.id) }), c.url.searchParams.get('as') === 'csv'));
    },
    'GET /owner/performance': async (c) => {
      const id = c.url.searchParams.get('property') ?? '';
      const p = await d.rpc<{ today: string; months: PerfMonth[]; next90: { available: number; booked: number; revenue_cents: number } }>('owner_performance', { ...S(c), p: UUID.test(id) ? { listing_id: id } : {} });
      const rows = lastTwelve(p.months, p.today);
      return ok({ ...p, rows, total: rates(rows.flatMap((x) => (x.now ? [x.now] : []))), ahead: rates([p.next90]) });
    },
    'GET /owner/properties/:id/calendar': async (c) => {
      const id = listing(c), month = c.url.searchParams.get('month') ?? ''; if (!id) return BAD_ID();
      return ok(await d.rpc('owner_calendar', { ...S(c), p: { listing_id: id, ...(/^20\d\d-\d\d$/.test(month) ? { month } : {}) } }));
    },
    'GET /owner/properties/:id/house-guide': async (c) => { const id = listing(c); return id ? ok(await d.rpc('owner_house_guide', { ...S(c), p: { listing_id: id } })) : BAD_ID(); },
    'POST /owner/properties/:id/house-guide': owned('owner_house_guide_save', (_c, b, id) => ({ listing_id: id, ...Object.fromEntries(['wifi_name', 'wifi_password', 'parking', 'heating', 'garbage', 'appliances', 'shutoffs', 'nearby'].map((k) => [k, str(b, k, 4000)])) })),
    'GET /owner/updates': read('owner_notices', (c) => S(c)),
    'POST /owner/updates/read': async (c) => { await d.rpc('notices_read', S(c)).catch(() => undefined); return ok({}); },
    'POST /owner/profile': async (c) => {
      const b = await json(c.req), raw = str(b, 'phone', 40), phone = raw ? d.normalisePhone(raw) : '';
      if (raw && !phone) return no('bad_request', 'That phone number does not look right. Please check it.', 400);
      await d.rpc('owner_profile_save', { ...S(c), p: { name: str(b, 'name', 120), phone, company: str(b, 'company', 160) } }); return ok({});
    },
    'GET /owner/files': read('owner_files', (c) => S(c)),
    'POST /owner/files': withFiles((c, f) => ({ prefix: `owner-files/${c.me!.id}`, list: files(f, 'file', 1), allowPdf: true, none: 'Choose a photo or a PDF.',
      record: (saved) => d.rpc('owner_file_add', { ...S(c), p: { kind: field(f, 'kind', 20), listing_id: field(f, 'listing_id', 40), expires_on: field(f, 'expires_on', 10), ...saved[0] } }) })),
    'GET /owner/files/:id': async (c) => { const id = listing(c), x = id ? await d.ownerFile(c.session!, id) : null; return x ? ok(x) : BAD_ID(); },
    'POST /owner/files/:id/remove': owned('owner_file_remove', (_c, _b, id) => ({ id })),
    'GET /owner/addresses': async (c) => ok(await d.rpc('address_search', { p_q: (c.url.searchParams.get('q') ?? '').slice(0, 120) })),
    'GET /owner/cities': async () => ok(await d.rpc('city_options')),
    'POST /owner/properties': async (c) => {
      const b = await json(c.req);
      return ok(await d.rpc('owner_property_add', { ...S(c), p: { address: str(b, 'address', 300), city_id: str(b, 'city_id', 60), property_type: str(b, 'property_type', 40) } }));
    },
    'GET /owner/properties/:id': async (c) => {
      const id = listing(c); if (!id) return BAD_ID();
      const property = await d.rpc('owner_property', { ...S(c), p: { id } });
      const [steps, referrals] = await Promise.all([d.rpc('owner_stages', { ...S(c), p_listing: id }).catch(() => null), (property as { status?: string }).status === 'live' ? d.rpc('owner_referrals', { ...S(c), p_listing: id }).catch(() => null) : null]);
      return ok({ property, steps, referrals });
    },
    'POST /owner/properties/:id/save': owned('owner_property_save', (_c, b, id) => ({ id, title: text(b, 'title', 120), description: str(b, 'description', 4000), bedrooms: text(b, 'bedrooms'), beds: text(b, 'beds'), baths: text(b, 'baths'), max_guests: text(b, 'max_guests'),
      amenities: Array.isArray(b.amenities) ? b.amenities.filter((a): a is string => typeof a === 'string').map((a) => a.trim()).filter(Boolean).slice(0, 60).join(', ') : str(b, 'amenities', 2000), house_rules: str(b, 'house_rules', 4000), price: text(b, 'price'), owner_min: text(b, 'owner_min'), owner_max: text(b, 'owner_max') })),
    'POST /owner/properties/:id/submit': owned('owner_property_submit', (_c, _b, id) => ({ id })),
    'POST /owner/properties/:id/photos': withFiles((c, f) => {
      const id = listing(c); if (!id) return BAD_ID();
      return { prefix: `listings/${id}`, list: files(f, 'photos', 20), allowPdf: false, none: 'Choose at least one photo.',
        record: async (saved) => { for (const s of saved) await d.rpc('owner_photo_add', { ...S(c), p: { listing_id: id, ...s } }); return {}; } };
    }),
    'GET /owner/photos/:id': async (c) => {
      if (!c.id || !UUID.test(c.id)) return BAD_ID();
      const p = await d.photo(c.session!, c.id);
      return p ? ok(p) : BAD_ID();
    },
    'POST /owner/properties/:id/photo-change': async (c) => {
      const id = listing(c); if (!id) return BAD_ID();
      const b = await json(c.req), action = str(b, 'action', 10);
      if (!['cover', 'best', 'up', 'down', 'remove', 'undo'].includes(action)) return no('bad_request', 'What would you like to do with the photo?', 400);
      const r = await d.rpc<{ removed_key?: string | null; removed_edit?: string | null; removed_std?: string | null }>('owner_photo_change', { ...S(c), p: { listing_id: id, photo_id: str(b, 'photo_id', 40), action } });
      const gone = unusedFiles(r);
      if (gone.length) await d.removeFiles(gone);
      return ok({});
    },
    'POST /owner/properties/:id/photo-edit': async (c) => {
      const id = listing(c); if (!id) return BAD_ID();
      const b = await json(c.req), op = photoOp(b.op), photo = str(b, 'photo_id', 40);
      if (!op || !UUID.test(photo)) return no('bad_request', 'What would you like to do with the photo?', 400);
      const refused = await d.photoEdit(c.session!, id, photo, op);
      return refused ? no('refused', refused, 422) : ok({});
    },
    'POST /owner/properties/:id/own-stay': async (c) => {
      const id = listing(c); if (!id) return BAD_ID();
      const b = await json(c.req); await d.rpc('owner_own_stay', { ...S(c), p: { listing_id: id, check_in: str(b, 'check_in', 10), check_out: str(b, 'check_out', 10), guests: text(b, 'guests', 3), reason: str(b, 'reason', 200) } }); return ok({});
    },
    'POST /owner/properties/:id/own-stay-cancel': async (c) => {
      if (!listing(c)) return BAD_ID();
      await d.rpc('owner_own_stay_cancel', { ...S(c), p: { id: str(await json(c.req), 'id', 40) } }); return ok({});
    },
    'POST /owner/properties/:id/offline': async (c) => {
      const id = listing(c); if (!id) return BAD_ID();
      const b = await json(c.req); await d.rpc('owner_offline_ask', { ...S(c), p: { listing_id: id, from: str(b, 'from', 10), to: str(b, 'to', 10), reason: str(b, 'reason', 1000) } }); return ok({});
    },
    'GET /owner/properties/:id/sign': async (c) => {
      const id = listing(c); if (!id) return BAD_ID();
      const p = await d.rpc<{ title: string; slug: string; status: string }>('owner_property', { ...S(c), p: { id } });
      const address = d.qrAddress(p.slug);
      return ok({ title: p.title, live: p.status === 'live', address, rows: d.qr(address) });
    },

    // ---------------------------------------------------------------- referral partner
    'POST /partner/portal': async (c) => {
      const k = partnerKey(await json(c.req)); if (!k) return BAD_ID();
      const p = await d.rpc('partner_portal', { p_id: k.id, p_key: k.key, p_rate_key: await d.ipKey(c.req) }).catch(() => null);
      return p ? ok(p) : BAD_ID();
    },
    'POST /partner/sign': async (c) => {
      const b = await json(c.req), k = partnerKey(b); if (!k) return BAD_ID();
      await d.rpc('partner_sign', { p_id: k.id, p_key: k.key, p_name: str(b, 'name', 120), p_agree: b.agree === true, p_sha: str(b, 'sha256', 64), p_ip_key: await d.ipKey(c.req) }); return ok({});
    },
    'POST /partner/lead': async (c) => {
      const b = await json(c.req), k = partnerKey(b); if (!k) return BAD_ID();
      const typed = str(b, 'phone', 40), phone = typed ? normalisePhone(typed) : '';
      if (phone === null) return no('bad_request', 'That phone number does not look right. Please check it.', 400);
      await d.rpc('partner_lead_add', { p_id: k.id, p_key: k.key, p: { name: str(b, 'name', 120), email: str(b, 'email', 254), phone, city: str(b, 'city', 120), about: str(b, 'about', 1000), agreed: b.agreed === true }, p_rate_key: await d.ipKey(c.req) }); return ok({});
    },
    'POST /partner/payout-setup': async (c) => {
      const k = partnerKey(await json(c.req)); if (!k) return BAD_ID();
      const who = await d.rpc<{ party_id: string; email: string; account_id: string | null } | null>('payout_who', { p_session: null, p_partner: k.id, p_key: k.key });
      if (!who) return BAD_ID();
      try { return ok({ url: await d.payoutSetup(who, `/partners/portal/${k.id}/${k.key}`) }); }
      catch (e) { return no('refused', e instanceof Error && e.message.startsWith('Nothing to set up') ? e.message : 'The payout setup page could not open. Please try again in a moment.', 422); }
    },
    'POST /partner/payout-check': async (c) => {
      const k = partnerKey(await json(c.req)); if (!k) return BAD_ID();
      const who = await d.rpc<{ party_id: string; account_id: string | null } | null>('payout_who', { p_session: null, p_partner: k.id, p_key: k.key });
      if (who) await d.payoutRefresh(who);
      return ok({});
    },

    // ---------------------------------------------------------------- investor portal
    'POST /investor/start': async (c) => {
      const email = d.foldEmail((await json(c.req)).email);
      if (!email) return no('bad_request', 'Enter the email address your invitation went to.', 400);
      await d.investor.start(email).catch(() => undefined); // the same answer for any address
      return ok({ sent: true });
    },
    'POST /investor/link': async (c) => {
      const t = investorLinkToken((await json(c.req)).link);
      if (!t) return no('bad_request', 'That sign-in link was used or has expired. Ask for a new one.', 400);
      const session = await d.investor.use(t);
      return session ? ok({ token: session, expires_in_days: 14 }) : no('refused', 'That sign-in link was used or has expired. Ask for a new one.', 422);
    },
    'GET /investor/portal': investorOnly(async (_c, s) => {
      const me = await d.investor.me(s);
      if (!me) return no('auth', 'Sign in again to continue.', 401);
      return ok({ me, library: await d.investor.library(s), feed: d.investor.feed() });
    }),
    'POST /investor/read': investorOnly(async (_c, s) => { await d.investor.read(s); return ok({}); }),
    'GET /investor/documents/:id': investorOnly(async (c, s) => {
      if (!c.id || !UUID.test(c.id)) return BAD_ID();
      const f = await d.investor.file(s, c.id);
      return f ? ok(f) : BAD_ID();
    }),
    'POST /investor/sign-out': investorOnly(async (_c, s) => { await d.investor.end(s); return ok({}); })
  };

  async function paper(c: Ctx, kind: 'receipt' | 'agreement'): Promise<Response> {
    const n = stay(c); if (!n) return BAD_STAY();
    const me = { ...S(c), p_number: n }, [s, plan] = await Promise.all([d.rpc('account_stay', me), d.rpc<PlanRow | null>('account_stay_plan', me)]);
    const f = s ? await d.paper.stay(s, kind, { name: c.me!.name, email: c.me!.email }, plan?.balance_cents ?? 0) : null;
    return f ? ok(f) : BAD_STAY();
  }
  function partnerKey(b: Record<string, unknown>): { id: string; key: string } | null {
    const id = str(b, 'id', 40), key = str(b, 'key', 70);
    return UUID.test(id) && PARTNER_KEY.test(key) ? { id, key } : null;
  }
  /** The investor routes are public to the guest check: the investor's own Bearer token is read here, never a guest's. */
  function investorOnly(fn: (c: Ctx, session: string) => Promise<Response>): Handler {
    return async (c) => {
      const s = investorBearer(c.req.headers.get('authorization'));
      if (!s || !INVESTOR_TOKEN.test(s)) return no('auth', 'Sign in again to continue.', 401);
      return fn(c, s);
    };
  }
}
