import { agentRoute } from '@almash/kit/agents';
import { askedIn, siteAnswer } from '@almash/kit/chat';
import { forPerson } from '@/features/site/chat-answers';
import { boookChat } from '@/features/site/chat-brand';
import { agentStep, heldMail } from '@/server/agents';
import { settings, siteKnown } from '@/server/public';
import { siteAi } from '@/server/site-ai';

// REQ-050: the one address the agents' runner calls, with an agent's own key. The database checks the key, the role, the
// tool and the training (app.agent_op); an email a confirmed change sends goes out in src/server/agents.ts.
export const dynamic = 'force-dynamic';
export const POST = agentRoute(agentStep, {}, heldMail,
  // before an agent starts: the site's own code, then its AI, answer a form, an email or a message when the facts hold the answer (REQ-142)
  async ({ record }) => {
    const text = askedIn(record);
    if (!text || forPerson(text)) return null;
    const [s, known] = await Promise.all([settings(), siteKnown()]);
    return siteAnswer(boookChat({ checkIn: s.check_in_time, checkOut: s.check_out_time, tiers: s.cancellation_tiers, feeTiers: s.fee_tiers }, s, known), siteAi(), { text });
  });
