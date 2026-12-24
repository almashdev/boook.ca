import type { BrandTheme } from '@almash/kit/native-app/theme';
export { HIT, motion, space, type } from '@almash/kit/native-app/theme';
/** The site has square corners, so the app does too. */
export const radius = { outer: 0, inner: 0 } as const;

// BOOOK's design tokens for the app, the same values as the site (black, gold, warm paper). The kit owns motion,
// spacing, type, dark mode and reduced motion; this file only passes colours.
export const BRAND: BrandTheme = {
  name: 'BOOOK',
  light: { ink: '#0A0A0A', ink2: '#2A2A2A', bg: '#F5F3F0', card: '#FFFFFF', surface: '#ECE8E1', text: '#0A0A0A', text2: '#5A5650', line: 'rgba(10,10,10,0.12)', accent: '#C9A84C', accentInk: '#7A6224', ok: '#1E6B4A', warn: '#8A5A0B', bad: '#A3271D', onInk: '#FFFFFF' },
  dark: { ink: '#C9A84C', ink2: '#E0C677', bg: '#0F0F0E', card: '#1A1917', surface: '#24221F', text: '#F2EFE9', text2: '#B4AEA4', line: 'rgba(242,239,233,0.14)', accent: '#C9A84C', accentInk: '#E0C677', ok: '#6FCF9F', warn: '#F0C060', bad: '#F08A80', onInk: '#0F0F0E' }
};
export const SITE = 'https://boook.ca';
/** Where the store page for this app lives (the site's /app page redirects to the right store). */
export const STORE_URL = 'https://boook.ca/app';
