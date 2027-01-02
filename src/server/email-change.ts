import 'server-only';
import { rpc } from '@/lib/db/repo';
import { queueMail } from './mail';

/** A guest asks for another sign-in email (0291): one link to the address now and one to the new one. Nothing changes before both are pressed. */
export async function askEmailChange(session: string, email: string): Promise<void> {
  const r = await rpc<{ name: string | null; old: string; old_token: string; new: string; new_token: string }>('account_email_ask', { p_session: session, p_email: email });
  await queueMail(r.old, 'account_email_old', { name: r.name, url: `/account-email/${r.old_token}` });
  await queueMail(r.new, 'account_email_new', { name: r.name, url: `/account-email/${r.new_token}` });
}
