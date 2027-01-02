import 'server-only';
import { addOnce } from './uploads';
import { removeFiles } from './files';
import { door, type Staff } from './session';

/** The receipt of an expense (0281): one photo or PDF, kept in the private store. The one it replaces is removed. */
export async function addReceipt(staff: Staff, id: string, file: File, key: string | null): Promise<Record<string, unknown>> {
  let before: string | null = null;
  const r = await addOnce({ id: staff.id, customer: false }, { place: 'expense-receipt', key, file, prefix: `expenses/${id}`, pdf: true }, async (saved) => {
    const x = await door<{ id: string; before: string | null }>(staff, 'staff_do', 'expense_receipt', { id, ...saved });
    before = x.before;
    return { id: x.id };
  });
  if (before) await removeFiles([before]);
  return r;
}
