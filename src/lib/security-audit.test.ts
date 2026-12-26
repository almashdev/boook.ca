import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { clientIpFrom, rateAddress } from './identity.ts';
import { noticeFresh } from './webhook-age.ts';
import { foldEmail } from '../features/mobile/contract.ts';

// The code checks of the security audit (docs/security/audit-2026-11.md, checklist docs/almash-port/security-checklist-reel.md).
// The database checks are db/tests/21_security_audit.sql with 01_rls.sql and 02_security.sql.
const root = new URL('../../', import.meta.url).pathname;
const read = (p: string) => readFileSync(join(root, p), 'utf8');
function files(dir: string, ext: RegExp, out: string[] = []): string[] {
  for (const f of readdirSync(join(root, dir))) { const p = `${dir}/${f}`; if (statSync(join(root, p)).isDirectory()) files(p, ext, out); else if (ext.test(f)) out.push(p); }
  return out;
}
const CODE = [...files('src', /\.tsx?$/), ...files('emails/src', /\.ts$/), ...files('apps/boook-native/src', /\.tsx?$/)].filter((f) => !/\.test\.tsx?$/.test(f));

test('11: only the front door\'s address headers are believed, never X-Forwarded-For', () => {
  const h = (o: Record<string, string>) => (n: string) => o[n] ?? null;
  assert.equal(clientIpFrom(h({ 'x-forwarded-for': '1.2.3.4' })), null);
  assert.equal(clientIpFrom(h({ 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '203.0.113.9' })), '203.0.113.9');
  assert.equal(clientIpFrom(h({ 'cf-connecting-ip': '198.51.100.7', 'x-real-ip': '203.0.113.9' })), '198.51.100.7');
  assert.equal(clientIpFrom(h({ 'cf-connecting-ip': '<script>', 'x-real-ip': '2001:db8::1' })), '2001:db8::1');
  for (const f of CODE) assert.doesNotMatch(read(f), /x-forwarded-for/i, f);
  const caddy = read('infra/site.caddy');
  assert.match(caddy, /request_header @client_not_cf -CF-Connecting-IP/);
  assert.match(caddy, /request_header X-Real-IP \{remote_host\}/);
  assert.equal(caddy.match(/import bk_client_ip/g)?.length, 2);   // the site and the slim Supabase set
});

