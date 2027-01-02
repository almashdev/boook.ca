import type { MobileRoute } from '../contract.ts';

// Native API routes for the flows slice (REQ-094). Pure data: the handlers live in src/server/mobile/flows.ts.
// Guest flows (a stay request, an offer, a payment) work with the private link token and no sign-in, as on the site;
// the owner agreement needs the owner's session.
export const ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/flows/site', auth: 'public', perMinute: 60, what: 'Contact address, phone line, chat on or off, reply promise, fee tiers, categories, prize games' },
  { method: 'GET', path: '/book', auth: 'public', perMinute: 60, what: 'The one list of everything to book: a page of cards, the filters with their counts, the order' },
  { method: 'GET', path: '/book/:id', auth: 'public', perMinute: 120, what: 'One place: gallery, details, taken nights, reviews' },
  { method: 'GET', path: '/book/:id/quote', auth: 'public', perMinute: 60, what: 'The price for dates, line by line' },
  { method: 'POST', path: '/date-watch', auth: 'public', perMinute: 6, what: 'Tell me when these dates open: an email for a place and dates that are taken' },
  { method: 'GET', path: '/saved', auth: 'public', perMinute: 60, what: 'The cards of a list of saved places' },
  { method: 'POST', path: '/saved', auth: 'guest', perMinute: 60, what: 'Add to or remove from the saved places of the account; answers with the list' },
  { method: 'POST', path: '/forms/:id', auth: 'public', perMinute: 6, what: 'Send the stay request, contact, owner application or prize claim form' },
  { method: 'POST', path: '/game', auth: 'public', perMinute: 10, what: 'One play of a prize game: the database draws the prize before the game starts' },
  { method: 'POST', path: '/leads', auth: 'public', perMinute: 60, what: 'A contact typed into a form that is not sent yet, the form sent, and the phone box on the photos' },
  { method: 'POST', path: '/chat', auth: 'public', perMinute: 60, what: 'The site chat: open it, read new messages, write one, ask for a person, leave an email' },
  { method: 'GET', path: '/requests/:id', auth: 'public', perMinute: 60, what: 'The guest\'s own view of a request, by its private token' },
  { method: 'GET', path: '/calls/:id', auth: 'public', perMinute: 60, what: 'The page where an owner or a partner picks a time for a call, by its private token' },
  { method: 'POST', path: '/calls/:id/book', auth: 'public', perMinute: 10, what: 'Book or move the call' },
  { method: 'POST', path: '/calls/:id/cancel', auth: 'public', perMinute: 10, what: 'Cancel the call' },
  { method: 'GET', path: '/offers/:id', auth: 'public', perMinute: 60, what: 'An offer by its private token: price lines, agreement, payment state' },
  { method: 'POST', path: '/offers/:id/sign', auth: 'public', perMinute: 6, what: 'Sign the stay agreement, then open the payment' },
  { method: 'POST', path: '/offers/:id/pay', auth: 'public', perMinute: 10, what: 'Open the payment of a signed offer' },
  { method: 'POST', path: '/offers/:id/etransfer-said', auth: 'public', perMinute: 10, what: 'The guest says the e-Transfer is sent: Finance looks for it' },
  { method: 'POST', path: '/offers/:id/gift', auth: 'public', perMinute: 6, what: 'Pay what is open with a gift card code' },
  { method: 'POST', path: '/invoices/:id/said', auth: 'public', perMinute: 10, what: 'The same for an invoice or a gift card order' },
  { method: 'POST', path: '/offers/:id/ask-again', auth: 'public', perMinute: 6, what: 'An offer that ended: ask for a new one' },
  { method: 'GET', path: '/pay/card/:id', auth: 'public', perMinute: 30, what: 'The card payment of a stay, a damage claim or a tip: amount and the sheet token' },
  { method: 'POST', path: '/pay/card/:id', auth: 'public', perMinute: 20, what: 'The card sheet said yes: the server confirms the payment with Airwallex' },
  { method: 'GET', path: '/pay/test/:id', auth: 'public', perMinute: 30, what: 'The test payment page (outside production only)' },
  { method: 'POST', path: '/pay/test/:id', auth: 'public', perMinute: 20, what: 'Pay or refuse a test payment (outside production only)' },
  { method: 'POST', path: '/unsubscribe', auth: 'public', perMinute: 10, what: 'The button of a stop link in an email: offers (address and key) or date alerts (key only)' },
  { method: 'GET', path: '/careers', auth: 'public', perMinute: 30, what: 'Open roles' },
  { method: 'GET', path: '/rewards', auth: 'public', perMinute: 30, what: 'BOOOK Rewards: ladder, ways to earn, rules' },
  { method: 'GET', path: '/agreements/:id', auth: 'guest', perMinute: 60, what: 'An owner agreement by its token' },
  { method: 'POST', path: '/agreements/:id/sign', auth: 'guest', perMinute: 6, what: 'Sign an owner agreement' }
];
