import { safeGlance, sayer, timeWords, type Board, type BoardRow, type GlanceLook, type GlanceView, type Live, type Vocab } from '@almash/kit/glance';

// What the phone shows outside the app (REQ-120): the widget and the Lock Screen and Dynamic Island card, from the facts of
// app.glance_facts (0174). A Lock Screen is public, so every text is one of these phrases with a reference, a count or a time
// in it; the kit takes out anything else. Pure: the app's route and the minute tick share it.

/** The parts of a staff member's day (app.staff_day): the title as the database says it. db/tests/72_glance.sql pins the same list. */
export const DAY_PARTS = ['Arriving today', 'Leaving today', 'Turnovers today', 'Requests waiting for an answer', 'Offers that end today', 'Hottest leads', 'Tasks past their day', 'Money to collect', 'Deposit holds to settle', 'Repairs due', 'Supplies to reorder', 'Meetings today'] as const;
const say = {
  yourStay: 'Your stay', yourPlaces: 'Your places', turnovers: 'Your turnovers', today: 'BOOOK today',
  // the widget's lines are short: the smallest one holds about 20 letters
  inFrom: 'Check-in from {time}', outBy: 'Check-out by {time}', inAt: 'Check-in {time}', outAt: 'Check-out {time}', inToday: 'Check-in today', outToday: 'Check-out today', in: 'Check-in', out: 'Check-out', idFirst: 'Photo ID needed first',
  stay: 'Stay {ref}', offer: 'Offer {ref}', answerBy: 'Answer by {time}', offerReady: 'Offer ready', yourAnswer: 'Ready for your answer', question: 'We have a question', pay: 'Payment open', photoId: 'Photo ID needed', needsYou: 'Needs you', noStays: 'No other stays booked',
  asks: 'Requests to answer', arrival: 'Arrival {ref}', departure: 'Departure {ref}', nextArrival: 'Next arrival', nextDeparture: 'Next departure', agreements: 'Agreements to sign', bank: 'Bank account needed', changes: 'Places to change', noMoves: 'No other arrivals or departures',
  turnover: 'Turnover {ref}', nextTurnover: 'Next turnover', readyBy: 'Ready by {time}', working: 'Working', free: 'Nobody has it yet', noTurnovers: 'No other turnovers',
  clear: 'All clear', nothingWaits: 'Nothing waits for you'
} as const;
export const VOCAB: Vocab = { phrases: say, items: DAY_PARTS };
const t = sayer(VOCAB);
const clock = timeWords('America/Toronto');

export interface GlanceStay { id: string; number: string; status: string; in_at: string; out_at: string; in_from: string; out_from: string; pic?: string | null; answer_by: string | null; pay: boolean; photo_id: boolean }
export interface GlanceOwner { to_sign: number; bank: boolean; changes: number; moves: Array<{ number: string; kind: 'in' | 'out'; at: string; pic?: string | null }> }
export interface GlanceTurnover { id: string; number: string; status: string; due_at: string; started_at: string | null; mine: boolean; pic?: string | null }
export type GlanceFacts =
  | { kind: 'guest'; stays: GlanceStay[]; owner: GlanceOwner | null; asks: number }
  | { kind: 'crew'; turnovers: GlanceTurnover[] }
  | { kind: 'staff'; parts: Array<{ title: string; url: string; count: number }> }
  | { kind: 'none' };
type View = { board: Board | null; live: Live[] };

const ahead = (iso: string, now: number, hours = 8) => { const left = Date.parse(iso) - now; return left > 0 && left <= hours * 3600_000 ? iso : null; };
/** "4:00 p.m." today, else "Fri, Jan 2". */
const when = (iso: string, now: number) => { const d = clock.day(iso, now); return d === 'Today' ? clock.clock(iso) : d; };
/** "11 a.m.", with minutes only when there are some: a widget's row has room for about 18 letters beside its day. */
const short = (iso: string) => clock.clock(iso).replace(':00 ', ' ');
const count = (n: number, title: string, path: string, icon: BoardRow['icon'] = 'alert'): BoardRow[] => (n > 0 ? [{ title, note: '', time: String(Math.min(n, 9999)), icon, tone: 'warn', path }] : []);
const booked = (s: GlanceStay) => s.status === 'confirmed' || s.status === 'checked_in';
/** The guest is in, or the check-in day has passed: the check-out is what comes next. */
const inside = (s: GlanceStay, now: number) => s.status === 'checked_in' || (Date.parse(s.in_at) < now && clock.day(s.in_at, now) !== 'Today');
/** The place's public photo, small. Never a guest's, a document's or a crew's. */
const pic = (x: { pic?: string | null } | undefined) => (x?.pic ? { pic: `${x.pic}${x.pic.includes('?') ? '&' : '?'}small=1` } : {});
const stayPath = (s: { number: string }) => `/account/stays/${s.number}`;

