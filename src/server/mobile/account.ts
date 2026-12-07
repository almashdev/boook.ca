import 'server-only';
import type { Handler } from './kit';

// Native API handlers for the account slice, keyed 'METHOD /path' like the routes in src/features/mobile/routes/account.ts.
export const HANDLERS: Record<string, Handler> = {};
