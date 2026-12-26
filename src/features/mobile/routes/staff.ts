import type { MobileRoute } from '../contract.ts';

// Native API routes for the staff slice (REQ-094). Pure data: the handlers live in src/server/mobile/staff.ts.
// Sign-in: the person signs in on the site (hub SSO and the second step), the site hands the app a one-time code, and
// POST /staff/auth/redeem trades it for a bearer session (docs/apps/staff-signin.md). Every other route needs that session.
export const ROUTES: readonly MobileRoute[] = [
  { method: 'POST', path: '/staff/auth/start', auth: 'public', perMinute: 10, what: 'A PKCE verifier, its challenge and a state for one staff sign-in; the app opens the site sign-in with the challenge' },
  { method: 'POST', path: '/staff/auth/redeem', auth: 'public', perMinute: 10, what: 'One-time code and PKCE verifier to a staff session token' },
  { method: 'POST', path: '/staff/auth/sign-out', auth: 'staff', perMinute: 20, what: 'Ends this staff session on this phone' },
  { method: 'GET', path: '/staff/menu', auth: 'staff', perMinute: 60, what: 'The staff member, their role, their tabs and the pages their role may open' },
  { method: 'GET', path: '/staff/screen', auth: 'staff', perMinute: 300, what: 'One staff screen by its site path (data, filters, text and buttons), role-gated' },
  { method: 'GET', path: '/staff/live-map', auth: 'staff', perMinute: 60, what: 'The Live map of the Visitors page: all of it, who is here now (?now=1), or all of it after something new came in (?since=)' },
  { method: 'POST', path: '/staff/bug-report', auth: 'staff', perMinute: 60, what: 'A report of a problem, or one picture ahead of it' },
  { method: 'POST', path: '/staff/act', auth: 'staff', perMinute: 90, what: 'One staff write through the same door call the site uses; money writes need a fresh second step' },
  { method: 'POST', path: '/staff/upload', auth: 'staff', perMinute: 120, what: 'Photos for a turnover, a check-in visit or a property review' },
  { method: 'GET', path: '/staff/file/:id', auth: 'staff', perMinute: 300, what: 'A stored staff file (guest ID, turnover photo), or a property photo with ?of=photo, after the database allows it' }
];
