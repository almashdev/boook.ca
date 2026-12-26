import type { SignWords } from '@almash/kit/sign-docs';

/** The words of BOOOK for the kit's documents to sign. */
export const SIGN_WORDS: SignWords = { brand: 'BOOOK', find: 'a guest, a property owner or a partner', party: { guest: 'Guest', owner: 'Property owner', partner: 'Partner' }, timeZone: 'America/Toronto', base: '/staff/documents', api: '/api/staff/sign-doc' };
