import { btn, Card, Flash, Head, input } from '@/features/portal/ui';
import { bugReport } from '@/server/actions/staff';

export default async function BugPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; page?: string; popup?: string }> }) {
  const sp = await searchParams;
  const page = typeof sp.page === 'string' && sp.page.startsWith('/') ? sp.page.slice(0, 300) : '/staff';
  // sent from Report a bug above an open pop-up: which pop-up was open goes with the report
  const popup = typeof sp.popup === 'string' ? sp.popup.replace(/[\u0000-\u001f]/g, ' ').slice(0, 400) : '';
  return (<>
    <Head title="Report a problem" lead="Say what you did, what you expected and what happened. An Admin gets a to-do with your report." />
    <Flash sp={sp} />
    <Card>
      <form action={bugReport} className="grid gap-3 max-w-2xl">
        <input type="hidden" name="back" value="/staff/bug" />
        <label className="text-sm font-medium" htmlFor="page">Page</label>
        <input id="page" name="page" defaultValue={page} className={input} maxLength={300} />
        <label className="text-sm font-medium" htmlFor="body">What went wrong</label>
        <textarea id="body" name="body" data-guide="problem-body" rows={5} required minLength={5} maxLength={4000} className={input} defaultValue={popup ? `\n\nOpen when it happened: ${popup}` : undefined} />
        <div><button className={btn} data-guide="problem-send">Send the report</button></div>
      </form>
    </Card>
  </>);
}
