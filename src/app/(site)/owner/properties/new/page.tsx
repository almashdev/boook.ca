import { rpc } from '@/lib/db/repo';
import { Box, btn, field, Note, OwnerPage } from '@/features/owner/ui';
import { AddressField } from '@/features/addresses/AddressField';
import { propertyAdd } from '@/server/actions/owner';
import { requireOwner } from '@/server/owners';

const TYPES: Array<[string, string]> = [['condo', 'Condo'], ['house', 'House'], ['townhouse', 'Townhouse'], ['loft', 'Loft'], ['studio', 'Studio'], ['basement-apartment', 'Basement apartment'],
  ['suite', 'Suite'], ['cottage', 'Cottage'], ['cabin', 'Cabin'], ['chalet', 'Chalet']];
// Address first: the street address and the city make the draft; the rooms, the words and the photos come next.
export default async function NewProperty({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { home } = await requireOwner('/owner/properties/new');
  const [sp, cities] = await Promise.all([searchParams, rpc<Array<{ id: string; name: string }>>('city_options')]);
  return (
    <OwnerPage title="Add a property" lead="Start with the address. It stays private: guests see only the area until their stay is signed and paid." current="/owner" unread={home.unread}>
      <Note sp={sp} />
      <Box>
        <form action={propertyAdd} className="grid gap-4">
          <label className="text-sm font-medium">Street address, with the unit number<AddressField name="address" label="Street address, with the unit number" required minLength={6} maxLength={300} autoComplete="street-address" className={field} /></label>
          <label className="text-sm font-medium">City<select name="city_id" required defaultValue="toronto" className={field}>{cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="text-sm font-medium">Kind of property<select name="property_type" defaultValue="condo" className={field}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <div><button className={btn}>Start this property</button></div>
        </form>
      </Box>
    </OwnerPage>
  );
}