/** What one stay still needs from the guest, first thing first. */
function need(s: GlanceStay, now: number): BoardRow[] {
  const row = (title: string, note: string): BoardRow[] => [{ title, note, time: '', icon: 'alert', tone: 'warn', path: stayPath(s) }];
  const stay = t('stay', { ref: s.number });
  if (s.answer_by) return row(t('offer', { ref: s.number }), t('answerBy', { time: when(s.answer_by, now) }));
  if (s.status === 'needs_info') return row(stay, say.question);
  if (s.pay) return row(stay, say.pay);
  return s.photo_id ? row(stay, say.photoId) : [];
}
function stayCard(s: GlanceStay, now: number): Live[] {
  const today = (iso: string) => clock.day(iso, now) === 'Today';
  if (s.status === 'confirmed' && today(s.in_at) && now >= Date.parse(s.in_from))
    return [{ kind: 'check_in', id: s.id, icon: 'key', title: say.inToday, step: s.photo_id ? say.idFirst : t('inFrom', { time: clock.clock(s.in_at) }), short: say.in, startsAt: null, endsAt: ahead(s.in_at, now), staleAt: null, path: stayPath(s) }];
  if (booked(s) && today(s.out_at) && now >= Date.parse(s.out_from))
    return [{ kind: 'check_out', id: s.id, icon: 'clock', title: say.outToday, step: t('outBy', { time: clock.clock(s.out_at) }), short: say.out, startsAt: null, endsAt: ahead(s.out_at, now), staleAt: null, path: stayPath(s) }];
  return [];
}
function guest(f: Extract<GlanceFacts, { kind: 'guest' }>, now: number): View {
  const stays = f.stays.filter(booked);
  const live = stays.flatMap((s) => stayCard(s, now));
  const needs = [...f.stays.flatMap((s) => need(s, now)), ...count(f.asks, say.asks, '/account/listings', 'chat')];
  const o = f.owner;
  if (o) {
    const todo = [...count(o.to_sign, say.agreements, '/owner'), ...(o.bank ? [{ title: say.bank, note: '', time: '', icon: 'alert', tone: 'warn', path: '/owner/payouts' } satisfies BoardRow] : []), ...count(o.changes, say.changes, '/owner')];
    const moves = o.moves.map((m): BoardRow => ({ title: t(m.kind === 'in' ? 'arrival' : 'departure', { ref: m.number }), note: t(m.kind === 'in' ? 'inAt' : 'outAt', { time: short(m.at) }), time: clock.day(m.at, now), icon: m.kind === 'in' ? 'key' : 'bed', tone: 'brand', path: '/owner/stays', ...pic(m) }));
    const first = o.moves[0], waits = [...todo, ...needs];
    // an owner with nothing at their own places who has a stay booked sees the stay
    if (first || todo.length || !stays.length) {
      const lead: Board['lead'] = first ? { value: when(first.at, now), label: first.kind === 'in' ? say.nextArrival : say.nextDeparture, icon: first.kind === 'in' ? 'key' : 'bed', tone: 'brand', until: ahead(first.at, now), path: '/owner/stays', ...pic(first) }
        : waits.length ? { value: String(waits.length), label: say.needsYou, icon: 'alert', tone: 'warn', until: null, path: waits[0]!.path }
          : { value: say.clear, label: say.nothingWaits, icon: 'done', tone: 'good', until: null, path: '/owner' };
      return { board: { title: say.yourPlaces, path: '/owner', lead, rows: [...waits, ...moves].slice(0, 3), nothing: say.noMoves }, live };
    }
  }
  const s = stays[0];
  if (!s && !needs.length) return { board: null, live };
  const at = s && (inside(s, now) ? s.out_at : s.in_at);
  const lead: Board['lead'] = s && at ? { value: clock.day(at, now), label: t(at === s.out_at ? 'outAt' : 'inAt', { time: short(at) }), icon: at === s.out_at ? 'clock' : 'key', tone: 'brand', until: ahead(at, now), path: stayPath(s), ...pic(s) }
    : f.stays[0]?.answer_by ? { value: say.offerReady, label: say.yourAnswer, icon: 'done', tone: 'good', until: null, path: needs[0]!.path }
      : { value: String(needs.length), label: say.needsYou, icon: 'alert', tone: 'warn', until: null, path: needs[0]!.path };
  const rows = stays.map((x): BoardRow => ({ title: t('stay', { ref: x.number }), note: inside(x, now) ? t('outAt', { time: short(x.out_at) }) : t('inAt', { time: short(x.in_at) }), time: clock.day(inside(x, now) ? x.out_at : x.in_at, now), icon: 'bed', tone: 'quiet', path: stayPath(x), ...pic(x) }));
  return { board: { title: say.yourStay, path: s ? stayPath(s) : '/account', lead, rows: [...needs, ...rows].slice(0, 3), nothing: say.noStays }, live };
}

