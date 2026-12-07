import 'server-only';
import type { Handler } from './kit';

// Native API handlers for the admin slice, keyed 'METHOD /path' like the routes in src/features/mobile/routes/admin.ts.
export const HANDLERS: Record<string, Handler> = {};
