import Link from 'next/link';
import { LookButton } from '@/features/look/LookButton';
import { Card } from '@/features/portal/ui';
import { mayOpen } from '@/features/portal/nav';
import { inboxHas } from '@/server/inbox';
import type { Staff } from '@/server/session';
import { HistoryPanel } from './InboxPanels';

/** Every message of a guest or an owner with their stays, updates and visits, for the roles that answer people (0275). */
export async function PersonHistory({ customer, staff }: { customer: string; staff: Staff }) {
  if (!mayOpen(staff.role, '/staff/inbox')) return null;
  const c = `customer:${customer}`, wrote = await inboxHas(staff, c);
  return (<Card title="Conversation and history">
    {wrote && <p className="mb-2 text-sm"><Link href={`/staff/inbox?c=${c}`} className="inline-flex min-h-11 items-center underline">Open in the inbox</Link></p>}<HistoryPanel person={c} />
    {staff.role === 'admin' && <div className="mt-3"><LookButton customer={customer} label="View the account as this person" /></div>}</Card>);
}
