// What Boook is for (owner, Dec 24: "Book.ca can only do boat, jet ski, vehicles, chauffeur, and small stays."). The menu, the
// footer, the bar in the pages, the home search and the app's home all read this one list. Pure.
export const FIVE = [
  { type: 'car', label: 'Cars' }, { type: 'boat', label: 'Boats' }, { type: 'jet_ski', label: 'Jet skis' }, { type: 'stay', label: 'Stays' }, { type: 'chauffeur', label: 'Chauffeurs' }
] as const;
export const bookHref = (type: string): string => `/book?type=${type}`;

/** Kinds of property that are not a small stay. Their listings and data stay; they are no longer promoted. */
export const LARGE_STAYS: ReadonlySet<string> = new Set(['villa', 'mansion', 'penthouse']);
/** Whether a listing may be in a sitemap, the search and llms.txt. A club table, an event or a villa keeps its page and its records. */
export const promoted = (l: { category: string; property_type?: string | null }): boolean => l.category !== 'club' && l.category !== 'event' && !LARGE_STAYS.has(l.property_type ?? '');
/** Whether a place page (/rentals/<type>/...) is for a small stay. */
export const smallRental = (path: string): boolean => !LARGE_STAYS.has(path.split('/')[2] ?? '');
