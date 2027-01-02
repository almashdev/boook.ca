import { rpc } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { addOnce, filesOf, NOT_FOUND, replies } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// A file an owner sends for a check (0289). Checked by its bytes, stored under a key made on the server; the database records it
// for this owner, or refuses and the file goes.
export async function POST(req: Request): Promise<Response> {
  const who = await currentGuest();
  const f = await req.formData().catch(() => null);
  if (!f) return NOT_FOUND();
  const r = replies(req, '/owner/documents', '#files');
  if (!who) return r.signIn('/account/sign-in');
  const file = filesOf(f, 'file', 1, r.key)[0], t = (k: string) => String(f.get(k) ?? '').slice(0, 40);
  if (!file) return r.no('Choose a photo or a PDF.');
  return r.run('ok=1', () => addOnce({ id: who.id, customer: true }, { place: 'owner-file', key: r.key, file, prefix: `owner-files/${who.id}`, pdf: true },
    (saved) => rpc('owner_file_add', { p_session: who.session, p: { kind: t('kind'), listing_id: t('listing_id'), expires_on: t('expires_on'), ...saved } })));
}
