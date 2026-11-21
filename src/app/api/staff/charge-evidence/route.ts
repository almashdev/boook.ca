import { safeNext } from '@almash/kit/security';
import { DbRefusal } from '@/lib/db/repo';
import { removeFiles, saveUpload, UploadProblem, type Saved } from '@/server/files';
import { currentStaff, door } from '@/server/session';

export const dynamic = 'force-dynamic';
// Staff add a photo or a PDF (an invoice, a noise complaint) to an open charge. Type from the bytes, key made here.
export async function POST(req: Request): Promise<Response> {
  const staff = await currentStaff();
  const f = await req.formData().catch(() => null);
  const back = safeNext(typeof f?.get('back') === 'string' ? String(f!.get('back')) : '', '/staff');
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${back}${back.includes('?') ? '&' : '?'}${q}#charges`, 'cache-control': 'no-store' } });
  if (!staff) return new Response(null, { status: 303, headers: { location: `/sso/start?next=${encodeURIComponent(back)}` } });
  const id = String(f?.get('charge_id') ?? '');
  const file = f?.get('file');
  if (!/^[0-9a-f-]{36}$/.test(id) || !(file instanceof File) || file.size === 0) return go(`error=${encodeURIComponent('Choose a photo or a PDF.')}`);
  let saved: Saved | null = null;
  try {
    const number = (await door<{ charge: { number: string } } | null>(staff, 'staff_read', 'charge_kit', { id }))?.charge.number;
    if (!number) return go(`error=${encodeURIComponent('That charge was not found.')}`);
    saved = await saveUpload(file, `charges/${number}`, true);
    await door(staff, 'staff_do', 'charge_evidence', { charge_id: id, kind: 'upload', label: String(f?.get('label') ?? ''), ...saved });
  } catch (e) {
    if (saved) await removeFiles([saved.key]);
    if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  return go('ok=1');
}
