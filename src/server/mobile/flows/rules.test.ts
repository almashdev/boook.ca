import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { agreementTokenOk, dayOk, formOk, gridPath, offerTokenOk, payStep, readSign, slugOk, tipBackOk } from './rules.ts';
import { enough, readStrokes, strokesToPng, type Stroke } from './signature.ts';
import { MOBILE_ROUTES, matchRoute } from '../../../features/mobile/contract.ts';

const line: Stroke = Array.from({ length: 30 }, (_, i) => [0.1 + i * 0.02, 0.5 + Math.sin(i / 3) * 0.2] as [number, number]);

test('only the three public forms are open to the app', () => {
  assert.ok(formOk('stay_request') && formOk('contact') && formOk('owner_application') && formOk('supply_request') && formOk('supply_claim') && formOk('supply_join'));
  for (const f of ['game_claim', 'partner_application', 'concierge_partner', '', 5, null]) assert.equal(formOk(f), false);
});
test('tokens, ids and days are checked by shape', () => {
  assert.ok(offerTokenOk('a'.repeat(32)) && !offerTokenOk('a'.repeat(31)) && !offerTokenOk('A'.repeat(40)));
  assert.ok(agreementTokenOk('b'.repeat(64)) && !agreementTokenOk('b'.repeat(63)));
  assert.ok(slugOk('hotel-1') && !slugOk('../x') && !slugOk('A'));
  assert.ok(tipBackOk('/account/stays/BK-10001') && !tipBackOk('/account/stays/BK-1') && !tipBackOk('https://x.test'));
  assert.ok(dayOk('2027-02-28') && !dayOk('2027-02-30') && !dayOk('27-02-28') && !dayOk(20270228));
});
test('the payment address becomes the step the app shows', () => {
  const id = '0f0f0f0f-0f0f-0f0f-0f0f-0f0f0f0f0f0f', t = 'c'.repeat(40);
  assert.deepEqual(payStep(`/pay/card/${id}?offer=${t}`), { kind: 'card', payment_id: id });
  assert.deepEqual(payStep(`/pay/test/${id}?offer=${t}`), { kind: 'test', payment_id: id });
  assert.deepEqual(payStep(`/offer/${t}?pay=etransfer`), { kind: 'etransfer' });
  assert.deepEqual(payStep(`/offer/${t}?paid=1`), { kind: 'paid' });
  assert.equal(payStep('https://evil.test/pay/card/x'), null);
  assert.equal(payStep('/pay/card/not-an-id'), null);
});
test('a signing needs a name, the tick and a drawn signature, in the site\'s words', () => {
  assert.deepEqual(readSign({ name: 'A', agree: true, strokes: [line] }), { ok: false, error: 'Type your full name.' });
  assert.deepEqual(readSign({ name: 'Gina Lee', agree: false, strokes: [line] }), { ok: false, error: 'Tick the box to say you have read and agree.' });
  assert.deepEqual(readSign({ name: 'Gina Lee', agree: true, strokes: [] }), { ok: false, error: 'Draw your signature in the box to sign.' });
  assert.deepEqual(readSign({ name: 'Gina Lee', agree: true, strokes: [[[0.5, 0.5]]] }), { ok: false, error: 'Draw your signature in the box to sign.' });
  const ok = readSign({ name: ' Gina Lee ', agree: true, strokes: [line] });
  assert.ok(ok.ok && ok.name === 'Gina Lee');
});
test('strokes are cleaned: bad points dropped, values clamped, counts capped', () => {
  const s = readStrokes([[[2, -1], ['x', 1], [0.5, 0.5]], 'no', ...Array.from({ length: 80 }, () => [[0.1, 0.1]])]);
  assert.deepEqual(s[0], [[1, 0], [0.5, 0.5]]);
  assert.ok(s.length <= 40 && s.length >= 39);
  assert.deepEqual(readStrokes('x'), []);
  assert.equal(enough([[[0.1, 0.1], [0.1, 0.1]]]), false);
});
test('the PNG is one the database accepts (app.drawn_ok) and holds the ink', () => {
  const url = strokesToPng([line])!;
  assert.match(url, /^data:image\/png;base64,[A-Za-z0-9+/=]+$/);
  assert.ok(url.length >= 200 && url.length <= 140000, `length ${url.length}`);
  const png = Buffer.from(url.split(',')[1]!, 'base64');
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 600); assert.equal(png.readUInt32BE(20), 180);
  const idat = png.indexOf('IDAT'), len = png.readUInt32BE(idat - 4);
  const raw = inflateSync(png.subarray(idat + 4, idat + 4 + len));
  assert.equal(raw.length, (600 * 4 + 1) * 180);
  let ink = 0; for (let i = 4; i < raw.length; i += 4) if (raw[i] === 255 && raw[i - 3] === 10) ink++;
  assert.ok(ink > 200);
});
test('only guide pages under /manage can be asked for', () => {
  assert.deepEqual(gridPath('/manage'), []);
  assert.deepEqual(gridPath('/manage/short-term/toronto'), ['short-term', 'toronto']);
  for (const p of ['/stays', '/manage/../admin', '/manage/A', null, 'x'.repeat(300)]) assert.equal(gridPath(p), null);
});
test('the flows routes are matched with the right auth', () => {
  const m = (method: string, path: string) => matchRoute(method, path)?.route;
  assert.equal(m('GET', '/book/some-place')?.auth, 'public');
  assert.equal(m('GET', '/book/some-place/quote')?.path, '/book/:id/quote');
  assert.equal(m('POST', `/offers/${'a'.repeat(40)}/sign`)?.auth, 'public');
  assert.equal(m('POST', `/agreements/${'a'.repeat(64)}/sign`)?.auth, 'guest');
  assert.equal(m('GET', `/agreements/${'a'.repeat(64)}`)?.auth, 'guest');
  assert.equal(m('GET', '/pay/card/0f0f0f0f-0f0f-0f0f-0f0f-0f0f0f0f0f0f')?.method, 'GET');
  assert.equal(m('POST', '/pay/card/0f0f0f0f-0f0f-0f0f-0f0f-0f0f0f0f0f0f')?.method, 'POST');
  assert.equal(MOBILE_ROUTES.filter((r) => r.path === '/unsubscribe').length, 1);
});
