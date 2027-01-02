// Paths of the flows screens (pure, so node --test checks them). Query strings (?offer=, ?pay=, ?done=) arrive as route params.
export const FLOW_PATHS: Record<string, string> = {
  FlowsBook: 'book',
  FlowsPlace: 'book/:slug',
  FlowsSaved: 'saved',
  FlowsRequest: 'my-request/:token',
  FlowsCall: 'call/:token',
  FlowsOffer: 'offer/:token',
  FlowsInvoice: 'invoice/:token',
  FlowsGiftCards: 'gift-cards',
  FlowsPayCard: 'pay/card/:id',
  FlowsPayTest: 'pay/test/:id',
  FlowsUnsubscribe: 'unsubscribe',
  FlowsContact: 'contact',
  FlowsList: 'list-your-property',
  FlowsCareers: 'careers',
  FlowsUnsubscribeLink: 'api/unsubscribe',
  FlowsSignIn: 'account/sign-in',
  FlowsRewards: 'rewards',
  FlowsGame: 'play',
  FlowsAgreement: 'owner/agreements/:token',
  FlowsPost: 'post-a-listing',
  FlowsPick: 'pick',
  FlowsPickKind: 'pick/:kind',
  FlowsBusiness: 'find/b/:slug',
  FlowsClaim: 'claim/:token',
  FlowsListings: 'account/listings',
  FlowsListingNew: 'account/listings/new',
  FlowsListingEdit: 'account/listings/:id'
};
// The emailed unsubscribe link is /api/unsubscribe?e=..&t=.. (FlowsUnsubscribeLink); opened in the app it is the unsubscribe screen.
export const screenFor = (path: string): string | null => {
  const clean = path.split(/[?#]/)[0]!.replace(/^\/+|\/+$/g, '');
  for (const [name, pattern] of Object.entries(FLOW_PATHS)) {
    const a = pattern.split('/'), b = clean.split('/');
    if (a.length === b.length && a.every((x, i) => x.startsWith(':') || x === b[i])) return name;
  }
  return null;
};
