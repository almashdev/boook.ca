// The language model behind the staff assistant: one adapter, a real one (Anthropic Messages API over fetch, no SDK)
// and a fake. Without ANTHROPIC_API_KEY the fake answers from the guide sections alone, so the assistant works and is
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

/** The real adapter. Any failure falls back to the fake, so staff always get an answer. */
export function anthropicLlm(key: string, model = 'claude-haiku-4-5', post: typeof fetch = fetch): Llm {
  return {
    async answer(question, sources) {
      if (!sources.length) return fakeLlm.answer(question, sources);
      const context = sources.map((s, i) => `[${i + 1}] ${s.title}\n${s.text.slice(0, 1500)}`).join('\n\n');
      try {
        const r = await post('https://api.anthropic.com/v1/messages', {
          method: 'POST', signal: AbortSignal.timeout(15_000),
          headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({ model, max_tokens: 300, system: SYSTEM, messages: [{ role: 'user', content: `Guide sections:\n${context}\n\nQuestion: ${question.slice(0, 500)}` }] })
        });
        if (!r.ok) return fakeLlm.answer(question, sources);
        const d = (await r.json()) as { content?: Array<{ type: string; text?: string }> };
        const text = (d.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join(' ').trim();
        return text ? { provider: 'llm', text: text.slice(0, 1200) } : fakeLlm.answer(question, sources);
      } catch { return fakeLlm.answer(question, sources); }
    }
  };
}

export const llm = (env: (k: string) => string | undefined): Llm => { const k = env('ANTHROPIC_API_KEY'); return k ? anthropicLlm(k, env('ASSISTANT_MODEL')) : fakeLlm; };
