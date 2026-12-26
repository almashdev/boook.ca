import { agentState, changeRows, SOURCE_WORDS, STATUS_WORDS, type AgentOverview } from '@almash/kit/agents';
import { acts, badge, card, f, form, list, text, when, type Act, type Doc } from './doc.ts';
import { doc } from './pages.ts';

// The Agents page in the staff app (REQ-050): the same words and buttons as the site's AgentsPanel. staff.ts reads
// app.agent_overview for it and sends every button (do: 'agent') to app.agent_desk_do, which checks who may.
const act = (action: string, label: string, p: Act['p'] = {}, o: Partial<Act> = {}): Act => ({ do: 'agent', label, p: { action, ...p }, ...o });
export function agentsDoc(d: AgentOverview): Doc {
  const on = d.roles.filter((r) => r.enabled), label = (role: string) => d.roles.find((r) => r.role === role)?.label ?? role;
  return doc('/staff/agents', 'Agents', { lead: d.admin ? 'One agent for every staff role.' : 'The agent of your role. It gives a person what a person must decide.' },
    on.length === 0 ? card(undefined, text(`No agent is switched on. ${d.admin ? 'Switch one on below when it has passed its academy.' : 'An Admin switches them on.'}`))
      : card('Ask an agent', form([f('role', 'Agent', 'select', { required: true, options: on.map((r) => ({ value: r.role, label: r.label })) }), f('title', 'What should it do', 'text', { required: true, min: 3, max: 200 }), f('detail', 'Details (optional)', 'long', { max: 4000 })], act('ask', 'Ask'))),
    ...d.roles.map((r) => card(r.label, text(agentState(r)), text(`Last 7 days: ${r.done_7d} done, ${r.handed_back_7d} given to a person, ${r.failed_7d} failed.${r.waiting !== null ? ` Waiting now: ${r.waiting}.` : ''}${r.preview_only ? ' It prepares changes and never makes them.' : ''}`, true),
      d.admin ? acts(r.enabled || (r.has_key && r.academy.trained) ? act('switch', r.enabled ? 'Switch off' : 'Switch on', { role: r.role, on: String(!r.enabled) }, { tone: 'quiet' }) : null,
        act('note', 'Extra instructions', { role: r.role }, { tone: 'quiet', fields: [f('note', `For the ${r.label} agent`, 'long', { max: 2000, value: r.note ?? '' })] })) : null)),
    card(d.admin ? 'What the agents did' : 'Your requests', list('Nothing yet.', d.items.map((i) => ({ key: i.id, title: i.title, sub: i.outcome ?? undefined, meta: `${i.number}, ${label(i.role)}, ${SOURCE_WORDS[i.source]}, ${when(i.finished_at ?? i.created_at)}`,
      badges: [badge(STATUS_WORDS[i.status], i.status === 'done' ? 'dark' : i.status === 'handed_back' || i.status === 'failed' ? 'warn' : 'gold')],
      acts: [...(i.status === 'queued' || i.status === 'running' ? [act('cancel', 'Cancel', { id: i.id }, { tone: 'quiet' as const })] : []), ...(d.admin && (i.status === 'failed' || i.status === 'handed_back') ? [act('retry', 'Run again', { id: i.id }, { tone: 'quiet' as const })] : [])] })))),
    d.admin ? card('What the agents changed', list('No changes yet.', changeRows(d).map((c) => ({ key: c.id, title: `${c.what}${c.label ? `: ${c.label}` : ''}`, sub: c.lines.join('. ') || undefined, meta: [c.meta, c.end].filter(Boolean).join('. '),
      acts: c.undo ? [act('undo', 'Undo', { id: c.id }, { tone: 'quiet' as const, confirm: 'Put back what it was before?' })] : [] })))) : null);
}
