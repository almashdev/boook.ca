import { PHOTO_OPS } from '@/lib/photo-edit';
import { btn2 } from './ui';

// "Edit" under a property photo, for the owner's page and the staff page.
export function PhotoEdit({ action, listingId, photoId }: { action: string; listingId: string; photoId: string }) {
  return (
    <details className="mt-1">
      <summary className={`${btn2} min-h-11 cursor-pointer`}>Edit</summary>
      <form action={action} method="post" className="flex flex-wrap gap-1 mt-1">
        <input type="hidden" name="listing_id" value={listingId} /><input type="hidden" name="photo_id" value={photoId} />
        {PHOTO_OPS.map(([op, label]) => <button key={op} name="op" value={op} className={`${btn2} min-h-11 max-w-full whitespace-normal!`}>{label}</button>)}
      </form>
    </details>
  );
}
