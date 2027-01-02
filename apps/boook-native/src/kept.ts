// The pages that open with no signal once they were opened before (REQ-112, kit native-app/saved). Pure, for the test.
// Never here: money, offers and links with a key in them, the house guide, ID photos, messages, the investor and partner pages,
// and every staff and Admin page (other people's details).
export const KEEP: RegExp[] = [
  /^\/(meta|me|flows\/site)$/,
  // what is on offer, and the public pages
  /^\/(book|places)(\/[^/?]+)?(\?|$)/,
  /^\/content\/page\?/,
  // my own stays, and my own places as their owner
  /^\/stays(\/[^/?]+(\/more)?)?$/,
  /^\/owner(\/properties\/[^/?]+)?$/
];
/** Left out of a kept page: the address and the way in, payments, agreements, other people, and links that need the site. */
export const STRIP = /^(checkin|offer|offer_token|ended_token|agreement|payments|deposit_invoices|plan|owed|ops|more|secondary_contact|wifi_password|upcoming|month_cents|coming_cents|paid_year_cents|to_sign|todo)$/;
