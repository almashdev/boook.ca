import '@almash/kit/agents/agents.css';
import { AgentsPanel } from '@almash/kit/agents/view';
import { Flash, Head } from '@/features/portal/ui';
import { agentAct } from '@/server/actions/agents';
import { agentOverview } from '@/server/agents';
import type { Staff } from '@/server/session';

// The Agents page (REQ-050), one for Admin (/admin/agents) and every staff role (/staff/agents). A person sees the agent of
// their own role and what they asked it; an Admin sees all five with their desks, switches them, and keeps what we tell customers. BOOOK's colours are in globals.css (.akag).
export async function AgentsPage({ staff, page, sp }: { staff: Staff; page: '/staff/agents' | '/admin/agents'; sp: { error?: string; ok?: string } }) {
  const d = await agentOverview(staff.id);
  return (<>
    <Head title="Agents" />
    <Flash sp={sp} />
    <AgentsPanel d={d} act={agentAct.bind(null, page)} />
  </>);
}
