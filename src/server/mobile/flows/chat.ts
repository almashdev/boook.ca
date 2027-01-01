import type { Msg, Poll } from '@almash/kit/chat/visitor-state';

// The site chat in the words of the kit's talk, which the app draws (native-app/ChatTalk). Pure, so it is unit tested.
interface Chat { status?: string | null; email?: string | null; messages: Array<{ id: number; author: 'guest' | 'staff' | 'system'; body: string; by: string | null }> }
/** What the phone has not seen yet, and how the talk stands. `choices`: the common questions, offered under an automatic answer. */
export function phoneChat(c: Chat, after: number, choices: readonly string[]): Poll {
  const who = { guest: 'visitor', staff: 'staff', system: 'ai' } as const;
  const messages = c.messages.filter((m) => m.id > after).map((m): Msg => ({ id: m.id, sender: who[m.author], body: m.body, ...(m.author === 'staff' ? { staff: m.by } : null), ...(m.author === 'system' ? { ui: { choices: [...choices] } } : null) }));
  const status = c.status === 'waiting' || c.status === 'closed' ? c.status : c.messages.some((m) => m.author === 'staff') ? 'staff' : 'ai';
  return { ok: true, status, has_contact: Boolean(c.email), messages };
}
