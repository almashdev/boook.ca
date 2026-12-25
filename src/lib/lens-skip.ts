// Lens (REQ-103): BOOOK's private pages on top of the kit's list (kit lens/model.ts lensSkip). The recorder and /api/lens both use it.
export const LENS_SKIP = /^\/(manage|my-request|link-expired|list-your-property|notes|claim|q|tickets|investor|stay|guest)(\/|$)/i;
