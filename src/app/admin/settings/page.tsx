import '@almash/kit/learn/learn.css';
import { AdminEmailRules, type EmailRuleRow } from '@almash/kit/ui';
import { btn2, Flash, Head, input } from '@/features/portal/ui';
import { rpc } from '@/lib/db/repo';
import { emailRuleSet } from '@/server/actions/heal';
import { settingSet } from '@/server/actions/staff';
import { door, requireAdmin } from '@/server/session';

type S = { key: string; value: unknown; label: string; is_public: boolean; updated_at: string };
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireAdmin('/admin/settings');
  const [rows, emailRules] = await Promise.all([door<S[]>(staff, 'admin_read', 'settings'), rpc<EmailRuleRow[]>('admin_email_rules_read', { p_by: staff.id })]);
  return (<>
    <Head title="Settings" lead='Prices, fees, limits and wording. Values are JSON: text goes in "quotes", numbers and true or false do not. The site follows within a minute.' />
    <Flash sp={await searchParams} />
    <div className="mb-4"><AdminEmailRules rows={emailRules} set={emailRuleSet} /></div>
    <div className="grid gap-3">{rows.map((s) => (
      <form key={s.key} action={settingSet} className="bg-white border border-gray-200 p-4 grid md:grid-cols-[1fr_2fr_auto] gap-3 items-end">
        <input type="hidden" name="key" value={s.key} /><input type="hidden" name="back" value="/admin/settings" />
        <div><p className="font-medium text-sm">{s.label}</p><p className="text-xs text-gray-500 font-mono">{s.key}{s.is_public ? ', shown on the site' : ''}</p></div>
        <label className="text-xs">Value<textarea name="value" rows={JSON.stringify(s.value).length > 80 ? 4 : 1} defaultValue={JSON.stringify(s.value)} className={`${input} font-mono`} /></label>
        <button className={btn2}>Save</button>
      </form>))}</div>
  </>);
}
