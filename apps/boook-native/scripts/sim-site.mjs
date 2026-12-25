// The site the app reads in the Simulator check of its widgets (REQ-120; .github/workflows/widget-shots.yml, and
// almashdev/almash scripts/native-widgets.mjs says what is exported here). Made-up stays only. The words come from the real site
// code, src/features/mobile/glance-view.ts, so the pictures show what a person would see. One guest sign-in stands for everyone:
// the widget and the card draw what the site answers, whoever's day it is.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { glanceView } from '../../../src/features/mobile/glance-view.ts';

const MIN = 60_000, DAY = 24 * 60 * MIN;
const at = (ms) => new Date(Date.now() + ms).toISOString();
const dayOf = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
/** Later today: 90 minutes from now, or just before midnight in Toronto when that is closer. */
const laterToday = () => { let m = 90; while (m > 1 && dayOf(Date.now() + m * MIN) !== dayOf(Date.now())) m--; return m * MIN; };
// the place's photo, small enough for a widget (kit glance PIC_MAX); the real site makes it with ?small=1
const PHOTO = readFileSync(new URL('./sim/widget-photo.jpg', import.meta.url));
const pic = '/api/photos/11111111-1111-4111-8111-111111111111';
const stay = (more) => ({ id: '22222222-2222-4222-8222-222222222222', number: 'BK-10042', status: 'confirmed', in_at: at(laterToday()), out_at: at(3 * DAY), in_from: at(-60 * MIN), out_from: at(3 * DAY - 300 * MIN), pic, answer_by: null, pay: false, photo_id: false, ...more });
const DAYS = {
  'check-in': () => ({ kind: 'guest', stays: [stay()], owner: null, asks: 0 }),
  owner: () => ({ kind: 'guest', stays: [], owner: { to_sign: 0, bank: false, changes: 0, moves: [{ number: 'BK-10051', kind: 'in', at: at(DAY), pic }, { number: 'BK-10057', kind: 'out', at: at(4 * DAY), pic }] }, asks: 0 }),
  offer: () => ({ kind: 'guest', stays: [stay({ status: 'offered', number: 'BK-10063', in_at: at(20 * DAY), out_at: at(23 * DAY), in_from: at(20 * DAY), out_from: at(23 * DAY), answer_by: at(2 * DAY) })], owner: null, asks: 0 }),
  nothing: () => ({ kind: 'guest', stays: [], owner: null, asks: 0 })
};
export const signIn = `account-link/${'s'.repeat(43)}`;
export const menu = 'Your stays|Find a place|Saved places|Updates';
export const people = [
  { who: 'check-in', home: 'Today|Check-in from', live: 'Check-in today' },
  { who: 'owner', home: 'Tomorrow|Next arrival', live: null },
  { who: 'offer', home: 'Offer ready', live: null },
  { who: 'nothing', home: 'All clear', live: null }
];

// the first tab of the app is the site's home page: a short one, in the shape of src/features/mobile/blocks.ts
const HOME = { path: '/', title: 'BOOOK', description: null, truncated: false, blocks: [{ type: 'hero', title: 'Places to stay', sub: 'Made-up page for the widget check.' }] };
export async function serve(port) {
  let who = people[0].who;
  const answers = {
    '/meta': () => ({ version: 1, min_build: 1, site: 'https://boook.ca', help: '', privacy: '', terms: '', delete_account: '' }),
    '/content/page': () => HOME,
    '/auth/link': () => ({ token: 'saved-guest-token', expires_in_days: 30 }),
    '/me': () => ({ id: 'guest-1', name: 'Gina Guest', email: 'gina@example.test', phone: null, owner: false, terms_notice: null, data_checks: [] }),
    '/glance': () => { const v = glanceView(DAYS[who]()); if (v.refused.length) console.log(`::error::${who}: ${v.refused.join('; ')}`); return { view: v.view, showing: null, seen: [] }; }
  };
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname.replace('/api/m/v1', '');
    console.log(`${req.method} ${path}${answers[path] || path === pic ? '' : ' (no saved answer)'}`);
    // an error the app reports is a line of the run's log
    if (path === '/api/track' || path === '/api/client-error') { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { console.log(`::error::the app reported ${b.slice(0, 1500)}`); res.end('{}'); }); return; }
    req.resume();
    if (path === pic) { res.setHeader('content-type', 'image/jpeg'); res.end(PHOTO); return; }
    res.setHeader('content-type', 'application/json');
    // as the real site: a path without an answer is a refusal, never an empty page that the app cannot draw
    if (!answers[path]) { res.statusCode = 404; res.end(JSON.stringify({ ok: false, code: 'not_found', error: 'That was not found.' })); return; }
    res.end(JSON.stringify({ ok: true, data: answers[path]() }));
  });
  await new Promise((r) => { server.listen(port, r); });
  return { port: server.address().port, show: (w) => { who = w; }, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
