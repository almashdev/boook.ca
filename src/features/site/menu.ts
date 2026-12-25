// REQ-083: the public menu, built by the kit's SiteMenu. Boook shows both sides (guests and owners) openly.
import type { MenuItem } from '@almash/kit/site-menu';

export const MENU: MenuItem[] = [
  { label: 'Book', href: '/book', hint: 'Stays, boats, cars and more', children: [
    { label: 'Stays', href: '/stays' }, { label: 'Boats', href: '/boats' }, { label: 'Cars', href: '/cars' },
    { label: 'Chauffeur', href: '/chauffeur' }, { label: 'Tickets', href: '/tickets' }, { label: 'Local businesses', href: '/find' },
  ] },
  { label: 'How it works', href: '/how-it-works' },
  { label: 'For owners', href: '/owners', hint: 'Earn from what you own', children: [
    { label: 'List your property', href: '/list-your-property' }, { label: 'Post a listing', href: '/post-a-listing' }, { label: 'Partners', href: '/partners' },
  ] },
  { label: 'Guides', href: '/guides' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Contact', href: '/contact' },
];
