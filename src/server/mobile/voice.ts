import 'server-only';
import { appVoice, MAX_VOICE_BYTES, VOICE_DAILY_CAP } from '@almash/kit/dictation';
import { rpc } from '@/lib/db/repo';
import { requireMobileAdmin } from './admin';
import { readUpload } from './admin/core';
import { fail, json, type Handler } from './kit';

// Speak instead of typing in the phone app, for guests, owners and the team: the recording becomes words and is thrown away.
const GUEST_CLIPS = 20;
const voice: Handler = async ({ req, me }) => {
  const staff = me ? null : await requireMobileAdmin(req), who = me?.id ?? staff?.id ?? null;
  let clip = req;
  if (who && req.method === 'POST') {
    // a signed-in person's recording, read only up to the largest one
    const form = await readUpload(req, MAX_VOICE_BYTES + 64 * 1024);
    if (!form) return fail('bad_request', 'The recording must be under 10 MB.', 413);
    clip = new Request(req.url, { method: 'POST', body: form });
  }
  const r = await appVoice(clip, { who, env: process.env, within: (id) => rpc<boolean>('rate_check', { p_key: `voice:${id}`, p_max: staff ? VOICE_DAILY_CAP : GUEST_CLIPS, p_window: '1 day' }).catch(() => false) });
  return json(r.body as never, r.status);
};
export const HANDLERS: Record<string, Handler> = { 'GET /voice': voice, 'POST /voice': voice };
