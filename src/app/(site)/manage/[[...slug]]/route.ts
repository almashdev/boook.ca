import { goneTree } from '@/lib/seo-grid/routes';

// Boook no longer has these pages (owner, Dec 24 2026): each address goes to the page that took over (REQ-030, lib/seo-grid/retired.ts).
export const dynamic = 'force-dynamic';
export const GET = goneTree('manage', '/list-your-property');
