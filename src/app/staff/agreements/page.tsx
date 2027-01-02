import { Badge, Card, Head, when } from '@/features/portal/ui';
import { AgreementEditor } from '@/features/staff/AgreementEditor';
import { agreementLine, type Agreements } from '@/lib/agreements';
import { door, requireStaff } from '@/server/session';

// The wording of the guest agreement (0291). A version never changes: publishing makes a new one, and what was signed or sent keeps its words.
export default async function AgreementsPage() {
  const staff = await requireStaff('/staff/agreements'), d = await door<Agreements>(staff, 'admin_read', 'agreements'), now = d.versions.find((v) => v.version === d.now)!;
  return (<>
    <Head title="Agreement wording" lead="The agreement a guest signs with an offer. A new version is for offers sent from then on. Signed agreements and open offers keep their words." />
    <Card title={`Change the wording (now version ${d.now})`}><AgreementEditor version={d.now} body={now.body} places={d.places} /></Card>
    <Card title="Every version"><ul className="divide-y divide-[var(--line)] text-sm">{d.versions.map((v) => <li key={v.version} className="py-2"><details><summary className="cursor-pointer py-2"><strong>{v.version}</strong> {v.version === d.now && <Badge tone="dark">in use</Badge>} {agreementLine(v, when(v.at))}</summary>
      <div className="mt-2 border border-[var(--line)] p-3 break-words whitespace-pre-wrap">{v.body}</div></details></li>)}</ul></Card>
  </>);
}
