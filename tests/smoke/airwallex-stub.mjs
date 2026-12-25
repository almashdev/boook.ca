// Loaded into the site by the smoke run only: Airwallex's answers for one dispute and one refund it could not send, so the
// webhook is tested through the real route and the real database without calling Airwallex. The payments themselves are kept
// in a file (AIRWALLEX_STUB_FILE), so the run can make one old, paid or still at the bank and open its page again.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const file = process.env.AIRWALLEX_STUB_FILE, read = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []), keep = (all) => writeFileSync(file, JSON.stringify(all));
const real = globalThis.fetch, json = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
  if (!u.hostname.endsWith('airwallex.com')) return real(input, init);
  if (u.pathname.endsWith('/authentication/login')) return json({ token: 'smoke', expires_at: new Date(Date.now() + 600_000).toISOString() });
  if (u.pathname.includes('dispute')) return json({ items: [{ id: 'dsp_smoke', payment_intent_id: 'int_smoke', due_at: '2099-01-15T00:00:00Z' }], has_more: false });
  if (u.pathname.includes('refunds')) return json({ items: [{ id: 'rfd_smoke', payment_intent_id: 'int_smoke', amount: 10, status: 'FAILED' }], has_more: false });
  if (u.pathname.endsWith('/customers')) return json({ items: [], has_more: false });
  if (u.pathname.endsWith('/customers/create')) return json({ id: 'cus_smoke' });
  const [, id, act] = /\/payment_intents(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(u.pathname) ?? [];
  if (u.pathname.endsWith('/payment_intents')) return json({ items: read().filter((x) => x.merchant_order_id === u.searchParams.get('merchant_order_id')), has_more: false });
  if (id === 'create') {
    const b = JSON.parse(String(init.body)), all = read(), used = all.find((x) => x.request_id === b.request_id);
    if (used) return new Response(JSON.stringify({ code: 'duplicate_request', message: 'used' }), { status: 400 });
    const i = { ...b, id: `int_card_${all.length + 1}`, status: 'REQUIRES_PAYMENT_METHOD', client_secret: 'secret', created_at: new Date().toISOString() };
    keep([...all, i]); return json(i);
  }
  const all = read(), one = all.find((x) => x.id === id);
  if (one && act === 'cancel') {
    if (!one.status.startsWith('REQUIRES_')) return new Response(JSON.stringify({ code: 'invalid_status_for_operation', message: 'no' }), { status: 400 });
    one.status = 'CANCELLED'; keep(all);
  }
  if (one) return json(one);
  return new Response('{}', { status: 404 });
};
