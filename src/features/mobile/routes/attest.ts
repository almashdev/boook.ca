import type { MobileRoute } from '../contract.ts';

// App attestation (Apple App Attest, Google Play Integrity) in place of the web bot check on the app's public forms.
// Pure data: the handlers live in src/server/mobile/attest.ts.
export const ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/attest/challenge', auth: 'public', perMinute: 20, what: 'A signed one-use challenge (5 minutes) the phone signs to prove it is the real app' },
  { method: 'POST', path: '/attest/register', auth: 'public', perMinute: 6, what: 'Register an iPhone app key with its Apple attestation' }
];
