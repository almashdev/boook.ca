import { rpc } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { removeFiles, saveUpload, UploadProblem } from '@/server/files';
import { CHARGE, filesOf, NOT_FOUND, queuedCharge, replies, STAY } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// The guest answers a charge after the stay (agree, or say why not), or adds their own photos and documents to it: each file by
// itself, then the files with one label (0190). A plain form sends one file with its label.
export async function POST(req: Request): Promise<Response> {
  const f = await req.formData().catch(() => null);
  const number = String(f?.get('number') ?? ''), charge = String(f?.get('charge') ?? '');
  if (!f || !STAY.test(number) || !CHARGE.test(charge)) return NOT_FOUND();
  const r = replies(req, `/account/stays/${number}`, '#charges');
  const g = await currentGuest();
  if (!g) return r.signIn('/account/sign-in');
  const file = filesOf(f, 'file', 1, r.key)[0];
  return r.run('answered=1', async () => {
    const queued = queuedCharge(g, charge, f, r.key);
    if (queued) return queued;
    if (!file) { await rpc('account_charge_answer', { p_session: g.session, p: { charge, agree: f.get('agree') === 'yes', answer: String(f.get('answer') ?? '') } }); return {}; }
    if (!(await rpc<string | null>('account_charge_upload_ok', { p_session: g.session, p_charge: charge }))) throw new UploadProblem('This charge is already decided.');
    const saved = await saveUpload(file, `charges/${charge}`, true, g.id);
    try { await rpc('account_charge_answer', { p_session: g.session, p: { charge, label: String(f.get('label') ?? ''), ...saved } }); return {}; } catch (e) { await removeFiles([saved.key]); throw e; }
  });
}
