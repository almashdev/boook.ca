import { notFound } from 'next/navigation';
import { rpc } from '@/lib/db/repo';
import { StatementView, type Statement } from '@/features/owner/StatementView';
import { requireOwner } from '@/server/owners';

// One statement, laid out to print or save as a PDF from the browser (the print button).
export default async function OwnerStatement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { guest } = await requireOwner(`/owner/statements/${id}`);
  const s = await rpc<Statement | null>('owner_statement', { p_session: guest.session, p_id: id });
  if (!s) notFound();
  return <div className="min-h-screen bg-[#F5F3F0] pt-24 pb-16 print:pt-0 print:bg-white"><div className="container mx-auto px-4 max-w-4xl"><StatementView s={s} back="/owner/statements" /></div></div>;
}
