import { ownerDocumentReview } from '@/server/actions/staff';
import { mayDo } from '@/server/mobile/staff/actions';
import { Badge, btn, btn2, Empty, input, when } from '@/features/portal/ui';
import { day } from '@/lib/dates';
import { OWNER_FILE_STATUS } from '@/lib/owner-files';

export type StaffOwnerFile = { id: string; kind: string; label: string; listing: string | null; status: string; reason: string | null; expires_on: string | null; pdf: boolean; at: string; reviewed_at: string | null; by: string | null };
/** The ownership, insurance and licence files of an owner. Operations and an Admin open and answer them; the others see only where each stands. */
export function OwnerFileReview({ files, back, role }: { files: StaffOwnerFile[]; back: string; role: string }) {
  const may = mayDo(role, 'owner_document_review');
  if (!files.length) return <Empty>No files yet. The owner sends them on their Documents page.</Empty>;
  const hidden = (id: string, decision: string) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="decision" value={decision} /></>;
  return (<ul className="divide-y divide-[var(--line)] text-sm" data-testid="owner-files">{files.map((d) => <li key={d.id} data-row={d.id} className="py-3 grid gap-2">
    <p><Badge tone={d.status === 'approved' ? 'dark' : d.status === 'waiting' ? 'gold' : 'warn'}>{OWNER_FILE_STATUS[d.status] ?? d.status}</Badge> {may ? <a href={`/api/files/${d.id}`} target="_blank" rel="noopener" className="underline font-medium">{d.label}</a> : <strong>{d.label}</strong>}{d.listing ? `, ${d.listing}` : ''}. Sent {when(d.at)}{d.expires_on ? `, ends ${day(d.expires_on)}` : ''}{d.by && d.reviewed_at ? `, checked by ${d.by} ${when(d.reviewed_at)}` : ''}{d.reason ? `: ${d.reason}` : ''}</p>
    {may && <div className="flex flex-wrap gap-x-6 gap-y-2 items-end">
      {d.status !== 'approved' && <form action={ownerDocumentReview} className="flex flex-wrap gap-2 items-end">{hidden(d.id, 'approve')}
        <label>Day it ends{d.kind === 'insurance' ? '' : ' (if it has one)'}<input type="date" name="expires_on" required={d.kind === 'insurance'} defaultValue={d.expires_on ?? ''} className={input} /></label><button className={btn}>Approve</button></form>}
      {d.status !== 'returned' && <form action={ownerDocumentReview} className="flex flex-wrap gap-2 items-end">{hidden(d.id, 'return')}
        <label>What is missing (the owner reads it)<input name="reason" required minLength={5} maxLength={500} className={input} /></label><button className={btn2}>Send back</button></form>}</div>}</li>)}</ul>);
}
