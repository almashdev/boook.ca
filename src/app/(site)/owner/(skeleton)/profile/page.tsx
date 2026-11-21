import { Box, btn, field, Note, OwnerPage } from '@/features/owner/ui';
import { profileSave } from '@/server/actions/owner';
import { requireOwner } from '@/server/owners';

export default async function OwnerProfile({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { home } = await requireOwner('/owner/profile');
  const sp = await searchParams;
  return (
    <OwnerPage title="Profile" lead="How we reach you. Urgent updates (a stay booked for tomorrow, a payout that failed) are also texted to this phone." current="/owner/profile" unread={home.unread}>
      <Note sp={sp} />
      <Box>
        <form action={profileSave} className="grid gap-3 max-w-md">
          <label className="text-sm font-medium">Your name<input name="name" required defaultValue={home.name ?? ''} autoComplete="name" className={field} /></label>
          <label className="text-sm font-medium">Mobile phone<input name="phone" type="tel" defaultValue={home.phone ?? ''} autoComplete="tel" className={field} /></label>
          <label className="text-sm font-medium">Company (if you own through one)<input name="company" defaultValue={home.company ?? ''} autoComplete="organization" className={field} /></label>
          <p className="text-sm text-gray-600">Your email address, {home.email}, is how you sign in. To change it, email us from the new address.</p>
          <div><button className={btn}>Save</button></div>
        </form>
      </Box>
    </OwnerPage>
  );
}
