// The words for a device in the notice of a new sign-in: the browser and the system, never a version or an address.
const OS: Array<[RegExp, string]> = [[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Macintosh|Mac OS/, 'a Mac'], [/CrOS/, 'a Chromebook'], [/Linux/, 'Linux']];
const BROWSER: Array<[RegExp, string]> = [[/BoookApp\//, 'The BOOOK app'], [/Edg(A|iOS)?\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser\//, 'Samsung Internet'], [/Firefox\/|FxiOS\//, 'Firefox'], [/Chrome\/|CriOS\//, 'Chrome'], [/Safari\//, 'Safari']];
export function deviceLabel(ua: string | null | undefined): string {
  const of = (list: Array<[RegExp, string]>) => list.find(([r]) => r.test(ua ?? ''))?.[1], os = of(OS);
  return `${of(BROWSER) ?? 'A browser'}${os ? ` on ${os}` : ''}`;
}
/** The phone app says its own system. */
export const appLabel = (platform: unknown): string => `The BOOOK app on ${platform === 'ios' ? 'iPhone or iPad' : 'Android'}`;
export const isDeviceId = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);
