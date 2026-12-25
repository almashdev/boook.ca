import { rpc } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { photoRoute, picked } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// Photos of a person's own listing (REQ-119, 0192). Each is checked by its bytes and stored under a key made on the server; the
// database records it on their listing, or refuses and the file goes.
export const POST = photoRoute({ who: currentGuest, customer: true, signIn: '/account/sign-in', of: 'item_id', page: (id) => `/account/listings/${id}`, hash: '#photos', max: 20, place: 'supply-photo', prefix: 'supply', forPublic: true,
  record: (g, id, saved, f) => rpc('supply_photo_add', { p_session: g.session, p: { item_id: id, ...saved, picked: picked(f) } }) });
