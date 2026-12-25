import type { MobileRoute } from '../contract';

// Native API routes for the content slice (REQ-094). Pure data: the handlers live in src/server/mobile/content.ts.
export const ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/content/page', auth: 'public', perMinute: 300, what: 'A public page of the site as typed blocks (?path=/about)' }
];
