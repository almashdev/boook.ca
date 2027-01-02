import 'server-only';
import type { GreetingRow } from '@almash/kit/greetings/model';
import { greetGuests } from '@/lib/greetings';
import { rpc } from '@/lib/db/repo';
import { env } from './env';
import { renderMail, unsubscribeUrl } from './mail';

/** Every minute: today's holiday greeting (REQ-132). The database decides who, the code and the points, and queues each email once. */
export const sendGreetings = () => greetGuests({
  late: () => rpc('greeting_late'), ready: () => rpc('greeting_ready'), signed: !!env('LINK_SIGNING_KEY'),
  deps: (address) => ({
    open: () => rpc('greeting_open'), next: (n) => rpc<GreetingRow[]>('greeting_next', { p_limit: n }),
    queue: async (r, w) => {
      const link = unsubscribeUrl(r.email), m = await renderMail('holiday_greeting', { ...w, address, partner: !!r.partner }, link);
      return rpc<boolean>('greeting_queue', { p_run: r.run_id, p_email: r.email, p_subject: m.subject, p_html: m.html, p_text: m.text, p_unsubscribe: link });
    }
  })
});
