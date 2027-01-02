import { InboxPanel } from '@/features/staff/InboxPanels';
import { Head } from '@/features/portal/ui';
import { INBOX_SUBJECT } from '@/server/inbox';
import { requireStaff } from '@/server/session';

// One conversation for each person (0275, kit inbox): chats, emails, requests and forms together. Who waits comes first.
export default async function Inbox({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  await requireStaff(c ? `/staff/inbox?c=${encodeURIComponent(c)}` : '/staff/inbox');
  return (<><Head title="Inbox" lead="Chats, emails and requests of one person together. Who waits comes first." /><InboxPanel subject={INBOX_SUBJECT} /></>);
}
