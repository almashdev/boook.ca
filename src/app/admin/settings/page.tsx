import '@almash/kit/learn/learn.css';
import { AdminEmailRules, type EmailRuleRow } from '@almash/kit/ui';
import { Flash, Head } from '@/features/portal/ui';
import { rpc } from '@/lib/db/repo';
import { settingForm, SETTINGS, TOPICS, type SettingRow } from '@/lib/settings-form';
import { emailRuleSet } from '@/server/actions/heal';
import { door, requireAdmin } from '@/server/session';
import { SettingsForms } from './SettingsForms';

// Admin, Settings: one topic at a time or by the find box. Each setting has ordinary controls (lib/settings-form.ts) and
// its own Save; dollars and percents are typed as people say them, whatever the database stores.
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ topic?: string; error?: string; ok?: string }> }) {
  const staff = await requireAdmin('/admin/settings');
  const [sp, rows, emailRules] = await Promise.all([searchParams, door<SettingRow[]>(staff, 'admin_read', 'settings'), rpc<EmailRuleRow[]>('admin_email_rules_read', { p_by: staff.id })]);
  const order = Object.keys(SETTINGS), at = (k: string) => (order.indexOf(k) + 1) || order.length + 1;
  const forms = rows.map(settingForm).sort((a, b) => at(a.key) - at(b.key)), topics = TOPICS.filter((t) => forms.some((f) => f.topic === t));
  const topic = topics.find((t) => t === sp.topic) ?? topics[0] ?? '';
  return (<>
    <Head title="Settings" lead="Prices, fees, limits and wording. The site follows within a minute of a save." />
    <Flash sp={sp} />
    <SettingsForms forms={forms} topics={[...topics]} topic={topic} />
    {topic === 'Emails, texts and alerts' && <div className="mt-6"><AdminEmailRules rows={emailRules} set={emailRuleSet} /></div>}
  </>);
}
