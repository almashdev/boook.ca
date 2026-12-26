import 'server-only';
import { after } from 'next/server';
import { createSignDocs } from '@almash/kit/sign-docs/server';
import type { SignMail } from '@almash/kit/sign-docs';
import { crossSiteWriteRefused } from '@almash/kit/security';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { clientIp, env, origin } from './env';
import { fileStore } from './files';
import { queueMail } from './mail';
import { door, type Staff } from './session';

/** An address that bounced gets nothing, and staff are told so at once: the answer is false. */
async function mail(m: SignMail & { url: string }): Promise<boolean> {
  const category = m.code === 'staff_document_signed' ? 'staff' : 'transactional';
  try {
    if (!(await rpc<boolean>('email_may_send', { p_address: m.to, p_category: category }))) return false;
    await queueMail(m.to, m.code, { ...m.vars, url: m.url });
    return true;
  } catch (e) { console.error(`email ${m.code} was not queued: ${e instanceof Error ? e.name : 'error'}`); return false; }
}

// Documents to sign (kit sign-docs, REQ-112). The database decides who sees what; the kit moves the PDFs, makes the signed
// copy and answers the requests.
export const signDocs = createSignDocs<Staff>({
  door: (staff, kind, name, p) => door(staff, kind, name, p),
  rpc: (fn, args) => rpc(fn as 'sign_page', args as never),
  store: () => fileStore(),
  mail,
  isRefusal: (e) => e instanceof DbRefusal && e.shown,
  origin: () => origin(),
  // the proxy refuses a write from another website first; this one stays for a route that is ever left out of it
  crossSite: (req) => { const u = new URL(req.url); return crossSiteWriteRefused(req.method, `${u.protocol}//${req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? u.host}${u.pathname}`, req.headers.get('origin'), req.headers.get('sec-fetch-site')); },
  clientIp,
  salt: env('VISITOR_SALT') ?? env('SESSION_SECRET') ?? 'local',
  timeZone: 'America/Toronto',
  base: '/staff/documents',
  later: (work) => after(work)
});
