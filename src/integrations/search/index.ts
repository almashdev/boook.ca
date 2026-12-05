import 'server-only';
import { runGscSyncNow, type GscConfig, type GscSummary } from '@almash/kit/seo';
import { origin } from '@/server/env';

// Google Search Console (kit runGscSync over fetch). IndexNow stays in src/server/jobs/index.ts (0012).
export const gscConfig = (): GscConfig => ({
  keys: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET } : null,
  origin: origin(), callbackUrl: `${origin()}/admin/seo/callback`, inspectRoom: 40
});

export const gscSync = (db: { begin(): Promise<{ due: boolean }>; finish(p: Record<string, unknown>): Promise<unknown> }): Promise<GscSummary> => runGscSyncNow(gscConfig(), db);
