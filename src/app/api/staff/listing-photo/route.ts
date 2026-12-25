import { currentStaff, door } from '@/server/session';
import { photoRoute, picked } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// Staff add photos to any property (Operations and Admin): checked by their bytes, stored under a key made on the server (0192).
export const POST = photoRoute({ who: currentStaff, customer: false, signIn: '/sso/start', of: 'listing_id', page: (id) => `/staff/owners/listing/${id}`, max: 20, place: 'listing-photo', prefix: 'listings',
  record: (staff, id, saved, f) => door(staff, 'staff_do', 'photo_add', { listing_id: id, ...saved, picked: picked(f) }) });
