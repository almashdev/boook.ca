import { AgentsPage } from '@/features/agents/AgentsPage';
import { requireAdmin } from '@/server/session';

export const metadata = { title: 'Agents', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminAgents({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireAdmin('/admin/agents');
  return <AgentsPage staff={staff} page="/admin/agents" sp={await searchParams} />;
}
