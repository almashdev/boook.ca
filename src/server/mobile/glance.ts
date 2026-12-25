import 'server-only';
import { rpc } from '@/lib/db/repo';
import { readCard, readPhone, readToken } from '@/features/mobile/glance-body';
import { glanceView, type GlanceFacts } from '@/features/mobile/glance-view';
import { body, fail, json, type Handler } from './kit';
import { breakGlassFrom, staffFrom } from './staff/auth';

// The widget and the Lock Screen and Dynamic Island card (REQ-120). The app posts the phone it runs on and gets the person's
// view back; it tells when a card runs, was swiped away or is over; a phone nobody is signed in on is forgotten. Whose phone
// it is comes from the session, never from the body (0174 app.glance_who).
type Who = { p_session: string | null; p_staff: string | null; signIn?: string };
async function open({ signIn, ...who }: Who, req: Request): Promise<Response> {
  const a = await rpc<{ showing: string | null; seen: string[]; facts: GlanceFacts }>('glance_open', { ...who, p: { ...readPhone(await body(req)), session: signIn } });
  const { view, refused } = glanceView(a.facts);
  // what was refused and why, never the words themselves
  if (refused.length) console.warn(`glance ${a.facts.kind}: ${refused.join('; ')}`);
  return json({ ok: true, data: { view, showing: a.showing, seen: a.seen } });
}
async function card({ p_session, p_staff }: Who, req: Request): Promise<Response> {
  const c = readCard(await body(req));
  return c ? json({ ok: true, data: await rpc('glance_card_save', { p_session, p_staff, p: c }) }) : fail('bad_request', 'That is not a card.', 400);
}
const guest = (run: typeof open): Handler => ({ req, session }) => run({ p_session: session, p_staff: null }, req);
const staff = (run: typeof open): Handler => async ({ req }) => {
  const s = (await staffFrom(req)) ?? (await breakGlassFrom(req));
  return s ? run({ p_session: null, p_staff: s.id, signIn: s.token_hash }, req) : fail('auth', 'Sign in again to continue.', 401);
};
export const HANDLERS: Record<string, Handler> = {
  'POST /glance': guest(open), 'POST /glance/card': guest(card), 'POST /staff/glance': staff(open), 'POST /staff/glance/card': staff(card),
  'POST /glance/forget': async ({ req }) => {
    const token = readToken(await body(req));
    if (token) await rpc('glance_phone_drop', { p_who: null, p_token: token });
    return json({ ok: true, data: {} });
  }
};
