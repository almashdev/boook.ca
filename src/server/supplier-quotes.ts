import 'server-only';
import { crossSiteWriteRefused } from '@almash/kit/security';
import { createSupplierQuotes } from '@almash/kit/supplier-quotes/server';
import { DbRefusal } from '@/lib/db/repo';
import { fileStore } from './files';
import { door, type Staff } from './session';

// Supplier prices side by side (kit supplier-quotes, REQ-112): a repair, or supplies. The database decides who works with them.
export const supplierQuotes = createSupplierQuotes<Staff>({
  door: (staff, kind, name, p) => door(staff, kind, name, p),
  store: () => { const s = fileStore(); if (!s) throw new Error('no file store'); return s; },
  isRefusal: (e) => e instanceof DbRefusal && e.shown,
  // the proxy refuses a write from another website first; this one stays for a route that is ever left out of it
  crossSite: (req) => { const u = new URL(req.url); return crossSiteWriteRefused(req.method, `${u.protocol}//${req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? u.host}${u.pathname}`, req.headers.get('origin'), req.headers.get('sec-fetch-site')); }
});
