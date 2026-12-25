import 'server-only';
import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { rpc } from '@/lib/db/repo';
import { env, rateIp } from './env';

/** The visitor key: a salted hash of the address and browser that changes every day. No cookie, nothing personal stored. */
export async function visitorKey(h: Headers): Promise<string | null> {
  const ip = rateIp(h);
  return ip ? addressKey(`${ip}|${h.get('user-agent') ?? ''}`, env('VISITOR_SALT') ?? 'local') : null;
}

/** The key a public form is counted under: the address alone, so another browser is no way around a limit. */
export const visitorRate = async (): Promise<string | null> => addressKey(rateIp(await headers()), env('VISITOR_SALT') ?? 'local');
/** One visitor's tries at one thing, on the shared limiter (a limiter that does not answer lets nobody in). */
export const visitorWithin = async (what: string, max: number, window: string): Promise<boolean> => rpc<boolean>('rate_check', { p_key: `visitor:${what}:${(await visitorRate()) ?? 'none'}`, p_max: max, p_window: window }).catch(() => false);
