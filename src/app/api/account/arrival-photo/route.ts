import { rpc } from '@/lib/db/repo';
import { currentGuest } from '@/server/guest';
import { photoRoute } from '@/server/uploads';

export const dynamic = 'force-dynamic';
// Photos the guest takes on arrival (30 a stay): how they found the place, kept as evidence (0190).
export const POST = photoRoute({ who: currentGuest, customer: true, signIn: '/account/sign-in', of: 'number', stay: true, page: (n) => `/account/stays/${n}`, hash: '#arrival', ok: 'photos=1', max: 6, place: 'arrival-photo', prefix: 'checkin',
  record: (g, number, saved) => rpc('account_checkin_photo', { p_session: g.session, p: { number, ...saved } }) });
