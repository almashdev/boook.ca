import { addReceipt } from '@/server/receipts';
import { UploadProblem } from '@/server/files';
import { currentStaff, door } from '@/server/session';
import { filesOf, replies, UUID } from '@/server/uploads';
import { DbRefusal } from '@/lib/db/repo';

export const dynamic = 'force-dynamic';
// An expense with its receipt, in one form; or a receipt for an expense that is there (0281). A file is too large for a server action.
export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  const f = await req.formData().catch(() => null), r = replies(req, '/staff/expenses');
  if (!staff) return r.signIn('/sso/start');
  if (!f) return r.no('The file is too large. Send a smaller photo.');
  const v = (k: string) => { const x = f.get(k); return typeof x === 'string' ? x.trim() : ''; }, file = filesOf(f, 'receipt', 1, r.key)[0], id = v('id');
  if (id) return UUID.test(id) && file ? r.run('ok=1', () => addReceipt(staff, id, file, r.key)) : r.no('Choose a photo or a PDF.');
  return r.run('ok=1', async () => {
    const e = await door<{ id: string }>(staff, 'staff_do', 'expense_add', { listing_id: v('listing_id'), amount: v('amount'), category: v('category'), note: v('note'), spent_on: v('spent_on'), charge_owner: f.get('charge_owner') === 'on', paid_with: v('paid_with') });
    if (!file) return { id: e.id };
    try { return await addReceipt(staff, e.id, file, r.key); } catch (x) {
      if (x instanceof UploadProblem || x instanceof DbRefusal) throw new UploadProblem(`The expense is saved, but its receipt is not: ${x.message} Add it in the list below.`);
      throw x;
    }
  });
}
