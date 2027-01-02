'use server';

import type { Accounts } from '@/lib/accounts';
import { DbRefusal } from '@/lib/db/repo';
import { door, requireStaff } from '../session';
import { run, s } from './run';

// The Admin's page Accounts and the wording of the guest agreement (0290, 0291). The database decides who may and what is refused.
export async function accountsFind(_last: unknown, f: FormData): Promise<{ q: string; data: Accounts | null; error: string | null }> {
  const staff = await requireStaff('/staff/accounts'), q = s(f, 'q').slice(0, 80);
  try { return { q, data: await door<Accounts>(staff, 'admin_read', 'accounts', { q }), error: null }; }
  catch (e) { if (!(e instanceof DbRefusal)) throw e; return { q, data: null, error: e.message }; }
}
export async function customerMerge(f: FormData) { return run(f, 'admin_do', 'customer_merge', { keep: s(f, 'keep'), drop: s(f, 'drop') }, async (r) => `/staff/accounts?id=${r.id}`); }
export async function agreementPublish(_last: unknown, f: FormData): Promise<{ body: string; error: string | null; version: string | null }> {
  const staff = await requireStaff('/staff/agreements'), body = s(f, 'body');
  // what was typed comes back with the reason: nobody writes an agreement twice
  try { return { body, error: null, version: (await door<{ version: string }>(staff, 'admin_do', 'agreement_publish', { body, note: s(f, 'note'), from: s(f, 'from'), reviewed: f.get('reviewed') === 'on' })).version }; }
  catch (e) { if (!(e instanceof DbRefusal)) throw e; return { body, error: e.message, version: null }; }
}
