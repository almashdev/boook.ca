import { notFound, redirect } from 'next/navigation';

// The address of one chat, as alerts, To dos and the hub name it: its conversation in the inbox.
export default async function ChatInInbox({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  redirect(`/staff/inbox?c=chat:${id}`);
}
