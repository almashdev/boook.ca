import type { BrandTheme } from '@almash/kit/native-app/theme';

// BOOOK's design tokens for the app, the same values as the site (black, gold, warm paper). The kit owns motion,
// spacing, type, dark mode and reduced motion; this file only passes colours.
// Its own file, with a type import only: the script that builds the widget's first look reads files, never packages (src/widgets/look.ts).
export const BRAND: BrandTheme = {
  name: 'BOOOK', look: { corner: 0, inner: 0 }, // square, as on the site
  light: { ink: '#0A0A0A', ink2: '#2A2A2A', bg: '#F5F3F0', card: '#FFFFFF', surface: '#ECE8E1', text: '#0A0A0A', text2: '#5A5650', line: 'rgba(10,10,10,0.12)', accent: '#C9A84C', accentInk: '#7A6224', ok: '#1E6B4A', warn: '#8A5A0B', bad: '#A3271D', onInk: '#FFFFFF' },
  dark: { ink: '#C9A84C', ink2: '#E0C677', bg: '#0F0F0E', card: '#1A1917', surface: '#24221F', text: '#F2EFE9', text2: '#B4AEA4', line: 'rgba(242,239,233,0.14)', accent: '#C9A84C', accentInk: '#E0C677', ok: '#6FCF9F', warn: '#F0C060', bad: '#F08A80', onInk: '#0F0F0E' }
};
