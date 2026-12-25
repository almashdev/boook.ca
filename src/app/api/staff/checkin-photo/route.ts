import { currentStaff, door } from '@/server/session';
import { photoRoute } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// Check-in visit photos from a phone (0055, 0190): each photo is checked by its bytes and stored under a key made on the server;
// the database then records it on the visit, or refuses and the file goes.
export const POST = photoRoute({ who: currentStaff, customer: false, signIn: '/sso/start', of: 'id', page: (id) => `/staff/checkins/${id}`, max: 12, place: 'checkin-photo', prefix: 'checkins',
  none: 'Choose or take at least one photo.', record: (staff, id, saved) => door(staff, 'staff_do', 'checkin', { op: 'file', id, ...saved }) });
