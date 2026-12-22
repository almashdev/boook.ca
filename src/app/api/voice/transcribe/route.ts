import { handleVoiceUpload, VOICE_DAILY_CAP } from '@almash/kit/dictation';
import { rpc } from '@/lib/db/repo';
import { currentStaff } from '@/server/session';

// Speak instead of typing (REQ-112, kit dictation): a staff member's recording becomes text and is thrown away. 60 clips a
// person a day. The proxy refuses cross-site writes. Never cached.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
export async function POST(req: Request): Promise<Response> {
  const me = await currentStaff();
  if (!me) return Response.json({ ok: false, message: 'Sign in first.' }, { status: 401, headers: H });
  if (!(await rpc<boolean>('rate_check', { p_key: `voice:${me.id}`, p_max: VOICE_DAILY_CAP, p_window: '1 day' }).catch(() => false))) return Response.json({ ok: false, message: "You have used today's voice limit. Type it, or try again tomorrow." }, { status: 429, headers: H });
  const r = await handleVoiceUpload(await req.formData().catch(() => null), process.env);
  return Response.json(r.body, { status: r.status, headers: H });
}
