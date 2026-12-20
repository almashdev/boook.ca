import '@almash/kit/social/social.css';
import { SocialPlanView, SOCIAL_INTRO, monthName, planSummary, type SocialFormProps, type SocialPlan } from '@almash/kit/social';
import { btn, btn2, Flash, Head } from '@/features/portal/ui';
import { ORIGIN } from '@/lib/site-seo';
import { socialDo } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

// The social content plan (almash REQ-008), built once in the kit (REQ-078, kit social): written by itself each month
// for every channel, approved here. Nothing is posted that was not approved; an edited post goes back to draft.
export default async function SocialPage({ searchParams }: { searchParams: Promise<{ month?: string; error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/social');
  const sp = await searchParams;
  const month = sp.month && /^\d{4}-\d{2}-\d{2}$/.test(sp.month) ? sp.month : '';
  const plan = await door<SocialPlan>(staff, 'staff_read', 'social', { month });
  const back = `/staff/social?month=${plan.month}`;
  const next = new Date(`${plan.month}T12:00:00Z`); next.setUTCMonth(next.getUTCMonth() + 1);
  function Form({ label, hidden, quiet, children }: SocialFormProps) {
    return (
      <form action={socialDo} className="grid gap-2">
        <input type="hidden" name="do" value={hidden.do} /><input type="hidden" name="id" value={hidden.id} /><input type="hidden" name="back" value={back} />
        {children}
        <div><button className={quiet ? btn2 : btn}>{label}</button></div>
      </form>
    );
  }
  return (<>
    <Head title="Social plan" lead={`${monthName(plan.month)}: ${planSummary(plan)}. ${SOCIAL_INTRO}`}>
      <form action={socialDo}><input type="hidden" name="do" value="generate" /><input type="hidden" name="month" value={next.toISOString().slice(0, 10)} /><input type="hidden" name="back" value={back} /><button className={btn2}>Write next month&apos;s plan</button></form>
    </Head>
    <Flash sp={sp} />
    <SocialPlanView plan={plan} origin={ORIGIN} monthHref={(m) => `/staff/social?month=${m}`} Form={Form} />
  </>);
}
