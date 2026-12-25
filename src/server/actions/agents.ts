'use server';

import { redirect } from 'next/navigation';
import { deskAction } from '@almash/kit/agents';
import { DbRefusal } from '@/lib/db/repo';
import { agentDesk } from '../agents';
import { requireStaff } from '../session';

const PAGES = new Set(['/staff/agents', '/admin/agents']);
/** Every button of the Agents page. A refusal comes back to the page in the database's own words. */
export async function agentAct(page: string, f: FormData): Promise<void> {
  const back = PAGES.has(page) ? page : '/staff/agents';
  const staff = await requireStaff(back);
  const a = deskAction(f);
  let said = a ? 'ok=1' : 'error=That%20action%20is%20not%20available.';
  try { if (a) await agentDesk(staff, a); } catch (e) { if (!(e instanceof DbRefusal)) throw e; said = `error=${encodeURIComponent(e.message)}`; }
  redirect(`${back}?${said}`);
}
