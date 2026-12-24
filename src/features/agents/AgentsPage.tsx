import '@almash/kit/agents/agents.css';
import { AgentsPanel } from '@almash/kit/agents/view';
import { Flash, Head } from '@/features/portal/ui';
import { agentAct } from '@/server/actions/agents';
import { agentOverview } from '@/server/agents';
import type { Staff } from '@/server/session';

// The Agents page (REQ-050), one for Admin (/admin/agents) and every staff role (/staff/agents). A person sees the agent of
// their own role and what they asked it; an Admin sees all six and switches them. BOOOK's colours are in globals.css (.akag).
export async function AgentsPage({ staff, page, sp }: { staff: Staff; page: '/staff/agents' | '/admin/agents'; sp: { error?: string; ok?: string } }) {
  const d = await agentOverview(staff.id);
  return (<>
    <Head title="Agents" lead={d.admin ? 'One agent for every staff role. Each does the desk work of its role and gives a person what a person must decide.' : 'The agent of your role. Ask it for desk work: it answers here, and gives a person what a person must decide.'} />
    <Flash sp={sp} />
    <AgentsPanel d={d} act={agentAct.bind(null, page)} />
  </>);
}
