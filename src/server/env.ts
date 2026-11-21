import 'server-only';
import { clientIpFrom, rateAddress } from '@/lib/identity';

export const env = (k: string): string | undefined => { const v = process.env[k]; return v && v.trim() ? v.trim() : undefined; };
export const SLUG = 'boook';
export const isProduction = () => env('APP_ENV') === 'production';
export const origin = () => (env('APP_URL') ?? 'https://boook.ca').replace(/\/$/, '');
/** The visitor's address as our front door reports it (CF-Connecting-IP, then X-Real-IP, nothing else). */
export const clientIp = (h: Headers): string | null => clientIpFrom((n) => h.get(n));
/** The address a rate limit counts: never null on the live site, so a limit never fails open (see rateAddress). */
export const rateIp = (h: Headers): string | null => rateAddress(clientIp(h), isProduction());
