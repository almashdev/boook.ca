import { actionWords, progressWords, STATE_WORDS, waitsOn, type Track, type Viewer } from '@almash/kit/steps';

// The owner pipeline (0055; kit steps): every step of a property, its state, whose turn it is and the one thing to do
// now. The owner and staff read the same track in their own words.
const DOT: Record<string, string> = { done: 'bg-[#0A0A0A] text-white', current: 'bg-[#C9A84C] text-[#0A0A0A]', todo: 'bg-white text-gray-600 border border-gray-300', not_needed: 'bg-gray-100 text-gray-500 line-through' };

export function OwnerSteps({ t, viewer }: { t: Track; viewer: Viewer }) {
  const cur = t.stages.find((s) => s.state === 'current');
  const action = actionWords(cur, viewer);
  return (
    <div className="grid gap-3" data-testid="owner-steps">
      <p className="text-sm"><strong>{waitsOn(t.actor, viewer, 'BOOOK')}</strong>. {progressWords(t)}{cur && t.days_in_stage > 0 ? `, ${t.days_in_stage} day${t.days_in_stage === 1 ? '' : 's'} at this step` : ''}.</p>
      {action && <p className="text-sm border-l-4 border-[#C9A84C] bg-white p-3">{action.replace(/\.$/, '')}{cur?.where && (viewer === 'staff' || t.actor === 'owner') ? `. Where: ${cur.where}` : ''}{cur?.expected ? `. Time: ${cur.expected.toLowerCase()}` : ''}.</p>}
      {cur?.why && t.actor === 'owner' && <p className="text-sm text-gray-700">Why: {cur.why}</p>}
      {cur && cur.blockers.length > 0 && <ul className="list-disc pl-6 text-sm text-gray-700">{cur.blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
      <ol className="grid gap-2">{t.stages.map((s, i) => (
        <li key={s.code} className="flex items-center gap-3 text-sm min-w-0">
          <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${DOT[s.state]}`} aria-hidden="true">{i + 1}</span>
          <span className="min-w-0 break-words"><span className="font-medium">{s.label}</span> <span className="text-gray-600">{STATE_WORDS[s.state]}{s.override ? ` (${s.override.note})` : ''}</span></span>
        </li>))}</ol>
    </div>
  );
}
