import 'server-only';
import { addressKey } from '@almash/kit/security';
import { env, rateIp } from './env';

/** The visitor key: a salted hash of the address and browser that changes every day. No cookie, nothing personal stored. */
export async function visitorKey(h: Headers): Promise<string | null> {
  const ip = rateIp(h);
  return ip ? addressKey(`${ip}|${h.get('user-agent') ?? ''}`, env('VISITOR_SALT') ?? 'local') : null;
}
