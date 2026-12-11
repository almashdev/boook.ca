// The site draws lucide line icons on its home cards and kit icons on its SEO boards. The app draws the same icon names as
// one glyph in a gold tile (no icon font or svg package is bundled); an unknown name gets the dot. Pure code.
const GLYPH: Record<string, string> = {
  house: '⌂', home: '⌂', building: '▥', car: '◈', truck: '◈', fleet: '◈', sparkles: '✦', sparkle: '✦', star: '★', 'map-pin': '⌖', pin: '⌖', key: '⚿', lock: '⚿',
  headphones: '☎', phone: '☎', check: '✓', 'circle-check': '✓', shield: '◆', users: '●●', calendar: '▦', clock: '◔', arrow: '→', 'arrow-right': '→', chart: '▮', gauge: '◔',
  dollar: '$', coin: '$', card: '▭', globe: '◍', tag: '◇', camera: '◉', bell: '◖', plane: '✈', wrench: '✎', box: '▣', bag: '▣', receipt: '▤'
};
export const glyph = (name: string | undefined): string => (name && GLYPH[name]) || '●';
