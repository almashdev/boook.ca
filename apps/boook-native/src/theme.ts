// BOOOK's design tokens for the app, the same values as the site (black, gold, warm paper; motion 120, 200 and 240 ms
// with ease-in-out; alpha borders; 44 pt targets). Dark mode shows depth with lighter surfaces, not shadows.
export const light = { ink: '#0A0A0A', ink2: '#2A2A2A', bg: '#F5F3F0', card: '#FFFFFF', surface: '#ECE8E1', text: '#0A0A0A', text2: '#5A5650', line: 'rgba(10,10,10,0.12)', gold: '#C9A84C', goldInk: '#7A6224', ok: '#1E6B4A', warn: '#8A5A0B', bad: '#A3271D', onInk: '#FFFFFF' };
export const dark: typeof light = { ink: '#C9A84C', ink2: '#E0C677', bg: '#0F0F0E', card: '#1A1917', surface: '#24221F', text: '#F2EFE9', text2: '#B4AEA4', line: 'rgba(242,239,233,0.14)', gold: '#C9A84C', goldInk: '#E0C677', ok: '#6FCF9F', warn: '#F0C060', bad: '#F08A80', onInk: '#0F0F0E' };
export type Colors = typeof light;
export const motion = { t1: 120, t2: 200, t3: 240, stagger: 40 } as const;
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
export const radius = { outer: 8, pad: 4, get inner() { return this.outer - this.pad; } };
export const HIT = 44;
/** Text sizes; inputs are 16 or more so iOS never zooms. */
export const type = { small: 13, body: 16, input: 16, h2: 20, h1: 26 } as const;
export const SITE = 'https://boook.ca';
