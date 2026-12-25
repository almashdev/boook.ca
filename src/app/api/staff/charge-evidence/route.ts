import { safeNext } from '@almash/kit/security';
import { removeFiles, saveUpload, UploadProblem, type Saved } from '@/server/files';
import { currentStaff, door } from '@/server/session';
import { addStaffEvidence, filesOf, holdFile, idsOf, replies, UUID } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// Staff add photos or PDFs (an invoice, a noise complaint) to an open charge: each file by itself, then the files with one label
// (0192). A plain form sends one file with its label. Type from the bytes, key made on the server.
export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  const f = await req.formData().catch(() => null);
  const r = replies(req, safeNext(typeof f?.get('back') === 'string' ? String(f!.get('back')) : '', '/staff'), '#charges');
  if (!staff) return r.signIn('/sso/start');
  const id = String(f?.get('charge_id') ?? ''), file = f ? filesOf(f, 'file', 1, r.key)[0] : undefined, ids = f ? idsOf(f) : [];
  if (!f || !UUID.test(id) || (!file && !ids.length)) return r.no('Choose a photo or a PDF.');
  return r.run('ok=1', async () => {
    const charge = (await door<{ charge: { number: string; status: string } } | null>(staff, 'staff_read', 'charge_kit', { id }))?.charge;
    if (!charge) throw new UploadProblem('That charge was not found.');
    const put = (saved: Saved) => door(staff, 'staff_do', 'charge_evidence', { charge_id: id, kind: 'upload', label: String(f.get('label') ?? ''), ...saved });
    if (!file) return addStaffEvidence(staff.id, charge.number, ids, r.key, put);
    if (r.key) return holdFile({ id: staff.id, customer: false }, { key: r.key, file, prefix: `charges/${charge.number}`, pdf: true });
    const saved = await saveUpload(file, `charges/${charge.number}`, true);
    try { await put(saved); } catch (e) { await removeFiles([saved.key]); throw e; }
  });
}
