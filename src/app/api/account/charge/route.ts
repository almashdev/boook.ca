import { DbRefusal, rpc } from '@/lib/db/repo';
import { removeFiles, saveUpload, UploadProblem, type Saved } from '@/server/files';
import { currentGuest } from '@/server/guest';

export const dynamic = 'force-dynamic';
// The guest answers a charge after the stay (agree, or say why not), or adds their own photo or document to it.
export async function POST(req: Request): Promise<Response> {
  const f = await req.formData().catch(() => null);
  const number = String(f?.get('number') ?? ''), charge = String(f?.get('charge') ?? '');
  if (!/^BK-\d{4,9}$/.test(number) || !/^BKC-\d{4,9}$/.test(charge)) return new Response('Not found', { status: 404 });
  const back = `/account/stays/${number}`;
  const go = (q: string) => new Response(null, { status: 303, headers: { location: `${back}?${q}#charges`, 'cache-control': 'no-store' } });
  const g = await currentGuest();
  if (!g) return new Response(null, { status: 303, headers: { location: `/account/sign-in?next=${encodeURIComponent(back)}` } });
  const file = f!.get('file');
  let saved: Saved | null = null;
  try {
    if (file instanceof File && file.size > 0) {
      if (!(await rpc<string | null>('account_charge_upload_ok', { p_session: g.session, p_charge: charge }))) return go(`error=${encodeURIComponent('This charge is already decided.')}`);
      saved = await saveUpload(file, `charges/${charge}`, true, g.id);
      await rpc('account_charge_answer', { p_session: g.session, p: { charge, label: String(f!.get('label') ?? ''), ...saved } });
    } else await rpc('account_charge_answer', { p_session: g.session, p: { charge, agree: f!.get('agree') === 'yes', answer: String(f!.get('answer') ?? '') } });
  } catch (e) {
    if (saved) await removeFiles([saved.key]);
    if (e instanceof UploadProblem || e instanceof DbRefusal) return go(`error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  return go('answered=1');
}
