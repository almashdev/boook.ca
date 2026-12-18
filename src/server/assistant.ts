import 'server-only';
import { rpc } from '@/lib/db/repo';
import { llm, type Answer, type Source } from '@/integrations/llm';
import { aiAvailable } from '@almash/kit/ai';
import { env } from './env';
import { aiSpend } from './ai-spend';

// The floating staff assistant: the database picks the guide sections that answer the question (and keeps the daily
// cap and the log), then the model words the answer from them. With no model key the answer is the guide itself.
export async function ask(staffId: string, question: string, route: string | null): Promise<Answer & { id: number; sources: Array<{ slug: string; title: string }> }> {
  const model = llm(env, aiSpend);
  const r = await rpc<{ id: number; sources: Source[] }>('assistant_ask', { p: { staff_id: staffId, question, route, llm: aiAvailable(env) } });
  const a = await model.answer(question, r.sources);
  return { ...a, id: r.id, sources: r.sources.map((s) => ({ slug: s.slug, title: s.title })) };
}
export const helpful = (staffId: string, id: number, yes: boolean) => rpc('assistant_helpful', { p: { staff_id: staffId, id, helpful: yes } });
