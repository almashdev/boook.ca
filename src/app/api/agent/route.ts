import { agentRoute } from '@almash/kit/agents';
import { agentStep, heldMail } from '@/server/agents';

// REQ-050: the one address the agents' runner calls, with an agent's own key. The database checks the key, the role, the
// tool and the training (app.agent_op); an email a confirmed change sends goes out in src/server/agents.ts.
export const dynamic = 'force-dynamic';
export const POST = agentRoute(agentStep, {}, heldMail);
