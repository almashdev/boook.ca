// Loaded into the site by the smoke run only: Airwallex's answers for one dispute and one refund it could not send, so the
// webhook is tested through the real route and the real database without calling Airwallex.
const real = globalThis.fetch, json = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
  if (!u.hostname.endsWith('airwallex.com')) return real(input, init);
  if (u.pathname.endsWith('/authentication/login')) return json({ token: 'smoke', expires_at: new Date(Date.now() + 600_000).toISOString() });
  if (u.pathname.includes('dispute')) return json({ items: [{ id: 'dsp_smoke', payment_intent_id: 'int_smoke', due_at: '2099-01-15T00:00:00Z' }], has_more: false });
  if (u.pathname.includes('refunds')) return json({ items: [{ id: 'rfd_smoke', payment_intent_id: 'int_smoke', amount: 10, status: 'FAILED' }], has_more: false });
  return new Response('{}', { status: 404 });
};
