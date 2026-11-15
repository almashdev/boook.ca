import 'server-only';
import { rpc } from '@/lib/db/repo';

/** A guest stay email was queued by the server: the same moment is kept in the guest's account, texted when urgent. */
const GUEST_URGENT = new Set(['payment_failed', 'stay_cancelled_by_us', 'late_check_out_notice', 'deposit_declined', 'stay_moved']);
export async function logGuestNotice(customerId: string | null | undefined, code: string, title: string, body: string, url: string, once: string): Promise<void> {
  if (!customerId) return;
  await rpc('notice_log', { p_customer: customerId, p_code: code, p_title: title, p_body: body, p_url: url, p_urgent: GUEST_URGENT.has(code), p_once: `${code}:${once}` })
    .catch(() => console.error('a notice could not be kept in the account'));
}