function crew(f: Extract<GlanceFacts, { kind: 'crew' }>, now: number): View {
  const at = (x: GlanceTurnover) => `/staff/turnovers/${x.id}`;
  const first = f.turnovers[0];
  const live = f.turnovers.filter((x) => x.status === 'started').map((x): Live => ({ kind: 'turnover', id: x.id, icon: 'job', title: t('turnover', { ref: x.number }), step: t('readyBy', { time: when(x.due_at, now) }), short: say.working, startsAt: x.started_at, endsAt: null, staleAt: null, path: at(x) }));
  if (!first) return { board: null, live };
  const lead: Board['lead'] = first.status === 'started' ? { value: say.working, label: t('turnover', { ref: first.number }), icon: 'job', tone: 'good', until: ahead(first.due_at, now), path: at(first), ...pic(first) }
    : { value: when(first.due_at, now), label: say.nextTurnover, icon: 'job', tone: 'brand', until: ahead(first.due_at, now), path: at(first), ...pic(first) };
  const rows = f.turnovers.map((x): BoardRow => ({ title: t('turnover', { ref: x.number }), note: x.mine ? t('readyBy', { time: clock.clock(x.due_at) }) : say.free, time: clock.day(x.due_at, now), icon: 'job', tone: x.mine ? 'brand' : 'warn', path: at(x), ...pic(x) }));
  return { board: { title: say.turnovers, path: '/staff/turnovers', lead, rows: rows.slice(0, 3), nothing: say.noTurnovers }, live };
}

function staff(f: Extract<GlanceFacts, { kind: 'staff' }>): View {
  const [first, ...rest] = f.parts;
  const n = (c: number) => String(Math.min(c, 9999));
  return { board: { title: say.today, path: '/staff', lead: first ? { value: n(first.count), label: first.title, icon: 'calendar', tone: 'brand', until: null, path: first.url } : { value: say.clear, label: say.nothingWaits, icon: 'done', tone: 'good', until: null, path: '/staff/daily' },
    rows: rest.slice(0, 3).map((p): BoardRow => ({ title: p.title, note: '', time: n(p.count), icon: 'alert', tone: 'warn', path: p.url })), nothing: say.nothingWaits }, live: [] };
}

/** The phone's view of one person, with everything that may not be on a Lock Screen taken out. */
export function glanceView(f: GlanceFacts, now = Date.now()): { view: GlanceView; refused: string[] } {
  const v: View = f.kind === 'guest' ? guest(f, now) : f.kind === 'crew' ? crew(f, now) : f.kind === 'staff' ? staff(f) : { board: null, live: [] };
  return safeGlance({ at: new Date(now).toISOString(), ...v }, VOCAB);
}

/** The card's colours when the server starts it (the app's own: apps/boook-native/src/brand.ts; a test keeps them the same). */
export const LOOK: GlanceLook = {
  name: 'BOOOK', scheme: 'boook', symbol: 'bed.double.fill',
  light: { bg: '#FFFFFF', card: '#ECE8E1', text: '#0A0A0A', dim: '#5A5650', brand: '#0A0A0A', good: '#1E6B4A', warn: '#8A5A0B', bad: '#A3271D' },
  dark: { bg: '#1A1917', card: '#24221F', text: '#F2EFE9', dim: '#B4AEA4', brand: '#C9A84C', good: '#6FCF9F', warn: '#F0C060', bad: '#F08A80' }
};
/** The first app version that can draw a card. */
export const GLANCE_MIN_APP = '1.1.0';
