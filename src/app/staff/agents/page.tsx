import { AgentsPage } from '@/features/agents/AgentsPage';
import { requireStaff } from '@/server/session';

export default async function StaffAgents({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/agents');
  return <AgentsPage staff={staff} page="/staff/agents" sp={await searchParams} />;
}
