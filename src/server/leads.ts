import 'server-only';
import type { LeadsDeps } from '@almash/kit/leads/server';
import { addressKey } from '@almash/kit/security';
import { LEAD_FORMS, LEAD_FORM_NAMES } from '@/features/leads/words';
import { rpc } from '@/lib/db/repo';
import { env, isProduction, rateIp } from './env';
import { queueMail, unsubscribeUrl } from './mail';
import { visitorKey } from './visitor';

// Leads from forms that were not sent and from the phone box (kit leads, REQ-123): one set of rules for the site's route
// (/api/leads) and the app's own API. The database makes the leads (0171).
/** The team hears about it the way it hears about any new enquiry: the alert (in the database) and the email. */
async function tellTeam(id: string, form: string): Promise<void> {
  const to = await rpc<Array<{ email: string }>>('staff_to_notify');
  for (const s of to) await queueMail(s.email, 'staff_enquiry_new', { source: form === 'photo_box' ? 'phone box on the photos' : `${LEAD_FORM_NAMES[form] ?? 'website'} (not sent)`, url: `/staff/leads/${id}` }, `lead:${id}`);
}
export const leadsDeps = (h: Headers, who: Pick<LeadsDeps, 'account' | 'staff'>): LeadsDeps => ({
  // lead_look is for a site that lists other businesses: this one never sends it
  rpc: (name, p) => rpc(name as Exclude<typeof name, 'lead_look'>, { p }), forms: LEAD_FORMS, ...who, allowHeadless: !isProduction(),
  visitor: async () => (await visitorKey(h)) ?? '',
  limit: async (action, max, window) => rpc<boolean>('rate_check', { p_key: `${action}:${(await addressKey(rateIp(h), env('VISITOR_SALT') ?? 'local')) ?? 'none'}`, p_max: max, p_window: window }).catch(() => false),
  onLead: (id, form) => tellTeam(id, form).catch(() => console.error('a new lead could not be emailed to the team'))
});

/** People who left only a phone number (0284): the next of their four tries. A text goes only when its setting is on and this site has its hub key; a person calls otherwise. */
const phoneSteps = () => rpc<{ texts: number; late: number }>('lead_phone_follow', { p_line: !!(env('HUB_INTERNAL_URL') && env('HUB_KEY_ID') && env('HUB_KEY_SECRET')) });
/** Every 5 minutes: forms left alone become leads, one "finish your request" email in all to a person, claims and reminders. */
export async function followLeads(): Promise<{ leads: number; emails: number; texts: number }> {
  const { texts } = await phoneSteps();   // before the follow-ups, which open the To do to call for who is still due
  const r = await rpc<{ new: Array<{ id: string; form: string }>; finish: Array<{ to: string; form: string; about: string | null }> }>('lead_follow');
  for (const l of r.new) await tellTeam(l.id, l.form).catch(() => console.error('a new lead could not be emailed to the team'));
  for (const m of r.finish) await queueMail(m.to, 'finish_request', { form: LEAD_FORM_NAMES[m.form] ?? 'request', url: m.about ?? LEAD_FORMS[m.form]?.at ?? '/book' }, 'once', unsubscribeUrl(m.to)).catch(() => console.error('a finish email could not be queued'));
  return { leads: r.new.length, emails: r.finish.length, texts };
}
