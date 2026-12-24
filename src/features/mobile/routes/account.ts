import type { MobileRoute } from '../contract.ts';

// Native API routes for the account slice (REQ-094): the guest account, the owner portal, the investor portal and the
// partner page. Pure data: the handlers live in src/server/mobile/account.ts (logic in src/server/mobile/account/).
const g = (method: 'GET' | 'POST', path: string, perMinute: number, what: string): MobileRoute => ({ method, path, auth: 'guest', perMinute, what });
const p = (method: 'GET' | 'POST', path: string, perMinute: number, what: string): MobileRoute => ({ method, path, auth: 'public', perMinute, what });

export const ROUTES: readonly MobileRoute[] = [
  // guest account
  g('POST', '/account/fix', 20, 'Change my name or phone'),
  g('POST', '/account/delete', 3, 'Delete my account (type the word delete)'),
  g('GET', '/account/export', 6, 'Everything BOOOK holds about me, as one file'),
  g('GET', '/account/rewards', 60, 'BOOOK Rewards: balance, tier, codes, history'),
  g('POST', '/rewards/redeem', 10, 'Make a rewards code from points'),
  g('POST', '/rewards/cancel', 10, 'Give an open code back for its points'),
  g('POST', '/rewards/birthday', 6, 'Save my birthday (once)'),
  // one stay
  g('GET', '/stays/:id/more', 120, 'A stay: photo ID, arriving, problems, messages, claims, review, monthly check-in'),
  g('POST', '/stays/:id/contact', 20, 'Save a second contact for the stay'),
  g('POST', '/stays/:id/checkin-pick', 20, 'Pick a time for the monthly check-in visit'),
  g('POST', '/stays/:id/cancel', 6, 'Ask to cancel the stay'),
  g('POST', '/stays/:id/self-check', 20, 'I have arrived / I have left'),
  g('POST', '/stays/:id/claim', 10, 'Accept or answer a damage claim'),
  g('POST', '/stays/:id/review', 6, 'Post my review'),
  g('POST', '/stays/:id/chat', 30, 'Message our team about the stay'),
  g('POST', '/stays/:id/issue', 10, 'Report a problem, with photos'),
  g('POST', '/stays/:id/guest-id', 6, 'Send my photo ID'),
  g('POST', '/stays/:id/arrival-photos', 10, 'Photos on arrival'),
  g('POST', '/stays/:id/tip', 6, 'Leave a tip for the cleaning team'),
  g('POST', '/charges/upload', 10, 'Add my own photo or document to a charge'),
  g('GET', '/charges/:id/kit', 20, 'The dispute kit of a charge (PDF)'),
  g('GET', '/evidence/:id', 60, 'One evidence file of a charge'),
  // owner portal (the database checks that the person is an owner)
  g('GET', '/owner/stays', 60, 'Every stay at my properties, with my share'),
  g('GET', '/owner/payouts', 60, 'My bank account and payouts'),
  g('POST', '/owner/bank', 6, 'Save my bank account (encrypted before it is stored)'),
  g('POST', '/owner/payout-setup', 6, 'Open the payout account setup'),
  g('POST', '/owner/payout-check', 12, 'Check the payout account again'),
  g('GET', '/owner/documents', 60, 'My agreements'),
  g('GET', '/owner/statements', 60, 'My statements'),
  g('GET', '/owner/statements/:id', 60, 'One statement'),
  g('GET', '/owner/updates', 60, 'My owner updates'),
  g('POST', '/owner/updates/read', 20, 'Mark all owner updates as read'),
  g('POST', '/owner/profile', 20, 'Save my owner profile'),
  g('GET', '/owner/cities', 30, 'Cities for a new property'),
  g('POST', '/owner/properties', 10, 'Start a new property'),
  g('GET', '/owner/properties/:id', 60, 'One property: details, photos, calendar, steps, agreement'),
  g('POST', '/owner/properties/:id/save', 20, 'Save property details'),
  g('POST', '/owner/properties/:id/submit', 6, 'Send the property for review'),
  g('POST', '/owner/properties/:id/photos', 10, 'Add property photos'),
  g('GET', '/owner/photos/:id', 120, 'One of my property photos'),
  g('POST', '/owner/properties/:id/photo-change', 30, 'Make cover, move or remove a photo'),
  g('POST', '/owner/properties/:id/photo-edit', 30, 'Turn, crop or brighten a photo'),
  g('POST', '/owner/properties/:id/own-stay', 10, 'Block my own stay'),
  g('POST', '/owner/properties/:id/own-stay-cancel', 10, 'Cancel my own stay'),
  g('POST', '/owner/properties/:id/offline', 6, 'Ask to take the property offline'),
  g('GET', '/owner/properties/:id/sign', 30, 'The QR code sign for a property'),
  // referral partner (the id and key from the welcome email are the credential)
  p('POST', '/partner/portal', 30, 'The partner page'),
  p('POST', '/partner/sign', 6, 'Sign the partner agreement'),
  p('POST', '/partner/payout-setup', 6, 'Open the partner payout setup'),
  p('POST', '/partner/payout-check', 12, 'Check the partner payout account again'),
  // investor portal (its own session: the Bearer token is the investor's, not a guest's)
  p('POST', '/investor/start', 6, 'Email an investor a sign-in link'),
  p('POST', '/investor/link', 10, 'The emailed investor link to a session'),
  p('GET', '/investor/portal', 60, 'The investor: me, documents, what is new'),
  p('POST', '/investor/read', 20, 'Mark investor updates as read'),
  p('GET', '/investor/documents/:id', 30, 'Open one investor document'),
  p('POST', '/investor/sign-out', 20, 'End the investor session')
];
