import 'server-only';
import type { Handler } from './kit';

// Native API handlers for the staff slice, keyed 'METHOD /path' like the routes in src/features/mobile/routes/staff.ts.
export const HANDLERS: Record<string, Handler> = {};
