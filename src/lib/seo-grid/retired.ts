import { loadWorldPlaces } from '@almash/kit/world-places';
import { retiredPlaces } from '@almash/kit/src/seo/removed-pages.ts';
import { dir, placeIndex } from './places.ts';

// REQ-028 + REQ-029 (kit removed-pages, platform REQ-101): the grid serves Canada, its provinces and the 2,600 places in placeIndex().
// Every other world place (a smaller Canadian town or neighbourhood, a foreign town) answers one permanent redirect to its nearest
// served place; a foreign place with no served parent goes to Canada.
let retired: ((slug: string) => string | null) | null = null;
export const retiredSlug = (slug: string): string | null => (retired ??= retiredPlaces(loadWorldPlaces(dir()).all(), (p) => placeIndex().bySlug.has(p.slug), 'canada'))(slug);
