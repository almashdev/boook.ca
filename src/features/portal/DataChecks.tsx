import '@almash/kit/data-checks/data-checks.css';
import { readIssues, type DataIssue } from '@almash/kit/data-checks';
import { DataCheckPopup } from '@almash/kit/data-checks/popup';
import { dataCheckLater } from '@/server/actions/owner';
import { dataCheckAnswer, dataCheckRemind } from '@/server/actions/staff';
import { btn2, input } from './ui';

// Data checks (REQ-029, kit data-checks): the pop-up on a record's page. Staff answer a warning (Remind me later, or It
// is correct with the reason) and email the person what to fix; the owner closes a warning for now in their account.
export function AnswerForms({ issue, subjectId, back }: { issue: DataIssue; subjectId: string; back: string }) {
  return (<>
    <form action={dataCheckAnswer}><input type="hidden" name="key" value={issue.key} /><input type="hidden" name="subject_id" value={subjectId} />
      <input type="hidden" name="answer" value="later" /><input type="hidden" name="back" value={back} /><button className={btn2}>Remind me later</button></form>
    <form action={dataCheckAnswer} className="flex flex-wrap items-end gap-2"><input type="hidden" name="key" value={issue.key} /><input type="hidden" name="subject_id" value={subjectId} />
      <input type="hidden" name="answer" value="correct" /><input type="hidden" name="back" value={back} />
      <label className="text-sm">Why it is correct<input name="reason" required minLength={5} maxLength={300} className={`${input} w-64 max-w-full`} /></label><button className={btn2}>It is correct</button></form>
  </>);
}
export function RemindForm({ subject, subjectId, back, label }: { subject: 'owner' | 'guest'; subjectId: string; back: string; label: string }) {
  return <form action={dataCheckRemind}><input type="hidden" name="subject" value={subject} /><input type="hidden" name="subject_id" value={subjectId} /><input type="hidden" name="back" value={back} /><button className={btn2}>{label}</button></form>;
}
export function StaffDataChecks({ issues, who, subject, subjectId, back }: { issues: unknown; who: string; subject: 'owner' | 'guest'; subjectId: string; back: string }) {
  const list = readIssues(issues);
  if (!list.length) return null;
  const answers = Object.fromEntries(list.map((i) => [i.key, <AnswerForms key={i.key} issue={i} subjectId={subjectId} back={back} />]));
  return <DataCheckPopup issues={list} who={who} answers={answers}><RemindForm subject={subject} subjectId={subjectId} back={back} label={`Email ${subject === 'owner' ? 'the owner' : 'the guest'} what to fix`} /></DataCheckPopup>;
}
export function OwnerDataChecks({ issues, back }: { issues: unknown; back: string }) {
  const list = readIssues(issues);
  if (!list.length) return null;
  const answers = Object.fromEntries(list.map((i) => [i.key, <form key={i.key} action={dataCheckLater}><input type="hidden" name="key" value={i.key} /><input type="hidden" name="back" value={back} /><button className={btn2}>Remind me later</button></form>]));
  return <DataCheckPopup issues={list} who="your owner account" answers={answers}><a className="underline text-sm" href="/owner/profile">Open your profile to fix these details</a></DataCheckPopup>;
}
