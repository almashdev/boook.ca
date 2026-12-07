import 'server-only';
import type { Handler } from './kit';

// Native API handlers for the flows slice, keyed 'METHOD /path' like the routes in src/features/mobile/routes/flows.ts.
export const HANDLERS: Record<string, Handler> = {};
