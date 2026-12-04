'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { DbRefusal, rpc } from '@/lib/db/repo';
import { requireAdmin } from '../session';

// Admin > Self-healing and the Admin's email rules (0057, kit heal and admin-email-quiet): the staff id is the signed-in
// Admin's; the database checks the Admin again.
const back = (ok: boolean, m: string): never => redirect(`/admin/self-healing?ok=${ok ? 1 : 0}&m=${encodeURIComponent(m)}`);
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
async function run(name: 'heal_resolve' | 'heal_save_fix' | 'heal_playbook_toggle', p: Record<string, unknown>, done: string): Promise<void> {
  const me = await requireAdmin('/admin/self-healing');
  try { await rpc(name, { p_by: me.id, p }); } catch (e) { back(false, e instanceof DbRefusal ? e.message : 'That did not save. Try again.'); }
  back(true, done);
}
export async function healResolve(f: FormData): Promise<void> { await run('heal_resolve', { incident: s(f, 'incident'), note: s(f, 'note') }, 'Resolved.'); }
export async function healSaveFix(f: FormData): Promise<void> { await run('heal_save_fix', { incident: s(f, 'incident'), action: s(f, 'action') }, 'Saved to the fix library and resolved.'); }
export async function healToggle(f: FormData): Promise<void> { await run('heal_playbook_toggle', { id: s(f, 'id'), enabled: s(f, 'enabled') === 'true' }, s(f, 'enabled') === 'true' ? 'Switched on.' : 'Switched off.'); }
export async function emailRuleSet(f: FormData): Promise<void> {
  const me = await requireAdmin('/admin/settings');
  await rpc('admin_email_rule_set', { p_by: me.id, p: { template: s(f, 'template'), mode: s(f, 'mode') || null } });
  revalidatePath('/admin/settings');
}
