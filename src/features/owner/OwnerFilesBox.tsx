import { DateField } from '@almash/kit/ui/date-field';
import { ownerFileRemove } from '@/server/actions/owner';
import { OWNER_FILE_KINDS, OWNER_FILE_STATUS, type OwnerFiles } from '@/lib/owner-files';
import { Box, btn, day, field } from './ui';

/** What an owner sends us to check: proof of ownership, insurance and licences. Private: only the owner and the people who check them. */
export function OwnerFilesBox({ v }: { v: OwnerFiles }) {
  return (<Box title="Files we need from you" id="files">
    <p className="text-sm text-gray-700 mb-3">Proof that you own the place, its insurance, and a licence or permit when your city asks for one. Only you and the people who check them can open these files.</p>
    {v.files.length > 0 && <ul className="grid gap-3 mb-5" data-testid="owner-files">{v.files.map((d) => <li key={d.id} data-row={d.id} className={`border-l-4 pl-3 ${d.status === 'returned' || d.ended ? 'border-[#C9A84C]' : 'border-gray-200'}`}>
      <p><a className="underline font-medium" href={`/api/owner/document/${d.id}`} target="_blank" rel="noopener">{d.label}</a>{d.listing ? `, ${d.listing}` : ''}</p>
      <p className="text-sm">{OWNER_FILE_STATUS[d.status] ?? d.status}, sent {day(d.at)}{d.expires_on ? `. ${d.ended ? 'Ended' : 'Ends'} ${day(d.expires_on)}` : ''}</p>
      {d.status === 'returned' && d.reason && <p className="text-sm font-medium">{d.reason}</p>}
      {d.status !== 'approved' && <form action={ownerFileRemove}><input type="hidden" name="id" value={d.id} /><button className="text-sm underline min-h-11">Remove this file</button></form>}</li>)}</ul>}
    <form action="/api/owner/document" method="post" encType="multipart/form-data" className="grid sm:grid-cols-2 gap-3">
      <label className="text-sm font-medium">What the file is<select name="kind" required className={field}>{OWNER_FILE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="text-sm font-medium">For<select name="listing_id" className={field}><option value="">All my properties</option>{v.places.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
      <label className="text-sm font-medium">Day it ends (needed for insurance)<DateField name="expires_on" className={field} /></label>
      <label className="text-sm font-medium">A PDF or a photo, up to 12 MB<input type="file" name="file" required accept="application/pdf,image/jpeg,image/png" className={field} /></label>
      <div><button className={btn}>Send the file</button></div>
    </form>
  </Box>);
}
