// REQ-083: the public menu, built by the kit's SiteMenu. Boook shows both sides (guests and owners) openly.
import type { MenuItem } from '@almash/kit/site-menu';
import { FIVE, bookHref } from '../../lib/offer.ts';

export const MENU: MenuItem[] = [
  { label: 'Book', href: '/book', hint: 'Cars, boats, jet skis, stays and chauffeurs', children: [
    ...FIVE.map((k) => ({ label: k.label, href: bookHref(k.type) })), { label: 'Local businesses', href: '/find' }, { label: 'Pick a kind, we pick the place', href: '/pick' },
  ] },
  { label: 'How it works', href: '/how-it-works' },
  { label: 'For owners', href: '/owners', hint: 'Earn from what you own', children: [
    { label: 'List your property', href: '/list-your-property' }, { label: 'Post a listing', href: '/post-a-listing' }, { label: 'Partners', href: '/partners' },
  ] },
  { label: 'Guides', href: '/guides' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Contact', href: '/contact' },
];
