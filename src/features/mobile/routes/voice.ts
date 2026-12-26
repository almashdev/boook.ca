import type { MobileRoute } from '../contract.ts';

// Speak instead of typing (REQ-112). Pure data: the handler lives in src/server/mobile/voice.ts and asks for a guest, owner or staff session itself.
export const ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/voice', auth: 'public', perMinute: 60, what: 'Signed in: can this phone speak instead of type' },
  { method: 'POST', path: '/voice', auth: 'public', perMinute: 20, what: 'Signed in: a recording becomes words and is thrown away' }
];