test('rate limits never fail open on the live site: a request without a vouched-for address shares one bucket', () => {
  assert.equal(rateAddress(null, true), '0.0.0.0');
  assert.equal(rateAddress('203.0.113.9', true), '203.0.113.9');
  assert.equal(rateAddress(null, false), null);
  assert.match(read('src/server/capture.ts'), /addressKey\(rateAddress\(who\.ip, isProduction\(\)\)/);
  assert.match(read('src/server/visitor.ts'), /rateIp\(h\)/);
  assert.match(read('src/server/actions/guest.ts'), /'account_link_start', \{ p_email: email, p_rate_key: await rateKeyNow\(\) \}/);
  assert.doesNotMatch(read('src/server/mobile.ts'), /addressKey\(ip,/);
});

test('20 and 2: one way to read an email; look-alikes and over-long addresses are refused', () => {
  assert.equal(foldEmail(' ＧＩＮＡ@Example.TEST '), 'gina@example.test');
  assert.equal(foldEmail('gіna@example.test'), '');     // Cyrillic i
  assert.equal(foldEmail('gina@example.test​'), '');    // zero width space
  assert.equal(foldEmail(`${'a'.repeat(250)}@example.test`), '');
  assert.match(read('src/server/actions/guest.ts'), /const email = foldEmail\(s\(f, 'email'\)\)/);
  assert.match(read('src/server/capture.ts'), /foldEmail\(b\.email\)/);
  assert.match(read('db/migrations/0045_security_audit.sql'), /create trigger email_norm_guard before insert or update of email on app\.customer/);
});

test('bot check: every public form sends a fresh Turnstile answer, asked for when it is sent', () => {
  // the server checks the answer for every form posted to /api/capture, and only there
  const checks = CODE.filter((f) => /verifyTurnstile\(/.test(read(f)));
  assert.deepEqual(checks, ['src/server/capture.ts']);
  const site = read('src/features/site/SiteContext.tsx');
  assert.match(site, /const turnstile = await botToken\(/);
  assert.match(site, /fetch\("\/api\/capture"/);
  // nothing else posts to the form endpoint, and no form reads a widget's hidden field (one-use, not redrawn after a page change)
  for (const f of CODE) if (f !== 'src/features/site/SiteContext.tsx') assert.doesNotMatch(read(f), /\/api\/capture/, f);
  for (const f of CODE) assert.doesNotMatch(read(f), /cf-turnstile-response|className="cf-turnstile"/, f);
  // every form the server knows is sent from a page through sendForm
  const forms = /FORMS = \[([^\]]+)\]/.exec(read('src/server/capture.ts'))![1]!.match(/'([a-z_]+)'/g)!.map((s) => s.slice(1, -1));
  const client = CODE.filter((f) => f.startsWith('src/features/') && /sendForm\(/.test(read(f))).map(read).join('\n');
  for (const name of forms) assert.match(client, new RegExp(`"${name}"`), name);
  // the site key is read at run time, never from the build
  assert.match(read('src/features/site/bot-check.ts'), /fetch\("\/api\/site-key"\)/);
  for (const f of CODE) assert.doesNotMatch(read(f), /process\.env\.NEXT_PUBLIC_/, f);
});

test('webhooks: a recorded SES notice sent again later is refused', () => {
  const now = Date.parse('2026-11-20T12:00:00Z');
  assert.equal(noticeFresh('2026-11-20T11:30:00Z', now), true);
  assert.equal(noticeFresh('2026-11-20T10:30:00Z', now), false);
  assert.equal(noticeFresh('2026-11-20T12:30:00Z', now), false);
  assert.equal(noticeFresh(undefined, now), false);
  assert.match(read('src/app/api/webhooks/ses/route.ts'), /if \(!noticeFresh\(m\.Timestamp\)\)/);
  // anybody can make an Amazon topic: without ours every notice is refused
  assert.match(read('src/app/api/webhooks/ses/route.ts'), /if \(!topicArn\) return new Response\('not configured', \{ status: 503 \}\);[^]*verifySns\(raw, \{ topicArn \}\)/);
  assert.match(read('src/app/api/webhooks/stripe/route.ts'), /readWebhook\(/);
});

test('uploads: every customer upload counts against the customer\'s hourly limit (fails closed)', () => {
  assert.match(read('src/server/files.ts'), /rate_check', \{ p_key: `upload:\$\{customerId\}`[^\n]*\.catch\(\(\) => false\)/);
  // the shared upload module counts for every sender it is told is a customer, and is the only other place that stores one
  assert.match(read('src/server/uploads.ts'), /saveUpload\(o\.file, o\.prefix, o\.pdf, who\.customer \? who\.id : undefined/);
  assert.equal(read('src/server/uploads.ts').match(/saveUpload\(/g)!.length, 1);
  const outside = files('src/app/api', /route\.ts$/).filter((f) => !f.startsWith('src/app/api/staff/'));
  for (const f of outside.filter((x) => /photoRoute\(/.test(read(x)))) assert.match(read(f), /photoRoute\(\{ who: currentGuest, customer: true,/, f);
  for (const f of ['src/server/uploads.ts', 'src/server/mobile/account.ts', 'src/server/mobile/listings.ts']) assert.doesNotMatch(read(f), /customer: false/, f);
  assert.ok(outside.filter((f) => /saveUpload\(|photoRoute\(/.test(read(f))).length >= 5);
  const routes = outside.filter((f) => /saveUpload\(/.test(read(f)));
  for (const f of routes) assert.equal(read(f).match(/saveUpload\(/g)!.length, read(f).match(/saveUpload\([^;]*?, g\.id(?:, true)?\)/g)?.length ?? 0, f);
});

test('3: there is no SAML anywhere (staff sign in through the hub with signed EdDSA tokens)', () => {
  for (const f of CODE) assert.doesNotMatch(read(f), /saml/i, f);
});

test('7: no regex can backtrack catastrophically (no nested unbounded quantifiers)', () => {
  const literal = /\/((?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n])+)\/[dgimsuyv]*/g;
  const nested = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/;
  const bad: string[] = [];
  for (const f of CODE) for (const m of read(f).matchAll(literal)) if (nested.test(m[1]!)) bad.push(`${f}: /${m[1]}/`);
  assert.deepEqual(bad, []);
});

test('13: tokens and codes come from the cryptographic generator; Math.random only moves game animations', () => {
  const allowed = /^(src\/features\/(games\/|site\/PrizeGame\.tsx$)|apps\/boook-native\/src\/screens\/(Games\/|Flows\/FlowsGame\.tsx$))/;   // the prize is drawn by the database before the game starts
  for (const f of CODE) if (!allowed.test(f)) assert.doesNotMatch(read(f), /Math\.random/, f);
});

test('14: shared secrets are compared in constant time', () => {
  for (const f of ['src/app/api/tick/route.ts', 'src/server/mail.ts', 'src/server/break-glass.ts']) assert.match(read(f), /timingSafeEqual/, f);
  for (const f of CODE) assert.doesNotMatch(read(f), /(secret|signature|token)[A-Za-z]*\s*===\s*(req|request|header|h)\b/i, f);
});

test('15 and 17: no custom cipher, no code built from text at run time', () => {
  for (const f of CODE) {
    assert.doesNotMatch(read(f), /createCipheriv|createDecipheriv|aes-\d+-cbc/i, f);
    assert.doesNotMatch(read(f), /\beval\(|new Function\(/, f);
  }
});

test('18 and 19: no XML parser and no WebSocket server (live updates are polled with the session)', () => {
  const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };
  for (const d of Object.keys(pkg.dependencies)) assert.doesNotMatch(d, /xml|sax|^ws$|socket\.io/i, d);
  for (const f of CODE) assert.doesNotMatch(read(f), /DOMParser|XMLParser|new WebSocket|WebSocketServer/, f);
});

test('1 and 9: the front door is Caddy with one proxy chain, and the image is a current Node 22', () => {
  assert.match(read('infra/Dockerfile'), /FROM node:22-bookworm-slim/);
  assert.match(read('infra/site.caddy'), /request_header X-Forwarded-Host \{host\}/);
});

// audit of December 24, 2026 (docs/security/audit-2026-12-24.md)
test('redirects name the site\'s own address, never the address inside the request', () => {
  for (const f of CODE) assert.doesNotMatch(read(f), /redirect\([^;]*\breq(uest)?\.(url|nextUrl)/, f);
});

test('the front door keeps email addresses and private links out of its log', () => {
  const caddy = read('infra/site.caddy');
  assert.equal(caddy.match(/format filter/g)?.length, 2);
  assert.doesNotMatch(caddy, /^\t\tformat console/m);
  const m = caddy.match(/request>uri regexp "([^"]+)" "([^"]+)"/)!;
  const clean = (u: string) => u.replace(new RegExp(m[1]!, 'g'), m[2]!.replace('${1}', '$1'));
  assert.equal(clean('/api/unsubscribe?e=guest%40example.test&t=abc'), '/api/unsubscribe?e=hidden&t=hidden');
  assert.equal(clean(`/offer/${'ab'.repeat(32)}?page=2`), '/offer/hidden?page=2');
});

test('the same goes for the headers that repeat an address: redirects, and the page router\'s own', () => {
  const caddy = read('infra/site.caddy');
  const hide = /request>uri (regexp .+)/.exec(caddy)![1]!;
  for (const h of ['request>headers>Referer', 'request>headers>Next-Url', 'resp_headers>Location', 'resp_headers>X-Action-Redirect', 'resp_headers>Link', 'resp_headers>Refresh']) assert.equal(caddy.split(`${h} ${hide}`).length, 3, h);
  assert.equal(caddy.match(/request>headers>Next-Router-State-Tree delete/g)?.length, 2);
});

test('the open error endpoint has one small bucket per address, so nobody can fill the site\'s error list', () => {
  for (const f of ['src/app/api/track/route.ts']) {
    const s = read(f), limit = s.search(/rate_check', \{ p_key: `crash:\$\{key \?\? 'none'\}`, p_max: 10, p_window: '1 hour' \}\)\.catch\(\(\) => false\)/);
    assert.ok(limit > 0 && limit < s.indexOf("rpc('site_error_log'"), f);
  }
});

test('signing out ends every kind of app session, the emergency one too', () => {
  assert.match(read('src/server/mobile/staff.ts'), /'POST \/staff\/auth\/sign-out'[^\n]*s\.token_hash \? endSession\(s\.token_hash\) : rpc\('session_end', \{ p_sid: s\.sid/);
});
