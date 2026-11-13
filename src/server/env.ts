import 'server-only';

export const env = (k: string): string | undefined => { const v = process.env[k]; return v && v.trim() ? v.trim() : undefined; };
export const SLUG = 'boook';
export const isProduction = () => env('APP_ENV') === 'production';
export const origin = () => (env('APP_URL') ?? 'https://boook.ca').replace(/\/$/, '');
/** The visitor's address as the proxy in front gives it (Cloudflare, then Caddy). */
export const clientIp = (h: Headers): string | null => h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
