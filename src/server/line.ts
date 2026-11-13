import 'server-only';
import { rpc } from '@/lib/db/repo';
import { env } from './env';

// The shared Almash phone line. One number serves every business, so it is never typed in this site: it is read from
// the hub's settings (GET <LINE_FEED_URL or https://almash.ca>/api/line, answering { phone_e164 }) every ten minutes,
// and the hub may also push it (POST /internal/v1/settings/line, signed). The value is kept in the database, so the
// buttons keep working while the hub is away. Until the hub provides a number the Call, Text and WhatsApp buttons
// are not shown.
export async function syncLine(): Promise<{ changed: boolean; reached: boolean }> {
  const host = (env('LINE_FEED_URL') ?? 'https://almash.ca').replace(/\/$/, '');
  let phone: string | null;
  try {
    const r = await fetch(`${host}/api/line?business=boook`, { signal: AbortSignal.timeout(4000), headers: { accept: 'application/json' } });
    if (!r.ok) return { changed: false, reached: false };
    const body = (await r.json()) as { phone_e164?: unknown };
    if (body.phone_e164 === null) phone = null;
    else if (typeof body.phone_e164 === 'string' && /^\+[0-9]{8,15}$/.test(body.phone_e164)) phone = body.phone_e164;
    else return { changed: false, reached: true };     // an answer that is not a number changes nothing
  } catch { return { changed: false, reached: false }; }
  const r = await rpc<{ changed: boolean }>('hub_line_set', { p_phone: phone });
  return { changed: r.changed, reached: true };
}

/** Deep links for the public buttons. `from` is always the shared line; there are no per-person numbers. */
export const lineLinks = (e164: string) => ({ call: `tel:${e164}`, text: `sms:${e164}`, whatsapp: `https://wa.me/${e164.replace(/\D/g, '')}` });
