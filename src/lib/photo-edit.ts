// The photo edits and their button words, one list for the site and the app's staff screens.
export const PHOTO_OPS = [
  ['left', 'Turn left'], ['right', 'Turn right'], ['light', 'Brighten'],
  ['crop_start', 'Crop, keep top or left'], ['crop_centre', 'Crop, keep centre'], ['crop_end', 'Crop, keep bottom or right']
] as const;
export type PhotoOp = (typeof PHOTO_OPS)[number][0];
export const photoOp = (v: unknown): PhotoOp | null => PHOTO_OPS.find(([op]) => op === v)?.[0] ?? null;
