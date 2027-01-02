import 'server-only';
import { rpc } from '@/lib/db/repo';
import { inviteFile, inviteFileUrl, inviteMode, inviteText, type InviteRow } from '@/lib/invites';
import { origin } from './env';
import { renderMail } from './mail';
import { settings } from './public';

const desk = async () => ({ origin: origin(), desk: (await settings()).contact_email });
/** Calendar invites (0286). The database compares each event with what the person's calendar shows; here the email and its .ics file are made. */
export async function sendInvites(): Promise<{ sent: number }> {
  const due = await rpc<InviteRow[]>('calendar_due', { p_limit: 30 });
  if (!due.length) return { sent: 0 };
  const o = await desk();
  let sent = 0, bad = 0;
  for (const r of due) {
    try {
      const data = { name: r.to_name, mode: inviteMode(r), summary: r.summary, starts: r.starts_at, ends: r.ends_at, place: r.place, note: r.note, url: r.path, file: inviteFileUrl(r.token) };
      const m = await renderMail(r.is_staff ? 'staff_calendar_invite' : 'calendar_invite', data);
      if (await rpc<boolean>('calendar_sent', { p: r, p_subject: m.subject, p_html: m.html, p_text: m.text, p_files: [inviteFile(r, o)] })) sent++;
    } catch { bad++; }
  }
  if (bad) throw new Error(`${bad} calendar invites could not be made`);
  return { sent };
}
export async function inviteDownload(token: string): Promise<string | null> {
  const r = await rpc<InviteRow | null>('calendar_file', { p_token: token });
  return r ? inviteText(r, await desk()) : null;
}
