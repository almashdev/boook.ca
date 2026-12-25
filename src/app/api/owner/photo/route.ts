import { rpc } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { photoRoute, picked } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// An owner's property photos (0190). Each is checked by its bytes and stored under a key made on the server; the database
// records it on the property, or refuses and the file goes.
export const POST = photoRoute({ who: currentGuest, customer: true, signIn: '/account/sign-in', of: 'listing_id', page: (id) => `/owner/properties/${id}`, hash: '#photos', max: 20, place: 'listing-photo', prefix: 'listings',
  record: (g, id, saved, f) => rpc('owner_photo_add', { p_session: g.session, p: { listing_id: id, ...saved, picked: picked(f) } }) });
