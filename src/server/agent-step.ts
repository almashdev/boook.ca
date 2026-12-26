// REQ-050: the site's own work after an agent's confirmed change. The database changes the record and answers what to send;
// the emails go out here, through the same function as a person's button (after.ts). Pure, so node --test runs it.
type Op = (hash: string, op: string, args: Record<string, unknown>) => Promise<unknown>;
type After = (key: string, r: Record<string, unknown>, p: Record<string, unknown>) => Promise<unknown>;
/** The agents' tools (docs/agents/agents.json) that send something, and their name in after.ts. */
export const AGENT_AFTER: Record<string, string> = { chat_reply: 'chat_reply', chat_close: 'chat_close', ask_guest: 'booking_status', send_offer: 'offer_send', turnover_give: 'turnover_assign', lead_reply: 'lead_reply' };
export const NOT_SENT = 'The change is saved, but its email could not be queued. Hand back and say so.';
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export const makeAgentStep = (op: Op, after: After): Op => async (hash, name, args) => {
  const answer = await op(hash, name, args);
  if (!obj(answer) || !('after' in answer)) return answer;
  // `after` is the whole answer with the key of the guest's link: for the email only, never for the agent
  const { after: full, ...out } = answer;
  const key = name === 'call' && typeof args.tool === 'string' && Object.hasOwn(AGENT_AFTER, args.tool) ? AGENT_AFTER[args.tool] : undefined;
  // only a confirmed write answers `after`; a preview answers `would_answer` and sends nothing
  if (!key || out.ok !== true || !obj(full)) return out;
  try { await after(key, full, obj(args.args) ? args.args : {}); return out; } catch { console.error(`agent ${key}: the email could not be queued`); return { ...out, message: NOT_SENT }; }
};

/** The email of a fixed text ("we have your message"): the reply's own email, through the same function. A tool with none sends nothing. */
export const makeHeldMail = (after: After) => async (m: { tool: string; args: Record<string, unknown>; answer: Record<string, unknown> }) => {
  if (Object.hasOwn(AGENT_AFTER, m.tool)) await after(AGENT_AFTER[m.tool]!, m.answer, m.args);
};
