import 'server-only';
import { spendGuard } from '@almash/kit/ai/spend';
import type { AiSpend } from '@almash/kit/ai';
import { rpc } from '@/lib/db/repo';

// REQ-107 (kit ai-spend): every paid AI call is recorded with its cost; background AI work (none yet here) waits at the stop line.
type Row = Parameters<AiSpend['record']>[0];
export const aiSpend: AiSpend = {
  stopped: spendGuard(() => rpc<{ stopped?: boolean }>('ai_spend', {})),
  record: (r: Row) => { void rpc('ai_served_add', { p: r }).catch(() => undefined); }
};
