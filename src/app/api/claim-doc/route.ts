import { claimWords } from '@almash/kit/claim';
import { saveClaimDoc } from '@/server/claim';
import { MAX_UPLOAD_BYTES, UploadProblem } from '@/server/files';
import { visitorWithin } from '@/server/visitor';

// A document for a claim, from the page "Claim this business" and from the app. The key came with the answer of the form; the
// type is read from the bytes and the storage key is made on the server.
export const dynamic = 'force-dynamic';
const no = (message: string, status: number) => Response.json({ ok: false, message, error: message }, { status });
export async function POST(req: Request): Promise<Response> {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES + 4096) return no('That file is too large. Use one under 12 MB.', 413);
  if (!(await visitorWithin('claim-doc', 10, '1 hour'))) return no('Too many tries. Wait a few minutes.', 429);
  const f = await req.formData().catch(() => null), doc = f?.get('doc');
  if (!(doc instanceof File) || !doc.size) return no('Choose a file first.', 400);
  try { await saveClaimDoc(String(f!.get('key') ?? ''), doc); } catch (e) { if (e instanceof UploadProblem) return no(e.message, 422); throw e; }
  return Response.json({ ok: true, message: claimWords('BOOOK').docDone });
}
