// The neighbourhood data cards Boook shows on a place page: ids from the shared kit layer (@almash/kit/place-data).
/** All of them stand on the place's own page (/in/<place>). */
export const BOOOK_BLOCKS = ['people', 'age', 'dwellings', 'tenure', 'income', 'languages', 'commute', 'climate', 'daylight', 'bylaws', 'holidays', 'observances', 'nearby'] as const;
type Block = (typeof BOOOK_BLOCKS)[number];
/** Every other page about the place takes only the cards its own subject needs, so the pages of one place do not repeat each other. */
const BY_FAMILY: Record<string, readonly Block[]> = { stays: ['climate', 'bylaws'], boats: ['climate'], cars: ['commute'], 'car-models': ['commute'], chauffeur: ['commute', 'daylight'], host: ['dwellings', 'tenure', 'bylaws'], for: ['climate'], compare: ['climate'] };
export const blocksOf = (path: string): readonly Block[] => BY_FAMILY[path.split('/')[1] ?? ''] ?? BOOOK_BLOCKS;
