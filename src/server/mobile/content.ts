import 'server-only';
import type { Handler } from './kit';

// Native API handlers for the content slice, keyed 'METHOD /path' like the routes in src/features/mobile/routes/content.ts.
export const HANDLERS: Record<string, Handler> = {};
