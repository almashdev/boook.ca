// Serves the preview page and passes /api and picture requests to the seeded site (one origin, so no CORS setting is touched; a phone sends no Origin or cookie, so neither does this; the front door names the phone's address, so this names one).
// `own(req, res, url)` may answer a request itself (true).
import http from 'node:http';
import { readFileSync } from 'node:fs';

const CARD = { amount_cents: 77050, currency: 'CAD', kind: 'stay', done: false, sheet: { env: 'demo', intent: 'demo', secret: 'demo', currency: 'CAD', customer: null, save: false, mode: 'payment' }, offer: null, back: null };
export function serve({ bundle, target, port = 0, own }) {
  const t = new URL(target);
  const page = (u) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BOOOK app preview</title>
<style>html,body,#root{height:100%;margin:0}body{overflow:hidden}#root{display:flex;flex-direction:column}*{-webkit-font-smoothing:antialiased}::-webkit-scrollbar{display:none}</style></head>
<body><script>const q=new URLSearchParams(location.search).get('seed');if(q)for(const[k,v]of Object.entries(JSON.parse(q)))localStorage.setItem('secure:'+k,v);window.__preview=${JSON.stringify(Object.fromEntries(u.searchParams)).replaceAll('<', '\\u003c')}</script><div id="root"></div><script src="/app.js"></script></body></html>`;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (own?.(req, res, u)) return;
    if (u.pathname === '/__preview') { res.setHeader('content-type', 'text/html'); return res.end(page(u)); }
    // the card form needs the real payment company; the demo shows its page with a made-up amount, and its button pays nothing
    if (req.method === 'GET' && u.pathname.startsWith('/api/m/v1/pay/card/')) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ ok: true, data: CARD })); }
    if (u.pathname === '/app.js') { res.setHeader('content-type', 'text/javascript'); return res.end(readFileSync(bundle)); }
    const p = http.request({ host: '127.0.0.1', port: t.port, path: req.url, method: req.method, headers: { ...Object.fromEntries(Object.entries(req.headers).filter(([k]) => !/^(origin|referer|cookie|sec-)/.test(k))), host: t.host, 'x-real-ip': '203.0.113.200' } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    p.on('error', () => res.writeHead(502).end()); req.pipe(p);
  });
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok({ base: `http://127.0.0.1:${srv.address().port}`, close: () => srv.close() })));
}
