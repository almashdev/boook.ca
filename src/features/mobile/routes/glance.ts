import type { MobileRoute } from '../contract.ts';

// The widget and the Lock Screen and Dynamic Island card (REQ-120). Pure data: the handlers live in src/server/mobile/glance.ts.
export const ROUTES: readonly MobileRoute[] = [
  { method: 'POST', path: '/glance', auth: 'guest', perMinute: 30, what: 'Guest or owner: this phone, and what its widget and card show' },
  { method: 'POST', path: '/glance/card', auth: 'guest', perMinute: 30, what: 'Guest or owner: a card runs on this phone, or is over' },
  { method: 'POST', path: '/staff/glance', auth: 'staff', perMinute: 30, what: 'Staff and crew: this phone, and what its widget and card show' },
  { method: 'POST', path: '/staff/glance/card', auth: 'staff', perMinute: 30, what: 'Crew: a card runs on this phone, or is over' },
  { method: 'POST', path: '/glance/forget', auth: 'public', perMinute: 20, what: 'Nobody is signed in on this phone: forget it (its own secret alert address is the proof)' }
];
