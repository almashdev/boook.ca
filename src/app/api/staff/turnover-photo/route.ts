import { currentStaff, door } from '@/server/session';
import { photoRoute } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// Turnover photos from the crew's phone (0190). Each photo is checked by its bytes and stored under a key made on the server;
// the database then records it on the job, or refuses and the file goes.
export const POST = photoRoute({ who: currentStaff, customer: false, signIn: '/sso/start', of: 'id', page: (id) => `/staff/turnovers/${id}`, max: 12, place: 'turnover-photo', prefix: 'turnovers',
  none: 'Choose or take at least one photo.',
  record: (staff, id, saved, f) => door(staff, 'staff_do', 'turnover_file', { turnover_id: id, kind: f.get('kind') === 'damage_photo' ? 'damage_photo' : 'checkout_photo', ...saved }) });
