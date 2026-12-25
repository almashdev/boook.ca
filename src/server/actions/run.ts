import 'server-only';
import { revalidatePath } from 'next/cache';
import { redirect } from './go';
import { safeNext } from '@almash/kit/security';
import { DbRefusal } from '@/lib/db/repo';
import { door, requireStaff } from '../session';

// Every staff write goes through the door (the database checks the role, the second step and the rule, and audits it).
// A refusal comes back to the same page in the database's own plain words; what was typed stays in the URL-free form.
export const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
export async function run(f: FormData, call: 'staff_do' | 'admin_do', name: string, p: Record<string, unknown>, after?: (r: Record<string, unknown>) => Promise<string | void>): Promise<never> {
  const back = safeNext(s(f, 'back'), '/staff');
  const staff = await requireStaff(back);
  let to = back;
  try {
    const r = await door<Record<string, unknown>>(staff, call, name, p);
    if (call === 'admin_do') revalidatePath('/', 'layout');   // the public pages kept for a while show the save at once
    to = (await after?.(r)) || back;
  } catch (e) {
    if (!(e instanceof DbRefusal)) throw e;
    redirect(`${back}${back.includes('?') ? '&' : '?'}error=${encodeURIComponent(e.message)}`);
  }
  redirect(`${to}${to.includes('?') ? '&' : '?'}ok=1`);
}
