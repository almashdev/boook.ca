import { aiAvailable, aiChat, type AiSpend } from '@almash/kit/ai';
// The language model behind the staff assistant: one adapter, a real one (the kit's AI adapter, REQ-086)
// and a fake. Without an AI key the fake answers from the guide sections alone, so the assistant works and is
// tested before any key exists. The model never sees customer data: only the question and published guide text.
export interface Source { slug: string; title: string; blurb?: string | null; text: string }
export interface Answer { text: string; provider: 'guides' | 'llm' }
export interface Llm { answer(question: string, sources: Source[]): Promise<Answer> }

const firstSentences = (s: string, n = 2) => s.replace(/[#*_`>]/g, '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s/).slice(0, n).join(' ');

/** The fake: the best guide section's first lines, or a plain "not in the guide" answer. */
export const fakeLlm: Llm = {
  async answer(_q, sources) {
    if (!sources.length) return { provider: 'guides', text: 'The guide does not cover that yet. Ask in the team chat, and the guide will be updated.' };
    const top = sources[0]!;
    return { provider: 'guides', text: `${top.title}: ${firstSentences(top.blurb || top.text) || 'see the guide section below.'}` };
  }
};

export const SYSTEM = 'You help the staff of a short-term stays company use their staff portal. Answer in at most 4 short, plain sentences, only from the guide sections given. If they do not cover the question, say so and suggest asking the team. Never invent prices, rules or numbers.';

/** The real adapter (REQ-086): the kit's AI adapter, the paid API first (AI_API_KEY with CLOUDFLARE_ACCOUNT_ID, or AI_API_BASE). Any failure falls back to the fake, so staff always get an answer. */
export function aiLlm(env: (k: string) => string | undefined, call: typeof aiChat = aiChat, spend?: AiSpend): Llm {
  return {
    async answer(question, sources) {
      if (!sources.length) return fakeLlm.answer(question, sources);
      const context = sources.map((s, i) => `[${i + 1}] ${s.title}\n${s.text.slice(0, 1500)}`).join('\n\n');
      const r = await call(env, { system: SYSTEM, user: `Guide sections:\n${context}\n\nQuestion: ${question.slice(0, 500)}`, format: 'json', maxTokens: 300, temperature: 0.2 }, { timeoutMs: 15_000, purpose: 'staff_assistant', spend }).catch(() => null);
      if (!r?.ok) return fakeLlm.answer(question, sources);
      const text = r.content.trim();
      return text ? { provider: 'llm', text: text.slice(0, 1200) } : fakeLlm.answer(question, sources);
    }
  };
}

export const llm = (env: (k: string) => string | undefined, spend?: AiSpend): Llm => (aiAvailable(env) ? aiLlm(env, aiChat, spend) : fakeLlm);
