import type { MobileRoute } from '../contract.ts';

// Native API routes for local businesses and people's own listings (REQ-119, REQ-094): each screen arrives as a document the
// app draws. The pages of a person's own listings ask for a sign-in in the handler; the three public forms go through /forms/:id.
export const ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/listings/screen', auth: 'public', perMinute: 120, what: 'A business page, posting a listing, a claim link, or my own listings, as a screen document' },
  { method: 'POST', path: '/listings/pick', auth: 'public', perMinute: 20, what: 'Book by kind: the kind, the place and the days; answers with the page of the listing we picked' },
  { method: 'POST', path: '/listings/claim', auth: 'public', perMinute: 20, what: 'The emailed claim link: open the steps, save one, send a new link, stop, remove the photos of my website, or take the page off the site' },
  { method: 'POST', path: '/listings/claim-doc', auth: 'public', perMinute: 5, what: 'A photo of a document for a claim, with the key of its form' },
  { method: 'POST', path: '/listings/act', auth: 'guest', perMinute: 30, what: 'Save, hide or remove my listing, block days, answer a request' },
  { method: 'POST', path: '/listings/upload', auth: 'guest', perMinute: 60, what: 'Photos of my listing' },
  { method: 'GET', path: '/listings/photo/:id', auth: 'public', perMinute: 240, what: 'A listing photo; before the listing is live only for its owner' }
];
