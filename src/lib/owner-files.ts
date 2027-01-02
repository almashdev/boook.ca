/** The files an owner sends for a check (0289), the same words for the site's owner and staff pages. */
export const OWNER_FILE_KINDS: Array<[string, string]> = [['ownership', 'Proof of ownership'], ['insurance', 'Insurance'], ['licence', 'Licence or permit']];
export const OWNER_FILE_STATUS: Record<string, string> = { waiting: 'Waiting for our check', approved: 'Approved', returned: 'Please send again' };
export type OwnerFileRow = { id: string; kind: string; label: string; listing: string | null; status: string; reason: string | null; expires_on: string | null; ended: boolean; pdf: boolean; at: string };
export type OwnerFiles = { files: OwnerFileRow[]; places: Array<{ id: string; title: string }> };
