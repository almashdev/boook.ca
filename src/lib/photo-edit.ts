// The photo edits and their button words, one list for the site and the app's staff screens.
export const PHOTO_OPS = [
  ['left', 'Turn left'], ['right', 'Turn right'], ['light', 'Brighten'],
  ['crop_start', 'Crop, keep top or left'], ['crop_centre', 'Crop, keep centre'], ['crop_end', 'Crop, keep bottom or right']
] as const;
export type PhotoOp = (typeof PHOTO_OPS)[number][0];
export const photoOp = (v: unknown): PhotoOp | null => PHOTO_OPS.find(([op]) => op === v)?.[0] ?? null;
/** The stored files that a photo change leaves unused: the uploaded one, its standardised copy and its edit. */
export const unusedFiles = (r: { removed_key?: unknown; removed_edit?: unknown; removed_std?: unknown } | null | undefined): string[] =>
  [r?.removed_key, r?.removed_edit, r?.removed_std].filter((k): k is string => typeof k === 'string' && k !== '');

/** Shown while nobody has chosen the cover (0287). The app says the same. */
export const COVER_AUTO = 'We picked the cover by shape, size, sharpness and light. Make another photo the cover and your choice stays.';
export const COVER_BEST = 'Pick the cover for me';
